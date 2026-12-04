import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { Icon } from '../components/Icon';
import { OverlayPage, Photo, Sheet } from '../components/ui';
import { CATEGORIES, CATEGORY_BY_ID, FITS, MATERIALS, OCCASIONS, PATTERNS, SEASONS, STYLES, defaultsFor } from '../lib/catalog';
import { NAMED_COLORS, deltaE, hexToLab } from '../lib/colors';
import { analyzeGarment, preparePhoto, uid, type GarmentAnalysis } from '../lib/image';
import { putPhoto } from '../lib/db';
import type { CategoryId, Garment, GarmentColor } from '../lib/types';

type Draft = Omit<Garment, 'id' | 'createdAt' | 'updatedAt' | 'photoId' | 'thumbId' | 'wornCount'>;

const ANALYSE_MSGS = ['J’observe la pièce…', 'Je lis les couleurs…', 'J’étudie la silhouette…', 'Je prépare la fiche…'];

function suggestOccasions(formality: number) {
  return OCCASIONS.filter((o) => o.id !== 'aucune' && Math.abs(o.formality - formality) <= 1.1).map((o) => o.id);
}

function draftFrom(a: GarmentAnalysis): Draft {
  const d = defaultsFor(a.category);
  return {
    category: a.category, type: d.type, colors: a.colors.length ? a.colors : [{ hex: '#8b8b8b', name: 'gris', ratio: 1 }],
    material: a.material ?? d.material, fit: 'droite', style: d.style, pattern: a.pattern, formality: d.formality, warmth: d.warmth,
    seasons: d.seasons, occasions: suggestOccasions(d.formality), status: 'disponible',
  };
}

export default function AddGarment({ files, editId }: { files?: File[]; editId?: string }) {
  const { garments, upsertGarment, close, notify } = useStore();
  const editing = editId ? garments.find((g) => g.id === editId) : undefined;
  const [queue, setQueue] = useState<File[]>(files ?? []);
  const [stage, setStage] = useState<'choix' | 'analyse' | 'fiche'>(editing ? 'fiche' : 'choix');
  const [preview, setPreview] = useState<string | null>(null);
  const [blobs, setBlobs] = useState<{ photo: Blob; thumb: Blob } | null>(null);
  const [analysis, setAnalysis] = useState<GarmentAnalysis | null>(null);
  const [draft, setDraft] = useState<Draft | null>(editing ? { ...editing } : null);
  const [error, setError] = useState<string | null>(null);
  const [dup, setDup] = useState<Garment | null>(null);
  const [colorSheet, setColorSheet] = useState<number | null>(null);
  const [done, setDone] = useState(0);
  const camRef = useRef<HTMLInputElement>(null);
  const galRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function process(file: File) {
    if (!file.type.startsWith('image/') && !/\.(heic|heif|jpe?g|png|webp)$/i.test(file.name)) { setError('Ce fichier n’est pas une photo.'); return; }
    if (file.size > 40 * 1024 * 1024) { setError('Cette photo est trop lourde (plus de 40 Mo).'); return; }
    setError(null);
    setStage('analyse');
    setPreview(URL.createObjectURL(file));
    const started = Date.now();
    try {
      const { src, photo, thumb } = await preparePhoto(file);
      await new Promise((r) => setTimeout(r, 30));
      const a = analyzeGarment(src);
      await new Promise((r) => setTimeout(r, Math.max(0, 1100 - (Date.now() - started))));
      setBlobs({ photo, thumb });
      setAnalysis(a);
      setDraft(draftFrom(a));
      setStage('fiche');
    } catch {
      setStage('choix');
      setError('Je n’ai pas réussi à lire cette photo. Essaie avec une autre image (format JPEG ou PNG).');
    }
  }

  useEffect(() => { if (queue.length && stage === 'choix' && !editing) process(queue[0]); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  async function replacePhoto(file: File) {
    if (!editing) return;
    try {
      const { src, photo, thumb } = await preparePhoto(file);
      const a = analyzeGarment(src);
      await putPhoto(editing.photoId, photo);
      await putPhoto(editing.thumbId, thumb);
      setDraft((d) => d && { ...d, colors: a.colors.length ? a.colors : d.colors });
      await upsertGarment({ ...editing, updatedAt: Date.now() });
      notify('Photo remplacée. Vérifie les couleurs détectées.');
    } catch { notify('Impossible de lire cette photo.'); }
  }

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));

  function changeCategory(c: CategoryId) {
    if (!draft) return;
    const d = defaultsFor(c);
    setDraft({ ...draft, category: c, type: d.type, material: d.material, style: d.style, formality: d.formality, warmth: d.warmth, seasons: d.seasons, occasions: suggestOccasions(d.formality) });
  }
  function changeType(t: string) {
    if (!draft) return;
    const d = defaultsFor(draft.category, t);
    setDraft({ ...draft, type: t, material: d.material, style: d.style, formality: d.formality, warmth: d.warmth, seasons: d.seasons, occasions: suggestOccasions(d.formality) });
  }

  async function save(asDuplicateOf?: string, skipDupCheck = false) {
    if (!draft) return;
    const clean: Draft = {
      ...draft,
      type: draft.type.trim().slice(0, 60) || CATEGORY_BY_ID[draft.category].types[0],
      brand: draft.brand?.trim().slice(0, 60) || undefined,
      reference: draft.reference?.trim().slice(0, 80) || undefined,
      notes: draft.notes?.trim().slice(0, 500) || undefined,
      formality: Math.min(5, Math.max(1, draft.formality)), warmth: Math.min(5, Math.max(0, draft.warmth)),
    };
    if (editing) {
      await upsertGarment({ ...editing, ...clean, updatedAt: Date.now() });
      notify('Fiche mise à jour');
      close();
      return;
    }
    if (!blobs) return;
    if (!skipDupCheck) {
      const similar = garments.find((g) => g.category === clean.category && g.type === clean.type && g.colors[0] && clean.colors[0] && deltaE(hexToLab(g.colors[0].hex), hexToLab(clean.colors[0].hex)) < 9);
      if (similar) { setDup(similar); return; }
    }
    const id = uid();
    const photoId = `${id}-p`, thumbId = `${id}-t`;
    try {
      await putPhoto(photoId, blobs.photo);
      await putPhoto(thumbId, blobs.thumb);
      await upsertGarment({ ...clean, id, photoId, thumbId, createdAt: Date.now(), updatedAt: Date.now(), wornCount: 0, duplicateOf: asDuplicateOf });
    } catch {
      notify('L’enregistrement a échoué : l’espace de stockage est peut-être plein.');
      return;
    }
    setDup(null);
    setDone((n) => n + 1);
    const rest = queue.slice(1);
    setQueue(rest);
    if (rest.length) { process(rest[0]); }
    else { notify(done + 1 > 1 ? `${done + 1} pièces ajoutées à ton dressing` : 'Ajouté à ton dressing'); close(); }
  }

  // ————————————————————————— Rendu
  if (stage === 'choix') {
    return (
      <OverlayPage title="Nouveau vêtement">
        <h1 className="display" style={{ marginTop: 10 }}>Ajoute une pièce <em>à ton dressing.</em></h1>
        <p className="muted" style={{ marginTop: 12 }}>Pour une analyse plus juste : vêtement à plat ou sur cintre, bien éclairé, sur un fond uni et clair.</p>
        {error && <div className="banner" style={{ marginTop: 18, background: '#f3e4dc' }}>{error}</div>}
        <div className="stack" style={{ marginTop: 28 }}>
          <button className="card-dark pressable" style={{ textAlign: 'left', width: '100%', display: 'flex', alignItems: 'center', gap: 16 }} onClick={() => camRef.current?.click()}>
            <span style={{ width: 52, height: 52, borderRadius: '50%', background: '#f6f3ee', color: 'var(--ink)', display: 'grid', placeItems: 'center' }}><Icon name="camera" /></span>
            <span className="grow"><span style={{ fontFamily: 'var(--serif)', fontSize: 24, fontWeight: 600 }}>Prendre une photo</span><br /><span className="small muted">avec l’appareil photo</span></span>
          </button>
          <button className="card pressable" style={{ textAlign: 'left', width: '100%', display: 'flex', alignItems: 'center', gap: 16 }} onClick={() => galRef.current?.click()}>
            <span style={{ width: 52, height: 52, borderRadius: '50%', background: 'var(--bg-2)', display: 'grid', placeItems: 'center' }}><Icon name="image" /></span>
            <span className="grow"><span style={{ fontFamily: 'var(--serif)', fontSize: 24, fontWeight: 600 }}>Importer depuis la galerie</span><br /><span className="small muted">une ou plusieurs photos à la fois</span></span>
          </button>
        </div>
        <div className="banner" style={{ marginTop: 26 }}><Icon name="lock" size={20} /><span>L’analyse se fait directement sur ton iPhone. Tes photos ne sont jamais envoyées sur Internet.</span></div>
        <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setQueue([f]); process(f); } }} />
        <input ref={galRef} type="file" accept="image/*" multiple hidden onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) { setQueue(f); process(f[0]); } }} />
      </OverlayPage>
    );
  }

  if (stage === 'analyse') {
    return (
      <OverlayPage title="Analyse">
        <div className="scan" style={{ marginTop: 10 }}>{preview && <img src={preview} alt="" />}</div>
        <AnalysisText />
      </OverlayPage>
    );
  }

  if (!draft) return null;
  const cat = CATEGORY_BY_ID[draft.category];
  const total = queue.length + done;

  return (
    <OverlayPage title={editing ? 'Modifier la fiche' : total > 1 ? `Pièce ${done + 1} sur ${total}` : 'Vérifie la fiche'}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'flex-end' }}>
        <div style={{ width: 128, flex: 'none' }}>
          {editing ? <Photo id={editing.thumbId} v={editing.updatedAt} className="r45" /> : preview && <div className="ph" style={{ borderRadius: 18, aspectRatio: '4/5' }}><img src={preview} alt="" /></div>}
        </div>
        <div className="grow">
          {analysis && !editing && (
            <div className="small muted" style={{ marginBottom: 8 }}>
              {analysis.confidence >= 0.55 ? 'Je pense avoir reconnu la pièce.' : 'Vérifie la catégorie ci-dessous, je ne suis pas certain.'}
              {analysis.hint && <><br /><span className="tiny">{analysis.hint}</span></>}
            </div>
          )}
          <div className="eyebrow">{cat.label}</div>
          <div style={{ fontFamily: 'var(--serif)', fontSize: 26, fontWeight: 600, lineHeight: 1.05 }}>{draft.type.charAt(0).toUpperCase() + draft.type.slice(1)} {draft.colors[0]?.name}</div>
          {editing && <button className="link" style={{ marginTop: 8 }} onClick={() => replaceRef.current?.click()}>Remplacer la photo</button>}
        </div>
      </div>
      <input ref={replaceRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) replacePhoto(f); }} />

      <span className="label">Catégorie</span>
      <div className="chips">
        {CATEGORIES.map((c) => <button key={c.id} className={`chip ${draft.category === c.id ? 'on' : ''}`} onClick={() => changeCategory(c.id)}>{c.label}</button>)}
      </div>

      <span className="label">Type</span>
      <div className="chips wrap">
        {[...new Set([...cat.types, ...(cat.types.includes(draft.type) ? [] : [draft.type])])].map((t) => <button key={t} className={`chip ${draft.type === t ? 'on' : ''}`} onClick={() => changeType(t)}>{t}</button>)}
      </div>

      <span className="label">Couleurs</span>
      <div className="row wrap" style={{ gap: 10 }}>
        {draft.colors.map((c, i) => (
          <button key={i} className="chip" onClick={() => setColorSheet(i)} style={i === 0 ? { boxShadow: 'inset 0 0 0 1.5px var(--ink)' } : undefined}>
            <span className="swatch" style={{ background: c.hex, width: 18, height: 18 }} />{c.name}{i === 0 && <span className="count">principale</span>}
          </button>
        ))}
        {draft.colors.length < 3 && <button className="chip soft" onClick={() => setColorSheet(draft.colors.length)}><Icon name="plus" size={16} /> Ajouter</button>}
      </div>

      <span className="label">Matière apparente</span>
      <div className="chips">{MATERIALS.map((m) => <button key={m} className={`chip ${draft.material === m ? 'on' : ''}`} onClick={() => set('material', m)}>{m}</button>)}</div>

      <span className="label">Coupe</span>
      <div className="segmented">{FITS.map((f) => <button key={f.id} className={draft.fit === f.id ? 'on' : ''} onClick={() => set('fit', f.id)}>{f.label}</button>)}</div>

      <span className="label">Style</span>
      <div className="chips">{STYLES.map((s) => <button key={s.id} className={`chip ${draft.style === s.id ? 'on' : ''}`} onClick={() => set('style', s.id)}>{s.label}</button>)}</div>

      <span className="label">Motif</span>
      <div className="chips">{PATTERNS.map((p) => <button key={p.id} className={`chip ${draft.pattern === p.id ? 'on' : ''}`} onClick={() => set('pattern', p.id)}>{p.label}</button>)}</div>

      <span className="label">Saisons</span>
      <div className="chips wrap">{SEASONS.map((s) => { const on = draft.seasons.includes(s.id); return <button key={s.id} className={`chip ${on ? 'on' : ''}`} onClick={() => set('seasons', on ? draft.seasons.filter((x) => x !== s.id) : [...draft.seasons, s.id])}>{s.label}</button>; })}</div>

      <span className="label">Occasions adaptées</span>
      <div className="chips wrap">{OCCASIONS.filter((o) => o.id !== 'aucune').map((o) => { const on = draft.occasions.includes(o.id); return <button key={o.id} className={`chip ${on ? 'on' : ''}`} onClick={() => set('occasions', on ? draft.occasions.filter((x) => x !== o.id) : [...draft.occasions, o.id])}>{o.label}</button>; })}</div>

      <span className="label">Niveau d’élégance</span>
      <input type="range" min={1} max={5} step={0.1} value={draft.formality} onChange={(e) => set('formality', Number(e.target.value))} aria-label="Niveau d’élégance" />
      <div className="row tiny muted" style={{ justifyContent: 'space-between' }}><span>Très décontracté</span><span>Très habillé</span></div>

      <span className="label">Chaleur</span>
      <input type="range" min={0} max={5} step={0.1} value={draft.warmth} onChange={(e) => set('warmth', Number(e.target.value))} aria-label="Chaleur" />
      <div className="row tiny muted" style={{ justifyContent: 'space-between' }}><span>Très léger</span><span>Très chaud</span></div>

      <span className="label">Marque et référence <span style={{ textTransform: 'none', letterSpacing: 0 }}>(si tu les connais)</span></span>
      <div className="stack">
        <input className="field" placeholder="Marque" value={draft.brand ?? ''} onChange={(e) => set('brand', e.target.value)} />
        <input className="field" placeholder="Référence" value={draft.reference ?? ''} onChange={(e) => set('reference', e.target.value)} />
        <textarea className="field" placeholder="Notes (taille, retouches, entretien…)" value={draft.notes ?? ''} onChange={(e) => set('notes', e.target.value)} />
      </div>

      <div className="sticky-foot">
        <button className="btn block" onClick={() => save()}><Icon name="check" size={18} /> {editing ? 'Enregistrer' : queue.length > 1 ? 'Valider et continuer' : 'Ajouter à mon dressing'}</button>
      </div>

      {colorSheet !== null && (
        <Sheet title="Choisir la couleur" onClose={() => setColorSheet(null)}>
          <div className="grid3" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
            {NAMED_COLORS.map((c) => (
              <button key={c.name} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, fontSize: 11.5, padding: '6px 0' }}
                onClick={() => {
                  const next: GarmentColor[] = [...draft.colors];
                  next[colorSheet] = { hex: c.hex, name: c.name, ratio: next[colorSheet]?.ratio ?? 0.2 };
                  set('colors', next); setColorSheet(null);
                }}>
                <span className={`swatch lg ${draft.colors[colorSheet]?.name === c.name ? 'on' : ''}`} style={{ background: c.hex }} />{c.name}
              </button>
            ))}
          </div>
          {colorSheet < draft.colors.length && (
            <div className="row" style={{ marginTop: 18 }}>
              {colorSheet > 0 && <button className="btn light grow small" onClick={() => { const c = [...draft.colors]; const [x] = c.splice(colorSheet, 1); set('colors', [x, ...c]); setColorSheet(null); }}>Principale</button>}
              {draft.colors.length > 1 && <button className="btn light grow small" onClick={() => { set('colors', draft.colors.filter((_, i) => i !== colorSheet)); setColorSheet(null); }}>Retirer</button>}
            </div>
          )}
        </Sheet>
      )}

      {dup && (
        <Sheet title="Pièce déjà présente ?" onClose={() => setDup(null)}>
          <div className="row" style={{ gap: 14 }}>
            <div style={{ width: 90 }}><Photo id={dup.thumbId} className="r45" /></div>
            <p className="grow" style={{ margin: 0 }}>Cette pièce ressemble beaucoup à ton <b>{dup.type} {dup.colors[0]?.name}</b>. Est-ce le même vêtement ?</p>
          </div>
          <div className="stack" style={{ marginTop: 20 }}>
            <button className="btn block" onClick={() => save(undefined, true)}>Non, c’est une autre pièce</button>
            <button className="btn block light" onClick={() => save(dup.id, true)}>J’en ai deux exemplaires (doublon)</button>
            <button className="btn block ghost" onClick={() => { setDup(null); const rest = queue.slice(1); setQueue(rest); if (rest.length) process(rest[0]); else close(); }}>Oui, ne pas l’ajouter</button>
          </div>
        </Sheet>
      )}
    </OverlayPage>
  );
}

function AnalysisText() {
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((x) => Math.min(x + 1, ANALYSE_MSGS.length - 1)), 330); return () => clearInterval(t); }, []);
  return <p key={i} className="center" style={{ fontFamily: 'var(--serif)', fontStyle: 'italic', fontSize: 22, marginTop: 24, animation: 'fade .4s both' }}>{ANALYSE_MSGS[i]}</p>;
}
