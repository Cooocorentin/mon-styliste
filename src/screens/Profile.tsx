import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { Icon } from '../components/Icon';
import { Photo, Sheet } from '../components/ui';
import { STYLES } from '../lib/catalog';
import { FAMILY_LABEL, NAMED_COLORS, type ColorFamily } from '../lib/colors';
import { exportAll, importAll, wipeAll } from '../lib/db';
import { insights } from '../engine/profile';

const FAMS = Object.keys(FAMILY_LABEL) as ColorFamily[];

export default function Profile() {
  const { profile, setProfile, garments, outfits, open, notify, reload } = useStore();
  const [storage, setStorage] = useState<{ used: number; persisted: boolean } | null>(null);
  const [importText, setImportText] = useState<string | null>(null);
  const [wipe, setWipe] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const ins = insights(profile, garments);

  useEffect(() => {
    (async () => {
      try {
        const est = await navigator.storage?.estimate?.();
        const persisted = (await navigator.storage?.persisted?.()) ?? false;
        setStorage({ used: est?.usage ?? 0, persisted });
      } catch { /* non disponible */ }
    })();
  }, [garments.length]);

  async function doExport() {
    try {
      const blob = await exportAll();
      const name = `mon-styliste-${new Date().toISOString().slice(0, 10)}.json`;
      const file = new File([blob], name, { type: 'application/json' });
      const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
      if (nav.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Sauvegarde MON STYLISTE' });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = name; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
      notify('Sauvegarde prête');
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') notify('La sauvegarde n’a pas pu être créée.');
    }
  }

  async function doImport(mode: 'merge' | 'replace') {
    if (!importText) return;
    try {
      const r = await importAll(importText, mode);
      await reload();
      notify(`${r.garments} pièces et ${r.outfits} tenues restaurées`);
    } catch {
      notify('Ce fichier ne ressemble pas à une sauvegarde MON STYLISTE.');
    }
    setImportText(null);
  }

  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  return (
    <div className="screen">
      <div className="page-head">
        <div>
          <div className="eyebrow">Mon profil</div>
          <h1 className="display">{profile.name || 'Mon style'}</h1>
        </div>
      </div>

      <div className="bubble-ai">
        <div className="who"><span className="avatar">S</span>Ce que j’ai compris de toi</div>
        {ins.lines.map((l, i) => <p key={i} style={{ margin: i ? '6px 0 0' : 0, fontSize: 14.5 }}>{l}</p>)}
        {ins.favItems.length > 0 && <><div className="eyebrow" style={{ marginTop: 14 }}>Tes pièces préférées</div><div className="board-mini" style={{ marginTop: 8 }}>{ins.favItems.map((g) => <button key={g.id} onClick={() => open({ name: 'vetement', id: g.id })}><Photo id={g.thumbId} v={g.updatedAt} /></button>)}</div></>}
        <div className="tiny muted" style={{ marginTop: 12 }}>{ins.count} avis donnés · {outfits.length} tenues dans l’historique</div>
      </div>

      <button className="slot-row section" style={{ marginTop: 16 }} onClick={() => open({ name: 'historique' })}>
        <span className="add" style={{ border: 0, background: 'var(--bg-2)', width: 48, height: 48, borderRadius: '50%' }}><Icon name="history" /></span>
        <span className="grow"><b>Historique et favoris</b><br /><span className="small muted">Retrouve et recrée tes tenues</span></span>
        <Icon name="chevron" size={18} />
      </button>

      <div className="section">
        <h2 className="h2">Mes goûts</h2>
        <span className="label">Prénom</span>
        <input className="field" value={profile.name} placeholder="Ton prénom" onChange={(e) => setProfile({ name: e.target.value.slice(0, 30) })} />

        <span className="label">Préférence pour les couleurs foncées</span>
        <input type="range" min={0} max={1} step={0.05} value={profile.darkPreference} onChange={(e) => setProfile({ darkPreference: Number(e.target.value) })} aria-label="Préférence pour les couleurs foncées" />
        <div className="row tiny muted" style={{ justifyContent: 'space-between' }}><span>Indifférent</span><span>Forte</span></div>

        <span className="label">Couleurs que je n’aime pas</span>
        <div className="chips wrap">
          {FAMS.map((f) => { const on = profile.dislikedColors.includes(f); const hex = NAMED_COLORS.find((c) => c.family === f)?.hex; return <button key={f} className={`chip ${on ? 'on' : ''}`} onClick={() => setProfile({ dislikedColors: toggle(profile.dislikedColors, f), likedColors: profile.likedColors.filter((x) => x !== f) })}><span className="swatch" style={{ background: hex, width: 14, height: 14 }} />{FAMILY_LABEL[f]}</button>; })}
        </div>
        <span className="label">Couleurs que j’aime</span>
        <div className="chips wrap">
          {FAMS.filter((f) => !profile.dislikedColors.includes(f)).map((f) => { const on = profile.likedColors.includes(f); const hex = NAMED_COLORS.find((c) => c.family === f)?.hex; return <button key={f} className={`chip ${on ? 'on' : ''}`} onClick={() => setProfile({ likedColors: toggle(profile.likedColors, f) })}><span className="swatch" style={{ background: hex, width: 14, height: 14 }} />{FAMILY_LABEL[f]}</button>; })}
        </div>
        <span className="label">Styles que j’affectionne</span>
        <div className="chips wrap">
          {STYLES.map((s) => { const on = profile.preferredStyles.includes(s.id); return <button key={s.id} className={`chip ${on ? 'on' : ''}`} onClick={() => setProfile({ preferredStyles: toggle(profile.preferredStyles, s.id) })}>{s.label}</button>; })}
        </div>
        <span className="label">Influence des tendances</span>
        <input type="range" min={0} max={1} step={0.05} value={profile.trendInfluence} onChange={(e) => setProfile({ trendInfluence: Number(e.target.value) })} aria-label="Influence des tendances" />
        <div className="row tiny muted" style={{ justifyContent: 'space-between' }}><span>Aucune</span><span>Légère inspiration (jamais au-dessus de tes goûts)</span></div>
      </div>

      <div className="section">
        <h2 className="h2">Mes données</h2>
        <div className="banner" style={{ marginTop: 14 }}><Icon name="lock" size={20} /><span>Ton dressing, tes photos et ton profil sont stockés <b>uniquement sur cet iPhone</b>. Seul le fil d’actualités est téléchargé depuis Internet ; rien n’est jamais envoyé.</span></div>
        {storage && <p className="small muted">Espace utilisé : {(storage.used / 1024 / 1024).toFixed(1)} Mo · {storage.persisted ? 'stockage protégé contre l’effacement automatique' : 'pense à installer l’app sur l’écran d’accueil et à exporter régulièrement'}</p>}
        <div className="stack" style={{ marginTop: 12 }}>
          <button className="btn block light" onClick={doExport}><Icon name="download" size={18} /> Exporter ma sauvegarde</button>
          <button className="btn block light" onClick={() => fileRef.current?.click()}><Icon name="upload" size={18} /> Restaurer une sauvegarde</button>
          <button className="btn block ghost" style={{ color: '#8a3a2a' }} onClick={() => setWipe(1)}><Icon name="trash" size={18} /> Supprimer toutes mes données</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; if (f.size > 500 * 1024 * 1024) { notify('Fichier trop volumineux.'); return; } setImportText(await f.text()); }} />
      </div>

      <div className="section">
        <h2 className="h2">À propos</h2>
        <p className="small muted" style={{ marginTop: 10 }}>MON STYLISTE fonctionne sans abonnement ni compte. Les conseils sont calculés directement sur ton iPhone par un moteur de stylisme (harmonies de couleurs, matières, proportions, registres, météo, occasion et tes goûts). La reconnaissance photo identifie les couleurs de façon fiable ; la catégorie reste une estimation à confirmer.</p>
        <p className="tiny muted">Version 1.0</p>
      </div>

      {importText && (
        <Sheet title="Restaurer" onClose={() => setImportText(null)}>
          <p className="muted" style={{ marginTop: 0 }}>Veux-tu ajouter le contenu de la sauvegarde à ton dressing actuel, ou le remplacer entièrement ?</p>
          <div className="stack">
            <button className="btn block" onClick={() => doImport('merge')}>Ajouter à mon dressing</button>
            <button className="btn block light" onClick={() => doImport('replace')}>Remplacer tout</button>
          </div>
        </Sheet>
      )}
      {wipe > 0 && (
        <Sheet title="Tout supprimer ?" onClose={() => setWipe(0)}>
          <p className="muted" style={{ marginTop: 0 }}>{wipe === 1 ? 'Toutes tes photos, ton dressing, tes tenues et ton profil seront définitivement effacés de cet iPhone. Pense à exporter une sauvegarde avant.' : 'Dernière confirmation : cette action est irréversible.'}</p>
          <div className="row">
            <button className="btn light grow" onClick={() => setWipe(0)}>Annuler</button>
            <button className="btn danger grow" onClick={async () => { if (wipe === 1) { setWipe(2); return; } await wipeAll(); localStorage.clear(); location.reload(); }}>{wipe === 1 ? 'Continuer' : 'Tout effacer'}</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
