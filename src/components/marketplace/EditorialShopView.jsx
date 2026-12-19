import { useEffect, useRef, useState } from 'react';
import { Check, Search, ShoppingBag, Store } from 'lucide-react';
import { getLanguageMeta } from '../../i18n/languages';
import { message, studioCopy } from '../../i18n/studio';
import { AtelierHeader, AtelierHeading } from '../studio/AtelierLayout';
import { isLiveListingId } from './cartStorage';
import './marketplace.css';

export default function EditorialShopView({
  products,
  cartItems,
  cartCount,
  onSelectProduct,
  onAddToCart,
  onOpenCart,
  language,
  setLanguage,
  onSwitchToSeller,
  onNavigateHome,
  onOpenLogin,
  onLogout,
  user,
  initialCategory,
}) {
  const t = studioCopy(language);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState(initialCategory);
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);
  const format = new Intl.NumberFormat(getLanguageMeta(language).speechCode, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
  const group = (category) => ({ Wood: 'Woodcraft', 'Block Print': 'Block' }[category] || category);
  const categories = [...new Set(products.map((product) => group(product.category)))];
  const visible = products.filter((product) => (filter === 'All' || group(product.category) === filter)
    && [product.name, product.artisanName, product.category, product.location].some((value) => (value || '').toLowerCase().includes(search.toLowerCase().trim())));
  const quantities = new Map(cartItems.map((item) => [item.id, item.quantity]));

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  function handleQuickAdd(product) {
    onAddToCart(product, 1);
    setToast(message(t.addedToCart, { name: product.name }));
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3200);
  }

  return <div className="atelier atelier-workshop atelier-bazaar">
    <div className="atelier-workshop-background" aria-hidden="true" />
    <AtelierHeader
      active="bazaar"
      language={language}
      setLanguage={setLanguage}
      onHome={onNavigateHome}
      onBazaar={() => setFilter('All')}
      onCart={onOpenCart}
      cartCount={cartCount}
      onLogout={user ? onLogout : undefined}
    />
    {user && !user.demo && <div className="atelier-content"><strong>{user.profile.name || user.profile.shopName}</strong></div>}
    {user?.demo && <div className="atelier-demo-bar"><strong>{t.sample}</strong><button type="button" onClick={onLogout}>{t.demoExit}</button></div>}
    <main className="atelier-content">
      <AtelierHeading title={t.bazaar} description={t.marketplaceIntro}>
        <div className="atelier-heading-actions atelier-period">
          <button type="button" className="atelier-button" onClick={onOpenCart}>
            <ShoppingBag aria-hidden="true" />
            {cartCount > 0 ? `${t.cart} (${cartCount})` : t.cart}
          </button>
          {onSwitchToSeller
            ? <button type="button" className="atelier-button" onClick={onSwitchToSeller}><Store aria-hidden="true" />{t.studio}</button>
            : !user && <button type="button" className="atelier-button" onClick={onOpenLogin}>{t.login}</button>}
        </div>
      </AtelierHeading>
      <section className="atelier-panel">
        <div className="atelier-pane-top">
          <div className="atelier-filters">
            {['All', ...categories].map((category) => <button key={category} type="button" aria-pressed={filter === category} onClick={() => setFilter(category)}>
              {category === 'All' ? t.all : t['cat' + category] || category}
            </button>)}
          </div>
          <label className="atelier-actions">
            <Search size={17} aria-hidden="true" />
            <input type="search" aria-label={t.search} className="atelier-small-search" placeholder={t.search} value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
        </div>
        {visible.length > 0 ? <div className="atelier-listing-grid">
          {visible.map((product) => {
            const live = isLiveListingId(product.id);
            const qtyInCart = quantities.get(product.id) || 0;
            return <article className="atelier-card" key={product.id}>
              <button
                type="button"
                className="marketplace-card__select"
                aria-label={message(t.viewDetails, { name: product.name })}
                onClick={() => onSelectProduct(product)}
              >
                <span className="marketplace-card__image">
                  <img src={product.image} alt="" loading="lazy" decoding="async" />
                  <span className={`marketplace-card__badge ${live ? 'marketplace-card__badge--live' : 'marketplace-card__badge--sample'}`}>
                    {live ? t.liveItemBadge : t.sampleItemBadge}
                  </span>
                </span>
                <span className="marketplace-card__content">
                  <h3>{product.name}</h3>
                  <span className="marketplace-card__origin">{[product.artisanName, product.location].filter(Boolean).join(' · ')}</span>
                  {product.description && <span className="marketplace-card__desc" lang={product.language || undefined}>{product.description}</span>}
                </span>
              </button>
              <div className="marketplace-card__footer">
                <strong>{format.format(product.price)}</strong>
                <button
                  type="button"
                  className={`atelier-button marketplace-card__add${qtyInCart > 0 ? ' is-in-cart' : ''}`}
                  onClick={() => handleQuickAdd(product)}
                >
                  {qtyInCart > 0 ? <Check size={15} aria-hidden="true" /> : <ShoppingBag size={15} aria-hidden="true" />}
                  {qtyInCart > 0 ? message(t.inCart, { count: qtyInCart }) : t.addToCart}
                </button>
              </div>
            </article>;
          })}
        </div> : <p className="atelier-empty">{t.noCrafts}</p>}
      </section>
    </main>
    {toast && <div className="marketplace-toast" role="status" aria-live="polite">
      <span>{toast}</span>
      <button type="button" onClick={() => { setToast(''); onOpenCart(); }}>{t.viewCart}</button>
    </div>}
  </div>;
}
