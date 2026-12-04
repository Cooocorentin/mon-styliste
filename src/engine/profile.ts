// Profil stylistique : préférences initiales + apprentissage à partir des notes.
import { familyOf, FAMILY_LABEL, type ColorFamily } from '../lib/colors';
import { STYLE_LABEL } from '../lib/catalog';
import type { Garment, Rating, StyleId, StyleProfile } from '../lib/types';
import { comboKey, slotOf } from './score';

export const DEFAULT_PROFILE: StyleProfile = {
  name: '',
  onboarded: false,
  darkPreference: 0.7, // goût pour les couleurs plutôt foncées
  dislikedColors: ['jaune'], // le jaune n'est pas apprécié
  likedColors: [],
  preferredStyles: ['casual-chic', 'minimaliste'],
  learned: { items: {}, pairs: {}, colorFamilies: {}, styles: {}, feedbackCount: 0 },
  trendInfluence: 0.25,
};

export const RATINGS: { id: Rating; label: string; value: number; icon: string }[] = [
  { id: 'adore', label: 'J’adore', value: 1, icon: '♥' },
  { id: 'aime', label: 'J’aime bien', value: 0.5, icon: '♡' },
  { id: 'correct', label: 'Correct', value: 0.05, icon: '○' },
  { id: 'naime', label: 'Je n’aime pas', value: -0.8, icon: '✕' },
];

const clamp = (v: number) => Math.max(-1.5, Math.min(1.5, v));

/** Met à jour le profil. `previous` permet d'annuler l'effet d'une ancienne note de la même tenue. */
export function applyFeedback(profile: StyleProfile, items: Garment[], rating: Rating, previous?: Rating): StyleProfile {
  const val = (r?: Rating) => RATINGS.find((x) => x.id === r)?.value ?? 0;
  const d = val(rating) - val(previous);
  const p: StyleProfile = structuredClone(profile);
  const L = p.learned;
  for (const g of items) {
    L.items[g.id] = clamp((L.items[g.id] ?? 0) + 0.18 * d);
    if (slotOf(g) !== 'accessory') {
      const fam = familyOf(g.colors[0]?.name ?? '', g.colors[0]?.hex);
      L.colorFamilies[fam] = clamp((L.colorFamilies[fam] ?? 0) + 0.07 * d);
      L.styles[g.style] = clamp((L.styles[g.style] ?? 0) + 0.06 * d);
    }
  }
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const k = comboKey([items[i].id, items[j].id]);
    L.pairs[k] = clamp((L.pairs[k] ?? 0) + 0.3 * d);
  }
  if (!previous) L.feedbackCount++;
  return p;
}

/** Ce que l'application a compris des goûts de l'utilisateur (affiché dans le profil). */
export function insights(profile: StyleProfile, wardrobe: Garment[]) {
  const L = profile.learned;
  const fams = Object.entries(L.colorFamilies).sort((a, b) => b[1] - a[1]);
  const likedFam = fams.filter(([, v]) => v > 0.08).slice(0, 3).map(([f]) => FAMILY_LABEL[f as ColorFamily] ?? f);
  const dislikedFam = fams.filter(([, v]) => v < -0.08).slice(-2).map(([f]) => FAMILY_LABEL[f as ColorFamily] ?? f);
  const styles = Object.entries(L.styles).sort((a, b) => b[1] - a[1]).filter(([, v]) => v > 0.05).slice(0, 2).map(([s]) => STYLE_LABEL[s as StyleId]);
  const byId = new Map(wardrobe.map((g) => [g.id, g]));
  const favItems = Object.entries(L.items).filter(([id, v]) => v > 0.15 && byId.has(id)).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id]) => byId.get(id)!);
  const out: string[] = [];
  if (L.feedbackCount === 0) out.push('Note quelques tenues : j’apprendrai tes goûts au fil des jours.');
  if (likedFam.length) out.push(`Tu réagis bien aux tons ${likedFam.join(', ').toLowerCase()}.`);
  if (dislikedFam.length) out.push(`Tu es moins convaincu par ${dislikedFam.join(', ').toLowerCase()}.`);
  if (styles.length) out.push(`Ton registre préféré : ${styles.join(' et ').toLowerCase()}.`);
  return { lines: out, favItems, count: L.feedbackCount };
}
