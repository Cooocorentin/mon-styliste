import { Component, useEffect, type ReactNode } from 'react';
import { useStore, type Tab } from './store';
import { Icon } from './components/Icon';
import { Toast } from './components/ui';
import Home from './screens/Home';
import Wardrobe from './screens/Wardrobe';
import Stylist from './screens/Stylist';
import Trends from './screens/Trends';
import Profile from './screens/Profile';
import AddGarment from './screens/AddGarment';
import GarmentDetail from './screens/GarmentDetail';
import History from './screens/History';
import LookCheck from './screens/LookCheck';
import Onboarding from './screens/Onboarding';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'accueil', label: 'Accueil', icon: 'home' },
  { id: 'dressing', label: 'Dressing', icon: 'hanger' },
  { id: 'styliste', label: 'Styliste', icon: 'sparkle' },
  { id: 'tendances', label: 'Tendances', icon: 'trend' },
  { id: 'profil', label: 'Profil', icon: 'user' },
];

export default function App() {
  const { ready, init, tab, setTab, overlays, profile } = useStore();
  useEffect(() => { init(); }, [init]);

  if (!ready) return <div className="app" style={{ display: 'grid', placeItems: 'center', height: '100vh' }}><div className="wordmark">Mon Styliste</div></div>;
  if (!profile.onboarded) return <Onboarding />;

  const top = overlays[overlays.length - 1];
  return (
    <ErrorBoundary>
      <div className="app">
        <main key={tab} aria-hidden={!!top}>
          {tab === 'accueil' && <Home />}
          {tab === 'dressing' && <Wardrobe />}
          {tab === 'styliste' && <Stylist />}
          {tab === 'tendances' && <Trends />}
          {tab === 'profil' && <Profile />}
        </main>
        {overlays.map((o, i) => (
          <div key={i} style={{ display: i === overlays.length - 1 ? 'block' : 'none' }}>
            {o.name === 'ajout' && <AddGarment files={o.files} />}
            {o.name === 'vetement' && <GarmentDetail id={o.id} />}
            {o.name === 'edition' && <AddGarment editId={o.id} />}
            {o.name === 'historique' && <History initial={o.tab} />}
            {o.name === 'photo-portee' && <LookCheck />}
          </div>
        ))}
        <nav className="nav" aria-label="Navigation principale">
          <div className="nav-inner">
            {TABS.map((t) => (
              <button key={t.id} className={`${tab === t.id && !top ? 'on' : ''} ${t.id === 'styliste' ? 'center-btn' : ''}`} onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
                {t.id === 'styliste' ? <span className="bubble"><Icon name="sparkle" size={22} /></span> : <Icon name={t.icon} size={23} stroke={tab === t.id ? 1.8 : 1.4} />}
                {t.id !== 'styliste' && t.label}
              </button>
            ))}
          </div>
        </nav>
        <Toast />
      </div>
    </ErrorBoundary>
  );
}

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.error(e); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="screen center" style={{ paddingTop: 120 }}>
        <div className="wordmark">Mon Styliste</div>
        <h1 className="display" style={{ fontSize: 32, marginTop: 30 }}>Un petit faux pli…</h1>
        <p className="muted">Quelque chose ne s’est pas affiché correctement. Ton dressing est intact.</p>
        <button className="btn" style={{ marginTop: 20 }} onClick={() => location.reload()}>Recharger</button>
      </div>
    );
  }
}
