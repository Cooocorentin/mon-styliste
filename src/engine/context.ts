import { currentSeason } from '../lib/catalog';
import type { Garment, Outfit, OutfitRequest, StyleProfile, Weather } from '../lib/types';
import { trendBooster } from '../trends/service';
import { buildContext } from './generate';

export function makeContext(req: OutfitRequest, profile: StyleProfile, outfits: Outfit[], reference?: Garment[]) {
  const season = currentSeason();
  return buildContext(req, profile, season, { outfits }, {
    trendBoost: profile.trendInfluence > 0 ? trendBooster(season, profile.trendInfluence) : undefined,
    reference,
  });
}

export function defaultWeather(): Weather {
  const s = currentSeason();
  return s === 'hiver' ? 'froid' : s === 'ete' ? 'chaud' : 'doux';
}
