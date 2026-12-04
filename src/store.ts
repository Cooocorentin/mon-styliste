import { create } from 'zustand';
import * as DB from './lib/db';
import type { Garment, Outfit, OutfitRequest, Rating, StyleProfile } from './lib/types';
import { DEFAULT_PROFILE, applyFeedback } from './engine/profile';
import { uid } from './lib/image';

export type Tab = 'accueil' | 'dressing' | 'styliste' | 'tendances' | 'profil';

export type Overlay =
  | { name: 'ajout'; files?: File[] }
  | { name: 'vetement'; id: string }
  | { name: 'edition'; id: string }
  | { name: 'historique'; tab?: 'favoris' | 'historique' | 'portees' }
  | { name: 'photo-portee' }
  | { name: 'tenue'; id: string };

interface StylistIntent {
  mode: 'trouver' | 'composer';
  request?: Partial<OutfitRequest>;
  compose?: string[]; // ids à charger dans le compositeur
  autoRun?: boolean;
  nonce: number;
}

interface State {
  ready: boolean;
  garments: Garment[];
  outfits: Outfit[];
  profile: StyleProfile;
  tab: Tab;
  overlays: Overlay[];
  intent: StylistIntent | null;
  toast: string | null;
  init: () => Promise<void>;
  setTab: (t: Tab) => void;
  open: (o: Overlay) => void;
  close: () => void;
  goStylist: (i: Omit<StylistIntent, 'nonce'>) => void;
  notify: (msg: string) => void;
  upsertGarment: (g: Garment) => Promise<void>;
  deleteGarment: (id: string) => Promise<void>;
  saveOutfit: (o: Omit<Outfit, 'id' | 'createdAt' | 'wornDates'> & Partial<Pick<Outfit, 'id' | 'wornDates' | 'createdAt'>>) => Promise<Outfit>;
  updateOutfit: (o: Outfit) => Promise<void>;
  deleteOutfit: (id: string) => Promise<void>;
  rate: (outfit: Outfit, rating: Rating) => Promise<Outfit>;
  markWorn: (outfit: Outfit) => Promise<void>;
  setProfile: (p: Partial<StyleProfile>) => Promise<void>;
  reload: () => Promise<void>;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useStore = create<State>((set, get) => ({
  ready: false,
  garments: [],
  outfits: [],
  profile: DEFAULT_PROFILE,
  tab: 'accueil',
  overlays: [],
  intent: null,
  toast: null,

  async init() {
    await get().reload();
    DB.requestPersistence();
    set({ ready: true });
  },
  async reload() {
    const [garments, outfits, profile] = await Promise.all([DB.listGarments(), DB.listOutfits(), DB.kvGet<StyleProfile>('profile')]);
    set({
      garments: garments.sort((a, b) => b.createdAt - a.createdAt),
      outfits,
      profile: { ...DEFAULT_PROFILE, ...(profile ?? {}), learned: { ...DEFAULT_PROFILE.learned, ...(profile?.learned ?? {}) } },
    });
  },
  setTab: (tab) => { set({ tab, overlays: [] }); window.scrollTo({ top: 0 }); },
  open: (o) => set((s) => ({ overlays: [...s.overlays, o] })),
  close: () => set((s) => ({ overlays: s.overlays.slice(0, -1) })),
  goStylist: (i) => { set({ intent: { ...i, nonce: Date.now() }, tab: 'styliste', overlays: [] }); window.scrollTo({ top: 0 }); },
  notify: (msg) => {
    clearTimeout(toastTimer);
    set({ toast: msg });
    toastTimer = setTimeout(() => set({ toast: null }), 2600);
  },

  async upsertGarment(g) {
    await DB.saveGarment(g);
    set((s) => {
      const exists = s.garments.some((x) => x.id === g.id);
      return { garments: exists ? s.garments.map((x) => (x.id === g.id ? g : x)) : [g, ...s.garments] };
    });
  },
  async deleteGarment(id) {
    const g = get().garments.find((x) => x.id === id);
    if (!g) return;
    await DB.removeGarment(g);
    set((s) => ({ garments: s.garments.filter((x) => x.id !== id) }));
  },

  async saveOutfit(o) {
    const full: Outfit = { wornDates: [], createdAt: Date.now(), id: uid(), ...o } as Outfit;
    await DB.saveOutfit(full);
    set((s) => ({ outfits: [full, ...s.outfits.filter((x) => x.id !== full.id)] }));
    return full;
  },
  async updateOutfit(o) {
    await DB.saveOutfit(o);
    set((s) => ({ outfits: s.outfits.map((x) => (x.id === o.id ? o : x)) }));
  },
  async deleteOutfit(id) {
    await DB.removeOutfit(id);
    set((s) => ({ outfits: s.outfits.filter((x) => x.id !== id) }));
  },
  async rate(outfit, rating) {
    const items = get().garments.filter((g) => outfit.items.includes(g.id));
    const profile = applyFeedback(get().profile, items, rating, outfit.rating);
    await DB.kvSet('profile', profile);
    const updated = { ...outfit, rating, saved: outfit.saved || rating === 'adore' || rating === 'aime' };
    await DB.saveOutfit(updated);
    set((s) => ({ profile, outfits: s.outfits.some((x) => x.id === updated.id) ? s.outfits.map((x) => (x.id === updated.id ? updated : x)) : [updated, ...s.outfits] }));
    return updated;
  },
  async markWorn(outfit) {
    const now = Date.now();
    const updated = { ...outfit, saved: true, wornDates: [...(outfit.wornDates ?? []), now] };
    await get().updateOutfit(updated);
    if (!get().outfits.some((x) => x.id === updated.id)) set((s) => ({ outfits: [updated, ...s.outfits] }));
    for (const id of outfit.items) {
      const g = get().garments.find((x) => x.id === id);
      if (g) await get().upsertGarment({ ...g, wornCount: g.wornCount + 1, lastWorn: now });
    }
  },
  async setProfile(p) {
    const profile = { ...get().profile, ...p };
    await DB.kvSet('profile', profile);
    set({ profile });
  },
}));
