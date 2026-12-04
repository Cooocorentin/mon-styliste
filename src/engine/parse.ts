// Compréhension (locale, par mots-clés) d'une demande écrite librement.
import { CATEGORIES } from '../lib/catalog';
import { NAMED_COLORS } from '../lib/colors';
import type { CategoryId, Garment, Modifier, Weather } from '../lib/types';

export interface ParsedRequest {
  occasion?: string;
  weather?: Weather;
  modifier?: Modifier;
  mustInclude: string[];
  excludeCategories: CategoryId[];
  understood: string[]; // ce que l'app a compris (affiché à l'utilisateur)
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ');

const OCC_RULES: [RegExp, string, string][] = [
  [/\b(bureau|travail|boulot|reunion|entretien|client|taf)\b/, 'travail', 'travail'],
  [/\b(date|rencard|rendez|rdv|premier verre)\b/, 'rendez-vous', 'rendez-vous'],
  [/\b(resto|restaurant|diner|dejeuner)\b/, 'restaurant', 'restaurant'],
  [/\b(soiree|mariage|cocktail|gala|anniversaire|vernissage|fete)\b/, 'soiree', 'soirée'],
  [/\b(week|samedi|dimanche|brunch|balade|marche|courses)\b/, 'week-end', 'week-end'],
  [/\b(vacances|plage|voyage|mer)\b/, 'vacances', 'vacances'],
  [/\b(sortie|sortir|bar|concert|cinema|amis|potes)\b/, 'sortie', 'sortie'],
];

export function parseRequest(text: string, wardrobe: Garment[]): ParsedRequest {
  const t = norm(text);
  const out: ParsedRequest = { mustInclude: [], excludeCategories: [], understood: [] };
  for (const [re, id, label] of OCC_RULES) if (re.test(t)) { out.occasion = id; out.understood.push(label); break; }
  if (/\b(chaud|chaleur|canicule|soleil|ete)\b/.test(t)) { out.weather = 'chaud'; out.understood.push('il fait chaud'); }
  else if (/\b(froid|hiver|neige|gel|gele|glacial|pluie)\b/.test(t)) { out.weather = 'froid'; out.understood.push('il fait froid'); }
  else if (/\b(doux|agreable|tiede|printemps|mi-saison)\b/.test(t)) { out.weather = 'doux'; out.understood.push('température agréable'); }
  if (/\b(elegant|classe|habille|chic|soigne|smart)\b/.test(t)) { out.modifier = 'elegant'; out.understood.push('plus élégant'); }
  else if (/\b(decontract|cool|relax|detendu|confort)\w*/.test(t)) { out.modifier = 'decontracte'; out.understood.push('décontracté'); }
  else if (/\b(sobre|discret|simple|minimal)\w*/.test(t)) { out.modifier = 'sobre'; out.understood.push('sobre'); }
  else if (/\b(original|audacieux|ose|couleur|colore|fun)\w*/.test(t)) { out.modifier = 'original'; out.understood.push('original'); }

  // « sans jean », « pas de short »
  for (const c of CATEGORIES) {
    const words = [norm(c.label), norm(c.plural)].map((w) => w.replace('-', '[- ]?'));
    const re = new RegExp(`\\b(sans|pas de|pas d|eviter|evite)\\s+(mon |ma |mes |le |la |les |de |d )?(${words.join('|')})\\b`);
    if (re.test(t)) { out.excludeCategories.push(c.id); out.understood.push(`sans ${c.label.toLowerCase()}`); }
  }

  // « avec mon pull bleu marine » → pièce imposée
  const withPart = t.split(/\bavec\b/)[1];
  if (withPart) {
    const colorHit = [...NAMED_COLORS].sort((a, b) => b.name.length - a.name.length).find((c) => withPart.includes(norm(c.name)));
    const typeHit = CATEGORIES.map((c) => ({ c, words: [c.label, c.plural, ...c.types].map(norm) }))
      .flatMap(({ c, words }) => words.filter((w) => withPart.includes(w)).map((w) => ({ c, w })))
      .sort((a, b) => b.w.length - a.w.length)[0];
    if (typeHit) {
      const candidates = wardrobe.filter((g) => g.category === typeHit.c.id && g.status === 'disponible'
        && (!colorHit || g.colors.some((c) => c.name === colorHit.name || norm(c.name).includes(norm(colorHit.name.split(' ')[0])))));
      if (candidates[0]) { out.mustInclude.push(candidates[0].id); out.understood.push(`avec ${typeHit.w}${colorHit ? ' ' + colorHit.name : ''}`); }
    }
  }
  return out;
}
