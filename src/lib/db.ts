// Stockage 100 % local (IndexedDB). Rien n'est envoyé sur un serveur.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Garment, Outfit, StyleProfile } from './types';

interface PhotoRecord { id: string; type: string; data: ArrayBuffer }

interface StylistDB extends DBSchema {
  garments: { key: string; value: Garment };
  photos: { key: string; value: PhotoRecord };
  outfits: { key: string; value: Outfit; indexes: { createdAt: number } };
  kv: { key: string; value: unknown };
}

let dbp: Promise<IDBPDatabase<StylistDB>> | null = null;

export function db() {
  if (!dbp) {
    dbp = openDB<StylistDB>('mon-styliste', 1, {
      upgrade(d) {
        d.createObjectStore('garments', { keyPath: 'id' });
        d.createObjectStore('photos', { keyPath: 'id' });
        const o = d.createObjectStore('outfits', { keyPath: 'id' });
        o.createIndex('createdAt', 'createdAt');
        d.createObjectStore('kv');
      },
    });
  }
  return dbp;
}

/** Demande au navigateur de ne pas effacer les données en cas de manque d'espace. */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch { /* facultatif */ }
}

// ———————————— Photos (stockées en ArrayBuffer : plus robuste sur Safari iOS)

const urlCache = new Map<string, string>();

export async function putPhoto(id: string, blob: Blob) {
  const data = await blob.arrayBuffer();
  await (await db()).put('photos', { id, type: blob.type || 'image/jpeg', data });
  const old = urlCache.get(id);
  if (old) { URL.revokeObjectURL(old); urlCache.delete(id); }
}

export async function getPhotoBlob(id: string): Promise<Blob | null> {
  const r = await (await db()).get('photos', id);
  return r ? new Blob([r.data], { type: r.type }) : null;
}

export async function photoUrl(id: string): Promise<string | null> {
  const cached = urlCache.get(id);
  if (cached) return cached;
  const b = await getPhotoBlob(id);
  if (!b) return null;
  const url = URL.createObjectURL(b);
  urlCache.set(id, url);
  return url;
}

export async function deletePhoto(id: string) {
  await (await db()).delete('photos', id);
  const u = urlCache.get(id);
  if (u) { URL.revokeObjectURL(u); urlCache.delete(id); }
}

// ———————————— Vêtements

export async function listGarments() { return (await db()).getAll('garments'); }
export async function saveGarment(g: Garment) { await (await db()).put('garments', g); }
export async function removeGarment(g: Garment) {
  const d = await db();
  await d.delete('garments', g.id);
  await deletePhoto(g.photoId);
  await deletePhoto(g.thumbId);
}

// ———————————— Tenues

export async function listOutfits() {
  const all = await (await db()).getAllFromIndex('outfits', 'createdAt');
  return all.reverse();
}
export async function saveOutfit(o: Outfit) { await (await db()).put('outfits', o); }
export async function removeOutfit(id: string) { await (await db()).delete('outfits', id); }

// ———————————— Clé / valeur

export async function kvGet<T>(key: string): Promise<T | undefined> {
  return (await (await db()).get('kv', key)) as T | undefined;
}
export async function kvSet(key: string, value: unknown) { await (await db()).put('kv', value, key); }

export async function wipeAll() {
  const d = await db();
  await Promise.all([d.clear('garments'), d.clear('photos'), d.clear('outfits'), d.clear('kv')]);
  urlCache.forEach((u) => URL.revokeObjectURL(u));
  urlCache.clear();
}

// ———————————— Sauvegarde / restauration

export interface BackupFile {
  app: 'mon-styliste';
  version: 1;
  exportedAt: string;
  garments: Garment[];
  outfits: Outfit[];
  profile?: StyleProfile;
  photos: { id: string; type: string; base64: string }[];
}

function bufToB64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function b64ToBuf(b64: string) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out.buffer;
}

export async function exportAll(): Promise<Blob> {
  const d = await db();
  const [garments, outfits, photos, profile] = await Promise.all([
    d.getAll('garments'), d.getAll('outfits'), d.getAll('photos'), d.get('kv', 'profile'),
  ]);
  const file: BackupFile = {
    app: 'mon-styliste', version: 1, exportedAt: new Date().toISOString(),
    garments, outfits, profile: profile as StyleProfile | undefined,
    photos: photos.map((p) => ({ id: p.id, type: p.type, base64: bufToB64(p.data) })),
  };
  return new Blob([JSON.stringify(file)], { type: 'application/json' });
}

const isStr = (v: unknown): v is string => typeof v === 'string';
const ID_RE = /^[\w-]{6,64}$/;

/** Validation stricte d'un fichier de sauvegarde avant toute écriture. */
export function validateBackup(raw: unknown): BackupFile {
  const f = raw as BackupFile;
  if (!f || f.app !== 'mon-styliste' || f.version !== 1) throw new Error('format');
  if (!Array.isArray(f.garments) || !Array.isArray(f.outfits) || !Array.isArray(f.photos)) throw new Error('format');
  for (const g of f.garments) {
    if (!g || !isStr(g.id) || !ID_RE.test(g.id) || !isStr(g.category) || !isStr(g.photoId) || !Array.isArray(g.colors)) throw new Error('garment');
  }
  for (const o of f.outfits) if (!o || !isStr(o.id) || !Array.isArray(o.items)) throw new Error('outfit');
  for (const p of f.photos) {
    if (!p || !isStr(p.id) || !isStr(p.base64) || !/^image\/(jpeg|png|webp)$/.test(p.type)) throw new Error('photo');
  }
  return f;
}

export async function importAll(text: string, mode: 'merge' | 'replace') {
  const f = validateBackup(JSON.parse(text));
  const d = await db();
  if (mode === 'replace') await wipeAll();
  const tx = d.transaction(['garments', 'photos', 'outfits', 'kv'], 'readwrite');
  for (const p of f.photos) await tx.objectStore('photos').put({ id: p.id, type: p.type, data: b64ToBuf(p.base64) });
  for (const g of f.garments) await tx.objectStore('garments').put(g);
  for (const o of f.outfits) await tx.objectStore('outfits').put(o);
  if (f.profile && (mode === 'replace' || !(await tx.objectStore('kv').get('profile')))) await tx.objectStore('kv').put(f.profile, 'profile');
  await tx.done;
  return { garments: f.garments.length, outfits: f.outfits.length };
}
