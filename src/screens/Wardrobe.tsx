import { useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { Icon } from '../components/Icon';
import { Empty, GarmentCard, Sheet } from '../components/ui';
import { CATEGORIES, STYLES } from '../lib/catalog';
import { FAMILY_LABEL, NAMED_COLORS, familyOf, type ColorFamily } from '../lib/colors';
import type { CategoryId, StyleId } from '../lib/types';

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export default function Wardrobe() {
  const { garments, open } = useStore();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<CategoryId | 'tout'>('tout');
  const [colors, setColors] = useState<ColorFamily[]>([]);
  const [styles, setStyles] = useState<StyleId[]>([]);
  const [status, setStatus] = useState<'tous' | 'disponible' | 'indisponible'>('tous');
  const [sheet, setSheet] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    garments.forEach((g) => m.set(g.category, (m.get(g.category) ?? 0) + 1));
    return m;
  }, [garments]);
  const famsPresent = useMemo(() => [...new Set(garments.map((g) => familyOf(g.colors[0]?.name ?? '', g.colors[0]?.hex)))], [garments]);

  const list = garments.filter((g) => {
    if (cat !== 'tout' && g.category !== cat) return false;
    if (status !== 'tous' && g.status !== status) return false;
    if (colors.length && !g.colors.some((c) => colors.includes(familyOf(c.name, c.hex)))) return false;
    if (styles.length && !styles.includes(g.style)) return false;
    if (q.trim()) {
      const hay = norm([g.type, g.category, g.material, g.brand, g.reference, g.notes, ...g.colors.map((c) => c.name), g.style].join(' '));
      if (!norm(q).split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  });
  const activeFilters = colors.length + styles.length + (status !== 'tous' ? 1 : 0);

  return (
    <div className="screen">
      <div className="page-head">
        <div>
          <div className="eyebrow">{garments.length} pièce{garments.length > 1 ? 's' : ''}</div>
          <h1 className="display">Mon dressing</h1>
        </div>
        <button className="icon-btn dark" style={{ width: 52, height: 52 }} onClick={() => open({ name: 'ajout' })} aria-label="Ajouter un vêtement"><Icon name="plus" size={24} /></button>
      </div>

      {garments.length === 0 ? (
        <Empty title="Ton dressing t’attend" text="Photographie un vêtement à plat ou sur un cintre, sur un fond clair : je m’occupe du reste."
          action={<div className="stack" style={{ maxWidth: 280, margin: '0 auto' }}>
            <button className="btn block" onClick={() => open({ name: 'ajout' })}><Icon name="camera" size={18} /> Photographier un vêtement</button>
            <button className="btn block light" onClick={() => fileRef.current?.click()}><Icon name="image" size={18} /> Importer plusieurs photos</button>
          </div>} />
      ) : (
        <>
          <div className="row">
            <label className="search grow">
              <span className="sr-only">Rechercher</span>
              <Icon name="search" size={18} />
              <input className="field" type="search" placeholder="Rechercher : pull marine, lin…" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <button className="icon-btn" style={{ width: 50, height: 50, position: 'relative' }} onClick={() => setSheet(true)} aria-label="Filtres">
              <Icon name="filter" />
              {activeFilters > 0 && <span style={{ position: 'absolute', top: 6, right: 6, width: 16, height: 16, borderRadius: 8, background: 'var(--ink)', color: 'var(--bg)', fontSize: 10, display: 'grid', placeItems: 'center' }}>{activeFilters}</span>}
            </button>
          </div>
          <div className="chips" style={{ marginTop: 14 }}>
            <button className={`chip ${cat === 'tout' ? 'on' : ''}`} onClick={() => setCat('tout')}>Tout <span className="count">{garments.length}</span></button>
            {CATEGORIES.filter((c) => counts.get(c.id)).map((c) => (
              <button key={c.id} className={`chip ${cat === c.id ? 'on' : ''}`} onClick={() => setCat(c.id)}>{c.plural} <span className="count">{counts.get(c.id)}</span></button>
            ))}
          </div>
          {list.length ? (
            <div className="grid2" style={{ marginTop: 18 }}>
              {list.map((g, i) => <div key={g.id} style={{ animation: `enter .45s var(--ease) ${Math.min(i, 10) * 0.03}s both` }}><GarmentCard g={g} onClick={() => open({ name: 'vetement', id: g.id })} /></div>)}
            </div>
          ) : (
            <Empty icon="search" title="Aucun résultat" text="Aucune pièce ne correspond à ces critères." action={<button className="btn light small" onClick={() => { setQ(''); setCat('tout'); setColors([]); setStyles([]); setStatus('tous'); }}>Tout afficher</button>} />
          )}
        </>
      )}
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) open({ name: 'ajout', files: f }); }} />

      {sheet && (
        <Sheet title="Filtrer" onClose={() => setSheet(false)}>
          <span className="label" style={{ marginTop: 0 }}>Couleur</span>
          <div className="chips wrap">
            {famsPresent.map((f) => {
              const hex = NAMED_COLORS.find((c) => c.family === f)?.hex;
              const on = colors.includes(f);
              return <button key={f} className={`chip ${on ? 'on' : ''}`} onClick={() => setColors(on ? colors.filter((x) => x !== f) : [...colors, f])}><span className="swatch" style={{ background: hex, width: 14, height: 14 }} />{FAMILY_LABEL[f]}</button>;
            })}
          </div>
          <span className="label">Style</span>
          <div className="chips wrap">
            {STYLES.map((s) => { const on = styles.includes(s.id); return <button key={s.id} className={`chip ${on ? 'on' : ''}`} onClick={() => setStyles(on ? styles.filter((x) => x !== s.id) : [...styles, s.id])}>{s.label}</button>; })}
          </div>
          <span className="label">Disponibilité</span>
          <div className="segmented">
            {(['tous', 'disponible', 'indisponible'] as const).map((s) => <button key={s} className={status === s ? 'on' : ''} onClick={() => setStatus(s)}>{s === 'tous' ? 'Toutes' : s === 'disponible' ? 'Disponibles' : 'Indisponibles'}</button>)}
          </div>
          <div className="row" style={{ marginTop: 26 }}>
            <button className="btn light grow" onClick={() => { setColors([]); setStyles([]); setStatus('tous'); }}>Réinitialiser</button>
            <button className="btn grow" onClick={() => setSheet(false)}>Voir {list.length} pièce{list.length > 1 ? 's' : ''}</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
