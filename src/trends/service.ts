// Tendances : repères intégrés + actualités publiques (trends.json, généré gratuitement par une tâche planifiée).
import { familyOf } from '../lib/colors';
import { kvGet, kvSet } from '../lib/db';
import type { Garment, Season } from '../lib/types';
import { slotOf } from '../engine/score';
import { DIRECTIONS, type TrendDirection } from './data';

export interface NewsItem {
  title: string;
  link: string;
  source: string;
  date: string; // ISO
  excerpt?: string;
  tags?: string[];
}

export interface TrendsFeed { updatedAt: string; items: NewsItem[] }

const CACHE_KEY = 'trends-cache';
const MAX_AGE = 12 * 3600e3; // pas plus d'une requête toutes les 12 h

export async function loadNews(force = false): Promise<{ feed: TrendsFeed | null; offline: boolean }> {
  const cached = await kvGet<{ at: number; feed: TrendsFeed }>(CACHE_KEY);
  if (!force && cached && Date.now() - cached.at < MAX_AGE) return { feed: cached.feed, offline: false };
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}trends.json`, { cache: 'no-cache' });
    if (!res.ok) throw new Error(String(res.status));
    const feed = sanitize(await res.json());
    await kvSet(CACHE_KEY, { at: Date.now(), feed });
    return { feed, offline: false };
  } catch {
    return { feed: cached?.feed ?? null, offline: true };
  }
}

function sanitize(raw: unknown): TrendsFeed {
  const r = raw as TrendsFeed;
  const items = Array.isArray(r?.items) ? r.items : [];
  return {
    updatedAt: typeof r?.updatedAt === 'string' ? r.updatedAt : '',
    items: items
      .filter((i) => i && typeof i.title === 'string' && typeof i.link === 'string' && /^https:\/\//.test(i.link))
      .slice(0, 60)
      .map((i) => ({
        title: String(i.title).slice(0, 220), link: i.link, source: String(i.source ?? '').slice(0, 60), date: String(i.date ?? ''),
        excerpt: i.excerpt ? String(i.excerpt).slice(0, 320) : undefined, tags: Array.isArray(i.tags) ? i.tags.slice(0, 8).map(String) : [],
      })),
  };
}

export interface TrendMatch { trend: TrendDirection; pieces: Garment[]; coverage: number }

/** Quelles directions de style l'utilisateur peut-il adopter avec ce qu'il possède déjà ? */
export function matchTrends(wardrobe: Garment[], season: Season, disliked: string[]): TrendMatch[] {
  const avail = wardrobe.filter((g) => g.status === 'disponible');
  return DIRECTIONS
    .filter((t) => !t.colors.every((c) => disliked.includes(c)))
    .map((t) => {
      const pieces = avail.filter((g) => {
        const fam = familyOf(g.colors[0]?.name ?? '', g.colors[0]?.hex);
        const typeHit = t.types.includes(g.type);
        const colorHit = t.colors.includes(fam) && slotOf(g) !== 'accessory';
        return typeHit || (colorHit && t.styles.includes(g.style));
      });
      const typeCover = t.types.filter((ty) => avail.some((g) => g.type === ty)).length / t.types.length;
      const seasonal = t.seasons.includes(season) ? 1 : 0.6;
      const coverage = Math.min(1, (typeCover * 0.7 + Math.min(1, pieces.length / 3) * 0.3)) * seasonal;
      return { trend: t, pieces: pieces.slice(0, 6), coverage };
    })
    .sort((a, b) => b.coverage - a.coverage);
}

/** Petit bonus de classement si une tenue illustre une direction de saison (jamais au-dessus des goûts). */
export function trendBooster(season: Season, influence: number) {
  const active = DIRECTIONS.filter((t) => t.seasons.includes(season));
  return (items: Garment[]) => {
    let best: { n: number; t?: TrendDirection } = { n: 0 };
    for (const t of active) {
      const n = items.filter((g) => t.types.includes(g.type)).length;
      if (n > best.n) best = { n, t };
    }
    if (best.n >= 2 && best.t) return { bonus: Math.min(3, best.n) * 1.2 * influence, label: `Dans l’esprit « ${best.t.title.toLowerCase()} ».` };
    return { bonus: 0 };
  };
}
