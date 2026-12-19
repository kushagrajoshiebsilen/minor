import { useEffect, useRef, useState } from 'react';
import { Check, MapPin, Minus, Plus, ShoppingBag, Store, X } from 'lucide-react';
import { getLanguageMeta } from '../../i18n/languages';
import { message, studioCopy } from '../../i18n/studio';
import { clampQuantity, isLiveListingId } from './cartStorage';
import './marketplace.css';

export default function ProductDetailModal({ product, cartQuantity, language, onClose, onAddToCart, onBuyNow, onOpenCart, onEnquire }) {
  const t = studioCopy(language);
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);
  const closeRef = useRef(null);
  const timerRef = useRef(null);
  const format = new Intl.NumberFormat(getLanguageMeta(language).speechCode, {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  });
  const isLive = isLiveListingId(product.id);
  const categoryKey = { Wood: 'Woodcraft', 'Block Print': 'Block' }[product.category] || product.category;
  const categoryLabel = t['cat' + categoryKey] || product.category;

  useEffect(() => {
    const previous = document.activeElement;
    closeRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      clearTimeout(timerRef.current);
      previous?.focus();
    };
  }, [onClose]);

  function handleAdd() {
    onAddToCart(product, quantity);
    setJustAdded(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setJustAdded(false), 2600);
  }

  return (
    <div
      className="atelier-dialog-backdrop marketplace-backdrop"
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <section
        className="atelier-panel marketplace-detail"
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-detail-title"
        data-lenis-prevent
      >
        <button
          ref={closeRef}
          type="button"
          className="atelier-button atelier-button--ghost marketplace-detail__close"
          aria-label={t.close}
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </button>

        <div className="marketplace-detail__media">
          <img src={product.image} alt={product.name} />
        </div>

        <div className="marketplace-detail__info">
          <div className="marketplace-detail__tags">
            {categoryLabel && <span className="marketplace-tag">{categoryLabel}</span>}
            <span className={`marketplace-tag ${isLive ? 'marketplace-tag--live' : 'marketplace-tag--sample'}`}>
              {isLive ? t.liveItemBadge : t.sampleItemBadge}
            </span>
          </div>

          <h2 id="product-detail-title" lang={product.language || undefined}>{product.name}</h2>

          {(product.artisanName || product.location) && (
            <p className="marketplace-detail__meta">
              {product.artisanName && (
                <span><Store size={15} aria-hidden="true" />{product.artisanName}</span>
              )}
              {product.location && (
                <span><MapPin size={15} aria-hidden="true" />{product.location}</span>
              )}
            </p>
          )}

          <p className="marketplace-detail__price">{format.format(product.price)}</p>

          {product.description && (
            <p className="marketplace-detail__desc" lang={product.language || undefined}>{product.description}</p>
          )}

          {Array.isArray(product.materials) && product.materials.length > 0 && (
            <div className="marketplace-detail__materials">
              <strong>{t.materialsLabel}</strong>
              <div>
                {product.materials.map((material) => (
                  <span key={material} className="marketplace-chip">{material}</span>
                ))}
              </div>
            </div>
          )}

          {!isLive && (
            <p className="marketplace-sample-note">{t.cartSampleNotice}</p>
          )}

          <div className="marketplace-detail__controls">
            <div className="marketplace-qty" aria-label={t.quantity}>
              <button
                type="button"
                aria-label={t.decreaseQty}
                disabled={quantity <= 1}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              >
                <Minus size={15} aria-hidden="true" />
              </button>
              <input
                type="number"
                min="1"
                max="1000"
                aria-label={t.quantity}
                value={quantity}
                onChange={(event) => setQuantity(clampQuantity(event.target.value))}
              />
              <button
                type="button"
                aria-label={t.increaseQty}
                disabled={quantity >= 1000}
                onClick={() => setQuantity((q) => Math.min(1000, q + 1))}
              >
                <Plus size={15} aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              className="atelier-button atelier-button--primary marketplace-detail__add"
              onClick={handleAdd}
            >
              {justAdded ? <Check aria-hidden="true" /> : <ShoppingBag aria-hidden="true" />}
              {justAdded ? message(t.inCart, { count: cartQuantity }) : t.addToCart}
            </button>
          </div>

          <div className="marketplace-detail__secondary">
            <button type="button" className="atelier-button" onClick={() => onBuyNow(product, quantity)}>
              {t.buyNow}
            </button>
            {cartQuantity > 0 && (
              <button type="button" className="atelier-button" onClick={onOpenCart}>
                <ShoppingBag aria-hidden="true" />
                {t.viewCart} ({cartQuantity})
              </button>
            )}
            {isLive && (
              <button type="button" className="atelier-button atelier-button--ghost" onClick={() => onEnquire(product)}>
                {t.enquiry}
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
