import { describe, expect, it } from 'vitest';
import { defaultsFor } from '../src/lib/catalog';
import { nameColor } from '../src/lib/colors';
import type { CategoryId, Garment, OutfitRequest } from '../src/lib/types';
import { scoreOutfit, slotOf, describe as desc } from '../src/engine/score';
import { buildContext, generateOutfits } from '../src/engine/generate';
import { answer, critique } from '../src/engine/critique';
import { DEFAULT_PROFILE, applyFeedback } from '../src/engine/profile';
import { parseRequest } from '../src/engine/parse';

let n = 0;
function g(category: CategoryId, type: string, hex: string, extra: Partial<Garment> = {}): Garment {
  const d = defaultsFor(category, type);
  const id = `g-${++n}-${type.replace(/\W/g, '')}`;
  return {
    id, createdAt: 0, updatedAt: 0, category, type: d.type, colors: [{ hex, name: nameColor(hex).name, ratio: 1 }],
    material: d.material, fit: 'droite', style: d.style, pattern: 'uni', formality: d.formality, warmth: d.warmth,
    seasons: d.seasons, occasions: [], status: 'disponible', wornCount: 0, photoId: id, thumbId: id, ...extra,
  };
}

const W = {
  teeWhite: g('tshirt', 't-shirt col rond', '#f5f5f2'),
  teeBlack: g('tshirt', 't-shirt col rond', '#141414'),
  teeYellow: g('tshirt', 't-shirt col rond', '#e8c834'),
  oxford: g('chemise', 'chemise oxford', '#a9c7e6'),
  shirtWhite: g('chemise', 'chemise popeline', '#f6f6f3'),
  pullNavy: g('pull', 'pull col rond', '#1e2a48'),
  rollGrey: g('pull', 'col roulé', '#34353a'),
  hoodieRed: g('sweat', 'hoodie', '#b2262f'),
  blazer: g('veste', 'blazer', '#1e2a48'),
  coat: g('manteau', 'manteau en laine', '#b5864f'),
  jeanDark: g('jean', 'jean droit', '#2b3a5e'),
  chino: g('pantalon', 'chino', '#d6c4a5'),
  wool: g('pantalon', 'pantalon en laine', '#56575b'),
  jogging: g('pantalon', 'jogging', '#8b8b8b'),
  shortChino: g('short', 'short chino', '#1e2a48'),
  sneakers: g('chaussures', 'sneakers en cuir', '#f6f6f3'),
  derbies: g('chaussures', 'derbies', '#5d3d27'),
  running: g('chaussures', 'baskets de running', '#2f8a55'),
  belt: g('accessoire', 'ceinture', '#5d3d27'),
  watch: g('accessoire', 'montre', '#8b8b8b'),
  scarf: g('accessoire', 'écharpe', '#34353a'),
};
const wardrobe = Object.values(W);
const req = (o: Partial<OutfitRequest>): OutfitRequest => ({ occasion: 'aucune', weather: 'doux', seed: 42, ...o });
const ctxFor = (r: OutfitRequest) => buildContext(r, DEFAULT_PROFILE, 'automne', { outfits: [] });

describe('évaluation', () => {
  it('note bien un classique marine / blanc / brut', () => {
    const s = scoreOutfit([W.teeWhite, W.pullNavy, W.jeanDark, W.sneakers], ctxFor(req({})));
    expect(s.total).toBeGreaterThanOrEqual(78);
  });
  it('sanctionne un mélange de registres incohérent', () => {
    const s = scoreOutfit([W.shirtWhite, W.blazer, W.jogging, W.running], ctxFor(req({ occasion: 'travail' })));
    expect(s.total).toBeLessThan(70);
    expect(s.notes.some((x) => x.tone === 'minus')).toBe(true);
  });
  it('sanctionne un short par temps froid', () => {
    const s = scoreOutfit([W.teeWhite, W.shortChino, W.sneakers], ctxFor(req({ weather: 'froid' })));
    expect(s.total).toBeLessThan(60);
  });
  it('pénalise la couleur non appréciée (jaune)', () => {
    const c = ctxFor(req({}));
    const a = scoreOutfit([W.teeWhite, W.jeanDark, W.sneakers], c).total;
    const b = scoreOutfit([W.teeYellow, W.jeanDark, W.sneakers], c).total;
    expect(b).toBeLessThan(a - 5);
  });
  it('accorde les articles et les couleurs', () => {
    expect(desc(W.shirtWhite)).toBe('ta chemise popeline blanche');
    expect(desc(W.derbies)).toBe('tes derbies marron');
    expect(desc(W.scarf)).toBe('ton écharpe anthracite');
  });
});

describe('génération', () => {
  it('propose 3 tenues distinctes et complètes', () => {
    const r = req({});
    const res = generateOutfits(wardrobe, r, ctxFor(r));
    expect(res.proposals).toHaveLength(3);
    const keys = res.proposals.map((p) => p.items.map((i) => i.id).sort().join());
    expect(new Set(keys).size).toBe(3);
    for (const p of res.proposals) {
      expect(p.items.some((i) => slotOf(i) === 'bottom')).toBe(true);
      expect(p.items.some((i) => slotOf(i) === 'shoes')).toBe(true);
      expect(p.explanation.length).toBeGreaterThan(20);
    }
  });
  it('pas de pull ni de manteau quand il fait chaud', () => {
    const r = req({ weather: 'chaud' });
    const res = generateOutfits(wardrobe, r, ctxFor(r));
    for (const p of res.proposals) expect(p.items.some((i) => i.category === 'pull' || i.category === 'manteau')).toBe(false);
  });
  it('couvre bien quand il fait froid, sans short', () => {
    const r = req({ weather: 'froid' });
    const res = generateOutfits(wardrobe, r, ctxFor(r));
    for (const p of res.proposals) {
      expect(p.items.some((i) => i.category === 'short')).toBe(false);
      expect(p.items.some((i) => ['pull', 'sweat', 'manteau', 'veste'].includes(i.category))).toBe(true);
    }
  });
  it('soirée élégante : pièces habillées', () => {
    const r = req({ occasion: 'elegant' });
    const res = generateOutfits(wardrobe, r, ctxFor(r));
    const main = res.proposals[0];
    expect(main.items.some((i) => i.id === W.jogging.id || i.id === W.running.id || i.id === W.hoodieRed.id)).toBe(false);
    expect(main.score.total).toBeGreaterThan(70);
  });
  it('évite le jaune', () => {
    const r = req({});
    const res = generateOutfits(wardrobe, r, ctxFor(r));
    expect(res.proposals[0].items.some((i) => i.id === W.teeYellow.id)).toBe(false);
  });
  it('dressing vide ou incomplet', () => {
    expect(generateOutfits([], req({}), ctxFor(req({}))).issue).toBe('vide');
    expect(generateOutfits([W.sneakers], req({}), ctxFor(req({}))).issue).toBe('incomplet');
  });
  it('respecte une pièce imposée', () => {
    const r = req({ mustInclude: [W.chino.id] });
    const res = generateOutfits(wardrobe, r, ctxFor(r));
    for (const p of res.proposals) expect(p.items.some((i) => i.id === W.chino.id)).toBe(true);
  });
});

describe('composition libre', () => {
  it('propose des chaussures plus habillées pour une tenue habillée', () => {
    const items = [W.shirtWhite, W.blazer, W.wool, W.running];
    const c = critique(items, wardrobe, ctxFor(req({ occasion: 'travail' })));
    expect(c.weaknesses.length).toBeGreaterThan(0);
    const a = answer('chaussures', items, wardrobe, ctxFor(req({ occasion: 'travail' })));
    expect(a.text).toContain('derbies');
  });
  it('sait dire non', () => {
    const items = [W.hoodieRed, W.teeYellow, W.shortChino, W.running];
    const a = answer('fonctionne', items, wardrobe, ctxFor(req({ weather: 'froid' })));
    expect(a.text.startsWith('Honnêtement')).toBe(true);
  });
  it('plus élégant', () => {
    const items = [W.teeWhite, W.jeanDark, W.sneakers];
    const a = answer('elegant', items, wardrobe, ctxFor(req({})));
    expect(a.suggestions.length).toBeGreaterThan(0);
  });
});

describe('apprentissage et langage', () => {
  it('les notes influencent le score', () => {
    const items = [W.oxford, W.chino, W.derbies];
    const before = scoreOutfit(items, ctxFor(req({}))).total;
    const p = applyFeedback(applyFeedback(DEFAULT_PROFILE, items, 'adore'), items, 'adore');
    const after = scoreOutfit(items, buildContext(req({}), p, 'automne', { outfits: [] })).total;
    expect(after).toBeGreaterThan(before);
  });
  it('comprend une demande libre', () => {
    const p = parseRequest('Dîner au resto ce soir, il fait froid, avec mon pull bleu marine, sans jean', wardrobe);
    expect(p.occasion).toBe('restaurant');
    expect(p.weather).toBe('froid');
    expect(p.mustInclude).toContain(W.pullNavy.id);
    expect(p.excludeCategories).toContain('jean');
  });
});
