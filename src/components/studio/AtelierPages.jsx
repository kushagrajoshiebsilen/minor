import { useEffect, useRef, useState } from 'react';
import { BarChart3, Box, CheckCircle2, Clock3, Coins, Edit3, Flower2, Volume2, Package, ShoppingBag, Store, Trash2, Truck, UserRound } from 'lucide-react';
import { AtelierHeading, atelierMedia } from './AtelierLayout';

import { day, orderLabels, totalSales } from './shopActivity';

export function OrderList({ t, orders, listings, money, formatter, onUpdate }) {
  const [open, setOpen] = useState(null);
  const icons = { Pending: Clock3, Shipped: Truck, Delivered: CheckCircle2 };
  if (!orders.length) return <p className="atelier-empty">{t.noOrders}</p>;
  return <div className="atelier-order-list">
    {orders.map((order) => {
      const Icon = icons[order.status] || Package;
      const image = order.image || listings.find((item) => item.id === order.listing)?.image;
      const expanded = open === order.id;
      return <article className="atelier-order" key={order.id}>
        <button type="button" className="atelier-order-row" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : order.id)}>
          <span className="atelier-order-thumb">{image ? <img alt="" src={image} /> : <Package />}</span>
          <span className="atelier-order-name"><strong>{t.order} #{order.id}</strong><small>{t.quantity} {order.quantity}</small></span>
          <span className="atelier-order-value"><strong>{money(order.amount)}</strong><small>{formatter.format(new Date(order.created))}</small></span>
          <span className={`atelier-order-status is-${order.status.toLowerCase()}`}><Icon aria-hidden="true" />{t[orderLabels[order.status]]}</span>
        </button>
        {expanded && <div className="atelier-order-detail">
          <div><b>{order.title}</b>{order.name && <p>{order.name} · {order.contact}</p>}{order.note && <p>{order.note}</p>}</div>
          {order.status !== 'Delivered' && <button className="atelier-button" type="button" onClick={() => onUpdate(order.id, order.status === 'Pending' ? 'Shipped' : 'Delivered')}>
            {order.status === 'Pending' ? t.markShipped : t.markDelivered}
          </button>}
        </div>}
      </article>;
    })}
  </div>;
}

export function Earnings({ orders, t, money, formatter, onOrders }) {
  const [range, setRange] = useState(30);
  const [today] = useState(Date.now);
  const inRange = orders.filter((order) => order.status === 'Delivered' && (!range || today - new Date(order.delivered) <= range * day));
  const total = totalSales(inRange);
  const interval = (range || Math.max(7, Math.ceil((today - Math.min(today, ...inRange.map((order) => new Date(order.delivered).getTime()))) / day))) / 7;
  const bins = Array.from({ length: 7 }, () => 0);
  for (const order of inRange) {
    const i = Math.min(6, Math.max(0, Math.floor((today - new Date(order.delivered)) / (interval * day))));
    bins[6 - i] += order.amount;
  }
  const max = Math.max(1, ...bins);
  return <>
    <AtelierHeading title={t.navEarnings} description={t.earningsIntro}>
      <select className="atelier-period" aria-label={t.earningsIntro} value={range} onChange={(event) => setRange(Number(event.target.value))}>
        <option value="30">{t.last30}</option><option value="90">{t.last90}</option><option value="0">{t.allTime}</option>
      </select>
    </AtelierHeading>
    <section className="atelier-panel atelier-earnings-summary">
      <div className="atelier-total"><h2><Flower2 aria-hidden="true" />{t.totalEarnings}</h2><strong>{money(total)}</strong></div>
      <div className="atelier-sales-bars" role="img" aria-label={`${t.totalEarnings} ${money(total)}`}>
        {bins.map((value, i) => <span key={i} title={money(value)} style={{ '--height': `${Math.max(2.5, (value / max) * 100)}%` }} />)}
      </div>
      <dl>
        <div><ShoppingBag aria-hidden="true" /><dt>{t.sales}</dt><dd>{inRange.length}</dd></div>
        <div><Coins aria-hidden="true" /><dt>{t.average}</dt><dd>{money(inRange.length ? total / inRange.length : 0)}</dd></div>
      </dl>
    </section>
    <div className="atelier-earnings-grid">
      <section className="atelier-panel">
        <h2><Flower2 aria-hidden="true" />{t.breakdown}</h2>
        <div className="atelier-earnings-donut"><span aria-hidden="true" /><p>{t.productTotal}<strong>{money(total)}</strong></p></div>
        <p className="atelier-muted">{t.earningsNote}</p>
      </section>
      <section className="atelier-panel">
        <div className="atelier-pane-top"><h2><Flower2 aria-hidden="true" />{t.recent}</h2>
          <button className="atelier-button atelier-button--ghost" type="button" onClick={onOrders}>{t.viewAll}</button>
        </div>
        {inRange.length ? <ul className="atelier-transactions">{inRange.slice(0, 5).map((order) => <li key={order.id}>
          <span><b>{t.order} #{order.id}</b><small>{formatter.format(new Date(order.delivered))}</small></span><strong>{money(order.amount)}</strong>
        </li>)}</ul> : <p className="atelier-empty">{t.noSales}</p>}
      </section>
    </div>
  </>;
}

export function Profile({ t, profile, totalListings, user, date, onSave, onSpeak }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(profile);
  const values = [
    ['shopName', t.shopName, 120], ['contactNumber', t.phone, 40], ['location', t.location, 150], ['gstNumber', t.gst, 30], ['tagline', t.tagline, 240],
  ];
  return <>
    <AtelierHeading title={t.navProfile} description={t.profileIntro} />
    <div className="atelier-profile-grid">
      <section className="atelier-panel atelier-profile-card">
        <div className="atelier-profile-emblem">{!user.demo ? <UserRound aria-hidden="true" /> : <img src={atelierMedia + 'kantha.webp'} alt="" />}</div>
        <h2>{profile.name || profile.shopName}</h2>
        {user.demo && <span className="atelier-order-status is-delivered">{t.sample}</span>}
        {profile.tagline && <p>{profile.tagline}</p>}
        <button className="atelier-button" type="button" onClick={() => { setDraft(profile); setEditing(!editing); }}><Edit3 />{t.editProfile}</button>
      </section>
      <section className="atelier-panel">
        <h2><Store aria-hidden="true" />{t.shopDetails}</h2>
        {editing ? <form onSubmit={async (event) => {
          event.preventDefault();
          if (await onSave(draft)) setEditing(false);
        }}>
          {values.map(([key, label, limit]) => <label className="atelier-field" key={key}>{label}
            <input required={key === 'shopName'} maxLength={limit} value={draft[key] || ''} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
          </label>)}
          <div className="atelier-actions"><button type="submit" className="atelier-button atelier-button--primary">{t.save}</button>
            <button type="button" className="atelier-button" onClick={() => setEditing(false)}>{t.cancel}</button></div>
        </form> : <dl className="atelier-profile-details">
          {values.slice(0, 4).map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{profile[key] || t.noValue}</dd></div>)}
        </dl>}
        <h2 className="atelier-profile-stats-title"><BarChart3 aria-hidden="true" />{t.storeStats}</h2>
        <dl className="atelier-profile-details">
          {user?.joined && <div><dt>{t.joined}</dt><dd>{date.format(new Date(user.joined))}</dd></div>}
          <div><dt>{t.totalListings}</dt><dd>{totalListings}</dd></div>
        </dl>
        <button className="atelier-button atelier-button--ghost" type="button" onClick={() => onSpeak(`${profile.shopName}. ${profile.location || ''}. ${t.totalListings} ${totalListings}.`)}><Volume2 aria-hidden="true" />{t.readProfile}</button>
      </section>
    </div>
  </>;
}

export function ListingEdit({ item, t, onSave, onDelete, onClose }) {
  const [draft, setDraft] = useState(item);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const heading = useRef(null);
  const confirmation = useRef(null);

  useEffect(() => { heading.current?.focus(); }, []);

  async function save(status = draft.status) {
    setWaiting(true);
    setError('');
    try { await onSave({ ...draft, status }); } catch { setError(t.requestError); }
    setWaiting(false);
  }

  async function remove() {
    setWaiting(true);
    setDeleteError('');
    try { await onDelete(item.id); } catch { setDeleteError(t.requestError); }
    setWaiting(false);
  }

  return <section className="atelier-panel atelier-edit" aria-labelledby="atelier-edit-title">
    <h2 ref={heading} tabIndex={-1} id="atelier-edit-title"><Box aria-hidden="true" />{t.edit}</h2>
    <form onSubmit={(event) => { event.preventDefault(); save(); }}>
      <label className="atelier-field">{t.title}<input maxLength="150" required value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
      <label className="atelier-field">{t.description}<textarea maxLength="2000" value={draft.description || ''} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
      <label className="atelier-field">{t.price}<input type="number" required min="1" max="50000000" value={draft.price} onChange={(event) => setDraft({ ...draft, price: event.target.value })} /></label>
      <div className="atelier-actions">
        <button type="submit" className="atelier-button atelier-button--primary" disabled={waiting}>{t.save}</button>
        <button type="button" className="atelier-button" disabled={waiting} onClick={() => save(draft.status === 'Paused' ? 'Active' : 'Paused')}>{draft.status === 'Paused' ? t.activate : t.pause}</button>
        <button type="button" className="atelier-button atelier-button--ghost" disabled={waiting} onClick={onClose}>{t.cancel}</button>
        <button type="button" className="atelier-button atelier-delete-listing" disabled={waiting} onClick={() => {
          setDeleteError('');
          confirmation.current.showModal();
        }}><Trash2 aria-hidden="true" />{t.deleteListing}</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
    <dialog ref={confirmation} className="atelier-listing-dialog atelier-delete-dialog" data-lenis-prevent
      aria-labelledby="atelier-delete-title" aria-describedby="atelier-delete-description"
      onCancel={(event) => { if (waiting) event.preventDefault(); }}>
      <div className="atelier-interview" aria-busy={waiting}>
        <header className="atelier-dialog-header"><h2 id="atelier-delete-title">{t.deleteListing}</h2></header>
        <p id="atelier-delete-description"><strong>{item.title}</strong><br />{t.deleteListingWarning}</p>
        {deleteError && <p role="alert">{deleteError}</p>}
        <div className="atelier-actions">
          <button type="button" className="atelier-button" disabled={waiting} onClick={() => confirmation.current.close()}>{t.cancel}</button>
          <button type="button" className="atelier-button atelier-button--primary" disabled={waiting} onClick={remove}>
            <Trash2 aria-hidden="true" />{t.deleteListing}
          </button>
        </div>
      </div>
    </dialog>
  </section>;
}
