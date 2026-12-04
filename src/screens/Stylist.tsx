import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { Icon } from '../components/Icon';
import { Empty, GarmentCard, OutfitBoard, Photo, RatingBar, ScoreRing, Sheet, Thinking, cap } from '../components/ui';
import { OCCASIONS, WEATHERS } from '../lib/catalog';
import type { Garment, Modifier, Outfit, OutfitRequest, Rating, Slot, Weather } from '../lib/types';
import { generateOutfits, sortItems, type Proposal } from '../engine/generate';
import { makeContext, defaultWeather } from '../engine/context';
import { parseRequest } from '../engine/parse';
import { comboKey, slotOf } from '../engine/score';
import { QUESTIONS, answer, critique, slotLabel, type Answer, type Critique, type Question, type Suggestion } from '../engine/critique';
import { kvGet, kvSet } from '../lib/db';

const THINK = ['J’ouvre ton dressing…', 'J’accorde les couleurs…', 'Je vérifie les proportions…', 'Je choisis les chaussures…'];

export default function Stylist() {
  const intent = useStore((s) => s.intent);
  const [mode, setMode] = useState<'trouver' | 'composer'>(intent?.mode ?? 'trouver');
  useEffect(() => { if (intent) setMode(intent.mode); }, [intent?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="screen">
      <div className="page-head" style={{ marginBottom: 18 }}>
        <div>
          <div className="eyebrow">Ton styliste</div>
          <h1 className="display">{mode === 'trouver' ? <>Trouvons <em>ta tenue.</em></> : <>Compose, <em>je conseille.</em></>}</h1>
        </div>
      </div>
      <div className="segmented" role="tablist">
        <button role="tab" aria-selected={mode === 'trouver'} className={mode === 'trouver' ? 'on' : ''} onClick={() => setMode('trouver')}>Trouver ma tenue</button>
        <button role="tab" aria-selected={mode === 'composer'} className={mode === 'composer' ? 'on' : ''} onClick={() => setMode('composer')}>Je compose</button>
      </div>
      {mode === 'trouver' ? <Finder /> : <Composer />}
    </div>
  );
}

// ——————————————————————————————————————————————— Contexte (occasion / météo)

function OccasionPicker({ value, onChange, compact }: { value: string; onChange: (v: string) => void; compact?: boolean }) {
  if (compact) return <div className="chips">{OCCASIONS.map((o) => <button key={o.id} className={`chip ${value === o.id ? 'on' : ''}`} onClick={() => onChange(o.id)}>{o.label}</button>)}</div>;
  return (
    <div className="tiles">
      {OCCASIONS.map((o) => (
        <button key={o.id} className={`tile ${value === o.id ? 'on' : ''}`} onClick={() => onChange(o.id)} aria-pressed={value === o.id}>
          <span className="glyph">{o.icon}</span>{o.label}
        </button>
      ))}
    </div>
  );
}

function WeatherPicker({ value, onChange }: { value: Weather; onChange: (w: Weather) => void }) {
  return (
    <div className="segmented">
      {WEATHERS.map((w) => <button key={w.id} className={value === w.id ? 'on' : ''} onClick={() => onChange(w.id)} aria-pressed={value === w.id}>{w.icon} {w.short}</button>)}
    </div>
  );
}

// ——————————————————————————————————————————————— Mode automatique

interface Suggested { key: string; at: number }

function Finder() {
  const { garments, outfits, profile, intent, open, setTab } = useStore();
  const [occasion, setOccasion] = useState(intent?.request?.occasion ?? 'aucune');
  const [weather, setWeather] = useState<Weather>(intent?.request?.weather ?? defaultWeather());
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<'form' | 'thinking' | 'results'>('form');
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [lastReq, setLastReq] = useState<OutfitRequest | null>(null);
  const [issue, setIssue] = useState<{ kind: 'vide' | 'incomplet'; slots?: Slot[] } | null>(null);
  const [understood, setUnderstood] = useState<string[]>([]);
  const [active, setActive] = useState(0);
  const carRef = useRef<HTMLDivElement>(null);

  async function run(req: OutfitRequest, reference?: Garment[]) {
    setPhase('thinking');
    setIssue(null);
    const started = Date.now();
    const suggested = (await kvGet<Suggested[]>('suggested')) ?? [];
    const pseudo: Outfit[] = suggested.map((s) => ({ id: s.key, createdAt: s.at, items: s.key.split('|'), source: 'styliste', wornDates: [] }));
    await new Promise((r) => setTimeout(r, 20));
    const ctx = makeContext(req, profile, [...outfits, ...pseudo], reference);
    const res = generateOutfits(garments, req, ctx, 3);
    await new Promise((r) => setTimeout(r, Math.max(0, 900 - (Date.now() - started))));
    setLastReq(req);
    if (res.issue) { setIssue({ kind: res.issue, slots: res.missingSlots }); setPhase('form'); return; }
    setProposals(res.proposals);
    setActive(0);
    setPhase('results');
    carRef.current?.scrollTo({ left: 0 });
    const keys = res.proposals.map((p) => ({ key: comboKey(p.items.map((g) => g.id)), at: Date.now() }));
    await kvSet('suggested', [...keys, ...suggested].filter((s) => Date.now() - s.at < 7 * 864e5).slice(0, 60));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function start() {
    const parsed = text.trim() ? parseRequest(text, garments) : null;
    const occ = parsed?.occasion ?? occasion;
    const w = parsed?.weather ?? weather;
    if (parsed?.occasion) setOccasion(parsed.occasion);
    if (parsed?.weather) setWeather(parsed.weather);
    setUnderstood(parsed?.understood ?? []);
    const excludeIds = parsed?.excludeCategories.length ? garments.filter((g) => parsed.excludeCategories.includes(g.category)).map((g) => g.id) : [];
    run({ occasion: occ, weather: w, freeText: text, modifier: parsed?.modifier, mustInclude: [...(intent?.request?.mustInclude ?? []), ...(parsed?.mustInclude ?? [])], excludeIds, seed: Date.now() });
  }

  useEffect(() => {
    if (intent?.autoRun && intent.mode === 'trouver') {
      const req: OutfitRequest = { occasion: intent.request?.occasion ?? occasion, weather: intent.request?.weather ?? weather, mustInclude: intent.request?.mustInclude, seed: intent.request?.seed ?? Date.now() };
      run(req);
    }
  }, [intent?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  function refine(m: Modifier) {
    if (!lastReq) return;
    const current = proposals[active];
    if (m === 'similaire' && current) {
      run({ ...lastReq, modifier: 'similaire', seed: Date.now(), mustInclude: [] }, current.items);
      return;
    }
    run({ ...lastReq, modifier: m === 'autre' ? lastReq.modifier : m, seed: Date.now() });
  }

  if (garments.length === 0) {
    return <Empty title="Il me faut ton dressing" text="Ajoute quelques vêtements : un haut, un bas et une paire de chaussures suffisent pour commencer." action={<button className="btn" onClick={() => open({ name: 'ajout' })}><Icon name="camera" size={18} /> Ajouter un vêtement</button>} />;
  }

  if (phase === 'thinking') return <Thinking messages={THINK} />;

  if (phase === 'results' && proposals.length) {
    const labels = ['Ma proposition', 'Alternative 1', 'Alternative 2'];
    return (
      <div style={{ marginTop: 18 }}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
          <div className="row wrap" style={{ gap: 6 }}>
            <span className="tag dark">{OCCASIONS.find((o) => o.id === lastReq?.occasion)?.label}</span>
            <span className="tag">{WEATHERS.find((w) => w.id === lastReq?.weather)?.short}</span>
            {lastReq?.modifier && <span className="tag">{MODS.find((x) => x.id === lastReq.modifier)?.label}</span>}
            {understood.filter((u) => !OCCASIONS.some((o) => o.label.toLowerCase() === u)).slice(0, 2).map((u) => <span key={u} className="tag">{u}</span>)}
          </div>
          <button className="link" onClick={() => setPhase('form')}>Modifier</button>
        </div>
        <div className="carousel" ref={carRef} onScroll={(e) => { const el = e.currentTarget; setActive(Math.round(el.scrollLeft / (el.clientWidth - 14))); }}>
          {proposals.map((p, i) => <ProposalCard key={comboKey(p.items.map((g) => g.id)) + i} p={p} label={labels[i]} req={lastReq!} />)}
        </div>
        <div className="dots">{proposals.map((_, i) => <i key={i} className={i === active ? 'on' : ''} />)}</div>

        <div className="section" style={{ marginTop: 22 }}>
          <div className="eyebrow" style={{ marginBottom: 10 }}>Affiner</div>
          <div className="chips wrap">
            {MODS.map((m) => <button key={m.id} className="chip" onClick={() => refine(m.id)}>{m.icon} {m.label}</button>)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ marginTop: 6 }}>
      {issue && (
        <div className="banner section" style={{ marginTop: 18, flexDirection: 'column' }}>
          <b>Il manque quelques pièces</b>
          <span>Pour composer une tenue avec cette météo, il me faut au moins {issue.slots?.map((s) => (s === 'base' ? 'un haut' : s === 'bottom' ? 'un bas' : 'des chaussures')).join(' et ')} disponible{issue.slots && issue.slots.length > 1 ? 's' : ''}.</span>
          <button className="btn small" onClick={() => open({ name: 'ajout' })}>Ajouter un vêtement</button>
        </div>
      )}
      <span className="label">L’occasion</span>
      <OccasionPicker value={occasion} onChange={setOccasion} />
      <span className="label">La météo ressentie</span>
      <WeatherPicker value={weather} onChange={setWeather} />
      <span className="label">Ou dis-le avec tes mots</span>
      <textarea className="field" rows={2} placeholder="« Dîner ce soir, plutôt élégant, avec mon pull marine »" value={text} onChange={(e) => setText(e.target.value.slice(0, 300))} />
      <div className="sticky-foot" style={{ bottom: 'calc(var(--nav-h) + var(--safe-b))' }}>
        <button className="btn block" onClick={start}><Icon name="sparkle" size={18} /> Créer ma tenue</button>
      </div>
      {!garments.some((g) => slotOf(g) === 'shoes') && <p className="small muted center">Astuce : ajoute tes chaussures pour des tenues complètes. <button className="link" onClick={() => setTab('dressing')}>Mon dressing</button></p>}
    </div>
  );
}

const MODS: { id: Modifier; label: string; icon: string }[] = [
  { id: 'autre', label: 'Autre proposition', icon: '↻' },
  { id: 'elegant', label: 'Plus élégante', icon: '◆' },
  { id: 'decontracte', label: 'Plus décontractée', icon: '∿' },
  { id: 'original', label: 'Plus originale', icon: '✧' },
  { id: 'sobre', label: 'Plus sobre', icon: '○' },
  { id: 'similaire', label: 'Similaire, autres pièces', icon: '⇄' },
];

function useOutfitRecord(items: Garment[], meta: Partial<Outfit>) {
  const { outfits, saveOutfit } = useStore();
  const key = comboKey(items.map((g) => g.id));
  const existing = outfits.find((o) => comboKey(o.items) === key && o.source === meta.source);
  async function ensure() { return existing ?? saveOutfit({ items: items.map((g) => g.id), source: 'styliste', ...meta, saved: false }); }
  return { existing, ensure };
}

function ProposalCard({ p, label, req }: { p: Proposal; label: string; req: OutfitRequest }) {
  const { open, rate, updateOutfit, markWorn, goStylist, notify } = useStore();
  const [details, setDetails] = useState(false);
  const { existing, ensure } = useOutfitRecord(p.items, { source: 'styliste', occasion: req.occasion, weather: req.weather, score: p.score.total, title: p.title, explanation: p.explanation });

  async function onRate(r: Rating) {
    const o = await ensure();
    await rate(o, r);
    notify(r === 'naime' ? 'Noté. Je retiens que tu n’aimes pas cette association.' : r === 'adore' ? 'Noté ! J’en tiendrai compte et je la garde dans tes tenues.' : 'Merci, c’est noté.');
  }
  async function toggleFav() {
    const o = await ensure();
    await updateOutfit({ ...o, favorite: !o.favorite, saved: true });
    notify(o.favorite ? 'Retirée des favoris' : 'Ajoutée aux favoris');
  }
  async function worn() {
    const o = await ensure();
    await markWorn(o);
    notify('Belle journée ! Tenue enregistrée comme portée aujourd’hui.');
  }

  return (
    <article className="outfit-card" aria-label={label}>
      <div className="row" style={{ justifyContent: 'space-between', padding: '2px 4px 12px' }}>
        <span className="eyebrow" style={{ color: 'var(--ink)' }}>{label}</span>
        <button className={`icon-btn bare`} style={{ width: 36, height: 36 }} onClick={toggleFav} aria-label={existing?.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}>
          <Icon name="heart" fill={!!existing?.favorite} size={22} />
        </button>
      </div>
      <OutfitBoard items={p.items} onItem={(g) => open({ name: 'vetement', id: g.id })} />
      <div className="row" style={{ alignItems: 'flex-start', marginTop: 4 }}>
        <h2 className="title grow">{p.title}</h2>
        <div style={{ marginTop: 16 }}><ScoreRing total={p.score.total} /></div>
      </div>
      <p className="why">{p.explanation}</p>
      {p.highlights.length > 0 && <div className="row wrap" style={{ gap: 6, margin: '12px 4px 0' }}>{p.highlights.map((h) => <span key={h} className="tag">✓ {h}</span>)}</div>}

      <button className="link" style={{ margin: '14px 4px 0' }} onClick={() => setDetails(!details)}>{details ? 'Masquer l’analyse' : 'Voir l’analyse détaillée'}</button>
      {details && <Analysis items={p.items} score={p.score} />}

      <div style={{ marginTop: 16 }}><RatingBar value={existing?.rating} onChange={onRate} /></div>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn small grow" onClick={worn}><Icon name="check" size={17} /> Je la porte</button>
        <button className="btn small light" onClick={() => goStylist({ mode: 'composer', compose: p.items.map((g) => g.id) })}><Icon name="wand" size={17} /> Ajuster</button>
      </div>
    </article>
  );
}

function Analysis({ items, score }: { items: Garment[]; score: Proposal['score'] }) {
  return (
    <div style={{ margin: '12px 4px 0', animation: 'fade .3s both' }}>
      {score.factors.map((f) => (
        <div key={f.key} className="factor"><span>{f.label}</span><span className="bar"><i style={{ width: `${Math.round(f.score * 100)}%` }} /></span></div>
      ))}
      <ul className="note-list" style={{ marginTop: 10 }}>
        {score.notes.filter((n) => n.tone !== 'info' || n.weight >= 0.4).slice(0, 7).map((n, i) => (
          <li key={i}><span className={`ic ${n.tone === 'minus' ? 'minus' : 'plus'}`}>{n.tone === 'minus' ? '!' : n.tone === 'plus' ? '✓' : 'i'}</span><span>{n.text}</span></li>
        ))}
      </ul>
      <div className="tiny muted" style={{ marginTop: 8 }}>{items.length} pièces · note indicative calculée sur ton iPhone</div>
    </div>
  );
}

// ——————————————————————————————————————————————— Composition libre

const SLOTS: Slot[] = ['base', 'mid', 'outer', 'bottom', 'shoes', 'accessory'];
type Msg = { kind: 'critique'; c: Critique } | { kind: 'answer'; q: string; a: Answer };

function Composer() {
  const { garments, outfits, profile, intent, open, saveOutfit, rate, notify, markWorn } = useStore();
  const [sel, setSel] = useState<string[]>(intent?.mode === 'composer' && intent.compose ? intent.compose : []);
  const [occasion, setOccasion] = useState('aucune');
  const [weather, setWeather] = useState<Weather>(defaultWeather());
  const [picker, setPicker] = useState<Slot | null>(null);
  const [log, setLog] = useState<Msg[]>([]);
  const [thinking, setThinking] = useState(false);
  const [saved, setSaved] = useState<Outfit | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (intent?.mode === 'composer' && intent.compose) { setSel(intent.compose); setLog([]); setSaved(null); } }, [intent?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const items = useMemo(() => sortItems(sel.map((id) => garments.find((g) => g.id === id)).filter(Boolean) as Garment[]), [sel, garments]);
  const ctx = useMemo(() => makeContext({ occasion, weather }, profile, outfits), [occasion, weather, profile, outfits]);
  const bySlot = (s: Slot) => items.filter((g) => slotOf(g) === s);
  const missing = (['base', 'bottom', 'shoes'] as Slot[]).filter((s) => (s === 'base' ? !bySlot('base').length && !bySlot('mid').length : !bySlot(s).length));

  function toggle(g: Garment) {
    setSaved(null);
    setSel((cur) => {
      if (cur.includes(g.id)) return cur.filter((x) => x !== g.id);
      const s = slotOf(g);
      // un seul élément par emplacement (sauf accessoires) : on remplace
      const kept = s === 'accessory' ? cur : cur.filter((id) => { const x = garments.find((y) => y.id === id); return !x || slotOf(x) !== s; });
      return [...kept, g.id];
    });
  }

  async function ask(q?: Question) {
    if (!items.length) return;
    setThinking(true);
    await new Promise((r) => setTimeout(r, 550));
    if (!q) setLog((l) => [...l, { kind: 'critique', c: critique(items, garments, ctx) }]);
    else setLog((l) => [...l, { kind: 'answer', q: QUESTIONS.find((x) => x.id === q)!.label, a: answer(q, items, garments, ctx) }]);
    setThinking(false);
    setTimeout(() => logRef.current?.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }

  function apply(s: Suggestion) {
    setSel(s.result.map((g) => g.id));
    setSaved(null);
    notify('C’est fait. Redemande-moi mon avis si tu veux.');
  }

  async function save(fav = false) {
    const c = critique(items, garments, ctx);
    const o = saved ?? await saveOutfit({ items: items.map((g) => g.id), source: 'composition', occasion, weather, score: c.score.total, saved: true, favorite: fav });
    if (saved && fav !== saved.favorite) await useStore.getState().updateOutfit({ ...saved, favorite: fav });
    setSaved({ ...o, favorite: fav });
    notify(fav ? 'Ajoutée aux favoris' : 'Tenue enregistrée');
  }

  if (!garments.length) return <Empty title="Rien à composer… pour l’instant" text="Ajoute tes vêtements, puis assemble-les librement ici." action={<button className="btn" onClick={() => open({ name: 'ajout' })}>Ajouter un vêtement</button>} />;

  return (
    <div style={{ marginTop: 6 }}>
      <span className="label">Contexte</span>
      <OccasionPicker compact value={occasion} onChange={(v) => { setOccasion(v); setLog([]); }} />
      <div style={{ marginTop: 10 }}><WeatherPicker value={weather} onChange={(w) => { setWeather(w); setLog([]); }} /></div>

      {items.length > 0 && (
        <div className="section" style={{ marginTop: 22 }}>
          <div className="outfit-card" style={{ padding: 12 }}><OutfitBoard items={items} onItem={(g) => setPicker(slotOf(g))} /></div>
          <p className="small muted center" style={{ margin: '10px 0 0' }}>
            {missing.length ? `Ta tenue prend forme. Il manque : ${missing.map((m) => slotLabel(m).toLowerCase()).join(', ')}.` : 'Silhouette complète : demande-moi ce que j’en pense.'}
          </p>
        </div>
      )}

      <div className="stack section" style={{ marginTop: 20 }}>
        {SLOTS.map((s) => {
          const cur = bySlot(s);
          const pool = garments.filter((g) => slotOf(g) === s);
          return (
            <button key={s} className={`slot-row ${cur.length ? 'filled' : ''}`} onClick={() => setPicker(s)} disabled={!pool.length} style={!pool.length ? { opacity: 0.45 } : undefined}>
              {cur[0] ? <Photo id={cur[0].thumbId} v={cur[0].updatedAt} /> : <span className="add"><Icon name="plus" size={20} /></span>}
              <span className="grow">
                <span className="eyebrow">{slotLabel(s)}{s === 'mid' || s === 'outer' || s === 'accessory' ? ' · facultatif' : ''}</span>
                <span style={{ display: 'block', fontWeight: 500, marginTop: 2 }}>{cur.length ? cur.map((g) => `${cap(g.type)} ${g.colors[0]?.name}`).join(', ') : pool.length ? 'Choisir' : 'Aucune pièce dans ton dressing'}</span>
              </span>
              {cur.length > 0 ? <span className="icon-btn bare" style={{ width: 32, height: 32 }} role="button" aria-label="Retirer" onClick={(e) => { e.stopPropagation(); setSel(sel.filter((id) => !cur.some((g) => g.id === id))); setSaved(null); }}><Icon name="x" size={16} /></span> : <Icon name="chevron" size={18} />}
            </button>
          );
        })}
      </div>

      {items.length > 0 && (
        <div className="section">
          <button className="btn block" onClick={() => ask()} disabled={thinking}><Icon name="sparkle" size={18} /> Demander l’avis du styliste</button>
          <div className="chips" style={{ marginTop: 12 }}>
            {QUESTIONS.map((q) => <button key={q.id} className="chip" onClick={() => ask(q.id)} disabled={thinking}>{q.label}</button>)}
          </div>
        </div>
      )}

      <div ref={logRef} className="stack section" style={{ marginTop: log.length ? 22 : 0 }}>
        {log.map((m, i) => <StylistMessage key={i} m={m} onApply={apply} />)}
      </div>
      {thinking && <div className="bubble-ai" style={{ marginTop: 12 }}><div className="who"><span className="avatar">S</span>Le styliste réfléchit…</div><div className="shimmer" style={{ height: 12, borderRadius: 6, width: '70%' }} /></div>}

      {items.length >= 2 && (
        <div className="section">
          <div className="row">
            <button className="btn light grow small" onClick={() => save(false)}><Icon name="bookmark" size={17} /> {saved ? 'Enregistrée' : 'Enregistrer'}</button>
            <button className="btn light small" onClick={() => save(!saved?.favorite)} aria-label="Favori"><Icon name="heart" fill={!!saved?.favorite} size={18} /></button>
            <button className="btn small" onClick={async () => { const c = critique(items, garments, ctx); const o = saved ?? await saveOutfit({ items: items.map((g) => g.id), source: 'composition', occasion, weather, score: c.score.total, saved: true }); await markWorn(o); setSaved(o); notify('Tenue du jour enregistrée. Belle journée !'); }}><Icon name="check" size={17} /> Je la porte</button>
          </div>
          {saved && <div style={{ marginTop: 12 }}><RatingBar value={saved.rating} onChange={async (r) => { const o = await rate(saved, r); setSaved(o); notify('Merci, j’apprends tes goûts.'); }} /></div>}
          <button className="link" style={{ display: 'block', margin: '16px auto 0' }} onClick={() => { setSel([]); setLog([]); setSaved(null); }}>Recommencer</button>
        </div>
      )}

      {picker && (
        <Sheet title={slotLabel(picker)} onClose={() => setPicker(null)}>
          <div className="grid3">
            {garments.filter((g) => slotOf(g) === picker).map((g) => (
              <div key={g.id}>
                <GarmentCard g={g} compact selected={sel.includes(g.id)} onClick={() => { toggle(g); if (picker !== 'accessory') setPicker(null); }} />
                <div className="tiny" style={{ marginTop: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{g.type} {g.colors[0]?.name}</div>
              </div>
            ))}
          </div>
          {picker === 'accessory' && <button className="btn block" style={{ marginTop: 18 }} onClick={() => setPicker(null)}>Terminé</button>}
        </Sheet>
      )}
    </div>
  );
}

function StylistMessage({ m, onApply }: { m: Msg; onApply: (s: Suggestion) => void }) {
  if (m.kind === 'critique') {
    const { c } = m;
    return (
      <div className="bubble-ai">
        <div className="who"><span className="avatar">S</span>Mon avis</div>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div className="grow" style={{ fontFamily: 'var(--serif)', fontSize: 23, fontWeight: 600, lineHeight: 1.1 }}>{c.verdict.label}</div>
          <ScoreRing total={c.score.total} />
        </div>
        <p style={{ margin: '10px 0 0', fontSize: 14.5 }}>{c.summary}</p>
        {(c.strengths.length > 0 || c.weaknesses.length > 0) && (
          <ul className="note-list" style={{ marginTop: 10 }}>
            {c.strengths.slice(0, 3).map((t, i) => <li key={'s' + i}><span className="ic plus">✓</span><span>{t}</span></li>)}
            {c.weaknesses.slice(0, 3).map((t, i) => <li key={'w' + i}><span className="ic minus">!</span><span>{t}</span></li>)}
          </ul>
        )}
        {c.suggestions.length > 0 && <div className="eyebrow" style={{ marginTop: 14 }}>Mes suggestions</div>}
        {c.suggestions.map((s, i) => <SuggestionRow key={i} s={s} onApply={onApply} />)}
      </div>
    );
  }
  return (
    <div className="stack">
      <div style={{ alignSelf: 'flex-end', marginLeft: 'auto', background: 'var(--ink)', color: 'var(--bg)', borderRadius: '22px 22px 6px 22px', padding: '10px 16px', width: 'fit-content', maxWidth: '80%', fontSize: 14 }}>{m.q}</div>
      <div className="bubble-ai">
        <div className="who"><span className="avatar">S</span>Le styliste</div>
        <p style={{ margin: 0, fontSize: 14.5 }}>{m.a.text}</p>
        {m.a.suggestions.map((s, i) => <SuggestionRow key={i} s={s} onApply={onApply} />)}
      </div>
    </div>
  );
}

function SuggestionRow({ s, onApply }: { s: Suggestion; onApply: (s: Suggestion) => void }) {
  return (
    <div className="suggest">
      {s.to ? <Photo id={s.to.thumbId} v={s.to.updatedAt} /> : s.from ? <Photo id={s.from.thumbId} v={s.from.updatedAt} /> : null}
      <div className="grow small">{s.text}{s.delta > 0 && <div className="tiny muted">+{s.delta} points de cohérence</div>}</div>
      <button className="btn small" style={{ height: 36, padding: '0 14px' }} onClick={() => onApply(s)}>Essayer</button>
    </div>
  );
}
