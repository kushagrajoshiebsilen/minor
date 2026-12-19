import { closeDemo, demoSession, openDemo } from './demo.mjs';
import sharp from 'sharp';
import { enhanceImage } from './image.mjs';
import { chat, draft, imageTypes, mediaData, synthesize, transcribe } from './providers.mjs';
import { googleAuth, googleIdentity } from './google.mjs';
import { mysqlStorage } from './mysql.mjs';
import {
  authenticate, catalog, checkDatabase, currentAccount, deleteListing, demoBuyer, fault, getBuyerOrders, getOrders, inDatabase, inDemoStorage, listingPhoto, logout, placeCatalogOrder, placeEnquiry,
  requireAccount, saveListing, updateOrder, updateProfile,
} from './store.mjs';

const MB = 1024 * 1024;
const limits = new Map();
let sweepAt = 0;

function throttle(req, key, limit, windowMs) {
  const time = Date.now();
  if (time >= sweepAt) {
    for (const [id, entry] of limits) if (entry.until <= time) limits.delete(id);
    sweepAt = time + 60_000;
  }
  const id = `${req.socket.remoteAddress}:${key}`;
  const entry = limits.get(id);
  if (entry?.until > time) {
    if (entry.count >= limit) throw fault(429, 'Too many requests');
    entry.count++;
  } else {
    limits.set(id, { count: 1, until: time + windowMs });
  }
}

async function body(req, limit = 40_000) {
  if (req.headers['content-type']?.split(';')[0].toLowerCase() !== 'application/json') {
    throw fault(415, 'Send an application/json request');
  }
  if (Number(req.headers['content-length']) > limit) throw fault(413, 'Request too large');
  let length = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > limit) {
      req.resume();
      throw fault(413, 'Request too large');
    }
    chunks.push(chunk);
  }
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw Error('Expected object');
    return parsed;
  } catch {
    throw fault(400, 'Invalid JSON object');
  }
}

function reply(res, result, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(result));
}

function media(res, type, bytes) {
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': bytes.length, 'Cache-Control': 'private, no-store' });
  res.end(bytes);
}

async function studioContext(user) {
  if (user?.role === 'seller') {
    const [listings, orders] = await Promise.all([catalog(user), getOrders(user)]);
    const profile = user.profile;
    return {
      type: user.demo ? 'sample workshop' : 'seller', shop: profile.shopName, location: profile.location, bio: profile.tagline,
      joinedOn: user?.joined?.slice(0, 10) || null,
      countListings: listings.length, listingTitles: listings.slice(0, 16).map((item) => item.title),
      countOrders: orders.length, pendingOrders: orders.filter((order) => order.status === 'Pending').length,
      orderStatuses: {
        pending: orders.filter((order) => order.status === 'Pending').length,
        shipped: orders.filter((order) => order.status === 'Shipped').length,
        delivered: orders.filter((order) => order.status === 'Delivered').length,
      },
      recentOrders: orders.slice(0, 12).map(({ id, title, status, quantity, amount }) => ({ id, title, status, quantity, amount })),
      deliveredSalesINR: orders.filter((order) => order.status === 'Delivered').reduce((sum, order) => sum + order.amount, 0),
    };
  }
  return { type: user?.role || 'visitor' };
}

export function apiMiddleware(env) {
  const mysql = env.KARIGAR_MYSQL_URL ? mysqlStorage(env) : null;
  const google = googleAuth(env);
  const identity = googleIdentity(env);
  return function api(req, res, next) {
    const url = new URL(req.url, 'http://local');
    let path = url.pathname;
    if (!path.startsWith('/api/')) return next();
    return inDatabase(mysql, () => handle(req, res, url, path));
  };

  async function handle(req, res, url, path) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const isGet = req.method === 'GET';
    try {
      if (!isGet && req.headers.origin) {
        const origin = new URL(req.headers.origin);
        if (origin.host !== req.headers.host && origin.origin !== env.KARIGAR_ORIGIN) throw fault(403, 'Origin not allowed');
      }
      const isDemo = path === '/api/demo' || path.startsWith('/api/demo/');
      if (isGet && path === '/api/health') {
        return reply(res, { ok: true, database: await checkDatabase() });
      }
      if (isGet && ['/api/auth/google', '/api/auth/google/callback'].includes(path)) {
        if (!google) throw fault(404, 'Google sign-in is unavailable');
        return await google(req, res, url);
      }
      if (identity && isGet && path === '/api/auth/google/challenge') {
        return reply(res, identity.challenge(res));
      }
      if (identity && req.method === 'POST' && path === '/api/auth/google/credential') {
        throttle(req, 'google-sign-in', 60, 60_000);
        return reply(res, { user: await identity.authenticate(req, res, await body(req, 16_000)) });
      }
      if (!isDemo) return await dispatch();
      if (env.KARIGAR_DEMO === '0') throw fault(404, 'Demo is disabled');
      if (path === '/api/demo' && req.method === 'POST') {
        let entry = demoSession(req);
        if (!entry) {
          throttle(req, 'demo-entry', 8, 600_000);
          entry = openDemo(req, res, env);
        }
        return await inDemoStorage(entry.database, async () => reply(res, { user: await currentAccount(req) }));
      }
      if (path === '/api/demo/logout' && req.method === 'POST') {
        closeDemo(req, res, env);
        return reply(res, { ok: true });
      }
      const entry = demoSession(req);
      if (!entry) throw fault(401, 'Start the demo again to continue');
      path = '/api' + path.slice('/api/demo'.length);
      if (['/api/register', '/api/login', '/api/logout'].includes(path)) throw fault(404, 'API route not found');
      return await inDemoStorage(entry.database, dispatch);

      async function dispatch() {
        const listing = /^\/api\/listings\/([a-f0-9]{24})$/.exec(path)?.[1];
        const photoId = /^\/api\/catalog\/([a-f0-9]{24})\/photo$/.exec(path)?.[1];
        const orderId = /^\/api\/orders\/([A-F0-9]{12})$/.exec(path)?.[1];
        if (isGet && path === '/api/ai/status') {
          return reply(res, { configured: { groq: Boolean(env.GROQ_API_KEY), gemini: Boolean(env.GEMINI_API_KEY) }, photo: 'local-u2netp' });
        }
        if (isGet && path === '/api/session') return reply(res, { user: await currentAccount(req), demo: env.KARIGAR_DEMO !== '0', google: Boolean(google || identity), googleMode: google ? 'redirect' : identity ? 'button' : null });
        if (isGet && path === '/api/catalog') return reply(res, await catalog());
        if (isGet && photoId) {
          const photo = await listingPhoto(photoId, await currentAccount(req));
          if (!photo) throw fault(404, 'Photo not found');
          return media(res, photo.image_type, photo.image);
        }
        if (isGet && path === '/api/listings') return reply(res, await catalog(await requireAccount(req, 'seller')));
        if (isGet && path === '/api/orders') return reply(res, await getOrders(await requireAccount(req, 'seller')));
        if (req.method === 'POST' && ['/api/login', '/api/register'].includes(path)) {
          throttle(req, 'account-access', 18, 600_000);
          return reply(res, { user: await authenticate(req, res, await body(req), path === '/api/register') });
        }
        if (req.method === 'POST' && path === '/api/logout') {
          await logout(req, res);
          return reply(res, { ok: true });
        }
        if (req.method === 'PATCH' && path === '/api/profile') {
          const user = await requireAccount(req, 'seller');
          return reply(res, { user: await updateProfile(user, await body(req)) });
        }
        if (req.method === 'POST' && path === '/api/listings') {
          const user = await requireAccount(req, 'seller');
          throttle(req, 'publish', 24, 60_000);
          const input = await body(req, 15 * MB);
          const { bytes } = mediaData(input.image, imageTypes, 10 * MB);
          const image = await sharp(bytes, { limitInputPixels: 44_000_000 }).rotate()
            .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true }).webp({ quality: 88 }).toBuffer()
            .catch(() => { throw fault(422, 'Invalid product photo'); });
          return reply(res, await saveListing(user, input, null, { bytes: image, mime: 'image/webp' }), 201);
        }
        if (req.method === 'PATCH' && listing) {
          const user = await requireAccount(req, 'seller');
          return reply(res, await saveListing(user, await body(req), listing));
        }
        if (req.method === 'DELETE' && listing) {
          return reply(res, await deleteListing(await requireAccount(req, 'seller'), listing));
        }
        if (req.method === 'POST' && path === '/api/enquiries') {
          const user = demoBuyer() || await requireAccount(req);
          throttle(req, 'enquiry', 15, 60_000);
          return reply(res, await placeEnquiry(user, await body(req)), 201);
        }
        if (req.method === 'POST' && path === '/api/catalog-orders') {
          const user = demoBuyer() || await requireAccount(req);
          throttle(req, 'catalog-order', 20, 60_000);
          return reply(res, await placeCatalogOrder(user, await body(req)), 201);
        }
        if (isGet && path === '/api/buyer/orders') {
          const user = demoBuyer() || await requireAccount(req);
          return reply(res, await getBuyerOrders(user));
        }
        if (req.method === 'PATCH' && orderId) {
          const user = await requireAccount(req, 'seller');
          const input = await body(req);
          return reply(res, await updateOrder(user, orderId, input.status));
        }
        if ((req.method === 'POST' || isGet) && path === '/api/tts') {
          throttle(req, 'tts', 90, 60_000);
          const input = isGet ? { text: url.searchParams.get('text'), language: url.searchParams.get('lang') || 'en' } : await body(req);
          const audio = await synthesize(env, input);
          res.setHeader('X-Speech-Provider', audio.provider);
          return media(res, audio.mime, audio.bytes);
        }
        if (req.method === 'POST' && ['/api/ai/chat', '/api/ai/draft', '/api/speech/transcribe', '/api/image/enhance'].includes(path)) {
          const user = await currentAccount(req);
          if (user?.role !== 'seller') throw fault(403, 'Artisan sign-in required');
          throttle(req, path, path === '/api/image/enhance' ? 16 : 80, 60_000);
          if (path === '/api/ai/chat') return reply(res, await chat(env, await body(req), await studioContext(user)));
          if (path === '/api/ai/draft') return reply(res, await draft(env, await body(req, MB)));
          if (path === '/api/speech/transcribe') return reply(res, await transcribe(env, await body(req, 8 * MB)));
          const input = await body(req, 15 * MB);
          const image = mediaData(input.image, imageTypes, 10 * MB);
          const bytes = await enhanceImage(image.bytes).catch((error) => { throw error.status ? error : fault(422, 'Unable to enhance this image'); });
          return media(res, 'image/webp', bytes);
        }
        throw fault(404, 'API route not found');
      }
    } catch (error) {
      if (!error.status) console.error('API request failed', path, error.code || error.name);
      if (!res.headersSent) reply(res, { error: error.status ? error.message : 'Service unavailable' }, error.status || 500);
    }
  }
}
