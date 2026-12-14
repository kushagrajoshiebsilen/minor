import { useState } from 'react';
import { ArrowRight, Box, Coins, Flower2, Mic, MicOff, MoreHorizontal, Plus, Send, ShoppingBag, X } from 'lucide-react';
import { atelierMedia } from './AtelierLayout';

export function ListingCards({ listings, t, money, onSelect }) {
  return <div className="atelier-listing-grid">
    {listings.map((item) => <article key={item.id} className="atelier-card">
      <img src={item.image} alt="" loading="lazy" decoding="async" />
      <div className="atelier-card__body">
        <span className={'atelier-card__status ' + (item.status === 'Paused' ? 'is-paused' : '')}>{item.status === 'Paused' ? t.paused : t.active}</span>
        <h3>{item.title}</h3>
        <div className="atelier-card__bottom">
          <strong>{money(item.price)}</strong>
          <button type="button" aria-label={`${t.view} ${item.title}`} onClick={() => onSelect(item)}><MoreHorizontal aria-hidden="true" /></button>
        </div>
      </div>
    </article>)}
  </div>;
}

export function ShopAssistant({ t, onAsk, onVoice, onClose, voiceOn, status, error, reply }) {
  const [question, setQuestion] = useState('');
  const [expanded, setExpanded] = useState(false);
  const voiceLabel = voiceOn ? t.stop : t.voice;
  return <section className="atelier-assistant" aria-label={t.askHelp} data-expanded={expanded}>
    <div className="atelier-assistant__art">
      <button type="button" className="atelier-doodle" aria-label={voiceLabel} aria-pressed={voiceOn}
        title={voiceLabel} onClick={() => { setExpanded(true); onVoice(); }}>
        <img src={atelierMedia + 'artisan-owl.webp'} alt="" />
        <span className="atelier-doodle__label">{voiceOn ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}{voiceLabel}</span>
      </button>
      <button type="button" className="atelier-assistant__close" aria-label={t.close}
        onClick={() => { setExpanded(false); onClose(); }}><X aria-hidden="true" /></button>
    </div>
    <div className="atelier-assistant__conversation">
      <form className="atelier-assistant__form" onSubmit={(event) => {
        event.preventDefault();
        if (!question.trim()) return;
        onAsk(question.trim());
        setQuestion('');
      }}>
        <input aria-label={t.ask} placeholder={t.ask} value={question} onChange={(event) => setQuestion(event.target.value)} />
        <button type="submit" aria-label={t.send} disabled={!question.trim()}><Send aria-hidden="true" /></button>
      </form>
      {(status || error || reply) && <p className="atelier-assistant__reply" role="status">{error || status || reply}</p>}
    </div>
  </section>;
}

export function ShopMetrics({ listings, orders, sales, a, money, onNavigate }) {
  const stats = [
    [Box, listings.length, a.totalListings, 'listings'], [ShoppingBag, orders.length, a.orders, 'orders'],
    [Coins, money(sales), a.totalEarnings, 'earnings'],
  ];
  return <div className="atelier-metrics">
    {stats.map(([Icon, value, label, page]) => <button key={page} type="button" className="atelier-metric" onClick={() => onNavigate(page)}>
      <Icon aria-hidden="true" /><span><strong>{value}</strong><small>{label}</small></span>
    </button>)}
  </div>;
}

export default function ArtisanDashboard({ listings, t, a, money, language, onNavigate, onSelect, onAdd }) {
  return <>
    <section className="atelier-welcome" aria-labelledby="atelier-heading">
      <img className="atelier-still-life" src={atelierMedia + 'lantern-and-pottery.webp'} alt="" />
      <img className="atelier-palace" src={atelierMedia + 'palace-engraving.webp'} alt="" />
      <div className="atelier-greeting">
        <h1 id="atelier-heading">{language === 'en' ? <><small>Welcome back,</small>Artisan!</> : a.welcomeBackArtisan}</h1>
        <p>{language === 'en' ? 'Manage your listings and connect with buyers.' : a.welcomeBackSub}</p>
      </div>
    </section>
    <section className="atelier-listings" aria-labelledby="atelier-listings-heading">
      <div className="atelier-section-heading">
        <h2 id="atelier-listings-heading"><Flower2 aria-hidden="true" />{a.yourListings}</h2>
        <div className="atelier-heading-actions">
          <button type="button" onClick={onAdd}><Plus aria-hidden="true" />{t.add}</button>
          {listings.length > 0 && <button type="button" onClick={() => onNavigate('listings')}>{t.viewAll}<ArrowRight aria-hidden="true" /></button>}
        </div>
      </div>
      {listings.length ? <ListingCards listings={listings.slice(0, 3)} t={t} money={money} onSelect={onSelect} /> : <p className="atelier-empty">{t.listingsIntro}</p>}
    </section>
  </>;
}
