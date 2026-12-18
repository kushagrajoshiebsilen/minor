import { useEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { studioCopy } from '../../i18n/studio';
import { request } from '../../utils/api';

export default function EditorialEnquireModal({ item, onClose, onLogin, user, language }) {
  const t = studioCopy(language);
  const [name, setName] = useState(user?.demo ? 'Demo Buyer' : user?.profile.name || user?.profile.shopName || '');
  const [contact, setContact] = useState(user?.demo ? 'demo-buyer@example.test' : user?.phone || '');
  const [quantity, setQuantity] = useState('1');
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('');
  const close = useRef(null);
  const requestKey = useRef(null);

  useEffect(() => {
    const previous = document.activeElement;
    close.current?.focus();
    function escape(event) { if (event.key === 'Escape') onClose(); }
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('keydown', escape); previous?.focus(); };
  }, [onClose]);

  async function submit(event) {
    event.preventDefault();
    if (status === 'sending') return;
    setStatus('sending');
    requestKey.current ||= crypto.randomUUID();
    try {
      await request('/api/enquiries', { method: 'POST', body: { listing: item.id, name, contact, quantity, note, requestKey: requestKey.current } });
      setStatus('sent');
    } catch {
      setStatus('error');
    }
  }

  const example = !/^[a-f0-9]{24}$/.test(item.id);
  return <div className="atelier-dialog-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="atelier-panel" role="dialog" aria-modal="true" aria-labelledby="enquiry-title" data-lenis-prevent>
      <div className="atelier-pane-top"><h2 id="enquiry-title">{item.name}</h2>
        <button className="atelier-button atelier-button--ghost" ref={close} type="button" aria-label={t.close} onClick={onClose}><X /></button>
      </div>
      {example ? <p>{t.unavailable}</p> : !user
        ? <button type="button" className="atelier-button atelier-button--primary" onClick={onLogin}>{t.buyerSignIn}</button>
        : status === 'sent' ? <p role="status"><Check />{t.enquirySent}</p>
          : <form onSubmit={submit}>
            <label className="atelier-field">{t.customerName}<input required maxLength="120" value={name} onChange={(event) => setName(event.target.value)} /></label>
            <label className="atelier-field">{t.contact}<input required maxLength="150" value={contact} onChange={(event) => setContact(event.target.value)} /></label>
            <label className="atelier-field">{t.quantity}<input required type="number" min="1" max="1000" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
            <label className="atelier-field">{t.notes}<textarea maxLength="1200" value={note} onChange={(event) => setNote(event.target.value)} /></label>
            <button type="submit" className="atelier-button atelier-button--primary" disabled={status === 'sending'}>{status === 'sending' ? t.saving : t.sendEnquiry}</button>
            {status === 'error' && <p role="alert">{t.requestError}</p>}
          </form>}
    </section>
  </div>;
}
