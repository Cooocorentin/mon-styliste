export type CategoryId =
  | 'tshirt' | 'chemise' | 'polo' | 'pull' | 'sweat' | 'veste' | 'manteau'
  | 'jean' | 'pantalon' | 'short' | 'chaussures' | 'accessoire';

export type Slot = 'base' | 'mid' | 'outer' | 'bottom' | 'shoes' | 'accessory';

export type Season = 'printemps' | 'ete' | 'automne' | 'hiver';
export type Weather = 'chaud' | 'doux' | 'froid';
export type Fit = 'slim' | 'ajustee' | 'droite' | 'ample';
export type StyleId = 'casual' | 'casual-chic' | 'chic' | 'minimaliste' | 'streetwear' | 'sport' | 'workwear';
export type Pattern = 'uni' | 'raye' | 'carreaux' | 'imprime' | 'texture' | 'motif';
export type Status = 'disponible' | 'indisponible';

export interface GarmentColor {
  hex: string;
  name: string; // nom de couleur en français (ex. « bleu marine »)
  ratio: number; // part de la surface (0-1)
}

export interface Garment {
  id: string;
  createdAt: number;
  updatedAt: number;
  category: CategoryId;
  type: string; // ex. « pull col rond », « derbies »
  colors: GarmentColor[]; // la première = couleur principale
  material: string;
  fit: Fit;
  style: StyleId;
  pattern: Pattern;
  formality: number; // 1 (très décontracté) → 5 (très habillé)
  warmth: number; // 1 (très léger) → 5 (très chaud)
  seasons: Season[];
  occasions: string[];
  brand?: string;
  reference?: string;
  notes?: string;
  status: Status;
  duplicateOf?: string;
  wornCount: number;
  lastWorn?: number;
  photoId: string;
  thumbId: string;
}

export type Rating = 'adore' | 'aime' | 'correct' | 'naime';

export interface Outfit {
  id: string;
  createdAt: number;
  items: string[]; // ids des vêtements
  source: 'styliste' | 'composition' | 'photo';
  occasion?: string;
  weather?: Weather;
  score?: number;
  title?: string;
  explanation?: string;
  rating?: Rating;
  favorite?: boolean;
  saved?: boolean;
  wornDates: number[];
}

export interface StyleProfile {
  name: string;
  onboarded: boolean;
  darkPreference: number; // 0 → 1
  dislikedColors: string[]; // familles de couleur (ex. « jaune »)
  likedColors: string[];
  preferredStyles: StyleId[];
  // Apprentissage : poids appris à partir des notes (-1 … +1 environ)
  learned: {
    items: Record<string, number>;
    pairs: Record<string, number>; // « idA|idB »
    colorFamilies: Record<string, number>;
    styles: Record<string, number>;
    feedbackCount: number;
  };
  trendInfluence: number; // 0 → 1 (faible par défaut)
}

export interface OutfitRequest {
  occasion: string; // id d'occasion
  weather: Weather;
  freeText?: string;
  modifier?: Modifier;
  excludeIds?: string[];
  mustInclude?: string[];
  similarTo?: string[]; // ids d'une tenue de référence
  seed?: number;
}

export type Modifier = 'elegant' | 'decontracte' | 'original' | 'sobre' | 'similaire' | 'autre';
