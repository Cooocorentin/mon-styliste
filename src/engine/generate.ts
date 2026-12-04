// Générateur : échantillonnage guidé + optimisation locale + sélection de propositions variées.
import { COLD_ONLY_TYPES, WARM_ONLY_TYPES } from '../lib/catalog';
import { familyOf } from '../lib/colors';
import type { Garment, Outfit, OutfitRequest, Season, Slot, StyleProfile } from '../lib/types';
import { comboKey, occasionOf, scoreOutfit, slotOf, targetFormality, type ScoreContext, type ScoreResult } from './score';
import { explain } from './explain';

export interface Proposal {
  items: Garment[];
  score: ScoreResult;
  title: string;
  explanation: string;
  highlights: string[];
}

export interface GenerateResult {
  proposals: Proposal[];
  issue?: 'vide' | 'incomplet';
  missingSlots?: Slot[];
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1_000_000) / 1_000_000; };
}

function pick<T>(arr: T[], weights: number[], r: () => number): T | undefined {
  if (!arr.length) return undefined;
  const total = weights.reduce((s, w) => s + Math.max(0.0001, w), 0);
  let x = r() * total;
  for (let i = 0; i < arr.length; i++) { x -= Math.max(0.0001, weights[i]); if (x <= 0) return arr[i]; }
  return arr[arr.length - 1];
}

export interface History { outfits: Outfit[] }

export function buildContext(req: OutfitRequest, profile: StyleProfile, season: Season, history: History, extra?: Partial<ScoreContext>): ScoreContext {
  const now = Date.now();
  const recentCombos = new Set<string>();
  const recentItems = new Map<string, number>();
  for (const o of history.outfits) {
    const lastDate = Math.max(o.createdAt, ...(o.wornDates ?? []));
    if (now - lastDate < 14 * 864e5) {
      recentCombos.add(comboKey(o.items));
      if (now - lastDate < 4 * 864e5) for (const id of o.items) recentItems.set(id, (recentItems.get(id) ?? 0) + (o.wornDates?.length ? 1.5 : 0.5));
    }
  }
  return {
    occasion: occasionOf(req.occasion), weather: req.weather, season, profile, modifier: req.modifier,
    recentCombos, recentItems, ...extra,
  };
}

/** Pré-filtrage des pièces selon la météo (règles fermes, pour ne pas perdre de temps sur l'absurde). */
function pools(wardrobe: Garment[], req: OutfitRequest) {
  const excl = new Set(req.excludeIds ?? []);
  const ok = wardrobe.filter((g) => g.status === 'disponible' && !excl.has(g.id) && !g.duplicateOf);
  const by = (s: Slot) => ok.filter((g) => slotOf(g) === s).filter((g) => {
    if (req.weather === 'chaud') {
      if (COLD_ONLY_TYPES.has(g.type)) return false;
      if (s === 'mid' && g.warmth > 2.5) return false;
      if (s === 'outer' && (g.category === 'manteau' || g.warmth > 2.6)) return false;
    }
    if (req.weather === 'froid') {
      if (g.category === 'short' || WARM_ONLY_TYPES.has(g.type)) return false;
    }
    if (req.weather === 'doux') {
      if (s === 'outer' && g.warmth >= 4.5) return false;
      if (COLD_ONLY_TYPES.has(g.type)) return false;
    }
    return true;
  });
  return { base: by('base'), mid: by('mid'), outer: by('outer'), bottom: by('bottom'), shoes: by('shoes'), accessory: by('accessory') };
}

type Pools = ReturnType<typeof pools>;

export function generateOutfits(wardrobe: Garment[], req: OutfitRequest, ctx: ScoreContext, count = 3): GenerateResult {
  const p = pools(wardrobe, req);
  const tops = p.base.length + p.mid.length;
  if (wardrobe.length === 0) return { proposals: [], issue: 'vide' };
  const missingSlots: Slot[] = [];
  if (!tops) missingSlots.push('base');
  if (!p.bottom.length) missingSlots.push('bottom');
  if (missingSlots.length) return { proposals: [], issue: 'incomplet', missingSlots };

  const r = rng(req.seed ?? Date.now());
  const target = targetFormality(ctx);
  const must = new Set(req.mustInclude ?? []);
  const mustItems = wardrobe.filter((g) => must.has(g.id));

  // Poids d'échantillonnage : proximité de formalité + goûts appris + peu porté récemment
  const w = (g: Garment) => {
    let v = Math.exp(-((g.formality - target) ** 2) / 2.2);
    v *= 1 + Math.max(-0.6, Math.min(1, ctx.profile.learned.items[g.id] ?? 0));
    v *= 1 / (1 + (ctx.recentItems?.get(g.id) ?? 0) * 0.6);
    if (ctx.profile.dislikedColors.some((f) => g.colors[0] && familyOf(g.colors[0].name, g.colors[0].hex) === f)) v *= 0.15;
    return v;
  };

  const layerChance = {
    chaud: { mid: 0.05, outer: 0.12 },
    doux: { mid: 0.45, outer: 0.5 },
    froid: { mid: 0.8, outer: 0.95 },
  }[req.weather];

  const sample = (): Garment[] => {
    const out: Garment[] = [];
    const take = (slot: keyof Pools, chance = 1) => {
      const forced = mustItems.find((g) => slotOf(g) === slot);
      if (forced) { out.push(forced); return; }
      const pool = p[slot];
      if (!pool.length || r() > chance) return;
      const g = pick(pool, pool.map(w), r);
      if (g) out.push(g);
    };
    const wantMid = r() < layerChance.mid || (req.weather === 'froid' && !p.outer.length);
    if (wantMid && p.mid.length) {
      take('mid');
      if (p.base.length && r() < 0.75) take('base');
    } else if (p.base.length) take('base'); else take('mid');
    take('outer', layerChance.outer);
    take('bottom');
    take('shoes');
    return out;
  };

  const seen = new Map<string, { items: Garment[]; score: ScoreResult }>();
  const evaluate = (items: Garment[]) => {
    const key = comboKey(items.map((g) => g.id));
    let e = seen.get(key);
    if (!e) { e = { items, score: scoreOutfit(items, ctx) }; seen.set(key, e); }
    return e;
  };

  const N = Math.min(450, 60 + wardrobe.length * 6);
  for (let i = 0; i < N; i++) evaluate(sample());

  // Optimisation locale : on teste chaque remplacement possible, emplacement par emplacement
  const improve = (items: Garment[]) => {
    let cur = evaluate(items);
    for (let pass = 0; pass < 2; pass++) {
      let changed = false;
      for (const slot of ['base', 'mid', 'outer', 'bottom', 'shoes'] as const) {
        const idx = cur.items.findIndex((g) => slotOf(g) === slot);
        if (idx >= 0 && must.has(cur.items[idx].id)) continue;
        const options: Garment[][] = [];
        for (const alt of p[slot]) {
          if (idx >= 0) { if (alt.id === cur.items[idx].id) continue; const n = [...cur.items]; n[idx] = alt; options.push(n); }
          else if (slot !== 'base' || !cur.items.some((g) => slotOf(g) === 'mid')) options.push([...cur.items, alt]);
          else options.push([...cur.items, alt]);
        }
        if (idx >= 0 && (slot === 'outer' || slot === 'mid' || (slot === 'base' && cur.items.some((g) => slotOf(g) === 'mid')))) {
          options.push(cur.items.filter((_, i) => i !== idx)); // retirer une couche
        }
        for (const o of options) {
          const e = evaluate(o);
          if (e.score.rank > cur.score.rank + 0.5) { cur = e; changed = true; }
        }
      }
      if (!changed) break;
    }
    return cur;
  };

  const initial = [...seen.values()].sort((a, b) => b.score.rank - a.score.rank).slice(0, 14);
  const refined = new Map<string, { items: Garment[]; score: ScoreResult }>();
  for (const c of initial) { const e = improve(c.items); refined.set(comboKey(e.items.map((g) => g.id)), e); }
  for (const c of initial) refined.set(comboKey(c.items.map((g) => g.id)), c);

  let candidates = [...refined.values()].filter((c) => !c.score.missing.includes('bottom') && !c.score.missing.includes('base'));
  if (mustItems.length) candidates = candidates.filter((c) => mustItems.every((m) => c.items.some((g) => g.id === m.id)));
  candidates.sort((a, b) => b.score.rank - a.score.rank);

  // Sélection diversifiée (pertinence marginale maximale)
  const chosen: typeof candidates = [];
  const lambda = req.modifier === 'original' ? 9 : 6; // pénalité par pièce déjà utilisée dans une autre proposition
  while (chosen.length < count && candidates.length) {
    let best = candidates[0], bestV = -Infinity;
    for (const c of candidates) {
      const overlap = chosen.length ? chosen.reduce((sum, x) => sum + shared(x.items, c.items), 0) : 0;
      const v = c.score.rank - lambda * overlap;
      if (v > bestV) { bestV = v; best = c; }
    }
    chosen.push(best);
    candidates = candidates.filter((c) => c !== best && jaccard(c.items, best.items) < 0.8);
  }

  const proposals = chosen.map((c) => {
    const items = addAccessories(c.items, p.accessory, ctx);
    const score = scoreOutfit(items, ctx);
    const ex = explain(items, score, ctx);
    return { items: sortItems(items), score, ...ex };
  });
  return { proposals };
}

/** Pièces communes, en comptant double le haut visible et le bas (ce qui se voit le plus). */
function shared(a: Garment[], b: Garment[]) {
  const B = new Set(b.map((g) => g.id));
  return a.reduce((s, g) => s + (B.has(g.id) ? (['outer', 'mid', 'bottom'].includes(slotOf(g)) ? 1.6 : slotOf(g) === 'base' ? 1.3 : slotOf(g) === 'accessory' ? 0.2 : 0.8) : 0), 0);
}

function jaccard(a: Garment[], b: Garment[]) {
  const A = new Set(a.map((g) => g.id)), B = new Set(b.map((g) => g.id));
  let inter = 0; A.forEach((x) => { if (B.has(x)) inter++; });
  return inter / (A.size + B.size - inter || 1);
}

/** Ajoute 0 à 2 accessoires seulement s'ils améliorent la tenue. */
function addAccessories(items: Garment[], accessories: Garment[], ctx: ScoreContext) {
  let cur = items;
  let curScore = scoreOutfit(cur, ctx).total;
  const bottom = items.find((g) => slotOf(g) === 'bottom');
  const tf = targetFormality(ctx);
  const candidates = accessories.filter((a) => {
    if (a.type === 'ceinture') return bottom && bottom.category !== 'short' && tf >= 2.3 && !/jogging/.test(bottom.type);
    if (a.type === 'casquette') return tf < 2.6;
    if (a.type === 'cravate' || a.type === 'pochette') return tf >= 4.2;
    if (a.type === 'bonnet' || a.type === 'écharpe') return ctx.weather === 'froid';
    if (a.type === 'lunettes de soleil') return ctx.weather === 'chaud';
    return true;
  });
  const usedTypes = new Set<string>();
  for (let k = 0; k < 2; k++) {
    let best: Garment | null = null, bestS = curScore - 1;
    for (const a of candidates) {
      if (usedTypes.has(a.type)) continue;
      const s = scoreOutfit([...cur, a], ctx).total + (a.type === 'ceinture' || a.type === 'montre' ? 1.5 : 0) + (a.type === 'écharpe' && ctx.weather === 'froid' ? 1.5 : 0);
      if (s > bestS) { bestS = s; best = a; }
    }
    if (!best) break;
    cur = [...cur, best];
    usedTypes.add(best.type);
    curScore = scoreOutfit(cur, ctx).total;
  }
  return cur;
}

const ORDER: Slot[] = ['outer', 'mid', 'base', 'bottom', 'shoes', 'accessory'];
export function sortItems(items: Garment[]) {
  return [...items].sort((a, b) => ORDER.indexOf(slotOf(a)) - ORDER.indexOf(slotOf(b)));
}
