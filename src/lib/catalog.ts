import type { CategoryId, Fit, Pattern, Season, Slot, StyleId } from './types';

export interface CategoryDef {
  id: CategoryId;
  label: string;
  plural: string;
  slot: Slot;
  types: string[];
  defaultMaterial: string;
  formality: number;
  warmth: number;
  seasons: Season[];
}

export const CATEGORIES: CategoryDef[] = [
  { id: 'tshirt', label: 'T-shirt', plural: 'T-shirts', slot: 'base', types: ['t-shirt col rond', 't-shirt col V', 't-shirt manches longues', 'débardeur', 'henley'], defaultMaterial: 'coton', formality: 1.5, warmth: 1, seasons: ['printemps', 'ete', 'automne'] },
  { id: 'chemise', label: 'Chemise', plural: 'Chemises', slot: 'base', types: ['chemise oxford', 'chemise popeline', 'chemise en lin', 'chemise en jean', 'surchemise', 'chemise flanelle', 'chemise col mao'], defaultMaterial: 'coton', formality: 3.5, warmth: 2, seasons: ['printemps', 'ete', 'automne', 'hiver'] },
  { id: 'polo', label: 'Polo', plural: 'Polos', slot: 'base', types: ['polo piqué', 'polo en maille', 'polo manches longues'], defaultMaterial: 'coton', formality: 2.5, warmth: 1.5, seasons: ['printemps', 'ete'] },
  { id: 'pull', label: 'Pull', plural: 'Pulls', slot: 'mid', types: ['pull col rond', 'pull col V', 'col roulé', 'cardigan', 'pull camionneur', 'pull torsadé'], defaultMaterial: 'maille', formality: 3, warmth: 3.5, seasons: ['automne', 'hiver'] },
  { id: 'sweat', label: 'Sweat', plural: 'Sweats', slot: 'mid', types: ['sweat col rond', 'hoodie', 'sweat zippé'], defaultMaterial: 'molleton', formality: 1.5, warmth: 3, seasons: ['printemps', 'automne', 'hiver'] },
  { id: 'veste', label: 'Veste', plural: 'Vestes', slot: 'outer', types: ['blazer', 'veste en jean', 'overshirt', 'blouson', 'veste de travail', 'bomber', 'veste en cuir', 'veste harrington', 'doudoune sans manches'], defaultMaterial: 'coton', formality: 3, warmth: 2.5, seasons: ['printemps', 'automne'] },
  { id: 'manteau', label: 'Manteau', plural: 'Manteaux', slot: 'outer', types: ['manteau en laine', 'caban', 'trench', 'parka', 'doudoune', 'pardessus'], defaultMaterial: 'laine', formality: 3.5, warmth: 4.5, seasons: ['automne', 'hiver'] },
  { id: 'jean', label: 'Jean', plural: 'Jeans', slot: 'bottom', types: ['jean droit', 'jean slim', 'jean fuselé', 'jean large'], defaultMaterial: 'denim', formality: 2, warmth: 2.5, seasons: ['printemps', 'ete', 'automne', 'hiver'] },
  { id: 'pantalon', label: 'Pantalon', plural: 'Pantalons', slot: 'bottom', types: ['chino', 'pantalon à pinces', 'pantalon de costume', 'pantalon en laine', 'pantalon cargo', 'jogging', 'pantalon en velours'], defaultMaterial: 'coton', formality: 3, warmth: 2.5, seasons: ['printemps', 'ete', 'automne', 'hiver'] },
  { id: 'short', label: 'Short', plural: 'Shorts', slot: 'bottom', types: ['short chino', 'short en lin', 'short en jean', 'short de sport', 'bermuda'], defaultMaterial: 'coton', formality: 1.5, warmth: 1, seasons: ['ete'] },
  { id: 'chaussures', label: 'Chaussures', plural: 'Chaussures', slot: 'shoes', types: ['sneakers', 'sneakers en cuir', 'baskets de running', 'derbies', 'richelieus', 'mocassins', 'boots', 'chelsea boots', 'desert boots', 'espadrilles', 'sandales'], defaultMaterial: 'cuir', formality: 2.5, warmth: 2, seasons: ['printemps', 'ete', 'automne', 'hiver'] },
  { id: 'accessoire', label: 'Accessoire', plural: 'Accessoires', slot: 'accessory', types: ['ceinture', 'montre', 'casquette', 'bonnet', 'écharpe', 'lunettes de soleil', 'sac', 'cravate', 'pochette'], defaultMaterial: 'cuir', formality: 3, warmth: 1, seasons: ['printemps', 'ete', 'automne', 'hiver'] },
];

export const CATEGORY_BY_ID = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<CategoryId, CategoryDef>;

export const MATERIALS = [
  'coton', 'maille', 'laine', 'cachemire', 'denim', 'lin', 'molleton', 'flanelle', 'velours', 'cuir', 'daim', 'toile', 'technique', 'synthétique', 'soie',
];

/** Formalité spécifique de certains types (prend le pas sur la catégorie). */
export const TYPE_FORMALITY: Record<string, number> = {
  'blazer': 4.2, 'pantalon de costume': 4.6, 'pantalon à pinces': 4, 'pantalon en laine': 4, 'chino': 3,
  'jogging': 1, 'pantalon cargo': 1.8, 'short de sport': 1, 'hoodie': 1.2, 'débardeur': 1,
  'chemise oxford': 3.3, 'chemise popeline': 4, 'chemise en lin': 3, 'chemise en jean': 2.5, 'surchemise': 2.5, 'chemise flanelle': 2.3, 'chemise col mao': 3.5,
  'col roulé': 3.8, 'cardigan': 3.2, 'pull camionneur': 3, 'pull torsadé': 2.8,
  'veste en jean': 2, 'bomber': 2, 'overshirt': 2.5, 'blouson': 2.5, 'veste en cuir': 2.8, 'veste de travail': 2.2, 'veste harrington': 2.8, 'doudoune sans manches': 2,
  'caban': 3.8, 'manteau en laine': 4.2, 'pardessus': 4.5, 'trench': 4, 'parka': 2.3, 'doudoune': 2,
  'sneakers': 2, 'sneakers en cuir': 2.6, 'baskets de running': 1.2, 'derbies': 4, 'richelieus': 4.8, 'mocassins': 3.8,
  'boots': 3, 'chelsea boots': 3.8, 'desert boots': 3, 'espadrilles': 1.8, 'sandales': 1,
  'cravate': 4.8, 'pochette': 4.5, 'casquette': 1.3, 'bonnet': 1.8, 'montre': 3, 'ceinture': 3, 'écharpe': 3, 'lunettes de soleil': 2.5, 'sac': 3,
  'polo en maille': 3.3, 't-shirt manches longues': 1.7, 'henley': 2,
};

export const TYPE_WARMTH: Record<string, number> = {
  'doudoune': 5, 'parka': 4.8, 'caban': 4.5, 'pardessus': 4.5, 'trench': 3, 'doudoune sans manches': 3,
  'blazer': 2.5, 'veste en jean': 2.5, 'overshirt': 2.2, 'bomber': 3, 'veste en cuir': 3,
  'col roulé': 3.8, 'pull torsadé': 4, 'cardigan': 3, 'hoodie': 3,
  'débardeur': 0.5, 'chemise en lin': 1.2, 'chemise flanelle': 2.6, 'surchemise': 2.6, 'polo en maille': 2,
  'boots': 3.5, 'chelsea boots': 3.2, 'sandales': 0.5, 'espadrilles': 1, 'bonnet': 4, 'écharpe': 4,
  'short en lin': 0.5, 'pantalon en laine': 3.5, 'pantalon en velours': 3.5,
};

/** Accessoires saisonniers à réserver au froid / au chaud. */
export const COLD_ONLY_TYPES = new Set(['bonnet', 'écharpe', 'doudoune', 'parka']);
export const WARM_ONLY_TYPES = new Set(['sandales', 'espadrilles', 'débardeur', 'lunettes de soleil', 'short en lin']);

export const FITS: { id: Fit; label: string }[] = [
  { id: 'slim', label: 'Slim' },
  { id: 'ajustee', label: 'Ajustée' },
  { id: 'droite', label: 'Droite' },
  { id: 'ample', label: 'Ample' },
];

export const STYLES: { id: StyleId; label: string; formality: number }[] = [
  { id: 'casual', label: 'Casual', formality: 2 },
  { id: 'casual-chic', label: 'Casual chic', formality: 3 },
  { id: 'chic', label: 'Chic', formality: 4.2 },
  { id: 'minimaliste', label: 'Minimaliste', formality: 3 },
  { id: 'streetwear', label: 'Streetwear', formality: 1.7 },
  { id: 'sport', label: 'Sport', formality: 1 },
  { id: 'workwear', label: 'Workwear', formality: 2.3 },
];
export const STYLE_LABEL = Object.fromEntries(STYLES.map((s) => [s.id, s.label])) as Record<StyleId, string>;

export const PATTERNS: { id: Pattern; label: string }[] = [
  { id: 'uni', label: 'Uni' },
  { id: 'raye', label: 'Rayé' },
  { id: 'carreaux', label: 'À carreaux' },
  { id: 'imprime', label: 'Imprimé' },
  { id: 'texture', label: 'Texturé' },
  { id: 'motif', label: 'Motif discret' },
];

export const SEASONS: { id: Season; label: string }[] = [
  { id: 'printemps', label: 'Printemps' },
  { id: 'ete', label: 'Été' },
  { id: 'automne', label: 'Automne' },
  { id: 'hiver', label: 'Hiver' },
];

export interface OccasionDef {
  id: string;
  label: string;
  icon: string;
  formality: number; // cible
  tolerance: number;
  styles: Partial<Record<StyleId, number>>; // affinités
}

export const OCCASIONS: OccasionDef[] = [
  { id: 'aucune', label: 'Au feeling', icon: '✦', formality: 2.7, tolerance: 1.4, styles: {} },
  { id: 'travail', label: 'Travail', icon: '◫', formality: 3.4, tolerance: 0.8, styles: { 'casual-chic': 1, chic: 0.7, minimaliste: 0.8, sport: -1, streetwear: -0.5 } },
  { id: 'rendez-vous', label: 'Rendez-vous', icon: '♡', formality: 3.3, tolerance: 0.8, styles: { 'casual-chic': 1, chic: 0.6, minimaliste: 0.8, sport: -1 } },
  { id: 'sortie', label: 'Sortie', icon: '☾', formality: 2.8, tolerance: 1, styles: { 'casual-chic': 0.8, streetwear: 0.4, minimaliste: 0.6, sport: -0.6 } },
  { id: 'restaurant', label: 'Restaurant', icon: '◎', formality: 3.4, tolerance: 0.8, styles: { 'casual-chic': 1, chic: 0.8, sport: -1 } },
  { id: 'soiree', label: 'Soirée', icon: '✧', formality: 3.9, tolerance: 0.8, styles: { chic: 1, minimaliste: 0.7, 'casual-chic': 0.5, sport: -1 } },
  { id: 'week-end', label: 'Week-end', icon: '☼', formality: 2.2, tolerance: 1, styles: { casual: 1, workwear: 0.7, 'casual-chic': 0.6, streetwear: 0.4 } },
  { id: 'vacances', label: 'Vacances', icon: '≈', formality: 2, tolerance: 1, styles: { casual: 1, 'casual-chic': 0.6 } },
  { id: 'decontracte', label: 'Décontracté', icon: '∿', formality: 1.9, tolerance: 0.9, styles: { casual: 1, streetwear: 0.6, workwear: 0.6, chic: -0.6 } },
  { id: 'elegant', label: 'Élégant', icon: '◆', formality: 4.3, tolerance: 0.7, styles: { chic: 1, minimaliste: 0.6, sport: -1.5, streetwear: -1 } },
];
export const OCCASION_BY_ID = Object.fromEntries(OCCASIONS.map((o) => [o.id, o])) as Record<string, OccasionDef>;

export const WEATHERS = [
  { id: 'chaud', label: 'Il fait chaud', short: 'Chaud', icon: '☀' },
  { id: 'doux', label: 'Température agréable', short: 'Agréable', icon: '◐' },
  { id: 'froid', label: 'Il fait froid', short: 'Froid', icon: '❄' },
] as const;

export function currentSeason(d = new Date()): Season {
  const m = d.getMonth();
  if (m >= 2 && m <= 4) return 'printemps';
  if (m >= 5 && m <= 7) return 'ete';
  if (m >= 8 && m <= 10) return 'automne';
  return 'hiver';
}

/** Valeurs par défaut cohérentes pour un nouveau vêtement selon sa catégorie et son type. */
export function defaultsFor(category: CategoryId, type?: string) {
  const c = CATEGORY_BY_ID[category];
  const t = type || c.types[0];
  const formality = TYPE_FORMALITY[t] ?? c.formality;
  const warmth = TYPE_WARMTH[t] ?? c.warmth;
  let style: StyleId = formality >= 4 ? 'chic' : formality >= 2.8 ? 'casual-chic' : formality <= 1.3 ? 'sport' : 'casual';
  if (['veste de travail', 'surchemise', 'pantalon cargo'].includes(t)) style = 'workwear';
  if (['hoodie'].includes(t)) style = 'streetwear';
  let material = c.defaultMaterial;
  if (t.includes('lin')) material = 'lin';
  else if (t.includes('jean')) material = 'denim';
  else if (t.includes('flanelle')) material = 'flanelle';
  else if (t.includes('velours')) material = 'velours';
  else if (t.includes('cuir')) material = 'cuir';
  else if (t === 'desert boots') material = 'daim';
  else if (t === 'polo en maille' || t === 'cardigan' || t === 'col roulé') material = 'maille';
  else if (t === 'doudoune' || t === 'parka' || t === 'baskets de running') material = 'technique';
  else if (t === 'pantalon en laine' || t === 'pantalon de costume') material = 'laine';
  let seasons = c.seasons;
  if (warmth >= 3.8) seasons = ['automne', 'hiver'];
  else if (warmth <= 1) seasons = ['printemps', 'ete'];
  return { type: t, formality, warmth, style, material, seasons: [...seasons] };
}
