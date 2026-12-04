import { useEffect, useRef, useState, type ReactNode } from 'react';
import { photoUrl } from '../lib/db';
import { CATEGORY_BY_ID } from '../lib/catalog';
import type { Garment, Rating } from '../lib/types';
import { slotOf } from '../engine/score';
import { outOf10 } from '../engine/explain';
import { RATINGS } from '../engine/profile';
import { Icon } from './Icon';
import { useStore } from '../store';

export function Photo({ id, className = '', alt = '', contain = false, label, v }: { id?: string; className?: string; alt?: string; contain?: boolean; label?: string; v?: number }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    setUrl(null); setFailed(false);
    if (id) photoUrl(id).then((u) => { if (alive) { if (u) setUrl(u); else setFailed(true); } }).catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [id, v]);
  return (
    <div className={`ph ${contain ? 'contain' : ''} ${!url && !failed ? 'shimmer' : ''} ${className}`}>
      {url && <img src={url} alt={alt} loading="lazy" decoding="async" />}
      {failed && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: 'var(--taupe-2)' }}><Icon name="image" /></div>}
      {label && <span className="lbl">{label}</span>}
    </div>
  );
}

export function GarmentCard({ g, onClick, selected, compact }: { g: Garment; onClick?: () => void; selected?: boolean; compact?: boolean }) {
  return (
    <button className={`gcard ${g.status === 'indisponible' ? 'off' : ''} ${selected ? 'sel' : ''}`} onClick={onClick} aria-pressed={selected}>
      <Photo id={g.thumbId} alt={g.type} v={g.updatedAt} />
      {g.status === 'indisponible' && <span className="badge">Indisponible</span>}
      {g.duplicateOf && <span className="badge">Doublon</span>}
      {selected && <span className="check"><Icon name="check" size={15} stroke={2.2} /></span>}
      {!compact && (
        <div className="meta">
          <div className="t">{cap(g.type)}</div>
          <div className="s"><span className="swatch" style={{ background: g.colors[0]?.hex, width: 10, height: 10 }} />{g.colors[0]?.name}{g.brand ? ` · ${g.brand}` : ''}</div>
        </div>
      )}
    </button>
  );
}

export function OutfitBoard({ items, onItem }: { items: Garment[]; onItem?: (g: Garment) => void }) {
  const main = items.filter((g) => slotOf(g) !== 'accessory');
  const acc = items.filter((g) => slotOf(g) === 'accessory');
  const hero = main.find((g) => slotOf(g) === 'outer') ?? main.find((g) => slotOf(g) === 'mid') ?? main.find((g) => slotOf(g) === 'base') ?? main[0];
  const rest = [...main.filter((g) => g !== hero), ...acc];
  const cls = rest.length <= 1 ? 'n2' : '';
  return (
    <div className={`board ${cls}`}>
      {hero && <button onClick={() => onItem?.(hero)} className="cell tall" aria-label={hero.type}><Photo id={hero.thumbId} label={short(hero)} v={hero.updatedAt} /></button>}
      {rest.slice(0, 5).map((g, i, arr) => (
        <button key={g.id} onClick={() => onItem?.(g)} className={`cell ${arr.length >= 3 && arr.length % 2 === 1 && i === arr.length - 1 ? 'wide' : ''}`} aria-label={g.type}><Photo id={g.thumbId} label={short(g)} v={g.updatedAt} /></button>
      ))}
    </div>
  );
}

const short = (g: Garment) => {
  const w = g.type.split(' ');
  return cap(w.length > 1 && !['en', 'de', 'à', 'col', 'manches', 'sans'].includes(w[1]) ? `${w[0]} ${w[1]}` : w[0]);
};
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function ScoreRing({ total, label = 'Cohérence' }: { total: number; label?: string }) {
  const r = 21, c = 2 * Math.PI * r;
  const [shown, setShown] = useState(0);
  useEffect(() => { const t = requestAnimationFrame(() => setShown(total)); return () => cancelAnimationFrame(t); }, [total]);
  return (
    <div className="score" aria-label={`${label} : ${outOf10(total)} sur 10`}>
      <div className="ring">
        <svg width="48" height="48"><circle cx="24" cy="24" r={r} fill="none" stroke="var(--line)" strokeWidth="2.5" /><circle cx="24" cy="24" r={r} fill="none" stroke="var(--ink)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - shown / 100)} /></svg>
        <b>{outOf10(total)}</b>
      </div>
      <div className="tiny muted" style={{ lineHeight: 1.25 }}>{label}<br />sur 10</div>
    </div>
  );
}

export function Sheet({ onClose, children, title }: { onClose: () => void; children: ReactNode; title?: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <>
      <div className="backdrop" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="grabber" />
        {title && <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14 }}><h2 className="h2" style={{ fontSize: 24 }}>{title}</h2><button className="icon-btn bare" onClick={onClose} aria-label="Fermer"><Icon name="x" /></button></div>}
        {children}
      </div>
    </>
  );
}

export function OverlayPage({ children, title, right, onBack }: { children: ReactNode; title?: string; right?: ReactNode; onBack?: () => void }) {
  const close = useStore((s) => s.close);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = ''; }; }, []);
  return (
    <div className="overlay" ref={ref}>
      <div className="inner">
        <div className="topbar">
          <button className="icon-btn" onClick={onBack ?? close} aria-label="Retour"><Icon name="back" /></button>
          {title && <div className="eyebrow" style={{ color: 'var(--ink)' }}>{title}</div>}
          <div style={{ minWidth: 44, display: 'flex', justifyContent: 'flex-end' }}>{right}</div>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Empty({ icon = 'hanger', title, text, action }: { icon?: string; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="art"><Icon name={icon} size={46} stroke={1.1} /></div>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}

export function Thinking({ messages }: { messages: string[] }) {
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((x) => (x + 1) % messages.length), 650); return () => clearInterval(t); }, [messages.length]);
  return (
    <div className="thinking" role="status" aria-live="polite">
      <div className="orb"><i /></div>
      <div className="msg" key={i}>{messages[i]}</div>
    </div>
  );
}

export function RatingBar({ value, onChange }: { value?: Rating; onChange: (r: Rating) => void }) {
  return (
    <div className="rating" role="radiogroup" aria-label="Ton avis">
      {RATINGS.map((r) => (
        <button key={r.id} className={value === r.id ? 'on' : ''} onClick={() => onChange(r.id)} role="radio" aria-checked={value === r.id}>
          <span>{r.icon}</span>{r.label}
        </button>
      ))}
    </div>
  );
}

export function Toast() {
  const t = useStore((s) => s.toast);
  return t ? <div className="toast" role="status">{t}</div> : null;
}

export function categoryLabel(g: Garment) { return CATEGORY_BY_ID[g.category]?.label ?? ''; }

export function Swatches({ colors }: { colors: { hex: string; name: string }[] }) {
  return <span className="row" style={{ gap: 4 }}>{colors.map((c, i) => <span key={i} className="swatch" title={c.name} style={{ background: c.hex, width: 14, height: 14 }} />)}</span>;
}

export function formatDate(ts: number | string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }) {
  const d = new Date(ts);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR', opts);
}
