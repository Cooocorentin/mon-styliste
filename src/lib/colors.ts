// Outils couleur : conversions, distances perceptuelles (CIE Lab) et nommage en français.

export type RGB = [number, number, number];
export type Lab = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: RGB): string {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

function srgbToLinear(c: number) {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function rgbToLab([r, g, b]: RGB): Lab {
  const R = srgbToLinear(r), G = srgbToLinear(g), B = srgbToLinear(b);
  let x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  let y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  let z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  x = f(x); y = f(y); z = f(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

export const hexToLab = (hex: string) => rgbToLab(hexToRgb(hex));

export function deltaE(a: Lab, b: Lab) {
  // CIE76 pondéré : suffisant pour nommer et comparer des teintes de vêtements.
  return Math.sqrt((a[0] - b[0]) ** 2 + 1.1 * (a[1] - b[1]) ** 2 + 1.1 * (a[2] - b[2]) ** 2);
}

/** Luminosité (0-100), chroma, teinte (0-360) */
export function lch(hex: string) {
  const [L, a, b] = hexToLab(hex);
  const C = Math.sqrt(a * a + b * b);
  let H = (Math.atan2(b, a) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { L, C, H };
}

export type ColorFamily =
  | 'noir' | 'blanc' | 'gris' | 'beige' | 'marron' | 'marine' | 'bleu' | 'denim'
  | 'vert' | 'kaki' | 'rouge' | 'bordeaux' | 'rose' | 'orange' | 'jaune' | 'violet';

interface NamedColor { name: string; hex: string; family: ColorFamily; neutral: boolean }

export const NAMED_COLORS: NamedColor[] = [
  { name: 'noir', hex: '#121212', family: 'noir', neutral: true },
  { name: 'anthracite', hex: '#34353a', family: 'gris', neutral: true },
  { name: 'gris foncé', hex: '#56575b', family: 'gris', neutral: true },
  { name: 'gris', hex: '#8b8b8b', family: 'gris', neutral: true },
  { name: 'gris chiné', hex: '#a9a9a6', family: 'gris', neutral: true },
  { name: 'gris clair', hex: '#c9c9c7', family: 'gris', neutral: true },
  { name: 'blanc', hex: '#f6f6f3', family: 'blanc', neutral: true },
  { name: 'écru', hex: '#ece5d3', family: 'beige', neutral: true },
  { name: 'beige', hex: '#d6c4a5', family: 'beige', neutral: true },
  { name: 'sable', hex: '#c3ad86', family: 'beige', neutral: true },
  { name: 'taupe', hex: '#8a7b6a', family: 'beige', neutral: true },
  { name: 'camel', hex: '#b5864f', family: 'marron', neutral: true },
  { name: 'cognac', hex: '#8d4e25', family: 'marron', neutral: true },
  { name: 'marron', hex: '#5d3d27', family: 'marron', neutral: true },
  { name: 'chocolat', hex: '#3b2619', family: 'marron', neutral: true },
  { name: 'bleu nuit', hex: '#151c2e', family: 'marine', neutral: true },
  { name: 'bleu marine', hex: '#1e2a48', family: 'marine', neutral: true },
  { name: 'bleu indigo', hex: '#2b3a5e', family: 'denim', neutral: true },
  { name: 'bleu denim', hex: '#4b6890', family: 'denim', neutral: true },
  { name: 'bleu délavé', hex: '#8aa3c0', family: 'denim', neutral: true },
  { name: 'bleu ciel', hex: '#a9c7e6', family: 'bleu', neutral: false },
  { name: 'bleu', hex: '#2f5fae', family: 'bleu', neutral: false },
  { name: 'bleu roi', hex: '#2341a8', family: 'bleu', neutral: false },
  { name: 'bleu pétrole', hex: '#1f4b57', family: 'bleu', neutral: false },
  { name: 'vert sapin', hex: '#1d3a2a', family: 'vert', neutral: false },
  { name: 'vert bouteille', hex: '#1f4d33', family: 'vert', neutral: false },
  { name: 'vert', hex: '#2f8a55', family: 'vert', neutral: false },
  { name: 'vert sauge', hex: '#99a98b', family: 'vert', neutral: false },
  { name: 'kaki', hex: '#6c6a3f', family: 'kaki', neutral: true },
  { name: 'olive', hex: '#535a2c', family: 'kaki', neutral: true },
  { name: 'bordeaux', hex: '#5c1b26', family: 'bordeaux', neutral: false },
  { name: 'rouge', hex: '#b2262f', family: 'rouge', neutral: false },
  { name: 'brique', hex: '#a04830', family: 'rouge', neutral: false },
  { name: 'rouille', hex: '#9a4b1f', family: 'orange', neutral: false },
  { name: 'orange', hex: '#e27b2b', family: 'orange', neutral: false },
  { name: 'rose pâle', hex: '#e9c5c4', family: 'rose', neutral: false },
  { name: 'rose', hex: '#d87a95', family: 'rose', neutral: false },
  { name: 'violet', hex: '#5b3b76', family: 'violet', neutral: false },
  { name: 'prune', hex: '#4a2441', family: 'violet', neutral: false },
  { name: 'lavande', hex: '#b3a7d1', family: 'violet', neutral: false },
  { name: 'jaune', hex: '#e8c834', family: 'jaune', neutral: false },
  { name: 'moutarde', hex: '#c69f2a', family: 'jaune', neutral: false },
  { name: 'jaune pâle', hex: '#f0e49f', family: 'jaune', neutral: false },
];

const NAMED_LAB = NAMED_COLORS.map((c) => ({ ...c, lab: hexToLab(c.hex) }));
export const COLOR_BY_NAME = Object.fromEntries(NAMED_COLORS.map((c) => [c.name, c])) as Record<string, NamedColor>;

export function nameColor(hex: string): NamedColor {
  const lab = hexToLab(hex);
  let best = NAMED_LAB[0];
  let bestD = Infinity;
  for (const c of NAMED_LAB) {
    const d = deltaE(lab, c.lab);
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

export function familyOf(name: string, hex?: string): ColorFamily {
  return COLOR_BY_NAME[name]?.family ?? (hex ? nameColor(hex).family : 'gris');
}

export function isNeutral(name: string, hex?: string): boolean {
  const c = COLOR_BY_NAME[name];
  if (c) return c.neutral;
  return hex ? nameColor(hex).neutral : true;
}

export const FAMILY_LABEL: Record<ColorFamily, string> = {
  noir: 'Noir', blanc: 'Blanc', gris: 'Gris', beige: 'Beige', marron: 'Marron', marine: 'Bleu marine', bleu: 'Bleu',
  denim: 'Denim', vert: 'Vert', kaki: 'Kaki', rouge: 'Rouge', bordeaux: 'Bordeaux', rose: 'Rose', orange: 'Orange', jaune: 'Jaune', violet: 'Violet',
};

/** Les couleurs dites « foncées » (préférence de l'utilisateur). */
export function isDark(hex: string) {
  return lch(hex).L < 42;
}

/** Couleurs « terre » (se marient naturellement entre elles). */
export const EARTH_FAMILIES = new Set<ColorFamily>(['beige', 'marron', 'kaki', 'vert', 'orange', 'bordeaux']);
