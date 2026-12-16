import { useEffect, useRef, useState } from 'react';
import { Headphones, Plus } from 'lucide-react';
import { getArtisanTranslations, getLanguageMeta, SUPPORTED_LANGUAGES } from '../../i18n/languages';
import { askShopAssistant } from '../../ai/aiService';
import { requestedLanguage } from '../../i18n/languageCommands';
import { studioCopy } from '../../i18n/studio';
import { request } from '../../utils/api';
import { speakText } from '../../utils/speechEngine';
import ArtisanDashboard, { ListingCards, ShopAssistant, ShopMetrics } from './ArtisanDashboard';
import { AtelierHeader, AtelierHeading } from './AtelierLayout';
import { Earnings, ListingEdit, OrderList, Profile } from './AtelierPages';
import { orderLabels, totalSales } from './shopActivity';
import ListingInterview from './ListingInterview';
import { useVoiceTurn } from './useVoiceTurn';

export default function EditorialArtisanFlow({ language, setLanguage, user, onUser, onLogout, onSwitchToBuyer }) {
  const t = studioCopy(language);
  const a = getArtisanTranslations(language);
  const locale = getLanguageMeta(language).speechCode;
  const moneyFormat = new Intl.NumberFormat(locale, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
  const money = (value) => moneyFormat.format(value);
  const [active, setActive] = useState('dashboard');
  const [stage, setStage] = useState(null);
  const [listings, setListings] = useState([]);
  const [orders, setOrders] = useState([]);
  const [profile, setProfile] = useState(user.profile);
  const [filter, setFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [reply, setReply] = useState('');
  const [notice, setNotice] = useState('');
  const [voiceOn, setVoiceOn] = useState(false);
  const [asking, setAsking] = useState(false);
  const [cloudSpeech, setCloudSpeech] = useState();
  const voiceMode = useRef(false);
  const turnRequest = useRef(null);
  const resumeLanguage = useRef(null);
  const heading = useRef(null);
  const { turn, stop, state, error } = useVoiceTurn(language, t, cloudSpeech);

  useEffect(() => {
    const controller = new AbortController();
    request('/api/ai/status', { signal: controller.signal })
      .then(({ configured }) => setCloudSpeech(Boolean(configured.groq || configured.gemini)))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    const controller = new AbortController();
    Promise.all([request('/api/listings', { signal: controller.signal }), request('/api/orders', { signal: controller.signal })])
      .then(([products, orders]) => { setListings(products); setOrders(orders); })
      .catch(() => { if (!controller.signal.aborted) setNotice(t.requestError); });
    return () => controller.abort();
  }, [user?.id, t.requestError]);

  useEffect(() => () => turnRequest.current?.abort(), []);
  useEffect(() => { if (active !== 'dashboard' && !stage) heading.current?.focus({ preventScroll: true }); }, [active, stage]);

  useEffect(() => {
    if (resumeLanguage.current !== language) return;
    resumeLanguage.current = null;
    listenToAssistant(t.languageChanged);
    // Restart the microphone after the old locale's voice turn has cleaned up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  function listenToAssistant(prompt, localSpeech) {
    turn({ prompt, localSpeech, format: 'assistant', onAnswer: (text) => ask(text, true) });
  }

  function disableVoice() {
    resumeLanguage.current = null;
    voiceMode.current = false;
    setVoiceOn(false);
    setAsking(false);
    stop();
    turnRequest.current?.abort();
  }

  function navigate(page, status = 'All', search = '', keepVoice = false) {
    if (!keepVoice) disableVoice();
    setActive(page);
    setStage(null);
    setFilter(status);
    setQuery(search);
    setSelected(null);
    setNotice('');
  }

  function add(spoken = false) {
    disableVoice();
    setSelected(null);
    setNotice('');
    setStage({ spoken });
  }

  function choose(item) {
    navigate('listings');
    setSelected(item);
  }

  function fallback(query) {
    const clean = query.toLocaleLowerCase(locale).trim().replace(/[.!]$/, '');
    const pages = [
      ['dashboard', t.home, 'home'], ['listings', a.navMyListings, 'listings'],
      ['orders', a.navOrders, 'orders'], ['earnings', a.navEarnings, 'earnings'],
      ['profile', a.navProfile, 'profile'], ['support', a.navSupport, 'support'],
      ['buyer', t.bazaar, 'open bazaar'], ['add', t.add, 'add product', 'add a product'],
    ];
    for (const [action, label, ...aliases] of pages) {
      const commands = [label, ...aliases, ...aliases.map((alias) => 'open ' + alias)]
        .map((word) => word.toLocaleLowerCase(locale));
      if (commands.includes(clean)) return { action, reply: label };
    }
    return null;
  }

  function changeAssistantLanguage(code, spoken) {
    if (!SUPPORTED_LANGUAGES.some((entry) => entry.code === code)) return;
    const acknowledgement = studioCopy(code).languageChanged;
    setReply(acknowledgement);
    setNotice('');
    const resume = spoken && voiceMode.current;
    if (code === language) {
      if (resume) listenToAssistant(acknowledgement);
      return;
    }
    stop();
    if (resume) resumeLanguage.current = code;
    setLanguage(code);
  }

  async function ask(question, spoken = false) {
    if (stage) return;
    if (!spoken) disableVoice();
    turnRequest.current?.abort();
    const requested = requestedLanguage(question);
    if (requested) {
      setAsking(false);
      changeAssistantLanguage(requested, spoken);
      return;
    }
    const controller = new AbortController();
    turnRequest.current = controller;
    let result = fallback(question);
    if (!result) {
      setAsking(true);
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8500)]);
        result = await askShopAssistant(question, language, signal);
      } catch {
        if (controller.signal.aborted) return;
        result = { reply: t.assistantError, action: null };
      }
    }
    if (controller.signal.aborted) return;
    setAsking(false);
    if (result.action === 'change-language') { changeAssistantLanguage(result.language, spoken); return; }
    if (result.action === 'add') { add(spoken); return; }
    if (result.action === 'buyer') { disableVoice(); onSwitchToBuyer(); return; }
    if (spoken && result.action === 'profile-edit' && result.field) {
      const field = result.field;
      const label = { shopName: t.shopName, location: t.location, tagline: t.tagline }[field];
      navigate('profile', 'All', '', true);
      turn({
        prompt: label + '. ' + t.editHint,
        onAnswer: (value) => confirmVoice(label + '. ' + value, () => saveProfile({ ...profile, [field]: value }), t.profileSaved),
      });
      return;
    }
    if (spoken && result.action === 'order-status' && result.orderId) {
      const order = orders.find((entry) => entry.id === result.orderId);
      const status = { Pending: 'Shipped', Shipped: 'Delivered' }[order?.status];
      if (status === result.status) {
        navigate('orders', 'All', '', true);
        confirmVoice(t.order + ' ' + order.id + '. ' + t[orderLabels[status]], () => updateOrder(order.id, status), t[orderLabels[status]]);
        return;
      }
    }
    if (result.action === 'profile-edit' || result.action === 'order-status') {
      const profileEdit = result.action === 'profile-edit';
      result = { reply: spoken ? t.requestError : profileEdit ? t.editProfile : t.shipment, action: profileEdit ? 'profile' : 'orders' };
    }
    if (result.action === 'profile-contact' || result.action === 'profile-gst') {
      const contact = result.action === 'profile-contact';
      const value = contact ? profile.contactNumber : profile.gstNumber;
      result = { action: null, localSpeech: true, reply: `${contact ? t.phone : t.gst}. ${value || t.noValue}` };
    }
    if (result.action) navigate(result.action, 'All', '', true);
    setReply(result.reply);
    if (!spoken) return;
    if (voiceMode.current) listenToAssistant(result.reply, result.localSpeech);
    else speakText(result.reply, language, null, { localOnly: result.localSpeech });
  }

  function confirmVoice(summary, apply, success) {
    const choices = [{ id: 'confirm', label: t.confirm }, { id: 'cancel', label: t.cancel }];
    turn({
      prompt: summary + '. ' + t.confirm + '? ' + t.cancel + '?',
      format: 'choice',
      choices,
      onAnswer: async (value) => {
        const answer = value.toLocaleLowerCase(locale).replace(/\p{P}/gu, '').trim();
        const confirmed = ['confirm', t.confirm.toLocaleLowerCase(locale)].includes(answer);
        const message = confirmed ? await apply() ? success : t.requestError : t.cancel;
        if (voiceMode.current) {
          setReply(message);
          listenToAssistant(message);
        }
      },
    });
  }

  function toggleVoice() {
    if (voiceMode.current && (state || asking)) { disableVoice(); return; }
    voiceMode.current = true;
    setVoiceOn(true);
    listenToAssistant();
  }

  async function publish(details) {
    const product = await request('/api/listings', { method: 'POST', body: { ...details, language } });
    setListings((old) => [product, ...old.filter((item) => item.id !== product.id)]);
    navigate('listings');
    setNotice(t.published);
    if (stage?.spoken) speakText(t.published, language);
  }

  async function updateListing(details) {
    const body = { title: details.title, price: details.price, description: details.description, status: details.status };
    const product = await request('/api/listings/' + details.id, { method: 'PATCH', body });
    setListings((old) => old.map((item) => item.id === product.id ? product : item));
    setSelected(null);
  }

  async function deleteListing(id) {
    await request('/api/listings/' + id, { method: 'DELETE' });
    setListings((old) => old.filter((item) => item.id !== id));
    setSelected((item) => item?.id === id ? null : item);
    setNotice(t.listingDeleted);
  }

  async function updateOrder(id, status) {
    try {
      setOrders(await request('/api/orders/' + id, { method: 'PATCH', body: { status } }));
      return true;
    } catch { setNotice(t.requestError); return false; }
  }

  async function saveProfile(details) {
    try {
      const result = await request('/api/profile', { method: 'PATCH', body: details });
      onUser(result.user);
      setProfile(details);
      setNotice(t.profileSaved);
      return true;
    } catch { setNotice(t.requestError); return false; }
  }

  const assistant = {
    t, onAsk: ask, onVoice: toggleVoice, onClose: disableVoice, voiceOn: voiceOn && Boolean(state || asking), error, reply,
    status: asking ? t.processing : { speaking: t.speaking, connecting: t.voice, listening: t.listen, processing: t.processing }[state],
  };
  const sectionTitles = { listings: a.navMyListings, orders: a.navOrders, support: a.navSupport };
  const sectionDescription = { listings: t.listingsIntro, orders: t.ordersIntro, support: t.supportIntro };
  const filteredListings = listings.filter((item) => (filter === 'All' || item.status === filter) && (!query || item.title.toLocaleLowerCase(locale).includes(query.toLocaleLowerCase(locale))));
  const orderFilters = [['All', t.all], ...Object.entries(orderLabels).map(([key, label]) => [key, t[label]])];

  return <div className="atelier atelier-workshop atelier-seller">
    <div className="atelier-workshop-background" aria-hidden="true" />
    <AtelierHeader active={active} language={language} setLanguage={(value) => { disableVoice(); setReply(''); setNotice(''); setLanguage(value); }}
      onNavigate={navigate} onSearch={(search) => navigate('listings', 'All', search)}
      onPending={() => navigate('orders', 'Pending')} pending={orders.some((order) => order.status === 'Pending')}
      onBazaar={() => { disableVoice(); onSwitchToBuyer(); }} onLogout={() => { disableVoice(); onLogout(); }} />
    {user.demo && <div className="atelier-demo-bar"><strong>{t.sample}</strong><button type="button" onClick={onLogout}>{t.demoExit}</button></div>}
    {notice && <p className="atelier-notice" role="status">{notice}</p>}
    <div className="atelier-grid">
      <div className="atelier-main" ref={heading} tabIndex={-1}>
        {active === 'dashboard' ? <ArtisanDashboard listings={listings} t={t} a={a} language={language}
          money={money} onNavigate={navigate} onSelect={choose} onAdd={() => add()} />
          : <>
          {sectionTitles[active] && <AtelierHeading title={sectionTitles[active]} description={sectionDescription[active]}>
            {active === 'listings' && <button className="atelier-button atelier-button--primary atelier-period" type="button" onClick={() => add()}><Plus />{t.add}</button>}
          </AtelierHeading>}
          {active === 'listings' && <>
            {selected && <ListingEdit key={selected.id} item={selected} t={t} onSave={updateListing} onDelete={deleteListing}
              onClose={() => setSelected(null)} />}
            <section className="atelier-panel">
              <div className="atelier-pane-top">
                <div className="atelier-filters">{[['All', t.all], ['Active', t.active], ['Paused', t.paused]].map(([key, label]) =>
                  <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>,
                )}</div>
                <input className="atelier-small-search" aria-label={t.search} placeholder={a.searchProductsPlaceholder} type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
              </div>
              {filteredListings.length ? <ListingCards listings={filteredListings} t={t} money={money} onSelect={setSelected} /> : <p className="atelier-empty">{t.noListings}</p>}
            </section>
          </>}
          {active === 'orders' && <section className="atelier-panel">
            <div className="atelier-filters atelier-filters--orders">{orderFilters.map(([key, label]) =>
              <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
                {label} ({key === 'All' ? orders.length : orders.filter((order) => order.status === key).length})
              </button>,
            )}</div>
            <OrderList t={t} orders={orders.filter((order) => filter === 'All' || order.status === filter)} listings={listings}
              money={money} formatter={date} onUpdate={updateOrder} />
          </section>}
          {active === 'earnings' && <Earnings orders={orders} t={t} a={a} money={money} formatter={date} onOrders={() => navigate('orders', 'Delivered')} />}
          {active === 'profile' && <Profile t={t} a={a} profile={profile} totalListings={listings.length} user={user} date={date} onSave={saveProfile}
            onSpeak={(text) => { disableVoice(); speakText(text, language); }} />}
          {active === 'support' && <section className="atelier-panel">
            <h2><Headphones aria-hidden="true" />{t.askHelp}</h2><p>{t.supportText}</p>
          </section>}
          </>}
      </div>
      <aside className="atelier-side">
        <ShopAssistant {...assistant} />
        {active === 'dashboard' && <ShopMetrics listings={listings} orders={orders} a={a} money={money}
          sales={totalSales(orders.filter((order) => order.status === 'Delivered'))} onNavigate={navigate} />}
      </aside>
    </div>
    {stage && <ListingInterview language={language} t={t} money={money} cloudSpeech={cloudSpeech}
      beginWithVoice={stage.spoken} onCancel={() => setStage(null)} onPublish={publish} />}
  </div>;
}
