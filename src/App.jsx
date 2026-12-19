import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLenis } from 'lenis/react';
import EditorialLandingView from './components/landing/EditorialLandingView';
import { INITIAL_HERITAGE_PRODUCTS } from './data/heritageCatalog';
import { studioCopy } from './i18n/studio';
import { getLanguageMeta } from './i18n/languages';
import { request } from './utils/api';
import { stopSpeaking } from './utils/speechEngine';

import { addCartItem, cartStorageKey, loadCart, removeCartItem, saveCart, updateCartQuantity } from './components/marketplace/cartStorage';

const EditorialArtisanFlow = lazy(() => import('./components/studio/EditorialArtisanFlow'));
const EditorialShopView = lazy(() => import('./components/marketplace/EditorialShopView'));
const EditorialLoginPage = lazy(() => import('./components/auth/EditorialLoginPage'));
const EditorialEnquireModal = lazy(() => import('./components/marketplace/EditorialEnquireModal'));
const ProductDetailModal = lazy(() => import('./components/marketplace/ProductDetailModal'));
const CartDrawer = lazy(() => import('./components/marketplace/CartDrawer'));
const routes = { landing: '/', artisan: '/artisan', shop: '/shop', login: '/login', demo: '/demo', demoShop: '/demo/shop' };

function routeFromUrl() {
  const path = window.location.pathname.replace(/\/$/, '') || '/';
  return Object.keys(routes).find((route) => routes[route] === path) || 'landing';
}

export default function App() {
  const [currentRoute, setRoute] = useState(routeFromUrl);
  const [language, setLanguage] = useState(() => getLanguageMeta(localStorage.getItem('kb_v2_lang')).code);
  const [session, setSession] = useState(null);
  const [demoAccount, setDemoAccount] = useState(null);
  const [demoError, setDemoError] = useState(false);
  const openingDemo = useRef(null);
  const [products, setProducts] = useState(null);
  const [shopCategory, setShopCategory] = useState('All');
  const [enquiryItem, setEnquiryItem] = useState(null);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [carts, setCarts] = useState(() => ({
    shop: loadCart(cartStorageKey('shop')),
    demoShop: loadCart(cartStorageKey('demoShop')),
  }));
  const [preferredRole, setPreferredRole] = useState('seller');
  const followUpEnquiry = useRef(null);
  const followUpCart = useRef(false);
  const previousRoute = useRef(currentRoute);
  const lenis = useLenis();
  const user = session?.user;
  const isDemo = currentRoute === 'demo' || currentRoute === 'demoShop';
  const inShop = currentRoute === 'shop' || currentRoute === 'demoShop';
  const cartBucket = isDemo ? 'demoShop' : 'shop';
  const cartItems = carts[cartBucket];
  const cartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  const overlayOpen = Boolean(enquiryItem || selectedProduct || cartOpen);
  const t = studioCopy(language);

  useEffect(() => {
    if (!isDemo || demoAccount || demoError) return;
    let active = true;
    openingDemo.current ??= request('/api/demo', { method: 'POST' });
    openingDemo.current.then(
      (result) => { if (active) setDemoAccount(result.user); },
      () => { if (active) setDemoError(true); },
    );
    return () => { active = false; };
  }, [isDemo, demoAccount, demoError]);

  useEffect(() => {
    const controller = new AbortController();
    request('/api/session', { signal: controller.signal }).then(setSession)
      .catch(() => { if (!controller.signal.aborted) setSession({ user: null, demo: false }); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!inShop || (isDemo && !demoAccount)) return;
    const controller = new AbortController();
    request('/api/catalog', { signal: controller.signal }).then((items) => setProducts({ route: currentRoute, items })).catch(() => {});
    return () => controller.abort();
  }, [currentRoute, demoAccount, inShop, isDemo]);

  useLayoutEffect(() => {
    if (previousRoute.current === currentRoute) return;
    previousRoute.current = currentRoute;
    if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
    else window.scrollTo(0, 0);
  }, [currentRoute, lenis]);

  useEffect(() => {
    if (!lenis || !overlayOpen) return;
    lenis.stop();
    return () => lenis.start();
  }, [lenis, overlayOpen]);

  useEffect(() => {
    localStorage.setItem('kb_v2_lang', language);
    document.documentElement.lang = getLanguageMeta(language).speechCode;
    document.documentElement.dir = 'ltr';
    document.documentElement.dataset.textDirection = language === 'ur' ? 'rtl' : 'ltr';
  }, [language]);

  useEffect(() => {
    function browserNavigation() {
      const next = routeFromUrl();
      if (previousRoute.current === next) return;
      stopSpeaking();
      setEnquiryItem(null);
      setSelectedProduct(null);
      setCartOpen(false);
      setRoute(next);
    }
    window.addEventListener('popstate', browserNavigation);
    return () => window.removeEventListener('popstate', browserNavigation);
  }, []);

  function navigate(route) {
    if (route === currentRoute) {
      if (route === 'landing') {
        if (lenis) lenis.scrollTo(0);
        else window.scrollTo(0, 0);
      }
      return;
    }
    stopSpeaking();
    setEnquiryItem(null);
    setSelectedProduct(null);
    setCartOpen(false);
    window.history.pushState(null, '', routes[route]);
    setRoute(route);
  }

  const closeEnquiry = useCallback(() => setEnquiryItem(null), []);
  const closeDetail = useCallback(() => setSelectedProduct(null), []);
  const closeCart = useCallback(() => setCartOpen(false), []);

  const updateCart = useCallback((bucket, updater) => {
    setCarts((current) => {
      const next = updater(current[bucket]);
      saveCart(cartStorageKey(bucket), next);
      return { ...current, [bucket]: next };
    });
  }, []);

  const handleAddToCart = useCallback((product, quantity = 1) => {
    updateCart(cartBucket, (items) => addCartItem(items, product, quantity));
  }, [cartBucket, updateCart]);

  const handleUpdateCartQty = useCallback((id, quantity) => {
    updateCart(cartBucket, (items) => updateCartQuantity(items, id, quantity));
  }, [cartBucket, updateCart]);

  const handleRemoveCartItem = useCallback((id) => {
    updateCart(cartBucket, (items) => removeCartItem(items, id));
  }, [cartBucket, updateCart]);

  const handleClearCart = useCallback(() => {
    updateCart(cartBucket, () => []);
  }, [cartBucket, updateCart]);
  const sellerAvailable = user?.role === 'seller';
  const artisanRoute = (currentRoute === 'artisan' && sellerAvailable) || (currentRoute === 'demo' && demoAccount);
  const loginRoute = currentRoute === 'login' || (currentRoute === 'artisan' && session && !sellerAvailable);

  function login(as = 'seller') {
    setPreferredRole(as);
    navigate('login');
  }

  function signIn(account) {
    setSession((old) => ({ ...old, user: account }));
    if (followUpEnquiry.current) {
      const pendingEnquiry = followUpEnquiry.current;
      followUpEnquiry.current = null;
      navigate('shop');
      setEnquiryItem(pendingEnquiry);
    } else if (followUpCart.current) {
      followUpCart.current = false;
      navigate('shop');
      setCartOpen(true);
    } else {
      navigate(account.role === 'seller' ? 'artisan' : 'shop');
    }
  }

  async function logout() {
    if (user) {
      try { await request('/api/logout', { method: 'POST' }); }
      catch { return; }
    }
    setSession((old) => ({ ...old, user: null }));
    navigate('landing');
  }

  async function exitDemo() {
    try { await request('/api/demo/logout', { method: 'POST' }); }
    catch { /* Leaving is available even if the demo expired. */ }
    finally {
      openingDemo.current = null;
      setDemoAccount(null);
      setDemoError(false);
      navigate('landing');
    }
  }

  function retryDemo() {
    openingDemo.current = null;
    setDemoError(false);
  }

  const loading = <div className="atelier atelier-route-status" role="status">{t.processing}</div>;
  const shopProducts = products?.route === currentRoute ? products.items : [];

  return <div>
    <div className="site-shell min-h-screen flex flex-col font-body">
      {currentRoute === 'landing' && (
        <EditorialLandingView onStartSelling={() => sellerAvailable ? navigate('artisan') : login()}
          onBrowseCrafts={(category = 'All') => { setShopCategory(category); navigate('shop'); }}
          onDashboard={() => navigate(user?.role === 'buyer' ? 'shop' : 'artisan')}
          onHome={() => navigate('landing')} onLogout={logout} user={user} language={language} setLanguage={setLanguage} />
      )}
      <Suspense fallback={loading}>
      {isDemo && !demoAccount && (demoError ? <div className="atelier atelier-route-status">
        <p role="alert">{t.requestError}</p><button onClick={retryDemo} className="atelier-button">{t.retry}</button>
        <button onClick={() => navigate('landing')} className="atelier-button atelier-button--ghost">{t.goHome}</button>
      </div> : loading)}
      {loginRoute && <EditorialLoginPage language={language} setLanguage={setLanguage} preferredRole={preferredRole}
        allowDemo={Boolean(session?.demo)} googleMode={session?.googleMode} onLoginSuccess={signIn} onNavigateHome={() => navigate('landing')}
        onDemo={() => navigate('demo')} />}
      {artisanRoute && <EditorialArtisanFlow key={isDemo ? 'demo' : user.id} language={language} setLanguage={setLanguage}
        user={isDemo ? demoAccount : user} onUser={(account) => {
          if (isDemo) setDemoAccount(account);
          else setSession((old) => ({ ...old, user: account }));
        }} onLogout={isDemo ? exitDemo : logout} onSwitchToBuyer={() => {
          setShopCategory('All');
          navigate(isDemo ? 'demoShop' : 'shop');
        }} />}
      {inShop && (!isDemo || demoAccount) && <EditorialShopView key={currentRoute}
        products={isDemo ? shopProducts : [...shopProducts, ...INITIAL_HERITAGE_PRODUCTS]}
        cartItems={cartItems} cartCount={cartCount}
        onSelectProduct={setSelectedProduct} onAddToCart={handleAddToCart} onOpenCart={() => setCartOpen(true)}
        language={language} setLanguage={setLanguage} initialCategory={shopCategory}
        onSwitchToSeller={isDemo || sellerAvailable ? () => navigate(isDemo ? 'demo' : 'artisan') : undefined}
        onNavigateHome={() => navigate(isDemo ? 'demo' : 'landing')} onOpenLogin={() => login('buyer')}
        onLogout={isDemo ? exitDemo : logout} user={isDemo ? demoAccount : user} />}
      </Suspense>
    </div>
    <Suspense>
      {selectedProduct && <ProductDetailModal key={selectedProduct.id} product={selectedProduct}
        cartQuantity={cartItems.find((item) => item.id === selectedProduct.id)?.quantity || 0}
        language={language} onClose={closeDetail} onAddToCart={handleAddToCart}
        onBuyNow={(product, qty) => { handleAddToCart(product, qty); closeDetail(); setCartOpen(true); }}
        onOpenCart={() => { closeDetail(); setCartOpen(true); }}
        onEnquire={(product) => { closeDetail(); setEnquiryItem(product); }} />}
      {cartOpen && <CartDrawer items={cartItems} language={language} user={isDemo ? demoAccount : user}
        onClose={closeCart} onUpdateQty={handleUpdateCartQty} onRemove={handleRemoveCartItem}
        onClear={handleClearCart}
        onLogin={() => { followUpCart.current = true; closeCart(); login('buyer'); }} />}
      {enquiryItem && <EditorialEnquireModal key={enquiryItem.id} item={enquiryItem} language={language}
        user={isDemo ? demoAccount : user} onClose={closeEnquiry}
        onLogin={() => { followUpEnquiry.current = enquiryItem; closeEnquiry(); login('buyer'); }} />}
    </Suspense>
  </div>;
}
