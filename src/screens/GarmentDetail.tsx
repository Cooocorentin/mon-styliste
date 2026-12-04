import { useState } from 'react';
import { useStore } from '../store';
import { Icon } from '../components/Icon';
import { OverlayPage, Photo, Sheet, cap, formatDate } from '../components/ui';
import { CATEGORY_BY_ID, FITS, OCCASION_BY_ID, PATTERNS, SEASONS, STYLE_LABEL } from '../lib/catalog';

export default function GarmentDetail({ id }: { id: string }) {
  const { garments, outfits, upsertGarment, deleteGarment, open, close, goStylist, notify } = useStore();
  const g = garments.find((x) => x.id === id);
  const [confirm, setConfirm] = useState(false);
  if (!g) return <OverlayPage><p className="muted">Cette pièce n’existe plus.</p></OverlayPage>;
  const used = outfits.filter((o) => o.items.includes(g.id)).length;
  const original = g.duplicateOf ? garments.find((x) => x.id === g.duplicateOf) : undefined;
  const rows: [string, string][] = [
    ['Catégorie', CATEGORY_BY_ID[g.category].label],
    ['Matière', cap(g.material)],
    ['Coupe', FITS.find((f) => f.id === g.fit)?.label ?? ''],
    ['Style', STYLE_LABEL[g.style]],
    ['Motif', PATTERNS.find((p) => p.id === g.pattern)?.label ?? ''],
    ['Saisons', g.seasons.map((s) => SEASONS.find((x) => x.id === s)?.label).join(', ') || '—'],
    ['Occasions', g.occasions.map((o) => OCCASION_BY_ID[o]?.label).filter(Boolean).join(', ') || '—'],
  ];
  if (g.brand) rows.push(['Marque', g.brand]);
  if (g.reference) rows.push(['Référence', g.reference]);

  return (
    <OverlayPage right={<button className="icon-btn" onClick={() => open({ name: 'edition', id: g.id })} aria-label="Modifier"><Icon name="edit" size={20} /></button>}>
      <div style={{ borderRadius: 26, overflow: 'hidden', boxShadow: 'var(--shadow)' }}>
        <Photo id={g.photoId} v={g.updatedAt} className="r45" alt={g.type} />
      </div>
      <div style={{ marginTop: 20 }}>
        <div className="eyebrow">{CATEGORY_BY_ID[g.category].label}{g.status === 'indisponible' ? ' · indisponible' : ''}</div>
        <h1 className="display" style={{ fontSize: 34 }}>{cap(g.type)} <em>{g.colors[0]?.name}</em></h1>
        <div className="row" style={{ marginTop: 12, gap: 8 }}>
          {g.colors.map((c, i) => <span key={i} className="tag"><span className="swatch" style={{ background: c.hex, width: 12, height: 12 }} />{c.name}</span>)}
        </div>
      </div>

      <div className="row" style={{ marginTop: 22, gap: 10 }}>
        <button className="btn grow" onClick={() => goStylist({ mode: 'trouver', request: { mustInclude: [g.id] }, autoRun: true })}><Icon name="sparkle" size={18} /> Créer une tenue avec</button>
        <button className="btn light" onClick={() => goStylist({ mode: 'composer', compose: [g.id] })} aria-label="Composer avec cette pièce"><Icon name="wand" size={18} /></button>
      </div>

      <div className="card-flat section" style={{ padding: '6px 18px' }}>
        {rows.map(([k, v]) => (
          <div key={k} className="row" style={{ justifyContent: 'space-between', padding: '12px 0', borderTop: k === 'Catégorie' ? 0 : '1px solid var(--line)', fontSize: 14 }}>
            <span className="muted">{k}</span><span style={{ textAlign: 'right', maxWidth: '62%' }}>{v}</span>
          </div>
        ))}
      </div>

      <div className="grid2 section" style={{ marginTop: 16 }}>
        <div className="card-flat"><div style={{ fontFamily: 'var(--serif)', fontSize: 30, fontWeight: 600 }}>{g.wornCount}</div><div className="small muted">fois portée{g.lastWorn ? ` · dernière le ${formatDate(g.lastWorn)}` : ''}</div></div>
        <div className="card-flat"><div style={{ fontFamily: 'var(--serif)', fontSize: 30, fontWeight: 600 }}>{used}</div><div className="small muted">tenue{used > 1 ? 's' : ''} enregistrée{used > 1 ? 's' : ''}</div></div>
      </div>
      {g.notes && <p className="small" style={{ marginTop: 16, whiteSpace: 'pre-wrap' }}>{g.notes}</p>}
      {original && <div className="banner" style={{ marginTop: 16 }}>Doublon de ton {original.type} {original.colors[0]?.name} : je ne proposerai jamais les deux ensemble.</div>}

      <div className="stack section">
        <button className="btn block light" onClick={async () => {
          const status = g.status === 'disponible' ? 'indisponible' : 'disponible';
          await upsertGarment({ ...g, status, updatedAt: Date.now() });
          notify(status === 'indisponible' ? 'Mise de côté : je ne la proposerai plus pour l’instant' : 'De nouveau disponible');
        }}>{g.status === 'disponible' ? 'Marquer indisponible (pressing, prêt…)' : 'Marquer de nouveau disponible'}</button>
        <button className="btn block ghost" onClick={() => open({ name: 'edition', id: g.id })}><Icon name="edit" size={18} /> Modifier la fiche ou la photo</button>
        <button className="btn block ghost" style={{ color: '#8a3a2a' }} onClick={() => setConfirm(true)}><Icon name="trash" size={18} /> Supprimer</button>
      </div>

      {confirm && (
        <Sheet title="Supprimer cette pièce ?" onClose={() => setConfirm(false)}>
          <p className="muted" style={{ marginTop: 0 }}>La photo et la fiche seront effacées de ton iPhone. Les tenues enregistrées qui l’utilisaient perdront cette pièce.</p>
          <div className="row" style={{ marginTop: 18 }}>
            <button className="btn light grow" onClick={() => setConfirm(false)}>Annuler</button>
            <button className="btn danger grow" onClick={async () => { await deleteGarment(g.id); setConfirm(false); close(); notify('Pièce supprimée'); }}>Supprimer</button>
          </div>
        </Sheet>
      )}
    </OverlayPage>
  );
}
