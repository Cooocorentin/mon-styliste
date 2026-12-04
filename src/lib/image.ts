// Analyse d'image 100 % locale (Canvas) : aucune photo n'est envoyée sur Internet.
import { deltaE, nameColor, rgbToHex, rgbToLab, type Lab, type RGB, lch } from './colors';
import type { CategoryId, GarmentColor, Pattern } from './types';

export async function loadBitmap(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  } catch {
    // Repli (anciens Safari) : passage par un élément <img>
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      await img.decode();
      return img;
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
}

function dims(src: ImageBitmap | HTMLImageElement) {
  return 'naturalWidth' in src ? { w: src.naturalWidth, h: src.naturalHeight } : { w: src.width, h: src.height };
}

export function drawScaled(src: ImageBitmap | HTMLImageElement, max: number, square = false) {
  const { w, h } = dims(src);
  const s = Math.min(1, max / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * s));
  const ch = Math.max(1, Math.round(h * s));
  const canvas = document.createElement('canvas');
  if (square) {
    const side = Math.max(cw, ch);
    canvas.width = side; canvas.height = side;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, side, side);
    ctx.drawImage(src, (side - cw) / 2, (side - ch) / 2, cw, ch);
  } else {
    canvas.width = cw; canvas.height = ch;
    canvas.getContext('2d')!.drawImage(src, 0, 0, cw, ch);
  }
  return canvas;
}

function toBlob(canvas: HTMLCanvasElement, quality = 0.85): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', quality),
  );
}

/** Prépare la photo (1280 px) et la miniature (420 px) pour le stockage local. */
export async function preparePhoto(file: Blob) {
  const src = await loadBitmap(file);
  const photo = await toBlob(drawScaled(src, 1280), 0.84);
  const thumb = await toBlob(drawScaled(src, 420), 0.8);
  return { src, photo, thumb };
}

// ————————————————————————————————————————————— Analyse

interface Px { lab: Lab; rgb: RGB; x: number; y: number }

function kmeans(points: Px[], k: number, iter = 12) {
  if (points.length === 0) return [] as { lab: Lab; rgb: RGB; count: number }[];
  k = Math.min(k, points.length);
  // initialisation k-means++ déterministe (on prend les points les plus éloignés)
  const centers: Lab[] = [points[Math.floor(points.length / 2)].lab];
  while (centers.length < k) {
    let best = points[0], bestD = -1;
    for (let i = 0; i < points.length; i += 3) {
      const p = points[i];
      const d = Math.min(...centers.map((c) => deltaE(p.lab, c)));
      if (d > bestD) { bestD = d; best = p; }
    }
    centers.push(best.lab);
  }
  let assign = new Array(points.length).fill(0);
  for (let it = 0; it < iter; it++) {
    assign = points.map((p) => {
      let bi = 0, bd = Infinity;
      centers.forEach((c, i) => { const d = deltaE(p.lab, c); if (d < bd) { bd = d; bi = i; } });
      return bi;
    });
    for (let i = 0; i < centers.length; i++) {
      let n = 0; const s = [0, 0, 0];
      points.forEach((p, j) => { if (assign[j] === i) { n++; s[0] += p.lab[0]; s[1] += p.lab[1]; s[2] += p.lab[2]; } });
      if (n) centers[i] = [s[0] / n, s[1] / n, s[2] / n];
    }
  }
  return centers.map((lab, i) => {
    const members = points.filter((_, j) => assign[j] === i);
    const rgb: RGB = [0, 0, 0];
    members.forEach((m) => { rgb[0] += m.rgb[0]; rgb[1] += m.rgb[1]; rgb[2] += m.rgb[2]; });
    const n = Math.max(1, members.length);
    return { lab, rgb: [rgb[0] / n, rgb[1] / n, rgb[2] / n] as RGB, count: members.length };
  }).filter((c) => c.count > 0).sort((a, b) => b.count - a.count);
}

function sample(src: ImageBitmap | HTMLImageElement | HTMLCanvasElement, size = 96) {
  const canvas = document.createElement('canvas');
  const w0 = 'naturalWidth' in src ? src.naturalWidth : src.width;
  const h0 = 'naturalHeight' in src ? src.naturalHeight : src.height;
  const s = size / Math.max(w0, h0);
  const w = Math.max(8, Math.round(w0 * s)), h = Math.max(8, Math.round(h0 * s));
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(src as CanvasImageSource, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const px: Px[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const rgb: RGB = [data[i], data[i + 1], data[i + 2]];
    px.push({ rgb, lab: rgbToLab(rgb), x, y });
  }
  return { px, w, h };
}

/** Estime les couleurs du fond à partir des bords de l'image. */
function backgroundModel(px: Px[], w: number, h: number, sides: 'all' | 'lr' = 'all') {
  const m = Math.max(2, Math.round(Math.min(w, h) * 0.06));
  const border = px.filter((p) =>
    p.x < m || p.x >= w - m || (sides === 'all' && (p.y < m || p.y >= h - m)),
  );
  return kmeans(border, 3).filter((c) => c.count > border.length * 0.12).map((c) => c.lab);
}

function foregroundMask(px: Px[], bg: Lab[], threshold = 16) {
  return px.map((p) => bg.every((b) => deltaE(p.lab, b) > threshold));
}

function dominantColors(points: Px[], k = 4): GarmentColor[] {
  const clusters = kmeans(points, k);
  // fusionne les grappes trop proches (ombres d'une même couleur)
  const merged: { lab: Lab; rgb: RGB; count: number }[] = [];
  for (const c of clusters) {
    const near = merged.find((m) => deltaE(m.lab, c.lab) < 13);
    if (near) near.count += c.count; else merged.push({ ...c });
  }
  const total = merged.reduce((s, c) => s + c.count, 0) || 1;
  const out: GarmentColor[] = [];
  for (const c of merged.sort((a, b) => b.count - a.count)) {
    const ratio = c.count / total;
    if (ratio < 0.08 && out.length) continue;
    const hex = rgbToHex(c.rgb);
    const named = nameColor(hex);
    const existing = out.find((o) => o.name === named.name);
    if (existing) { existing.ratio += ratio; continue; }
    out.push({ hex, name: named.name, ratio: Math.round(ratio * 100) / 100 });
  }
  return out.slice(0, 3);
}

export interface GarmentAnalysis {
  colors: GarmentColor[];
  category: CategoryId;
  confidence: number; // 0-1
  pattern: Pattern;
  material?: string;
  hint: string;
  debug?: Record<string, number | boolean>;
}

/**
 * Analyse un vêtement photographié (idéalement à plat ou sur cintre, sur fond uni).
 * Couleurs : fiables. Catégorie : estimation par silhouette, à confirmer par l'utilisateur.
 */
export function analyzeGarment(src: ImageBitmap | HTMLImageElement | HTMLCanvasElement): GarmentAnalysis {
  const { px, w, h } = sample(src, 96);
  const bg = backgroundModel(px, w, h);
  // Seuil adaptatif : on part strict, puis on assouplit si le vêtement est proche du fond (blanc sur fond clair…)
  let mask = foregroundMask(px, bg, 16);
  let fgRatio = mask.filter(Boolean).length / px.length;
  for (const t of [11, 7]) {
    if (fgRatio >= 0.06) break;
    mask = foregroundMask(px, bg, t);
    fgRatio = mask.filter(Boolean).length / px.length;
  }
  let reliableShape = true;
  if (fgRatio < 0.05 || fgRatio > 0.93) {
    // Fond non détectable : on se concentre sur le centre de l'image
    reliableShape = false;
    mask = px.map((p) => p.x > w * 0.25 && p.x < w * 0.75 && p.y > h * 0.2 && p.y < h * 0.8);
    fgRatio = mask.filter(Boolean).length / px.length;
  }
  const fg = px.filter((_, i) => mask[i]);
  const colors = dominantColors(fg);

  // — Silhouette —
  let minX = w, maxX = 0, minY = h, maxY = 0;
  px.forEach((p, i) => { if (mask[i]) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); } });
  const bw = Math.max(1, maxX - minX + 1), bh = Math.max(1, maxY - minY + 1);
  const aspect = bh / bw;
  const at = (x: number, y: number) => mask[y * w + x];
  const rowWidth = (y: number) => { let n = 0; for (let x = minX; x <= maxX; x++) if (at(x, y)) n++; return n / bw; };
  /** Segments de premier plan sur une ligne */
  const runs = (y: number) => {
    const out: [number, number][] = [];
    let s0 = -1;
    for (let x = minX; x <= maxX + 1; x++) {
      const on = x <= maxX && at(x, y);
      if (on && s0 < 0) s0 = x;
      if (!on && s0 >= 0) { if (x - s0 >= Math.max(2, bw * 0.08)) out.push([s0, x - 1]); s0 = -1; }
    }
    return out;
  };
  // Jambes : dans la moitié basse, deux segments séparés par un vide situé vers le centre
  let legRows = 0, checked = 0;
  for (let y = Math.round(minY + bh * 0.55); y <= maxY - 1; y++) {
    checked++;
    const r = runs(y);
    if (r.length === 2) {
      const gapMid = (r[0][1] + r[1][0]) / 2;
      if (Math.abs(gapMid - (minX + bw / 2)) < bw * 0.2) legRows++;
    }
  }
  const legGap = checked > 0 && legRows / checked > 0.35;
  const topW = rowWidth(Math.round(minY + bh * 0.25));
  const midW = rowWidth(Math.round(minY + bh * 0.6));
  const sleeves = topW > midW * 1.2; // épaules + manches plus larges que le buste

  // — Texture (variation locale de luminosité, sur une version plus fine) —
  const fine = sample(src, 180);
  const fx0 = fine.w * (minX + bw * 0.3) / w, fx1 = fine.w * (minX + bw * 0.7) / w;
  const fy0 = fine.h * (minY + bh * 0.3) / h, fy1 = fine.h * (minY + bh * 0.7) / h;
  let tex = 0, tn = 0;
  for (let y = Math.round(fy0); y < fy1; y++) for (let x = Math.round(fx0); x < fx1 - 1; x++) {
    const a = fine.px[y * fine.w + x], b = fine.px[y * fine.w + x + 1];
    if (a && b) { tex += Math.abs(a.lab[0] - b.lab[0]); tn++; }
  }
  const texture = tn ? tex / tn : 0;
  const Ls = fg.map((p) => p.lab[0]);
  const meanL = Ls.reduce((s, v) => s + v, 0) / Math.max(1, Ls.length);
  const sd = Math.sqrt(Ls.reduce((s, v) => s + (v - meanL) ** 2, 0) / Math.max(1, Ls.length));
  let pattern: Pattern = 'uni';
  const strongSecond = colors[1] && colors[1].ratio > 0.25;
  if (strongSecond && sd > 22) pattern = 'raye';
  else if (sd > 16 && colors.length >= 3) pattern = 'imprime';
  else if (texture > 3.2) pattern = 'texture';

  const main = colors[0]?.name ?? '';
  const denimLike = ['bleu indigo', 'bleu denim', 'bleu délavé'].includes(main);

  let category: CategoryId = 'tshirt';
  let confidence = 0.3;
  let hint = '';
  if (!reliableShape) {
    category = denimLike ? 'jean' : 'tshirt';
    confidence = 0.2;
    hint = 'Le vêtement se distingue mal du fond : vérifie la catégorie.';
  } else if (aspect < 0.7) {
    category = 'chaussures'; confidence = 0.6; hint = 'Silhouette basse et large : sans doute une paire de chaussures.';
  } else if (legGap) {
    if (aspect > 1.25) { category = denimLike ? 'jean' : 'pantalon'; confidence = 0.75; }
    else { category = 'short'; confidence = 0.6; }
    hint = 'Deux jambes détectées.';
  } else if (aspect > 1.4) {
    category = 'manteau'; confidence = 0.45; hint = 'Pièce longue : manteau ou pardessus ?';
  } else {
    if (texture > 3.2) { category = 'pull'; confidence = 0.45; hint = 'Texture de maille repérée : pull ?'; }
    else { category = 'tshirt'; confidence = sleeves ? 0.4 : 0.3; hint = 'Haut détecté : précise s’il s’agit d’un t-shirt, d’une chemise ou d’un polo.'; }
  }
  if (denimLike && !['jean', 'short', 'chaussures'].includes(category)) hint += ' Teinte denim repérée.';

  let material: string | undefined;
  if (denimLike && (category === 'jean' || category === 'short')) material = 'denim';
  else if (category === 'pull') material = 'maille';

  return { colors, category, confidence, pattern, material, hint: hint.trim(), debug: { aspect: +aspect.toFixed(2), legGap, legRows, sleeves, fgRatio: +fgRatio.toFixed(2), reliableShape, texture: +texture.toFixed(2), sd: +sd.toFixed(1) } };
}

export interface ZoneColor { zone: 'haut' | 'bas' | 'pieds'; colors: GarmentColor[] }

/**
 * Photo d'une tenue portée : estimation des couleurs par zone (haut / bas / pieds).
 * Simple approximation : la personne doit être centrée, en pied, sur un fond assez neutre.
 */
export function analyzeWornOutfit(src: ImageBitmap | HTMLImageElement | HTMLCanvasElement): ZoneColor[] {
  const { px, w, h } = sample(src, 120);
  const bg = backgroundModel(px, w, h, 'lr');
  const mask = foregroundMask(px, bg, 14);
  const inZone = (p: Px, y0: number, y1: number) =>
    p.y >= h * y0 && p.y < h * y1 && p.x > w * 0.28 && p.x < w * 0.72;
  const zone = (y0: number, y1: number) => {
    const pts = px.filter((p, i) => mask[i] && inZone(p, y0, y1));
    // exclure les tons chair (visage/mains) qui fausseraient la lecture
    const filtered = pts.filter((p) => { const { L, C, H } = lch(rgbToHex(p.rgb)); return !(H > 30 && H < 75 && C > 12 && C < 45 && L > 45 && L < 85); });
    return dominantColors(filtered.length > 20 ? filtered : pts, 3);
  };
  return [
    { zone: 'haut', colors: zone(0.2, 0.5) },
    { zone: 'bas', colors: zone(0.55, 0.86) },
    { zone: 'pieds', colors: zone(0.9, 1) },
  ];
}

export function uid() {
  return (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
}
