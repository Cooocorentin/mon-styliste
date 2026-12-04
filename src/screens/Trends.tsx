import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import { Icon } from '../components/Icon';
import { Photo, formatDate } from '../components/ui';
import { currentSeason, SEASONS } from '../lib/catalog';
import { DIRECTIONS } from '../trends/data';
import { loadNews, matchTrends, type TrendsFeed } from '../trends/service';

export default function Trends() {
  const { garments, profile, goStylist, open } = useStore();
  const season = currentSeason();
  const [feed, setFeed] = useState<TrendsFeed | null>(null);
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showMatches, setShowMatches] = useState(false);

  async function refresh(force = false) {
    setLoading(true);
    const r = await loadNews(force);
    setFeed(r.feed); setOffline(r.offline); setLoading(false);
  }
  useEffect(() => { refresh(); }, []);

  const matches = useMemo(() => matchTrends(garments, season, profile.dislikedColors), [garments, season, profile.dislikedColors]);
  const seasonal = DIRECTIONS.filter((d) => d.seasons.includes(season));
  const seasonLabel = SEASONS.find((s) => s.id === season)?.label.toLowerCase();

  return (
    <div className="screen">
      <div className="page-head">
        <div>
          <div className="eyebrow">Mode masculine · {seasonLabel} {new Date().getFullYear()}</div>
          <h1 className="display">Tendances</h1>
        </div>
      </div>

      <button className="card-dark pressable" style={{ width: '100%', textAlign: 'left' }} onClick={() => setShowMatches(true)}>
        <span className="eyebrow" style={{ color: 'rgba(246,243,238,.6)' }}>Question au styliste</span>
        <span style={{ display: 'block', fontFamily: 'var(--serif)', fontSize: 25, fontWeight: 500, lineHeight: 1.1, marginTop: 6 }}>Quelles tendances puis-je adopter avec ce que je possède déjà&nbsp;?</span>
      </button>

      {showMatches && (
        <div className="bubble-ai section" style={{ marginTop: 16 }}>
          <div className="who"><span className="avatar">S</span>Le styliste</div>
          {garments.length === 0 ? <p style={{ margin: 0 }}>Ajoute d’abord tes vêtements, je te dirai ensuite lesquels suivent les tendances.</p> : (
            <>
              <p style={{ margin: '0 0 6px', fontSize: 14.5 }}>Voici les directions les plus accessibles avec ton dressing. Je ne les impose jamais : elles viennent seulement nuancer mes propositions.</p>
              {matches.filter((m) => m.pieces.length).slice(0, 3).map((m) => (
                <div key={m.trend.id} style={{ padding: '14px 0', borderTop: '1px solid var(--line)' }}>
                  <div className="row" style={{ justifyContent: 'space-between' }}><b>{m.trend.title}</b><span className="tag">{Math.round(m.coverage * 100)} %</span></div>
                  <p className="small muted" style={{ margin: '4px 0 10px' }}>{m.trend.tip}</p>
                  <div className="board-mini">{m.pieces.slice(0, 5).map((g) => <button key={g.id} onClick={() => open({ name: 'vetement', id: g.id })}><Photo id={g.thumbId} v={g.updatedAt} /></button>)}</div>
                  <button className="link" style={{ marginTop: 10 }} onClick={() => goStylist({ mode: 'trouver', request: { mustInclude: [m.pieces[0].id] }, autoRun: true })}>Créer une tenue dans cet esprit →</button>
                </div>
              ))}
              {!matches.some((m) => m.pieces.length) && <p className="small muted">Ton dressing ne recoupe pas encore ces directions. Ce n’est pas un problème : ton style passe avant les tendances.</p>}
            </>
          )}
        </div>
      )}

      <div className="section">
        <div className="section-head"><h2 className="h2">Repères de saison</h2><span className="tiny muted">Sélection MON STYLISTE</span></div>
        <div className="carousel">
          {seasonal.map((t) => (
            <div key={t.id} className="trend-card">
              <div className="band">{t.swatches.map((s) => <i key={s} style={{ background: s }} />)}</div>
              <div className="body">
                <div className="eyebrow">{t.kicker}</div>
                <h3 style={{ fontFamily: 'var(--serif)', fontSize: 24, fontWeight: 600, margin: '4px 0 8px', lineHeight: 1.1 }}>{t.title}</h3>
                <p className="small" style={{ margin: 0, color: 'var(--ink-2)' }}>{t.summary}</p>
                <p className="small muted" style={{ margin: '10px 0 0' }}><b style={{ color: 'var(--ink)' }}>Conseil · </b>{t.tip}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h2 className="h2">Actualités</h2>
          <button className="icon-btn" style={{ width: 38, height: 38 }} onClick={() => refresh(true)} aria-label="Actualiser"><Icon name="refresh" size={18} /></button>
        </div>
        {offline && <div className="banner" style={{ marginBottom: 12 }}><Icon name="eye" size={18} /><span>Tu sembles hors connexion. {feed?.items.length ? 'J’affiche les dernières actualités enregistrées.' : 'Les actualités s’afficheront dès ton retour en ligne.'}</span></div>}
        {loading && !feed ? (
          <div className="stack">{[0, 1, 2].map((i) => <div key={i} className="shimmer" style={{ height: 70, borderRadius: 14 }} />)}</div>
        ) : feed?.items.length ? (
          <div className="card-flat" style={{ padding: '4px 18px' }}>
            {feed.items.slice(0, 15).map((n) => (
              <a key={n.link} className="news" href={n.link} target="_blank" rel="noopener noreferrer nofollow">
                <div className="tiny muted">{n.source} · {formatDate(n.date)}</div>
                <div className="t">{n.title}</div>
                {n.excerpt && <div className="small muted" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{n.excerpt}</div>}
              </a>
            ))}
          </div>
        ) : !offline && (
          <div className="card-flat small muted">Aucune actualité pour le moment. Le fil est mis à jour automatiquement une fois par jour depuis des flux publics de magazines de mode.</div>
        )}
        {feed?.updatedAt && <p className="tiny muted" style={{ marginTop: 10 }}>Mis à jour le {formatDate(feed.updatedAt, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} · titres et liens issus de flux RSS publics, articles à lire chez leurs éditeurs.</p>}
      </div>
    </div>
  );
}
