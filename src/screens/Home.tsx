import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import { Icon } from '../components/Icon';
import { OutfitBoard, ScoreRing } from '../components/ui';
import { generateOutfits } from '../engine/generate';
import { makeContext, defaultWeather } from '../engine/context';
import { kvGet, kvSet } from '../lib/db';
import { slotOf } from '../engine/score';
import { WEATHERS } from '../lib/catalog';
import type { Weather } from '../lib/types';

function greeting(name: string) {
  const h = new Date().getHours();
  const hello = h < 5 ? 'Bonsoir' : h < 18 ? 'Bonjour' : 'Bonsoir';
  return name ? `${hello} ${name},` : `${hello},`;
}

export default function Home() {
  const { garments, outfits, profile, goStylist, setTab, open } = useStore();
  const [daily, setDaily] = useState<{ ids: string[]; weather: Weather; title: string; total: number } | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const available = garments.filter((g) => g.status === 'disponible');
  const ready = available.some((g) => ['base', 'mid'].includes(slotOf(g))) && available.some((g) => slotOf(g) === 'bottom');

  useEffect(() => {
    if (!ready) { setDaily(null); return; }
    let alive = true;
    (async () => {
      const cached = await kvGet<{ date: string; ids: string[]; weather: Weather; title: string; total: number }>('daily');
      const valid = cached && cached.date === today && cached.ids.every((id) => available.some((g) => g.id === id));
      if (valid) { if (alive) setDaily(cached); return; }
      const weather = defaultWeather();
      const req = { occasion: 'aucune', weather, seed: Number(today.replace(/-/g, '')) };
      const res = generateOutfits(garments, req, makeContext(req, profile, outfits), 1);
      const p = res.proposals[0];
      if (!p) return;
      const d = { date: today, ids: p.items.map((g) => g.id), weather, title: p.title, total: p.score.total };
      await kvSet('daily', d);
      if (alive) setDaily(d);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, garments.length, today]);

  const dailyItems = useMemo(() => (daily ? daily.ids.map((id) => garments.find((g) => g.id === id)).filter(Boolean) as typeof garments : []), [daily, garments]);
  const favCount = outfits.filter((o) => o.favorite).length;
  const dateLine = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="screen">
      <div className="page-head" style={{ alignItems: 'center', marginBottom: 26 }}>
        <div className="wordmark">Mon Styliste</div>
        <button className="icon-btn" onClick={() => open({ name: 'historique' })} aria-label="Historique et favoris"><Icon name="bookmark" size={20} /></button>
      </div>
      <div className="eyebrow">{dateLine}</div>
      <h1 className="display">{greeting(profile.name)}<br /><em>quelle tenue allons-nous créer aujourd’hui&nbsp;?</em></h1>

      <div className="section stack">
        <button className="card-dark hero-a pressable" onClick={() => goStylist({ mode: 'trouver' })}>
          <span className="deco" /><span className="deco two" />
          <span className="eyebrow" style={{ color: 'rgba(246,243,238,.6)' }}>A · Le styliste décide</span>
          <span className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <span className="big">Trouver<br />ma tenue</span>
            <span className="arrow"><Icon name="arrow" size={20} /></span>
          </span>
        </button>
        <button className="card hero-b pressable" onClick={() => goStylist({ mode: 'composer' })}>
          <span style={{ width: 52, height: 52, borderRadius: '50%', background: 'var(--bg-2)', display: 'grid', placeItems: 'center', flex: 'none' }}><Icon name="wand" /></span>
          <span className="grow">
            <span className="eyebrow">B · Tu décides</span>
            <span style={{ display: 'block', fontFamily: 'var(--serif)', fontSize: 24, fontWeight: 600, lineHeight: 1.1, marginTop: 2 }}>Je compose ma tenue</span>
            <span className="small muted">et je demande l’avis du styliste</span>
          </span>
          <Icon name="chevron" size={20} />
        </button>
      </div>

      <div className="section">
        <div className="section-head">
          <h2 className="h2">La tenue du jour</h2>
          {daily && <span className="tag">{WEATHERS.find((w) => w.id === daily.weather)?.icon} {WEATHERS.find((w) => w.id === daily.weather)?.short}</span>}
        </div>
        {daily && dailyItems.length ? (
          <div className="outfit-card">
            <OutfitBoard items={dailyItems} onItem={(g) => open({ name: 'vetement', id: g.id })} />
            <div className="row" style={{ justifyContent: 'space-between', marginTop: 14, padding: '0 4px' }}>
              <div className="grow"><div className="title" style={{ margin: 0, fontFamily: 'var(--serif)', fontSize: 22, fontWeight: 600 }}>{daily.title}</div></div>
              <ScoreRing total={daily.total} />
            </div>
            <div className="row" style={{ marginTop: 14 }}>
              <button className="btn small grow" onClick={() => goStylist({ mode: 'trouver', request: { occasion: 'aucune', weather: daily.weather, seed: Number(today.replace(/-/g, '')) }, autoRun: true })}>Voir les détails</button>
              <button className="btn small light" onClick={() => goStylist({ mode: 'composer', compose: daily.ids })}>Ajuster</button>
            </div>
          </div>
        ) : (
          <div className="card-flat" style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
            <div className="grow">
              <div className="h3">{garments.length ? 'Encore quelques pièces…' : 'Ton dressing est vide'}</div>
              <p className="small muted" style={{ margin: '4px 0 12px' }}>{garments.length ? 'Il me faut au moins un haut et un bas (idéalement des chaussures) pour te proposer une tenue du jour.' : 'Photographie tes vêtements : dès 4 ou 5 pièces, je compose tes premières tenues.'}</p>
              <button className="btn small" onClick={() => open({ name: 'ajout' })}><Icon name="camera" size={18} /> Ajouter un vêtement</button>
            </div>
          </div>
        )}
      </div>

      <div className="section">
        <div className="quick">
          <button onClick={() => setTab('dressing')}><Icon name="hanger" /><span><span className="n">{garments.length}</span><br /><span className="small muted">pièces dans mon dressing</span></span></button>
          <button onClick={() => setTab('tendances')}><Icon name="trend" /><span><span className="h3">Tendances</span><br /><span className="small muted">à adopter avec ce que j’ai</span></span></button>
          <button onClick={() => open({ name: 'photo-portee' })}><Icon name="camera" /><span><span className="h3">Avis sur ma tenue</span><br /><span className="small muted">photo portée</span></span></button>
          <button onClick={() => open({ name: 'historique', tab: 'favoris' })}><Icon name="heart" /><span><span className="n">{favCount}</span><br /><span className="small muted">tenues favorites</span></span></button>
        </div>
      </div>
      <InstallHint />
    </div>
  );
}

function InstallHint() {
  const [hidden, setHidden] = useState(() => localStorage.getItem('hide-install') === '1');
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = (navigator as unknown as { standalone?: boolean }).standalone || matchMedia('(display-mode: standalone)').matches;
  if (hidden || standalone || !ios) return null;
  return (
    <div className="banner section">
      <Icon name="download" />
      <div className="grow">Installe MON STYLISTE : touche <b>Partager</b> puis <b>« Sur l’écran d’accueil »</b>. L’app s’ouvrira en plein écran, même hors connexion.</div>
      <button className="icon-btn bare" style={{ width: 28, height: 28 }} onClick={() => { localStorage.setItem('hide-install', '1'); setHidden(true); }} aria-label="Masquer"><Icon name="x" size={16} /></button>
    </div>
  );
}
