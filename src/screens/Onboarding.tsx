import { useState } from 'react';
import { useStore } from '../store';
import { Icon } from '../components/Icon';

const SLIDES = [
  { kicker: 'Ton dressing', title: <>Tous tes vêtements, <em>dans ta poche.</em></>, text: 'Photographie tes pièces : je reconnais les couleurs, je te propose une fiche, tu corriges si besoin.', icon: 'hanger' },
  { kicker: 'Ton styliste', title: <>Une tenue juste, <em>chaque matin.</em></>, text: 'Je compose des looks à partir de ce que tu possèdes vraiment, j’explique mes choix et j’apprends tes goûts.', icon: 'sparkle' },
  { kicker: 'Ta vie privée', title: <>Tout reste <em>sur ton iPhone.</em></>, text: 'Tes photos et ton dressing sont stockés uniquement sur cet appareil. Aucun compte, aucun abonnement.', icon: 'lock' },
];

export default function Onboarding() {
  const [i, setI] = useState(0);
  const [name, setName] = useState('');
  const setProfile = useStore((s) => s.setProfile);
  const last = i === SLIDES.length;
  return (
    <div className="app" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', padding: 'calc(var(--safe-t) + 28px) 24px calc(var(--safe-b) + 28px)' }}>
      <div className="wordmark center">Mon Styliste</div>
      <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', animation: 'enter .5s var(--ease) both' }}>
        {!last ? (
          <>
            <div style={{ width: 92, height: 92, borderRadius: '50%', background: 'var(--bg-2)', display: 'grid', placeItems: 'center', color: 'var(--taupe)', marginBottom: 34 }}><Icon name={SLIDES[i].icon} size={40} stroke={1.1} /></div>
            <div className="eyebrow">{SLIDES[i].kicker}</div>
            <h1 className="display" style={{ fontSize: 44 }}>{SLIDES[i].title}</h1>
            <p className="muted" style={{ fontSize: 16, marginTop: 16, maxWidth: 340 }}>{SLIDES[i].text}</p>
          </>
        ) : (
          <>
            <div className="eyebrow">Faisons connaissance</div>
            <h1 className="display" style={{ fontSize: 44 }}>Comment dois-je <em>t’appeler ?</em></h1>
            <input className="field" style={{ marginTop: 26 }} placeholder="Ton prénom (facultatif)" value={name} onChange={(e) => setName(e.target.value.slice(0, 30))} autoComplete="given-name" />
            <p className="muted small" style={{ marginTop: 14 }}>J’ai déjà noté que tu préfères les couleurs plutôt foncées et que tu n’aimes pas le jaune. Tu pourras ajuster tout ça dans ton profil.</p>
          </>
        )}
      </div>
      <div className="dots" style={{ marginBottom: 22 }}>{[0, 1, 2, 3].map((d) => <i key={d} className={d === i ? 'on' : ''} />)}</div>
      <button className="btn block" onClick={() => (last ? setProfile({ onboarded: true, name: name.trim() }) : setI(i + 1))}>
        {last ? 'Commencer' : 'Continuer'} <Icon name="arrow" size={18} />
      </button>
      {!last && <button className="link center" style={{ marginTop: 16, alignSelf: 'center' }} onClick={() => setI(SLIDES.length)}>Passer</button>}
    </div>
  );
}
