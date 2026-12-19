const LIVE_ID_PATTERN = /^[a-f0-9]{24}$/;
const MAX_QTY = 1000;

export function isLiveListingId(id) {
  return typeof id === 'string' && LIVE_ID_PATTERN.test(id);
}

export function cartStorageKey(route) {
  return route === 'demoShop' ? 'kb_cart_demo' : 'kb_cart_shop';
}

export function loadCart(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.id === 'string' && Number.isFinite(Number(item.price)))
      .map((item) => ({
        id: item.id,
        name: String(item.name || ''),
        price: Number(item.price),
        image: typeof item.image === 'string' ? item.image : '',
        category: typeof item.category === 'string' ? item.category : '',
        artisanName: typeof item.artisanName === 'string' ? item.artisanName : '',
        location: typeof item.location === 'string' ? item.location : '',
        quantity: clampQuantity(item.quantity),
        isExample: !isLiveListingId(item.id),
      }));
  } catch {
    return [];
  }
}

export function saveCart(storageKey, items) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(items));
  } catch {
    // Ignore storage quota or privacy-mode errors; in-memory state still works.
  }
}

export function clampQuantity(value) {
  const num = Math.floor(Number(value));
  if (!Number.isFinite(num) || num < 1) return 1;
  return Math.min(MAX_QTY, num);
}

export function addCartItem(items, product, quantity = 1) {
  const delta = clampQuantity(quantity);
  const existing = items.find((item) => item.id === product.id);
  if (existing) {
    return items.map((item) => (
      item.id === product.id
        ? { ...item, quantity: Math.min(MAX_QTY, item.quantity + delta) }
        : item
    ));
  }
  return [
    ...items,
    {
      id: product.id,
      name: product.name,
      price: Number(product.price) || 0,
      image: product.image || '',
      category: product.category || '',
      artisanName: product.artisanName || '',
      location: product.location || '',
      quantity: delta,
      isExample: !isLiveListingId(product.id),
    },
  ];
}

export function updateCartQuantity(items, id, quantity) {
  const next = Math.floor(Number(quantity));
  if (!Number.isFinite(next) || next < 1) {
    return items.filter((item) => item.id !== id);
  }
  return items.map((item) => (
    item.id === id ? { ...item, quantity: Math.min(MAX_QTY, next) } : item
  ));
}

export function removeCartItem(items, id) {
  return items.filter((item) => item.id !== id);
}
