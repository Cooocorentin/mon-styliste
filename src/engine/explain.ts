import { STYLE_LABEL } from '../lib/catalog';
import type { Garment, StyleId } from '../lib/types';
import { colorName, slotOf, visibleTop, type ScoreContext, type ScoreResult } from './score';

/** Produit un titre éditorial et une courte justification stylistique. */
export function explain(items: Garment[], score: ScoreResult, ctx: ScoreContext) {
  const core = items.filter((g) => slotOf(g) !== 'accessory');
  const counts = new Map<StyleId, number>();
  for (const g of core) counts.set(g.style, (counts.get(g.style) ?? 0) + (slotOf(g) === 'shoes' ? 0.5 : 1));
  const style = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'casual';
  const top = visibleTop(items);
  const bottom = items.find((g) => slotOf(g) === 'bottom');
  const palette = [...new Set([top, bottom].filter(Boolean).map((g) => colorName(g!)))];
  const title = `${STYLE_LABEL[style]} · ${palette.join(' & ')}`;

  const plus = score.notes.filter((n) => n.tone === 'plus').sort((a, b) => b.weight - a.weight);
  const minus = score.notes.filter((n) => n.tone === 'minus').sort((a, b) => b.weight - a.weight);
  const parts = plus.slice(0, 2).map((n) => n.text);
  if (minus[0] && minus[0].weight >= 0.8) parts.push(`À noter : ${lower(minus[0].text)}`);
  if (!parts.length) parts.push('Une tenue simple et fonctionnelle avec les pièces disponibles.');
  const occ = ctx.occasion.id !== 'aucune' ? '' : '';

  const highlights = score.factors.filter((f) => f.score >= 0.9).sort((a, b) => b.score * b.weight - a.score * a.weight).slice(0, 3).map((f) => f.label);
  return { title, explanation: parts.join(' ') + occ, highlights };
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function verdict(total: number) {
  if (total >= 84) return { label: 'Très belle association', tone: 'excellent' as const };
  if (total >= 74) return { label: 'Bonne association', tone: 'bon' as const };
  if (total >= 62) return { label: 'Ça fonctionne, avec quelques réserves', tone: 'moyen' as const };
  return { label: 'Association peu harmonieuse', tone: 'faible' as const };
}

/** Note sur 10 affichée à l'utilisateur. */
export const outOf10 = (total: number) => (Math.round(total) / 10).toFixed(1).replace('.', ',');
