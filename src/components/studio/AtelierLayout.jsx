import {
  ArrowRight, BarChart3, Bell, Box, Check, ChevronDown, Headset, Home, Languages, LogOut, Search, ShoppingBag, Store, UserRound,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SUPPORTED_LANGUAGES } from '../../i18n/languages';
import { studioCopy } from '../../i18n/studio';
import './artisan-dashboard.css';
import './atelier-pages.css';

export const atelierMedia = `${import.meta.env.BASE_URL}media/atelier/`;

export function AtelierHeader({ active, language, setLanguage, onNavigate, onSearch, onPending, onBazaar, onCart, cartCount = 0, onLogout, onHome, pending }) {
  const t = studioCopy(language);
  const [menu, setMenu] = useState(null);
  const [languagesOpen, setLanguagesOpen] = useState(true);
  const [query, setQuery] = useState('');
  const toolbar = useRef(null);
  const search = useRef(null);
  const searchButton = useRef(null);
  const accountButton = useRef(null);

  useEffect(() => {
    if (!menu) return;
    if (menu === 'search') search.current?.focus();
    const dismiss = (event) => { if (!toolbar.current?.contains(event.target)) setMenu(null); };
    const escape = (event) => {
      if (event.key !== 'Escape') return;
      setMenu(null);
      (menu === 'search' ? searchButton : accountButton).current?.focus();
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [menu]);

  function action(fn) {
    setMenu(null);
    fn();
  }

  const navigation = [
    ['dashboard', t.home, Home], ['listings', t.navMyListings, Box],
    ['orders', t.navOrders, ShoppingBag], ['earnings', t.navEarnings, BarChart3],
  ];
  return <header className="atelier-header">
    <button type="button" className="atelier-brand" onClick={onHome || (() => onNavigate('dashboard'))}>
      <span className="atelier-brand__emblem" aria-hidden="true">🏺</span>
      <span><strong>Karigar<span>Bazaar</span></strong><small>{t.studio}</small></span>
    </button>
    {(onNavigate || onBazaar) && <nav className="atelier-nav" aria-label={t.studio}>
      {onNavigate && navigation.map(([page, title, Icon]) =>
        <button key={page} type="button" aria-current={active === page ? 'page' : undefined} onClick={() => action(() => onNavigate(page))}>
          <Icon aria-hidden="true" /><span>{title}</span>
        </button>,
      )}
      {onBazaar && <button type="button" aria-current={active === 'bazaar' ? 'page' : undefined} onClick={onBazaar}>
        <Store aria-hidden="true" /><span>{t.bazaar}</span>
      </button>}
    </nav>}
    <div className="atelier-toolbar" ref={toolbar}>
      {onSearch && <button ref={searchButton} type="button" aria-label={t.search} aria-expanded={menu === 'search'}
        onClick={() => setMenu(menu === 'search' ? null : 'search')}><Search aria-hidden="true" /></button>}
      {onPending && <button type="button" className={pending ? 'atelier-bell' : undefined} aria-label={t.pendingOrders} onClick={() => action(onPending)}>
        <Bell aria-hidden="true" />
      </button>}
      {onCart && <button type="button" className="atelier-cart-btn" aria-label={cartCount > 0 ? `${t.cart} (${cartCount})` : t.cart}
        onClick={() => action(onCart)}>
        <ShoppingBag aria-hidden="true" />
        {cartCount > 0 && <span className="atelier-cart-badge" aria-hidden="true">{cartCount > 99 ? '99+' : cartCount}</span>}
      </button>}
      <button ref={accountButton} type="button" className="atelier-account" aria-label={t.account}
        aria-expanded={menu === 'account'} onClick={() => setMenu(menu === 'account' ? null : 'account')}>
        <span><UserRound aria-hidden="true" /></span><ChevronDown aria-hidden="true" />
      </button>
      {menu === 'search' && <form className="atelier-popover atelier-search" role="search" onSubmit={(event) => {
        event.preventDefault();
        action(() => onSearch(query.trim()));
      }}>
        <label htmlFor="atelier-search-input">{t.search}</label>
        <div><input id="atelier-search-input" ref={search} type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
          <button type="submit" aria-label={t.search}><ArrowRight aria-hidden="true" /></button>
        </div>
      </form>}
      {menu === 'account' && <div className="atelier-popover atelier-account-menu">
        <div className="atelier-account-heading">
          <span className="atelier-account-avatar"><UserRound aria-hidden="true" /></span>
          <div><strong dir="auto">{language === 'en' ? 'My Account' : t.account}</strong><small dir="auto">{t.profileIntro}</small></div>
        </div>
        <div className="atelier-account-body">
        {onNavigate && <>
          <button className="atelier-account-row" type="button" onClick={() => action(() => onNavigate('profile'))}><UserRound aria-hidden="true" /><span dir="auto">{t.navProfile}</span></button>
          <button className="atelier-account-row" type="button" onClick={() => action(() => onNavigate('support'))}><Headset aria-hidden="true" /><span dir="auto">{t.navSupport}</span></button>
        </>}
        <button className="atelier-account-row atelier-language-toggle" type="button" aria-expanded={languagesOpen}
          onClick={() => setLanguagesOpen((open) => !open)}><Languages aria-hidden="true" /><span dir="auto">{t.language}</span><ChevronDown aria-hidden="true" /></button>
        {languagesOpen && <div className="atelier-language-grid" role="group" aria-label={t.language}>
          {SUPPORTED_LANGUAGES.map(({ code, name, nativeName }) => <button key={code} type="button" aria-pressed={language === code}
            onClick={() => setLanguage(code)}>
            <span>{name}{nativeName !== name && <small dir="auto">{nativeName}</small>}</span>
            {language === code && <Check aria-hidden="true" />}
          </button>)}
        </div>}
        {onLogout && <button className="atelier-account-row" type="button" onClick={() => action(onLogout)}><LogOut aria-hidden="true" /><span dir="auto">{t.signOut}</span></button>}
        </div>
      </div>}
    </div>
  </header>;
}

export function AtelierHeading({ title, description, children }) {
  return <section className="atelier-page-heading">
    <img className="atelier-page-still" src={atelierMedia + 'lantern-and-pottery.webp'} alt="" />
    <div><h1>{title}</h1><p>{description}</p></div>
    <img className="atelier-page-palace" src={atelierMedia + 'palace-engraving.webp'} alt="" />
    {children}
  </section>;
}
