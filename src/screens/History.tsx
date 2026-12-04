import { useState } from 'react';
import { useStore } from '../store';
import { Icon } from '../components/Icon';
import { Empty, OutfitBoard, OverlayPage, formatDate } from '../components/ui';
import { OCCASION_BY_ID, WEATHERS } from '../lib/catalog';
import { RATINGS } from '../engine/profile';
import { outOf10 } from '../engine/explain';
import { sortItems } from '../engine/generate';
import type { Garment } from '../lib/types';

type T = 'favoris' | 'historique' | 'portees';

export default function History({ initial = 'historique' }: { initial?: T }) {
  const { outfits, garments, updateOutfit, deleteOutfit, markWorn, goStylist, notify, open } = useStore();
  const [tab, setTab] = useState<T>(initial);
  const list = outfits.filter((o) => (tab === 'favoris' ? o.favorite : tab === 'portees' ? o.wornDates?.length : o.saved || o.rating || o.wornDates?.length));

  return (
    <OverlayPage title="Mes tenues">
      <h1 className="display" style={{ marginTop: 4 }}>Historique <em>&amp; favoris</em></h1>
      <div className="segmented" style={{ marginTop: 18 }}>
        <button className={tab === 'favoris' ? 'on' : ''} onClick={() => setTab('favoris')}>Favoris</button>
        <button className={tab === 'historique' ? 'on' : ''} onClick={() => setTab('historique')}>Enregistrées</button>
        <button className={tab === 'portees' ? 'on' : ''} onClick={() => setTab('portees')}>Portées</button>
      </div>
      {list.length === 0 ? (
        <Empty icon={tab === 'favoris' ? 'heart' : 'history'} title={tab === 'favoris' ? 'Aucun favori' : 'Rien pour l’instant'} text={tab === 'favoris' ? 'Touche le cœur d’une tenue pour la retrouver ici.' : 'Les tenues que tu enregistres, notes ou portes apparaîtront ici.'} />
      ) : (
        <div className="stack section" style={{ marginTop: 20 }}>
          {list.map((o) => {
            const items = sortItems(o.items.map((id) => garments.find((g) => g.id === id)).filter(Boolean) as Garment[]);
            const missing = o.items.length - items.length;
            const r = RATINGS.find((x) => x.id === o.rating);
            const last = o.wornDates?.length ? Math.max(...o.wornDates) : 0;
            return (
              <div key={o.id} className="outfit-card">
                {items.length ? <OutfitBoard items={items} onItem={(g) => open({ name: 'vetement', id: g.id })} /> : <p className="muted small">Les pièces de cette tenue ont été supprimées.</p>}
                <div className="row" style={{ justifyContent: 'space-between', margin: '14px 4px 0', alignItems: 'flex-start' }}>
                  <div className="grow">
                    <div style={{ fontFamily: 'var(--serif)', fontSize: 21, fontWeight: 600, lineHeight: 1.1 }}>{o.title ?? (o.source === 'composition' ? 'Ma composition' : 'Tenue')}</div>
                    <div className="tiny muted" style={{ marginTop: 4 }}>
                      {formatDate(o.createdAt)}{o.occasion && o.occasion !== 'aucune' ? ` · ${OCCASION_BY_ID[o.occasion]?.label}` : ''}{o.weather ? ` · ${WEATHERS.find((w) => w.id === o.weather)?.short}` : ''}
                      {o.wornDates?.length ? ` · portée ${o.wornDates.length}×, dernière le ${formatDate(last)}` : ''}
                    </div>
                    {missing > 0 && <div className="tiny" style={{ color: 'var(--warn)', marginTop: 4 }}>{missing} pièce{missing > 1 ? 's' : ''} supprimée{missing > 1 ? 's' : ''} du dressing</div>}
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    {o.score !== undefined && <span className="tag">{outOf10(o.score)}</span>}
                    {r && <span className="tag">{r.icon} {r.label}</span>}
                  </div>
                </div>
                <div className="row" style={{ marginTop: 14 }}>
                  <button className="btn small grow" disabled={!items.length || missing > 0} onClick={async () => { await markWorn(o); notify('Tenue recréée et notée comme portée aujourd’hui'); }}><Icon name="refresh" size={16} /> La reporter</button>
                  <button className="btn small light" disabled={!items.length} onClick={() => goStylist({ mode: 'composer', compose: items.map((g) => g.id) })} aria-label="Modifier dans le compositeur"><Icon name="wand" size={17} /></button>
                  <button className="btn small light" onClick={() => updateOutfit({ ...o, favorite: !o.favorite, saved: true })} aria-label="Favori"><Icon name="heart" fill={!!o.favorite} size={17} /></button>
                  <button className="btn small light" onClick={async () => { await deleteOutfit(o.id); notify('Tenue retirée'); }} aria-label="Supprimer"><Icon name="trash" size={17} /></button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </OverlayPage>
  );
}
