import { useEffect, useRef, useState } from 'react';
import { Check, Minus, Package, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { getLanguageMeta } from '../../i18n/languages';
import { message, studioCopy } from '../../i18n/studio';
import { request } from '../../utils/api';
import { isLiveListingId } from './cartStorage';
import './marketplace.css';

const WHATSAPP_NUMBER = '917648806623';

function buildWhatsAppUrl({ refs, orderedItems, total, name, contact, note, format }) {
  const lines = [
    'Hello KarigarBazaar, I have placed an order.',
    '',
    refs.length > 0 ? `Order Ref: ${refs.map((id) => `#${id}`).join(', ')}` : null,
    'Items:',
    ...orderedItems.map((item) => `- ${item.name} x${item.quantity} (${format.format(item.price * item.quantity)})`),
    '',
    `Total: ${format.format(total)}`,
    name ? `Name: ${name}` : null,
    contact ? `Contact: ${contact}` : null,
    note?.trim() ? `Delivery / Notes: ${note.trim()}` : null,
  ].filter((line) => line !== null);
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export default function CartDrawer({ items, user, language, onClose, onUpdateQty, onRemove, onClear, onLogin }) {
  const t = studioCopy(language);
  const [tab, setTab] = useState('cart');
  const [name, setName] = useState(user?.demo ? 'Demo Buyer' : user?.profile?.name || user?.profile?.shopName || '');
  const [contact, setContact] = useState(user?.demo ? 'demo-buyer@example.test' : user?.phone || '');
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('');
  const [errorText, setErrorText] = useState('');
  const [sentRefs, setSentRefs] = useState([]);
  const [whatsappUrl, setWhatsappUrl] = useState('');
  const [orders, setOrders] = useState([]);
  const [ordersState, setOrdersState] = useState('idle');
  const closeRef = useRef(null);
  const requestKeys = useRef({});
  const format = new Intl.NumberFormat(getLanguageMeta(language).speechCode, {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  });

  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalAmount = items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  useEffect(() => {
    const previous = document.activeElement;
    closeRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previous?.focus();
    };
  }, [onClose]);

  useEffect(() => {
    if (tab !== 'orders' || !user) return;
    const controller = new AbortController();
    request('/api/buyer/orders', { signal: controller.signal })
      .then((data) => {
        setOrders(Array.isArray(data) ? data : []);
        setOrdersState('ready');
      })
      .catch(() => {
        if (!controller.signal.aborted) setOrdersState('error');
      });
    return () => controller.abort();
  }, [tab, user]);

  function openOrdersTab() {
    setOrdersState('loading');
    setTab('orders');
  }

  async function submitOrder(event) {
    event.preventDefault();
    if (!user) {
      onLogin();
      return;
    }
    if (status === 'sending' || items.length === 0) return;
    setStatus('sending');
    setErrorText('');
    const succeeded = [];
    const orderedItems = [];
    const refs = [];
    const failed = [];

    for (const item of items) {
      requestKeys.current[item.id] ||= crypto.randomUUID();
      const endpoint = isLiveListingId(item.id) ? '/api/enquiries' : '/api/catalog-orders';
      try {
        const result = await request(endpoint, {
          method: 'POST',
          body: {
            listing: item.id,
            name,
            contact,
            quantity: item.quantity,
            note,
            requestKey: requestKeys.current[item.id],
          },
        });
        delete requestKeys.current[item.id];
        succeeded.push(item.id);
        orderedItems.push(item);
        if (result?.id) refs.push(result.id);
      } catch (error) {
        failed.push(`${item.name}${error?.message ? ` (${error.message})` : ''}`);
      }
    }

    for (const id of succeeded) onRemove(id);
    if (refs.length > 0) setSentRefs((prev) => [...prev, ...refs]);

    if (failed.length > 0) {
      setStatus('error');
      setErrorText(message(t.cartPartialError, { items: failed.join(', ') }));
    } else {
      setStatus('sent');
    }

    if (orderedItems.length > 0) {
      const orderedTotal = orderedItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
      const url = buildWhatsAppUrl({ refs, orderedItems, total: orderedTotal, name, contact, note, format });
      setWhatsappUrl(url);
      if (failed.length === 0) {
        window.location.assign(url);
      }
    }
  }

  function orderStatusLabel(value) {
    if (value === 'Pending') return t.pending;
    if (value === 'Shipped') return t.shipped;
    if (value === 'Delivered') return t.delivered;
    if (value === 'Confirmed') return t.orderConfirmed;
    return value;
  }

  return (
    <div
      className="atelier-dialog-backdrop marketplace-drawer-backdrop"
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <aside
        className="atelier-panel marketplace-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-drawer-title"
        data-lenis-prevent
      >
        <div className="marketplace-drawer__header">
          <div>
            <h2 id="cart-drawer-title">
              {tab === 'orders' ? <Package aria-hidden="true" /> : <ShoppingBag aria-hidden="true" />}
              {tab === 'orders' ? t.myOrders : t.cart}
            </h2>
            {tab === 'cart' && totalCount > 0 && (
              <small>
                {totalCount === 1 ? t.itemCountOne : message(t.itemsCount, { count: totalCount })}
              </small>
            )}
          </div>
          <button
            ref={closeRef}
            type="button"
            className="atelier-button atelier-button--ghost"
            aria-label={t.close}
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </button>
        </div>

        {user && (
          <div className="marketplace-drawer__tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'cart'}
              onClick={() => setTab('cart')}
            >
              <ShoppingBag size={15} aria-hidden="true" />
              {totalCount > 0 ? `${t.cart} (${totalCount})` : t.cart}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'orders'}
              onClick={openOrdersTab}
            >
              <Package size={15} aria-hidden="true" />
              {t.myOrders}
            </button>
          </div>
        )}

        {tab === 'orders' ? (
          ordersState === 'loading' ? (
            <div className="marketplace-drawer__empty">
              <p>{t.loadingOrders}</p>
            </div>
          ) : ordersState === 'error' ? (
            <div className="marketplace-drawer__empty">
              <p role="alert">{t.requestError}</p>
              <button type="button" className="atelier-button" onClick={() => { setTab('cart'); }}>
                {t.cart}
              </button>
            </div>
          ) : orders.length === 0 ? (
            <div className="marketplace-drawer__empty">
              <Package size={36} aria-hidden="true" />
              <p>{t.noBuyerOrders}</p>
              <small>{t.emptyCartHint}</small>
              <button type="button" className="atelier-button atelier-button--primary" onClick={onClose}>
                {t.continueBrowsing}
              </button>
            </div>
          ) : (
            <ul className="marketplace-cart-list">
              {orders.map((order) => (
                <li className="marketplace-cart-item" key={`${order.source}-${order.id}`}>
                  <img src={order.image} alt="" />
                  <div className="marketplace-cart-item__body">
                    <div className="marketplace-cart-item__top">
                      <div>
                        <h3>{order.title}</h3>
                        <p>#{order.id}{order.artisanName ? ` · ${order.artisanName}` : ''}</p>
                      </div>
                      <span className={`marketplace-tag ${order.status === 'Delivered' || order.status === 'Confirmed' ? 'marketplace-tag--live' : ''}`}>
                        {orderStatusLabel(order.status)}
                      </span>
                    </div>
                    <div className="marketplace-cart-item__bottom">
                      <small>{t.quantity}: {order.quantity}</small>
                      <strong>{format.format(order.amount)}</strong>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : (
          <>
            {sentRefs.length > 0 && (
              <div className="marketplace-drawer__success" role="status">
                <Check size={18} aria-hidden="true" />
                <div>
                  <strong>{t.orderPlaced}</strong>
                  <small>{message(t.cartOrderRefs, { refs: sentRefs.join(', ') })}</small>
                  <div className="marketplace-success-actions">
                    {whatsappUrl && (
                      <a
                        className="marketplace-inline-link"
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t.openWhatsApp}
                      </a>
                    )}
                    {user && (
                      <button
                        type="button"
                        className="marketplace-inline-link"
                        onClick={openOrdersTab}
                      >
                        {t.myOrders}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {items.length === 0 ? (
              <div className="marketplace-drawer__empty">
                <ShoppingBag size={36} aria-hidden="true" />
                <p>{t.emptyCart}</p>
                <small>{t.emptyCartHint}</small>
                <button type="button" className="atelier-button atelier-button--primary" onClick={onClose}>
                  {t.continueBrowsing}
                </button>
              </div>
            ) : (
              <>
                <ul className="marketplace-cart-list">
                  {items.map((item) => {
                    const live = isLiveListingId(item.id);
                    return (
                      <li className="marketplace-cart-item" key={item.id}>
                        <img src={item.image} alt="" />
                        <div className="marketplace-cart-item__body">
                          <div className="marketplace-cart-item__top">
                            <div>
                              <h3>{item.name}</h3>
                              <p>{[item.artisanName, item.location].filter(Boolean).join(' · ')}</p>
                            </div>
                            <button
                              type="button"
                              className="marketplace-icon-btn"
                              aria-label={message(t.removeFromCart, { name: item.name })}
                              onClick={() => onRemove(item.id)}
                            >
                              <Trash2 size={16} aria-hidden="true" />
                            </button>
                          </div>

                          <div className="marketplace-cart-item__meta">
                            <span className={`marketplace-tag ${live ? 'marketplace-tag--live' : 'marketplace-tag--sample'}`}>
                              {live ? t.liveItemBadge : t.sampleItemBadge}
                            </span>
                            <small>{format.format(item.price)} each</small>
                          </div>

                          <div className="marketplace-cart-item__bottom">
                            <div className="marketplace-qty marketplace-qty--sm">
                              <button
                                type="button"
                                aria-label={t.decreaseQty}
                                onClick={() => onUpdateQty(item.id, item.quantity - 1)}
                              >
                                <Minus size={14} aria-hidden="true" />
                              </button>
                              <input
                                type="number"
                                min="1"
                                max="1000"
                                aria-label={t.quantity}
                                value={item.quantity}
                                onChange={(event) => onUpdateQty(item.id, event.target.value)}
                              />
                              <button
                                type="button"
                                aria-label={t.increaseQty}
                                disabled={item.quantity >= 1000}
                                onClick={() => onUpdateQty(item.id, item.quantity + 1)}
                              >
                                <Plus size={14} aria-hidden="true" />
                              </button>
                            </div>
                            <strong>{format.format(item.price * item.quantity)}</strong>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <div className="marketplace-drawer__footer">
                  <div className="marketplace-summary-row">
                    <span>{t.total}</span>
                    <strong>{format.format(totalAmount)}</strong>
                  </div>

                  {!user ? (
                    <>
                      <p className="marketplace-sample-note">{t.loginRequiredOrder}</p>
                      <button
                        type="button"
                        className="atelier-button atelier-button--primary marketplace-drawer__submit"
                        onClick={onLogin}
                      >
                        {t.cartSignInToSend}
                      </button>
                    </>
                  ) : (
                    <form className="marketplace-checkout-form" onSubmit={submitOrder}>
                      <p className="marketplace-checkout-note">{t.whatsappRedirectNote}</p>
                      <label className="atelier-field">
                        {t.customerName}
                        <input required maxLength="120" value={name} onChange={(event) => setName(event.target.value)} />
                      </label>
                      <label className="atelier-field">
                        {t.contact}
                        <input required maxLength="150" value={contact} onChange={(event) => setContact(event.target.value)} />
                      </label>
                      <label className="atelier-field">
                        {t.deliveryAddress}
                        <textarea maxLength="1200" value={note} onChange={(event) => setNote(event.target.value)} />
                      </label>
                      {errorText && <p className="marketplace-drawer__error" role="alert">{errorText}</p>}
                      <button
                        type="submit"
                        className="atelier-button atelier-button--primary marketplace-drawer__submit"
                        disabled={status === 'sending'}
                      >
                        {status === 'sending'
                          ? t.saving
                          : `${message(t.placeOrderCount, { count: items.length })} · ${format.format(totalAmount)}`}
                      </button>
                    </form>
                  )}

                  <button
                    type="button"
                    className="atelier-button atelier-button--ghost marketplace-drawer__clear"
                    onClick={onClear}
                  >
                    {t.clearCart}
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </aside>
    </div>
  );
}
