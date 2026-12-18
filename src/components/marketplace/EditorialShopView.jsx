import { useState } from 'react';
import { Search, Store } from 'lucide-react';
import { getLanguageMeta } from '../../i18n/languages';
import { studioCopy } from '../../i18n/studio';
import { AtelierHeader, AtelierHeading } from '../studio/AtelierLayout';

export default function EditorialShopView({ products, onEnquire, language, setLanguage, onSwitchToSeller, onNavigateHome, onOpenLogin, onLogout, user, initialCategory }) {
  const t = studioCopy(language);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState(initialCategory);
  const format = new Intl.NumberFormat(getLanguageMeta(language).speechCode, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
  const group = (category) => ({ Wood: 'Woodcraft', 'Block Print': 'Block' }[category] || category);
  const categories = [...new Set(products.map((product) => group(product.category)))];
  const visible = products.filter((product) => (filter === 'All' || group(product.category) === filter)
    && [product.name, product.artisanName, product.category, product.location].some((value) => (value || '').toLowerCase().includes(search.toLowerCase().trim())));

  return <div className="atelier atelier-workshop atelier-bazaar">
    <div className="atelier-workshop-background" aria-hidden="true" />
    <AtelierHeader active="bazaar" language={language} setLanguage={setLanguage} onHome={onNavigateHome} onBazaar={() => setFilter('All')} onLogout={user ? onLogout : undefined} />
    {user && !user.demo && <div className="atelier-content"><strong>{user.profile.name || user.profile.shopName}</strong></div>}
    {user?.demo && <div className="atelier-demo-bar"><strong>{t.sample}</strong><button type="button" onClick={onLogout}>{t.demoExit}</button></div>}
    <main className="atelier-content">
      <AtelierHeading title={t.bazaar} description={t.marketplaceIntro}>
        {onSwitchToSeller
          ? <button type="button" className="atelier-button atelier-period" onClick={onSwitchToSeller}><Store />{t.studio}</button>
          : !user && <button type="button" className="atelier-button atelier-period" onClick={onOpenLogin}>{t.login}</button>}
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
          {visible.map((product) => <article className="atelier-card" key={product.id}>
            <img src={product.image} alt="" loading="lazy" decoding="async" />
            <div className="atelier-card__body">
              <h3>{product.name}</h3>
              <p>{[product.artisanName, product.location].filter(Boolean).join(' · ')}</p>
              {product.description && <p lang={product.language || undefined}>{product.description}</p>}
              <div className="atelier-card__bottom"><strong>{format.format(product.price)}</strong>
                {/^[a-f0-9]{24}$/.test(product.id) ? <button type="button" className="atelier-button" onClick={() => onEnquire(product)}>{t.enquiry}</button> : <small>{t.sampleBrowse}</small>}
              </div>
            </div>
          </article>)}
        </div> : <p className="atelier-empty">{t.noCrafts}</p>}
      </section>
    </main>
  </div>;
}
