// Repères de style intégrés à l'application (fonctionnent hors connexion).
// Ce sont des directions stylistiques durables, rédigées pour MON STYLISTE ; elles ne citent
// aucun défilé précis. L'actualité datée et sourcée vient du flux public (trends.json).
import type { ColorFamily } from '../lib/colors';
import type { Season, StyleId } from '../lib/types';

export interface TrendDirection {
  id: string;
  title: string;
  kicker: string;
  summary: string;
  tip: string;
  seasons: Season[];
  colors: ColorFamily[]; // familles mises en avant
  types: string[]; // pièces clés (types du catalogue)
  styles: StyleId[];
  swatches: string[];
}

export const DIRECTIONS: TrendDirection[] = [
  {
    id: 'quiet-tonal', title: 'Le ton sur ton profond', kicker: 'Couleur',
    summary: 'Une silhouette construite dans une seule famille de couleur sombre (marine, chocolat, anthracite), en jouant sur les matières plutôt que sur les contrastes.',
    tip: 'Associe un pull et un pantalon de la même famille, dans deux matières différentes (maille + laine, ou maille + denim brut).',
    seasons: ['automne', 'hiver'], colors: ['marine', 'marron', 'gris'], types: ['pull col rond', 'col roulé', 'pantalon en laine', 'chino'], styles: ['minimaliste', 'chic'],
    swatches: ['#1e2a48', '#2b3a5e', '#3b2619'],
  },
  {
    id: 'brown-is-black', title: 'Le marron, nouveau noir', kicker: 'Couleur',
    summary: 'Chocolat, cognac et camel remplacent le noir dans les tenues sobres : plus chaleureux, tout aussi élégant.',
    tip: 'Remplace tes chaussures noires par une paire marron avec un jean brut ou un pantalon gris.',
    seasons: ['automne', 'hiver', 'printemps'], colors: ['marron'], types: ['derbies', 'mocassins', 'chelsea boots', 'manteau en laine', 'pull col rond'], styles: ['casual-chic', 'chic'],
    swatches: ['#3b2619', '#8d4e25', '#b5864f'],
  },
  {
    id: 'overshirt', title: 'La surchemise comme veste', kicker: 'Pièce',
    summary: 'La surchemise ou l’overshirt sert de couche intermédiaire : plus structurée qu’un pull, plus détendue qu’un blazer.',
    tip: 'Porte-la ouverte sur un t-shirt blanc ou un col roulé fin, avec un chino.',
    seasons: ['printemps', 'automne'], colors: ['kaki', 'beige', 'marine'], types: ['surchemise', 'overshirt', 'veste de travail'], styles: ['workwear', 'casual-chic'],
    swatches: ['#6c6a3f', '#c3ad86', '#1e2a48'],
  },
  {
    id: 'relaxed-tailoring', title: 'Le tailoring détendu', kicker: 'Silhouette',
    summary: 'Le blazer quitte le costume : on le porte avec un jean ou un pantalon plus ample, et des sneakers en cuir minimalistes.',
    tip: 'Blazer marine + t-shirt blanc + jean brut + sneakers blanches : la base la plus sûre.',
    seasons: ['printemps', 'automne', 'hiver'], colors: ['marine', 'gris', 'blanc'], types: ['blazer', 'sneakers en cuir', 'pantalon à pinces'], styles: ['casual-chic', 'minimaliste'],
    swatches: ['#1e2a48', '#f6f6f3', '#56575b'],
  },
  {
    id: 'knit-polo', title: 'Le polo en maille', kicker: 'Pièce',
    summary: 'Plus raffiné que le polo piqué, il remplace la chemise dès que les températures montent.',
    tip: 'Polo en maille sombre + pantalon beige + mocassins : élégant sans effort.',
    seasons: ['printemps', 'ete'], colors: ['marine', 'beige', 'marron', 'vert'], types: ['polo en maille', 'mocassins', 'chino'], styles: ['casual-chic', 'chic'],
    swatches: ['#1d3a2a', '#d6c4a5', '#5d3d27'],
  },
  {
    id: 'turtleneck', title: 'Le col roulé sous la veste', kicker: 'Superposition',
    summary: 'Le col roulé fin remplace la chemise sous un blazer ou un manteau : une ligne nette, très graphique.',
    tip: 'Col roulé anthracite ou noir sous un manteau camel : un contraste chaud/froid toujours juste.',
    seasons: ['automne', 'hiver'], colors: ['noir', 'gris', 'marron'], types: ['col roulé', 'blazer', 'manteau en laine'], styles: ['minimaliste', 'chic'],
    swatches: ['#121212', '#34353a', '#b5864f'],
  },
  {
    id: 'deep-accents', title: 'Accents sourds', kicker: 'Couleur',
    summary: 'Bordeaux, vert sapin ou bleu pétrole en une seule pièce, sur une base neutre : de la couleur, sans bruit.',
    tip: 'Une seule pièce colorée par tenue, idéalement en maille ou en velours.',
    seasons: ['automne', 'hiver'], colors: ['bordeaux', 'vert', 'bleu'], types: ['pull col rond', 'cardigan', 'pantalon en velours'], styles: ['casual-chic'],
    swatches: ['#5c1b26', '#1d3a2a', '#1f4b57'],
  },
  {
    id: 'raw-denim', title: 'Le denim brut, version nette', kicker: 'Matière',
    summary: 'Un jean brut droit, sans délavage, s’habille comme un pantalon : chemise, maille fine, chaussures en cuir.',
    tip: 'Jean brut + chemise oxford + derbies : le casual chic le plus polyvalent.',
    seasons: ['printemps', 'automne', 'hiver'], colors: ['denim', 'marine'], types: ['jean droit', 'chemise oxford', 'derbies'], styles: ['casual-chic'],
    swatches: ['#2b3a5e', '#a9c7e6', '#5d3d27'],
  },
  {
    id: 'linen-ease', title: 'Le lin décontracté', kicker: 'Été',
    summary: 'Chemise en lin ouverte, tons écru et sable : une élégance légère quand il fait chaud.',
    tip: 'Chemise en lin écrue + short chino marine + espadrilles ou sneakers blanches.',
    seasons: ['ete'], colors: ['beige', 'blanc', 'marine'], types: ['chemise en lin', 'short en lin', 'espadrilles', 'short chino'], styles: ['casual', 'casual-chic'],
    swatches: ['#ece5d3', '#c3ad86', '#1e2a48'],
  },
  {
    id: 'monochrome-black', title: 'Le noir intégral, travaillé', kicker: 'Silhouette',
    summary: 'Un total look sombre gagne en intérêt quand les textures varient : maille, laine, cuir.',
    tip: 'Mélange un noir mat (maille) et un noir plus dense (cuir, laine) pour éviter l’effet uniforme.',
    seasons: ['automne', 'hiver', 'printemps'], colors: ['noir', 'gris'], types: ['col roulé', 'jean slim', 'chelsea boots', 'veste en cuir'], styles: ['minimaliste'],
    swatches: ['#121212', '#34353a', '#56575b'],
  },
];
