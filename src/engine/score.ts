// Évaluation esthétique d'une tenue : 10 critères pondérés, chacun justifié par des notes en français.
import { CATEGORY_BY_ID, COLD_ONLY_TYPES, OCCASION_BY_ID, WARM_ONLY_TYPES, type OccasionDef } from '../lib/catalog';
import { EARTH_FAMILIES, familyOf, isDark, isNeutral, lch, deltaE, hexToLab, type ColorFamily } from '../lib/colors';
import type { Garment, Modifier, Season, Slot, StyleId, StyleProfile, Weather } from '../lib/types';

export interface Note { tone: 'plus' | 'minus' | 'info'; text: string; weight: number }
export interface Factor { key: FactorKey; label: string; score: number; weight: number }
export type FactorKey = 'couleurs' | 'contraste' | 'matieres' | 'proportions' | 'style' | 'meteo' | 'occasion' | 'chaussures' | 'gouts';

export interface ScoreResult {
  total: number; // 0-100 : cohérence esthétique
  rank: number; // valeur interne de classement (inclut nouveauté, tendances…)
  factors: Factor[];
  notes: Note[];
  missing: Slot[];
}

export interface ScoreContext {
  occasion: OccasionDef;
  weather: Weather;
  season: Season;
  profile: StyleProfile;
  modifier?: Modifier;
  recentCombos?: Set<string>; // tenues proposées / portées récemment
  recentItems?: Map<string, number>; // id → nb d'apparitions récentes
  trendBoost?: (items: Garment[]) => { bonus: number; label?: string };
  reference?: Garment[]; // pour « tenue similaire »
}

export const slotOf = (g: Garment): Slot => CATEGORY_BY_ID[g.category].slot;
export const comboKey = (ids: string[]) => [...ids].sort().join('|');
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const first = (g: Garment) => g.colors[0] ?? { hex: '#888888', name: 'gris', ratio: 1 };
export const colorName = (g: Garment) => first(g).name;

/** « ton pull bleu marine » */
export function describe(g: Garment, article: 'ton' | 'le' = 'ton') {
  const head = g.type.split(' ')[0];
  const fem = /boots|espadrilles|sandales|baskets|sneakers|lunettes/.test(g.type) || ['chemise', 'veste', 'ceinture', 'montre', 'casquette', 'écharpe', 'cravate', 'pochette', 'surchemise', 'doudoune', 'parka'].includes(head);
  const plural = /[sx]$/.test(head) || /boots|lunettes/.test(g.type);
  const vowel = /^[aeéèiouh]/.test(head);
  let art: string = plural ? (article === 'ton' ? 'tes' : 'les') : fem ? (article === 'ton' ? (vowel ? 'ton' : 'ta') : 'la') : article;
  if (art === 'le' && vowel) art = 'l’';
  return `${art}${art.endsWith('’') ? '' : ' '}${g.type} ${agreeColor(colorName(g), fem, plural)}`.replace(/\s+/g, ' ');
}

const AGREE: Record<string, [string, string]> = {
  noir: ['noire', 'noir'], blanc: ['blanche', 'blanc'], écru: ['écrue', 'écru'], vert: ['verte', 'vert'], violet: ['violette', 'violet'],
  bleu: ['bleue', 'bleu'], gris: ['grise', 'gris'], rose: ['rose', 'rose'], beige: ['beige', 'beige'], rouge: ['rouge', 'rouge'], jaune: ['jaune', 'jaune'],
};
/** Accord de l'adjectif de couleur (les couleurs composées ou issues de noms restent invariables). */
export function agreeColor(name: string, fem: boolean, plural: boolean) {
  const a = AGREE[name];
  if (!a) return name;
  let w = fem ? a[0] : a[1];
  if (plural && !/[sx]$/.test(w)) w += 's';
  return w;
}

const STYLE_COMPAT: Record<StyleId, Partial<Record<StyleId, number>>> = {
  casual: { 'casual-chic': 0.9, chic: 0.55, minimaliste: 0.9, streetwear: 0.8, sport: 0.6, workwear: 0.9 },
  'casual-chic': { chic: 0.88, minimaliste: 0.95, streetwear: 0.6, sport: 0.3, workwear: 0.8 },
  chic: { minimaliste: 0.92, streetwear: 0.4, sport: 0.2, workwear: 0.5 },
  minimaliste: { streetwear: 0.75, sport: 0.45, workwear: 0.8 },
  streetwear: { sport: 0.8, workwear: 0.75 },
  sport: { workwear: 0.4 },
  workwear: {},
};
function styleCompat(a: StyleId, b: StyleId) {
  if (a === b) return 1;
  return STYLE_COMPAT[a]?.[b] ?? STYLE_COMPAT[b]?.[a] ?? 0.6;
}

const AREA: Record<Slot, number> = { outer: 0.36, mid: 0.3, base: 0.26, bottom: 0.3, shoes: 0.08, accessory: 0.03 };

/** Pièces réellement visibles et leur poids visuel. */
function visibleAreas(items: Garment[]) {
  const has = (s: Slot) => items.some((g) => slotOf(g) === s);
  return items.map((g) => {
    const s = slotOf(g);
    let a = AREA[s];
    if (s === 'base' && has('mid')) a *= 0.25; // col visible sous le pull
    if (s === 'base' && has('outer') && !has('mid')) a *= 0.7;
    if (s === 'mid' && has('outer')) a *= 0.6;
    return { g, area: a, slot: s };
  });
}

export function visibleTop(items: Garment[]) {
  return items.find((g) => slotOf(g) === 'outer') ?? items.find((g) => slotOf(g) === 'mid') ?? items.find((g) => slotOf(g) === 'base');
}
export function innerTop(items: Garment[]) {
  return items.find((g) => slotOf(g) === 'mid') ?? items.find((g) => slotOf(g) === 'base');
}

function hueDist(a: number, b: number) { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }

export function warmthOf(items: Garment[]) {
  let w = 0;
  for (const g of items) {
    const s = slotOf(g);
    if (s === 'base' || s === 'mid' || s === 'outer') w += g.warmth;
    else if (s === 'bottom') w += g.warmth * 0.4;
    else if (s === 'shoes') w += g.warmth * 0.25;
    else if (COLD_ONLY_TYPES.has(g.type)) w += 0.8;
  }
  return w;
}

export function targetFormality(ctx: Pick<ScoreContext, 'occasion' | 'modifier'>) {
  let t = ctx.occasion.formality;
  if (ctx.modifier === 'elegant') t += 0.9;
  if (ctx.modifier === 'decontracte') t -= 0.9;
  return clamp(t, 1, 5);
}

export function scoreOutfit(items: Garment[], ctx: ScoreContext): ScoreResult {
  const notes: Note[] = [];
  const note = (tone: Note['tone'], text: string, weight = 1) => notes.push({ tone, text, weight });
  const slots = new Set(items.map(slotOf));
  const missing: Slot[] = [];
  if (!slots.has('base') && !slots.has('mid')) missing.push('base');
  if (!slots.has('bottom')) missing.push('bottom');
  if (!slots.has('shoes')) missing.push('shoes');

  const areas = visibleAreas(items);
  const main = areas.filter((a) => a.slot !== 'accessory');
  const top = visibleTop(items);
  const bottom = items.find((g) => slotOf(g) === 'bottom');
  const shoes = items.find((g) => slotOf(g) === 'shoes');
  const clothes = items.filter((g) => !['shoes', 'accessory'].includes(slotOf(g)));

  // ————————————————— 1. Harmonie des couleurs
  let colorScore = 0.85;
  {
    const chroma = new Map<ColorFamily, { area: number; hues: number[]; C: number; names: Set<string> }>();
    const neutralNames = new Set<string>();
    for (const { g, area } of main) {
      g.colors.slice(0, 2).forEach((c, i) => {
        const w = area * (i === 0 ? 1 : Math.min(0.6, c.ratio));
        if (i > 0 && c.ratio < 0.2) return;
        if (isNeutral(c.name, c.hex)) { neutralNames.add(c.name); return; }
        const fam = familyOf(c.name, c.hex);
        const { H, C } = lch(c.hex);
        const e = chroma.get(fam) ?? { area: 0, hues: [], C: 0, names: new Set() };
        e.area += w; e.hues.push(H); e.C = Math.max(e.C, C); e.names.add(c.name);
        chroma.set(fam, e);
      });
    }
    const fams = [...chroma.entries()].sort((a, b) => b[1].area - a[1].area);
    const earthy = fams.every(([f]) => EARTH_FAMILIES.has(f));
    if (fams.length === 0) {
      colorScore = 0.86;
      const n = [...neutralNames];
      if (n.length >= 2) note('plus', `Palette de neutres (${listFr(n.slice(0, 3))}) : sobre, cohérente et facile à porter.`, 0.8);
    } else if (fams.length === 1) {
      const [fam, e] = fams[0];
      colorScore = e.area > 0.55 && e.C > 45 ? 0.72 : 0.95;
      if (ctx.profile.dislikedColors.includes(fam)) colorScore = Math.min(colorScore, 0.75);
      else if (colorScore > 0.9) note('plus', `${cap([...e.names][0])} en couleur d'accent sur une base neutre : l'équilibre idéal.`, 1.1);
      else if (colorScore < 0.75 && !ctx.profile.dislikedColors.includes(fam)) note('minus', `Beaucoup de ${FAM_TXT[fam]} vif : la tenue manque de pièces neutres pour respirer.`, 1);
    } else if (fams.length === 2) {
      const [a, b] = fams;
      const d = hueDist(a[1].hues[0], b[1].hues[0]);
      const muted = Math.min(a[1].C, b[1].C) < 30;
      if (d < 45 || earthy) { colorScore = 0.88; note('plus', `${cap([...a[1].names][0])} et ${[...b[1].names][0]} : des teintes voisines qui se répondent naturellement.`, 0.9); }
      else if (d > 140 && muted) { colorScore = 0.8; note('plus', `Contraste complémentaire ${[...a[1].names][0]} / ${[...b[1].names][0]}, adouci par une teinte sourde : audacieux mais maîtrisé.`, 0.8); }
      else if (d > 140) { colorScore = 0.5; note('minus', `${cap([...a[1].names][0])} et ${[...b[1].names][0]} sont deux couleurs fortes qui se disputent l'attention.`, 1.2); }
      else { colorScore = 0.6; note('minus', `${cap([...a[1].names][0])} et ${[...b[1].names][0]} s'accordent difficilement ; garde une seule couleur forte.`, 1.1); }
    } else {
      colorScore = earthy ? 0.7 : 0.38;
      note('minus', earthy ? 'Plusieurs tons terre : l’ensemble reste chaleureux, mais une pièce neutre clarifierait la silhouette.' : 'Trop de couleurs différentes : la silhouette devient confuse.', 1.2);
    }
    // motifs
    const patterned = items.filter((g) => ['raye', 'carreaux', 'imprime'].includes(g.pattern) && slotOf(g) !== 'accessory');
    if (patterned.length >= 2) {
      colorScore -= 0.18 * (patterned.length - 1);
      note('minus', 'Deux pièces à motifs se concurrencent : associe plutôt un motif à des unis.', 1);
    } else if (patterned.length === 1) note('info', `${cap(describe(patterned[0], 'le'))} apporte du relief à un ensemble uni.`, 0.4);
    // noir + bleu marine en grandes surfaces
    const names = main.filter((m) => m.area > 0.2).map((m) => colorName(m.g));
    if (names.includes('noir') && names.some((n) => n === 'bleu marine' || n === 'bleu nuit')) {
      colorScore -= 0.04;
      note('info', 'Noir et bleu marine côte à côte : élégant si les matières diffèrent bien, sinon ça peut sembler dépareillé.', 0.3);
    }
    if (ctx.modifier === 'sobre') { colorScore -= 0.12 * fams.length + 0.1 * patterned.length; if (fams.length === 0) colorScore += 0.08; }
    if (ctx.modifier === 'original') { if (fams.length === 0) colorScore -= 0.14; else if (colorScore >= 0.7) colorScore += 0.1; if (patterned.length === 1) colorScore += 0.05; }
  }

  // ————————————————— 2. Contraste
  let contrastScore = 0.85;
  if (top && bottom) {
    const a = lch(first(top).hex), b = lch(first(bottom).hex);
    const dL = Math.abs(a.L - b.L);
    const sameFam = familyOf(colorName(top), first(top).hex) === familyOf(colorName(bottom), first(bottom).hex);
    const bothNeutral = isNeutral(colorName(top), first(top).hex) && isNeutral(colorName(bottom), first(bottom).hex);
    const innerLight = items.some((g) => g !== top && ['base', 'mid'].includes(slotOf(g)) && Math.abs(lch(first(g).hex).L - a.L) > 30);
    if (dL < 9 && bothNeutral && a.L < 40) {
      contrastScore = innerLight ? 0.88 : 0.76;
      note(innerLight ? 'plus' : 'info', innerLight
        ? `${cap(colorName(top))} et ${colorName(bottom)} se fondent en une base sombre, relevée par la pièce claire du dessous.`
        : `${cap(colorName(top))} et ${colorName(bottom)} : un duo sombre classique, qu’une pièce plus claire au col ou aux pieds rendrait plus vivant.`, 0.5);
    } else if (dL < 9 && !sameFam && deltaE(hexToLab(first(top).hex), hexToLab(first(bottom).hex)) < 22) {
      contrastScore = 0.55;
      note('minus', `${cap(describe(top))} et ${describe(bottom)} ont une valeur trop proche : les deux pièces se confondent sans former un vrai ton sur ton.`, 0.9);
    } else if (dL < 9 && sameFam) {
      contrastScore = 0.86;
      note('plus', `Ton sur ton ${colorName(top)} : un effet monochrome moderne qui allonge la silhouette.`, 0.8);
    } else if (dL > 72) {
      contrastScore = 0.86;
      note('plus', `Contraste graphique entre ${colorName(top)} et ${colorName(bottom)} : net et affirmé.`, 0.6);
    } else if (dL >= 18) {
      contrastScore = 1;
      note('plus', `${cap(colorName(top))} en haut, ${colorName(bottom)} en bas : un contraste lisible et élégant.`, 0.7);
    } else contrastScore = 0.82;
    // haut intérieur visible sous une veste
    const inner = innerTop(items);
    if (inner && top !== inner) {
      const dIn = Math.abs(lch(first(inner).hex).L - a.L);
      if (dIn > 25) note('plus', `${cap(describe(inner))} sous ${describe(top)} crée de la profondeur.`, 0.5);
    }
  }

  // ————————————————— 3. Matières
  let materialScore = 0.86;
  {
    const mats = clothes.map((g) => g.material);
    const denims = clothes.filter((g) => g.material === 'denim');
    if (denims.length >= 2) {
      const d = deltaE(hexToLab(first(denims[0]).hex), hexToLab(first(denims[1]).hex));
      if (d < 16) { materialScore = 0.4; note('minus', 'Total denim de la même teinte : choisis deux lavages bien différents, ou casse avec une autre matière.', 1); }
      else { materialScore = 0.78; note('info', 'Double denim avec deux lavages distincts : un classique workwear, à porter avec assurance.', 0.4); }
    }
    const summer = mats.includes('lin');
    const winter = mats.some((m) => ['laine', 'flanelle', 'velours', 'cachemire', 'molleton'].includes(m));
    if (summer && winter) { materialScore -= 0.25; note('minus', 'Le lin et les matières d’hiver ne vivent pas à la même saison.', 0.8); }
    const tech = clothes.some((g) => g.material === 'technique' && slotOf(g) !== 'outer');
    const tailored = clothes.some((g) => ['pantalon de costume', 'blazer'].includes(g.type));
    if (tech && tailored) { materialScore -= 0.2; note('minus', 'Matière technique et pièce tailleur : le mélange paraît accidentel.', 0.6); }
    const distinct = new Set(mats).size;
    if (distinct >= 3 && materialScore > 0.8) { materialScore = Math.min(1, materialScore + 0.1); note('plus', `Jeu de matières (${listFr([...new Set(mats)].slice(0, 3))}) : la tenue gagne en richesse.`, 0.5); }
  }

  // ————————————————— 4. Proportions / coupes
  let fitScore = 0.9;
  {
    const t = innerTop(items) ?? top;
    if (t && bottom) {
      const tf = t.fit, bf = bottom.fit;
      if (tf === 'ample' && bf === 'ample') {
        fitScore = ctx.profile.preferredStyles.includes('streetwear') ? 0.75 : 0.58;
        note('minus', 'Haut ample et bas ample : la silhouette perd sa structure. Équilibre avec une pièce plus nette.', 0.9);
      } else if (tf === 'ample' && (bf === 'slim' || bf === 'ajustee')) { fitScore = 0.9; note('plus', 'Haut ample sur bas ajusté : proportions équilibrées.', 0.4); }
      else if ((tf === 'slim' || tf === 'ajustee') && bf === 'ample') { fitScore = 0.86; note('info', 'Haut près du corps sur bas ample : une silhouette moderne, pense à rentrer légèrement le haut.', 0.4); }
      else if (tf === 'slim' && bf === 'slim') fitScore = 0.84;
      else fitScore = 0.95;
    }
    const mid = items.find((g) => slotOf(g) === 'mid');
    const base = items.find((g) => slotOf(g) === 'base');
    if (mid && base && mid.type === 'col roulé' && base.category !== 'tshirt') {
      fitScore = 0.15; note('minus', `Impossible de porter ${describe(base)} sous un col roulé.`, 2);
    } else if (mid && base && mid.type === 'hoodie' && base.category === 'chemise') {
      fitScore -= 0.25; note('minus', 'Chemise sous un hoodie : le col se froisse et le mélange de registres ne fonctionne pas.', 0.9);
    } else if (mid && base && base.category === 'polo') {
      fitScore -= 0.2; note('minus', 'Un polo sous un pull crée une épaisseur au col peu flatteuse.', 0.7);
    } else if (mid && base && base.category === 'chemise' && mid.type !== 'col roulé') {
      note('plus', `${cap(describe(base))} sous ${describe(mid)} : le col dépasse avec élégance.`, 0.5);
    }
    if (bottom?.category === 'short' && slots.has('outer') && top && top.warmth >= 4) { fitScore -= 0.3; note('minus', 'Short et manteau chaud : incohérent visuellement.', 0.9); }
  }

  // ————————————————— 5. Cohérence de style
  let styleScore = 0.85;
  {
    const core = items.filter((g) => slotOf(g) !== 'accessory');
    let sum = 0, n = 0;
    for (let i = 0; i < core.length; i++) for (let j = i + 1; j < core.length; j++) { sum += styleCompat(core[i].style, core[j].style); n++; }
    styleScore = n ? sum / n : 0.85;
    const f = clothes.map((g) => g.formality);
    const spread = f.length ? Math.max(...f) - Math.min(...f) : 0;
    if (spread > 2.4) { styleScore -= 0.2; const hi = clothes.reduce((a, b) => (a.formality > b.formality ? a : b)); const lo = clothes.reduce((a, b) => (a.formality < b.formality ? a : b)); note('minus', `${cap(describe(hi))} et ${describe(lo)} n'appartiennent pas au même registre.`, 1); }
    else if (spread >= 1 && spread <= 2 && styleScore > 0.75) note('plus', 'Mélange maîtrisé de pièces habillées et décontractées : l’esprit casual chic.', 0.5);
    if (styleScore > 0.92 && spread < 1) note('plus', 'Les pièces parlent le même langage : silhouette très cohérente.', 0.5);
  }

  // ————————————————— 6. Météo / saison
  let weatherScore = 1;
  {
    const w = warmthOf(items);
    const hasShort = bottom?.category === 'short';
    if (ctx.weather === 'chaud') {
      if (w > 5) { weatherScore = 0.25; note('minus', 'Trop de couches pour la chaleur annoncée.', 1.5); }
      else if (w > 3.6) { weatherScore = 0.65; note('minus', 'Un peu chaud pour la météo : préfère une seule couche légère.', 0.8); }
      else note('plus', 'Tenue légère, adaptée à la chaleur.', 0.4);
      const heavy = clothes.find((g) => ['flanelle', 'laine', 'velours', 'molleton', 'cachemire'].includes(g.material));
      if (heavy) { weatherScore -= 0.3; note('minus', `${cap(describe(heavy))} : matière trop chaude pour la météo.`, 0.9); }
      if (shoes && /boots/.test(shoes.type)) { weatherScore -= 0.3; note('minus', `${cap(describe(shoes))} : trop chaudes pour la saison.`, 0.8); }
    } else if (ctx.weather === 'froid') {
      if (hasShort) { weatherScore = 0.1; note('minus', 'Un short par temps froid : à éviter.', 2); }
      else if (w < 5) { weatherScore = 0.35; note('minus', 'Pas assez couvrant pour le froid : ajoute une maille ou un manteau.', 1.5); }
      else if (w < 6.8) { weatherScore = 0.75; note('info', 'Correct pour le froid, mais une couche supplémentaire serait bienvenue.', 0.6); }
      else note('plus', 'Superposition bien pensée pour affronter le froid.', 0.5);
    } else {
      const layers = items.filter((g) => ['base', 'mid', 'outer'].includes(slotOf(g))).length;
      if (w > 8 || layers >= 3) { weatherScore = 0.55; note('minus', 'Beaucoup de couches pour une température douce.', 0.9); }
      else if (w < 2.2) weatherScore = 0.8;
      if (hasShort && ctx.occasion.formality > 3) { weatherScore -= 0.2; }
    }
    for (const g of items) {
      if (ctx.weather !== 'froid' && COLD_ONLY_TYPES.has(g.type)) { weatherScore -= 0.25; note('minus', `${cap(describe(g))} n'est pas de saison avec cette météo.`, 0.7); }
      if (ctx.weather === 'froid' && WARM_ONLY_TYPES.has(g.type)) { weatherScore -= 0.35; note('minus', `${cap(describe(g))} : trop estival pour le froid.`, 1); }
    }
    weatherScore = clamp(weatherScore);
  }

  // ————————————————— 7. Occasion
  let occasionScore = 0.9;
  {
    const target = targetFormality(ctx);
    const visible = areas.filter((a) => a.slot !== 'accessory');
    const totalA = visible.reduce((s, a) => s + a.area, 0) || 1;
    const f = visible.reduce((s, a) => s + a.g.formality * a.area, 0) / totalA;
    const diff = f - target;
    const tol = ctx.occasion.tolerance;
    occasionScore = clamp(1 - Math.max(0, Math.abs(diff) - tol * 0.35) / (tol * 2.2));
    let aff = 0, an = 0;
    for (const a of visible) { const v = ctx.occasion.styles[a.g.style]; if (v !== undefined) { aff += v * a.area; an += a.area; } }
    if (an) occasionScore = clamp(occasionScore + 0.08 * (aff / totalA));
    const occ = ctx.occasion.label.toLowerCase();
    if (ctx.occasion.id !== 'aucune') {
      if (diff < -tol) note('minus', `Un peu trop décontracté pour ${occasionPhrase(ctx.occasion.id, occ)}.`, 1.2);
      else if (diff > tol) note('minus', `Un peu trop habillé pour ${occasionPhrase(ctx.occasion.id, occ)}.`, 1);
      else note('plus', `Le niveau d'élégance est juste pour ${occasionPhrase(ctx.occasion.id, occ)}.`, 0.7);
    }
  }

  // ————————————————— 8. Chaussures
  let shoeScore = shoes ? 0.9 : 0.5;
  if (shoes && clothes.length) {
    const cf = clothes.reduce((s, g) => s + g.formality, 0) / clothes.length;
    const d = shoes.formality - cf;
    if (d < -1.6) { shoeScore = 0.45; note('minus', `${cap(describe(shoes))} sont trop décontractées pour le reste de la tenue.`, 1); }
    else if (d > 1.7) { shoeScore = 0.55; note('minus', `${cap(describe(shoes))} sont plus habillées que la tenue : un peu en décalage.`, 0.8); }
    else {
      shoeScore = 0.95;
      if (shoes.type.startsWith('sneakers') && cf >= 3) note('plus', `${cap(describe(shoes))} détendent une tenue structurée : moderne et juste.`, 0.6);
      else note('plus', `${cap(describe(shoes))} s'accordent au registre de la tenue.`, 0.5);
    }
    if (bottom?.category === 'short' && /boots|richelieus|derbies/.test(shoes.type)) { shoeScore -= 0.3; note('minus', 'Chaussures montantes ou de ville avec un short : association délicate.', 0.8); }
    const belt = items.find((g) => g.type === 'ceinture');
    if (belt && shoes.material === 'cuir' && familyOf(colorName(belt)) !== familyOf(colorName(shoes)) && cf >= 3) {
      shoeScore -= 0.1; note('info', 'Pour une tenue habillée, accorde la couleur de la ceinture à celle des chaussures.', 0.5);
    } else if (belt && familyOf(colorName(belt)) === familyOf(colorName(shoes))) note('plus', 'Ceinture et chaussures assorties : un détail soigné.', 0.4);
    if (bottom && ['marron', 'cognac', 'camel', 'chocolat'].includes(colorName(shoes))) {
      if (['bleu marine', 'bleu indigo', 'bleu denim', 'gris', 'gris foncé', 'beige', 'écru'].includes(colorName(bottom))) note('plus', `Le ${colorName(shoes)} des chaussures réchauffe le ${colorName(bottom)} du bas.`, 0.4);
    }
  } else if (!shoes) note('info', 'Aucune paire de chaussures dans la tenue.', 0.5);

  // ————————————————— 9. Goûts personnels (préférences déclarées + apprentissage)
  let tasteScore = 0.75;
  {
    const p = ctx.profile;
    const totalA = main.reduce((s, a) => s + a.area, 0) || 1;
    const darkShare = main.reduce((s, a) => s + (isDark(first(a.g).hex) ? a.area : 0), 0) / totalA;
    tasteScore += (darkShare - 0.4) * 0.35 * p.darkPreference;
    for (const { g, area } of areas) {
      for (const c of g.colors.slice(0, 2)) {
        const fam = familyOf(c.name, c.hex);
        if (p.dislikedColors.includes(fam)) {
          const pen = area >= 0.1 ? 0.55 : 0.15;
          tasteScore -= pen * Math.max(c.ratio, 0.3);
          if (!notes.some((n) => n.text.includes('n’aimes pas'))) note('minus', `Contient du ${FAM_TXT[fam] ?? fam}, une couleur que tu n’aimes pas.`, 1.5);
        }
        if (p.likedColors.includes(fam)) tasteScore += 0.05 * area;
        const lf = p.learned.colorFamilies[fam];
        if (lf) tasteScore += clamp(lf, -1, 1) * 0.06 * area * 3;
      }
      const li = p.learned.items[g.id];
      if (li) tasteScore += clamp(li, -1, 1) * 0.05;
      const ls = p.learned.styles[g.style];
      if (ls) tasteScore += clamp(ls, -1, 1) * 0.02;
      if (p.preferredStyles.includes(g.style)) tasteScore += 0.02;
    }
    let pairSum = 0;
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const v = p.learned.pairs[comboKey([items[i].id, items[j].id])];
      if (v) pairSum += v;
    }
    if (pairSum > 0.4) note('plus', 'Des associations que tu as déjà appréciées.', 0.6);
    if (pairSum < -0.4) note('minus', 'Des associations que tu avais moins aimées.', 0.8);
    tasteScore += clamp(pairSum, -1.5, 1.5) * 0.1;
    if (darkShare > 0.6 && p.darkPreference > 0.5) note('plus', 'Dominante de tons foncés, comme tu les aimes.', 0.5);
    tasteScore = clamp(tasteScore);
  }

  const factors: Factor[] = [
    { key: 'couleurs', label: 'Harmonie des couleurs', score: clamp(colorScore), weight: 0.2 },
    { key: 'contraste', label: 'Contrastes', score: clamp(contrastScore), weight: 0.08 },
    { key: 'matieres', label: 'Matières', score: clamp(materialScore), weight: 0.08 },
    { key: 'proportions', label: 'Coupes et proportions', score: clamp(fitScore), weight: 0.08 },
    { key: 'style', label: 'Cohérence de style', score: clamp(styleScore), weight: 0.15 },
    { key: 'meteo', label: 'Saison et météo', score: clamp(weatherScore), weight: 0.13 },
    { key: 'occasion', label: 'Adapté à l’occasion', score: clamp(occasionScore), weight: 0.12 },
    { key: 'chaussures', label: 'Chaussures', score: clamp(shoeScore), weight: 0.08 },
    { key: 'gouts', label: 'Tes goûts', score: clamp(tasteScore), weight: 0.08 },
  ];
  let total = factors.reduce((s, f) => s + f.score * f.weight, 0) / factors.reduce((s, f) => s + f.weight, 0);
  // Les défauts graves plafonnent la note (une tenue n'est pas « bonne en moyenne » si un point est rédhibitoire).
  const worst = Math.min(...factors.map((f) => f.score));
  if (worst < 0.4) total = Math.min(total, 0.55 + worst * 0.3);
  if (missing.includes('bottom') || missing.includes('base')) total *= 0.7;
  total = Math.round(clamp(total) * 100);

  // ————————————————— Classement interne : nouveauté, tendance, similarité
  let rank = total;
  const key = comboKey(items.map((g) => g.id));
  if (ctx.recentCombos?.has(key)) rank -= 14;
  if (ctx.recentItems) for (const g of items) rank -= Math.min(3, (ctx.recentItems.get(g.id) ?? 0)) * (ctx.modifier === 'original' ? 2.2 : 1.1);
  if (ctx.modifier === 'original') rank += items.filter((g) => g.wornCount === 0).length * 1.5;
  if (ctx.trendBoost) {
    const t = ctx.trendBoost(items);
    rank += t.bonus;
    if (t.label) note('info', t.label, 0.3);
  }
  if (ctx.reference?.length) {
    const ref = ctx.reference;
    const refIds = new Set(ref.map((g) => g.id));
    const shared = items.filter((g) => refIds.has(g.id)).length;
    rank -= shared * 8;
    for (const g of items) {
      const r = ref.find((x) => slotOf(x) === slotOf(g));
      if (r && !refIds.has(g.id)) rank += Math.max(0, 6 - deltaE(hexToLab(first(g).hex), hexToLab(first(r).hex)) / 6) + (r.category === g.category ? 2 : 0);
    }
  }
  return { total, rank, factors, notes, missing };
}

export const FAM_TXT: Partial<Record<ColorFamily, string>> = {
  jaune: 'jaune', rouge: 'rouge', rose: 'rose', orange: 'orange', vert: 'vert', bleu: 'bleu', violet: 'violet', bordeaux: 'bordeaux',
  kaki: 'kaki', marine: 'bleu marine', noir: 'noir', blanc: 'blanc', gris: 'gris', beige: 'beige', marron: 'marron', denim: 'denim',
};

function occasionPhrase(id: string, label: string) {
  const map: Record<string, string> = {
    travail: 'le travail', 'rendez-vous': 'un rendez-vous', sortie: 'une sortie', restaurant: 'un restaurant', soiree: 'une soirée',
    'week-end': 'le week-end', vacances: 'les vacances', decontracte: 'un moment décontracté', elegant: 'une tenue élégante',
  };
  return map[id] ?? label;
}

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export function listFr(a: string[]) {
  if (a.length <= 1) return a.join('');
  return a.slice(0, -1).join(', ') + ' et ' + a[a.length - 1];
}

export function occasionOf(id?: string) { return OCCASION_BY_ID[id ?? 'aucune'] ?? OCCASION_BY_ID.aucune; }
