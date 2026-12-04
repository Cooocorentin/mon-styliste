import { useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { Icon } from '../components/Icon';
import { OverlayPage, Photo, ScoreRing } from '../components/ui';
import { analyzeWornOutfit, loadBitmap, drawScaled, type ZoneColor } from '../lib/image';
import { deltaE, familyOf, hexToLab, isNeutral, lch, FAMILY_LABEL } from '../lib/colors';
import { critique } from '../engine/critique';
import { makeContext, defaultWeather } from '../engine/context';
import { slotOf } from '../engine/score';
import type { Garment, Slot } from '../lib/types';

const ZONE_SLOTS: Record<ZoneColor['zone'], Slot[]> = { haut: ['outer', 'mid', 'base'], bas: ['bottom'], pieds: ['shoes'] };
const ZONE_LABEL = { haut: 'Haut', bas: 'Bas', pieds: 'Chaussures' };

/** Lecture des couleurs seule (sans identification des pièces) — volontairement prudente. */
function colorReading(zones: ZoneColor[], disliked: string[]) {
  const top = zones[0].colors[0], bottom = zones[1].colors[0];
  const out: { tone: 'plus' | 'minus' | 'info'; text: string }[] = [];
  if (!top || !bottom) return [{ tone: 'info' as const, text: 'Je n’arrive pas à distinguer clairement le haut et le bas. Essaie une photo en pied, de face, sur un fond plus uni.' }];
  const dL = Math.abs(lch(top.hex).L - lch(bottom.hex).L);
  if (dL > 18) out.push({ tone: 'plus', text: `Contraste lisible entre le haut (${top.name}) et le bas (${bottom.name}) : la silhouette est bien structurée.` });
  else if (familyOf(top.name) === familyOf(bottom.name)) out.push({ tone: 'plus', text: `Effet ton sur ton (${top.name}) : moderne et allongeant.` });
  else out.push({ tone: 'info', text: `Haut et bas ont une valeur proche (${top.name} / ${bottom.name}) : une pièce plus claire ou plus foncée apporterait du relief.` });
  const fams = new Set(zones.flatMap((z) => z.colors.slice(0, 2)).filter((c) => !isNeutral(c.name, c.hex)).map((c) => familyOf(c.name, c.hex)));
  if (fams.size === 0) out.push({ tone: 'plus', text: 'Palette neutre : sobre et facile à accessoiriser.' });
  else if (fams.size === 1) out.push({ tone: 'plus', text: `Une seule couleur d’accent (${[...fams].map((f) => FAMILY_LABEL[f].toLowerCase()).join('')}) : bien dosé.` });
  else if (fams.size >= 3) out.push({ tone: 'minus', text: 'Plusieurs couleurs vives se répondent : la tenue peut paraître chargée.' });
  const bad = [...fams].filter((f) => disliked.includes(f));
  if (bad.length) out.push({ tone: 'minus', text: `Je vois du ${bad.map((f) => FAMILY_LABEL[f].toLowerCase()).join(', ')}, une couleur que tu n’aimes pas d’habitude.` });
  return out;
}

export default function LookCheck() {
  const { garments, profile, outfits, saveOutfit, notify } = useStore();
  const [preview, setPreview] = useState<string | null>(null);
  const [zones, setZones] = useState<ZoneColor[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<Record<string, string | null>>({});
  const [error, setError] = useState<string | null>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const galRef = useRef<HTMLInputElement>(null);

  async function onFile(f: File) {
    setBusy(true); setZones(null); setError(null);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(f));
    try {
      const src = await loadBitmap(f);
      const canvas = drawScaled(src, 600);
      await new Promise((r) => setTimeout(r, 900));
      const z = analyzeWornOutfit(canvas);
      setZones(z);
      // proposition de correspondance avec le dressing (la plus proche en couleur, par zone)
      const p: Record<string, string | null> = {};
      for (const zone of z) {
        const c = zone.colors[0];
        const cands = candidates(zone.zone, c?.hex);
        p[zone.zone] = cands[0] && cands[0].d < 20 ? cands[0].g.id : null;
      }
      setPicked(p);
    } catch { setError('Je n’ai pas pu lire cette photo. Essaie avec une autre image.'); }
    setBusy(false);
  }

  function candidates(zone: ZoneColor['zone'], hex?: string) {
    if (!hex) return [] as { g: Garment; d: number }[];
    const lab = hexToLab(hex);
    return garments.filter((g) => g.status === 'disponible' && ZONE_SLOTS[zone].includes(slotOf(g)))
      .map((g) => ({ g, d: Math.min(...g.colors.slice(0, 2).map((c) => deltaE(lab, hexToLab(c.hex)))) }))
      .sort((a, b) => a.d - b.d).slice(0, 4);
  }

  const chosen = useMemo(() => Object.values(picked).filter(Boolean).map((id) => garments.find((g) => g.id === id)).filter(Boolean) as Garment[], [picked, garments]);
  const ctx = useMemo(() => makeContext({ occasion: 'aucune', weather: defaultWeather() }, profile, outfits), [profile, outfits]);
  const verdict = chosen.length >= 2 ? critique(chosen, garments, ctx) : null;
  const reading = zones ? colorReading(zones, profile.dislikedColors) : [];

  return (
    <OverlayPage title="Avis sur ma tenue">
      {!preview ? (
        <>
          <h1 className="display" style={{ marginTop: 6 }}>Montre-moi <em>ta tenue.</em></h1>
          <p className="muted" style={{ marginTop: 12 }}>Photo en pied, de face, bien éclairée, sur un fond assez uni (un miroir fonctionne très bien).</p>
          <div className="stack" style={{ marginTop: 24 }}>
            <button className="btn block" onClick={() => camRef.current?.click()}><Icon name="camera" size={18} /> Prendre une photo</button>
            <button className="btn block light" onClick={() => galRef.current?.click()}><Icon name="image" size={18} /> Choisir dans la galerie</button>
          </div>
          <div className="banner" style={{ marginTop: 22 }}><Icon name="eye" size={20} /><span>Je lis les couleurs et les contrastes de la photo, puis je les compare à ton dressing. C’est une estimation : je ne peux pas juger finement la coupe ou les matières sur une simple photo. La photo n’est ni envoyée ni conservée.</span></div>
        </>
      ) : (
        <>
          <div className={busy ? 'scan' : ''} style={{ borderRadius: 24, overflow: 'hidden', aspectRatio: '4/5', background: 'var(--bg-2)' }}>
            <img src={preview} alt="Ta tenue" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
          {busy && <p className="center" style={{ fontFamily: 'var(--serif)', fontStyle: 'italic', fontSize: 22 }}>J’observe ta silhouette…</p>}
          {error && <div className="banner" style={{ marginTop: 16 }}>{error}</div>}
          {zones && (
            <div style={{ animation: 'enter .4s var(--ease) both' }}>
              <div className="bubble-ai section" style={{ marginTop: 18 }}>
                <div className="who"><span className="avatar">S</span>Ce que je vois</div>
                <div className="row wrap" style={{ gap: 6, marginBottom: 8 }}>
                  {zones.map((z) => z.colors[0] && <span key={z.zone} className="tag"><span className="swatch" style={{ background: z.colors[0].hex, width: 12, height: 12 }} />{ZONE_LABEL[z.zone]} : {z.colors[0].name}</span>)}
                </div>
                <ul className="note-list">{reading.map((r, i) => <li key={i}><span className={`ic ${r.tone === 'minus' ? 'minus' : 'plus'}`}>{r.tone === 'minus' ? '!' : r.tone === 'plus' ? '✓' : 'i'}</span><span>{r.text}</span></li>)}</ul>
              </div>

              <div className="section">
                <h2 className="h2" style={{ fontSize: 22 }}>Tes pièces, je crois</h2>
                <p className="small muted" style={{ margin: '4px 0 12px' }}>Confirme ou corrige, pour un avis plus complet.</p>
                {zones.map((z) => {
                  const cands = candidates(z.zone, z.colors[0]?.hex);
                  if (!cands.length) return null;
                  return (
                    <div key={z.zone} style={{ marginBottom: 14 }}>
                      <div className="eyebrow" style={{ marginBottom: 8 }}>{ZONE_LABEL[z.zone]}</div>
                      <div className="row" style={{ gap: 8 }}>
                        {cands.map(({ g }) => (
                          <button key={g.id} className={`gcard ${picked[z.zone] === g.id ? 'sel' : ''}`} style={{ width: 70 }} onClick={() => setPicked({ ...picked, [z.zone]: picked[z.zone] === g.id ? null : g.id })} aria-pressed={picked[z.zone] === g.id}>
                            <Photo id={g.thumbId} v={g.updatedAt} />
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {verdict && (
                <div className="bubble-ai section">
                  <div className="who"><span className="avatar">S</span>Mon avis sur la tenue</div>
                  <div className="row" style={{ alignItems: 'flex-start' }}>
                    <div className="grow" style={{ fontFamily: 'var(--serif)', fontSize: 22, fontWeight: 600 }}>{verdict.verdict.label}</div>
                    <ScoreRing total={verdict.score.total} />
                  </div>
                  <p style={{ fontSize: 14.5 }}>{verdict.summary}</p>
                  {verdict.suggestions[0] && <p className="small muted">{verdict.suggestions[0].text}</p>}
                  <button className="btn small light" onClick={async () => { await saveOutfit({ items: chosen.map((g) => g.id), source: 'photo', score: verdict.score.total, saved: true, wornDates: [Date.now()] }); notify('Tenue enregistrée dans ton historique'); }}>Enregistrer comme portée aujourd’hui</button>
                </div>
              )}
              <button className="btn block ghost section" onClick={() => galRef.current?.click()}>Essayer une autre photo</button>
            </div>
          )}
        </>
      )}
      <input ref={camRef} type="file" accept="image/*" capture="user" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
      <input ref={galRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
    </OverlayPage>
  );
}
