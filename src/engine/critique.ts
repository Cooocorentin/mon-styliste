// Mode composition libre : avis argumenté, suggestions concrètes et réponses aux questions.
import { CATEGORY_BY_ID } from '../lib/catalog';
import type { Garment, Slot } from '../lib/types';
import { cap, describe, scoreOutfit, slotOf, type ScoreContext, type ScoreResult } from './score';
import { verdict } from './explain';

export type Question = 'fonctionne' | 'ameliorer' | 'chaussures' | 'veste' | 'elegant' | 'decontracte';

export const QUESTIONS: { id: Question; label: string }[] = [
  { id: 'fonctionne', label: 'Est-ce que ça fonctionne ?' },
  { id: 'ameliorer', label: 'Que pourrais-je améliorer ?' },
  { id: 'chaussures', label: 'Quelles chaussures choisir ?' },
  { id: 'veste', label: 'Quelle veste ajouter ?' },
  { id: 'elegant', label: 'Plus élégant ?' },
  { id: 'decontracte', label: 'Plus décontracté ?' },
];

export interface Suggestion {
  kind: 'remplacer' | 'ajouter' | 'retirer';
  from?: Garment;
  to?: Garment;
  delta: number;
  text: string;
  result: Garment[];
}

export interface Critique {
  score: ScoreResult;
  verdict: ReturnType<typeof verdict>;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  suggestions: Suggestion[];
}

const avail = (w: Garment[], s: Slot, items: Garment[]) =>
  w.filter((g) => g.status === 'disponible' && slotOf(g) === s && !items.some((i) => i.id === g.id));

function variants(items: Garment[], wardrobe: Garment[], slots: Slot[], allowAdd = true, allowRemove = true) {
  const out: { kind: Suggestion['kind']; from?: Garment; to?: Garment; result: Garment[] }[] = [];
  for (const s of slots) {
    const idx = items.findIndex((g) => slotOf(g) === s);
    for (const alt of avail(wardrobe, s, items)) {
      if (idx >= 0) { const r = [...items]; r[idx] = alt; out.push({ kind: 'remplacer', from: items[idx], to: alt, result: r }); }
      else if (allowAdd && s !== 'accessory') out.push({ kind: 'ajouter', to: alt, result: [...items, alt] });
    }
    if (allowRemove && idx >= 0 && (s === 'outer' || s === 'mid')) out.push({ kind: 'retirer', from: items[idx], result: items.filter((_, i) => i !== idx) });
  }
  return out;
}

function phrase(v: { kind: Suggestion['kind']; from?: Garment; to?: Garment }, goal?: string) {
  const end = goal ? ` pour ${goal}` : '';
  if (v.kind === 'remplacer') return `Tu pourrais remplacer ${describe(v.from!)} par ${describe(v.to!)}${end}.`;
  if (v.kind === 'ajouter') return `Ajoute ${describe(v.to!)}${end}.`;
  return `Retire ${describe(v.from!)}${end}.`;
}

function best(items: Garment[], wardrobe: Garment[], ctx: ScoreContext, slots: Slot[], n = 3, goal?: string, metric?: (s: ScoreResult, r: Garment[]) => number) {
  const base = scoreOutfit(items, ctx);
  const m = metric ?? ((s: ScoreResult) => s.total);
  const baseM = m(base, items);
  return variants(items, wardrobe, slots)
    .map((v) => { const s = scoreOutfit(v.result, ctx); return { ...v, s, delta: m(s, v.result) - baseM }; })
    .filter((v) => v.delta >= 3)
    .sort((a, b) => b.delta - a.delta)
    .filter((v, i, arr) => arr.findIndex((x) => (x.to?.id ?? x.from?.id) === (v.to?.id ?? v.from?.id)) === i)
    .slice(0, n)
    .map<Suggestion>((v) => ({ kind: v.kind, from: v.from, to: v.to, delta: Math.round(v.s.total - base.total), text: phrase(v, goal), result: v.result }));
}

export function critique(items: Garment[], wardrobe: Garment[], ctx: ScoreContext): Critique {
  const score = scoreOutfit(items, ctx);
  const v = verdict(score.total);
  const strengths = score.notes.filter((n) => n.tone === 'plus').sort((a, b) => b.weight - a.weight).map((n) => n.text);
  const weaknesses = score.notes.filter((n) => n.tone === 'minus').sort((a, b) => b.weight - a.weight).map((n) => n.text);
  const infos = score.notes.filter((n) => n.tone === 'info').map((n) => n.text);
  let summary = `${v.label}.`;
  if (strengths[0]) summary += ' ' + strengths[0];
  if (weaknesses[0]) summary += (score.total >= 74 ? ' Petit bémol : ' : ' En revanche : ') + weaknesses[0].charAt(0).toLowerCase() + weaknesses[0].slice(1);
  else if (infos[0] && score.total < 84) summary += ' ' + infos[0];
  const suggestions = best(items, wardrobe, ctx, ['base', 'mid', 'outer', 'bottom', 'shoes'], 3);
  if (score.missing.length) {
    const labels: Record<string, string> = { base: 'un haut', bottom: 'un bas', shoes: 'des chaussures' };
    summary = `Il manque ${score.missing.map((m) => labels[m]).join(', ')} pour juger la silhouette complète. ` + summary;
  }
  return { score, verdict: v, summary, strengths: [...strengths, ...infos.slice(0, 1)], weaknesses, suggestions };
}

export interface Answer { text: string; suggestions: Suggestion[] }

export function answer(q: Question, items: Garment[], wardrobe: Garment[], ctx: ScoreContext): Answer {
  const c = critique(items, wardrobe, ctx);
  const formalityOf = (r: Garment[]) => {
    const core = r.filter((g) => slotOf(g) !== 'accessory');
    return core.reduce((s, g) => s + g.formality, 0) / Math.max(1, core.length);
  };
  switch (q) {
    case 'fonctionne': {
      const text = c.score.total >= 74
        ? `Oui. ${c.summary.replace(/^[^.]*\.\s*/, '')}`
        : c.score.total >= 62
          ? `Globalement oui, mais ce n’est pas encore ta meilleure version. ${c.weaknesses[0] ?? ''}`
          : `Honnêtement, pas vraiment. ${c.weaknesses.slice(0, 2).join(' ')}`;
      return { text: text.trim(), suggestions: c.score.total < 84 ? c.suggestions.slice(0, 2) : [] };
    }
    case 'ameliorer': {
      if (!c.suggestions.length) return { text: c.score.total >= 80 ? 'Franchement, je ne toucherais à rien : avec ton dressing actuel, c’est déjà l’une des meilleures combinaisons possibles.' : 'Je ne trouve pas de remplacement plus juste dans ton dressing pour le moment. Une pièce neutre supplémentaire (chemise blanche, pull marine) t’ouvrirait davantage de possibilités.', suggestions: [] };
      return { text: 'Voici ce qui ferait progresser la tenue :', suggestions: c.suggestions };
    }
    case 'chaussures': {
      const shoes = wardrobe.filter((g) => g.status === 'disponible' && slotOf(g) === 'shoes');
      if (!shoes.length) return { text: 'Ton dressing ne contient pas encore de chaussures. Photographie tes paires pour que je puisse te conseiller.', suggestions: [] };
      const others = items.filter((g) => slotOf(g) !== 'shoes');
      const ranked = shoes.map((s) => ({ s, sc: scoreOutfit([...others, s], ctx) })).sort((a, b) => b.sc.total - a.sc.total);
      const cur = items.find((g) => slotOf(g) === 'shoes');
      const top = ranked[0];
      if (cur && top.s.id === cur.id) return { text: `${cap(describe(cur))} sont déjà le meilleur choix parmi tes chaussures.`, suggestions: [] };
      const base = scoreOutfit(items, ctx).total;
      return {
        text: `Mon choix : ${describe(top.s)}.`,
        suggestions: ranked.slice(0, 3).filter((r) => r.s.id !== cur?.id).map((r) => ({
          kind: cur ? 'remplacer' : 'ajouter', from: cur, to: r.s, delta: r.sc.total - base,
          text: cur ? `Remplacer ${describe(cur)} par ${describe(r.s)}.` : `Porter ${describe(r.s)}.`, result: [...others, r.s],
        })),
      };
    }
    case 'veste': {
      const outer = items.find((g) => slotOf(g) === 'outer');
      const s = best(items, wardrobe, ctx, ['outer'], 3, undefined);
      if (!wardrobe.some((g) => slotOf(g) === 'outer')) return { text: 'Aucune veste ni manteau dans ton dressing pour l’instant.', suggestions: [] };
      if (!s.length) return { text: outer ? `${cap(describe(outer))} reste la meilleure option.` : ctx.weather === 'chaud' ? 'Avec cette chaleur, je te conseille de ne pas en ajouter.' : 'Aucune de tes vestes n’améliore vraiment cette tenue : elle se suffit à elle-même.', suggestions: [] };
      return { text: outer ? 'Une autre pièce par-dessus pourrait mieux fonctionner :' : 'Pour compléter la silhouette :', suggestions: s };
    }
    case 'elegant':
    case 'decontracte': {
      const dir = q === 'elegant' ? 1 : -1;
      const baseF = formalityOf(items);
      const base = scoreOutfit(items, ctx).total;
      const s = variants(items, wardrobe, ['base', 'mid', 'outer', 'bottom', 'shoes', 'accessory'])
        .map((v) => { const sc = scoreOutfit(v.result, { ...ctx, modifier: q }); return { ...v, sc, df: (formalityOf(v.result) - baseF) * dir, d: sc.total - base }; })
        .filter((v) => v.df > 0.15 && v.d > -6)
        .sort((a, b) => b.df * 10 + b.d - (a.df * 10 + a.d))
        .filter((v, i, arr) => arr.findIndex((x) => (x.to?.id ?? x.from?.id) === (v.to?.id ?? v.from?.id)) === i)
        .slice(0, 3)
        .map<Suggestion>((v) => ({ kind: v.kind, from: v.from, to: v.to, delta: Math.round(v.d), text: phrase(v, q === 'elegant' ? 'un résultat plus habillé' : 'un résultat plus détendu'), result: v.result }));
      if (!s.length) return { text: q === 'elegant' ? 'C’est déjà le maximum d’élégance possible avec ces pièces sans casser l’harmonie.' : 'Difficile de faire plus détendu sans perdre la cohérence de la tenue.', suggestions: [] };
      return { text: q === 'elegant' ? 'Pour monter d’un cran en élégance :' : 'Pour détendre la tenue :', suggestions: s };
    }
  }
}

export function slotLabel(s: Slot) {
  return { base: 'Haut', mid: 'Maille', outer: 'Veste / manteau', bottom: 'Bas', shoes: 'Chaussures', accessory: 'Accessoires' }[s];
}
export { CATEGORY_BY_ID };
