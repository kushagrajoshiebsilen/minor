import { useEffect, useState } from 'react';
import { ArrowRight, Camera, Mic, ShoppingBag, Volume2 } from 'lucide-react';
import { studioCopy } from '../../i18n/studio';
import { speakText } from '../../utils/speechEngine';
import { AtelierHeader, atelierMedia } from '../studio/AtelierLayout';
import './landing-page.css';

export default function EditorialLandingView({ onStartSelling, onBrowseCrafts, onDashboard, onLogout, onHome, user, language, setLanguage }) {
  const t = studioCopy(language);
  const [intro, setIntro] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'done' : 'video');
  useEffect(() => {
    if (intro !== 'video') return;
    const timeout = window.setTimeout(() => setIntro('reveal'), 14_000);
    return () => window.clearTimeout(timeout);
  }, [intro]);
  const [slider, setSlider] = useState(50);
  const flow = [[Mic, t.speakTitle, t.speakCopy], [Camera, t.snapTitle, t.snapCopy], [ShoppingBag, t.sellTitle, t.sellCopy]];
  const crafts = [
    ['Pottery', 'terracotta.webp'], ['Textiles', 'kantha.webp'],
    ['Woodcraft', 'wood-elephant.webp'], ['Ceramics', 'ceramic-bowls.webp'],
  ];
  return <div className="atelier atelier-landing" onFocus={(event) => {
    if (!event.target.closest('.atelier-home-reveal')) setIntro('done');
  }}>
    {intro !== 'done' && <div className={`atelier-home-reveal ${intro === 'reveal' ? 'is-opening' : ''}`}
      onAnimationEnd={(event) => { if (event.target === event.currentTarget) setIntro('done'); }}>
      <video src={atelierMedia + 'karigarbazaar-logo-intro.mp4'} aria-hidden="true" autoPlay muted playsInline
        onEnded={() => setIntro('reveal')} onError={() => setIntro('reveal')} />
      {intro === 'video' && <button type="button" className="atelier-button atelier-intro-skip"
        onClick={() => setIntro('done')}>{t.skipIntro}<ArrowRight aria-hidden="true" /></button>}
    </div>}
    <AtelierHeader language={language} setLanguage={setLanguage} onHome={onHome} onBazaar={() => onBrowseCrafts()} onLogout={user ? onLogout : undefined} />
    <main className="atelier-content">
      <section className="atelier-landing-hero">
        <div>
          <p className="atelier-mission">{t.mission}</p>
          <h1>{t.hero}</h1>
          <p className="atelier-landing-description">{t.missionCopy}</p>
          <div className="atelier-actions">
            <button type="button" className="atelier-button atelier-button--primary" onClick={onStartSelling}>{t.sell}<ArrowRight aria-hidden="true" /></button>
            <button type="button" className="atelier-button" onClick={() => onBrowseCrafts()}>{t.explore}</button>
            <a className="atelier-button atelier-button--ghost" href="#how-it-works">{t.how}</a>
            {user && <button type="button" className="atelier-button atelier-button--ghost" onClick={onDashboard}>{user.role === 'seller' ? t.studio : t.bazaar}</button>}
            <button type="button" className="atelier-button atelier-button--ghost" onClick={() => speakText(t.missionCopy, language)} aria-label={t.voiceHelpLabel} title={t.voiceHelpLabel}><Volume2 aria-hidden="true" /></button>
          </div>
        </div>
      </section>
      <section className="atelier-panel atelier-landing-steps" id="how-it-works" aria-labelledby="atelier-how">
        <h2 id="atelier-how">{t.how}</h2>
        <ol>
          {flow.map(([Icon, title, description]) => <li key={title}>
            <Icon aria-hidden="true" /><h3>{title}</h3><p>{description}</p>
          </li>)}
        </ol>
      </section>
      <section className="atelier-panel atelier-landing-comparison">
        <div><h2>{t.compare}</h2><p>{t.snapCopy}</p></div>
        <div className="atelier-compare" style={{ '--compare': slider + '%' }} dir="ltr">
          <img src={atelierMedia + 'terracotta-enhanced.webp'} alt={t.enhanced} loading="lazy" />
          <img src={atelierMedia + 'terracotta.webp'} alt={t.original} loading="lazy" />
          <span aria-hidden="true" />
          <input type="range" min="0" max="100" value={slider} onChange={(event) => setSlider(Number(event.target.value))} aria-label={t.compare} />
          <b className="atelier-compare-original">{t.original}</b><b className="atelier-compare-enhanced">{t.enhanced}</b>
        </div>
      </section>
      <section className="atelier-panel">
        <div className="atelier-pane-top">
          <h2>{t.crafts}</h2><button type="button" className="atelier-button atelier-button--ghost" onClick={() => onBrowseCrafts()}>{t.viewAll}<ArrowRight aria-hidden="true" /></button>
        </div>
        <div className="atelier-landing-crafts">
          {crafts.map(([category, image]) => <button className="atelier-card" key={category} type="button" onClick={() => onBrowseCrafts(category)}>
            <img src={atelierMedia + image} alt="" loading="lazy" />
            <strong>{t['cat' + category]}</strong>
          </button>)}
        </div>
      </section>
    </main>
  </div>;
}
