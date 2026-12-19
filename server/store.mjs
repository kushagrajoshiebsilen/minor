import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { promisify } from 'node:util';
import { INITIAL_HERITAGE_PRODUCTS } from '../src/data/heritageCatalog.js';
import { SUPPORTED_LANGUAGES } from '../src/i18n/languages.js';
import { sampleListings, sampleOrders, sampleProfile } from './sampleWorkshop.mjs';

const heritageById = new Map(INITIAL_HERITAGE_PRODUCTS.map((item) => [item.id, item]));

const derive = promisify(scrypt);
const week = 604_800;
let db;
const demoScope = new AsyncLocalStorage();
const databaseScope = new AsyncLocalStorage();

export function inDatabase(database, run) {
  return databaseScope.run(database, run);
}

function storage() {
  const demo = demoScope.getStore();
  if (demo) return demo;
  const mysql = databaseScope.getStore();
  if (mysql) return mysql;
  if (db) return db;
  const file = resolve(process.env.KARIGAR_DATABASE || 'data/karigar.sqlite');
  mkdirSync(dirname(file), { recursive: true });
  db = initializeStorage(file);
  return db;
}

function initializeStorage(file) {
  const database = new DatabaseSync(file);
  database.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY, phone TEXT NOT NULL UNIQUE, password TEXT NOT NULL,
      role TEXT NOT NULL, profile TEXT NOT NULL, joined TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, owner INTEGER NOT NULL REFERENCES accounts(id), expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS listings (
      id TEXT PRIMARY KEY, owner INTEGER NOT NULL REFERENCES accounts(id),
      status TEXT NOT NULL, image BLOB NOT NULL, image_type TEXT NOT NULL,
      details TEXT NOT NULL, created TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS listings_owner ON listings(owner);
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY, listing TEXT NOT NULL REFERENCES listings(id),
      seller INTEGER NOT NULL REFERENCES accounts(id), buyer INTEGER NOT NULL REFERENCES accounts(id),
      status TEXT NOT NULL, details TEXT NOT NULL, created TEXT NOT NULL, delivered TEXT
    );
    CREATE INDEX IF NOT EXISTS orders_seller ON orders(seller);
  `);
  const columns = database.prepare('PRAGMA table_info(accounts)').all();
  if (!columns.some(({ name }) => name === 'google_sub')) database.exec('ALTER TABLE accounts ADD COLUMN google_sub TEXT');
  if (!columns.some(({ name }) => name === 'email')) database.exec('ALTER TABLE accounts ADD COLUMN email TEXT');
  database.exec('CREATE UNIQUE INDEX IF NOT EXISTS accounts_google_sub ON accounts(google_sub)');
  return database;
}

export async function checkDatabase() {
  const database = storage();
  await database.prepare('SELECT id FROM accounts LIMIT 1').get();
  return database.dialect || 'sqlite';
}

export function createDemoStorage() {
  const database = initializeStorage(':memory:');
  const joined = new Date(Date.now() - week * 1000).toISOString();
  const insertAccount = database.prepare('INSERT INTO accounts (id,phone,password,role,profile,joined) VALUES (?,?,?,?,?,?)');
  const insertListing = database.prepare('INSERT INTO listings VALUES (?,?,?,?,?,?,?)');
  const insertOrder = database.prepare('INSERT INTO orders VALUES (?,?,?,?,?,?,?,?)');
  insertAccount.run(1, 'demo-seller', '', 'seller', JSON.stringify(sampleProfile), joined);
  insertAccount.run(2, 'demo-buyer@example.test', '', 'buyer', JSON.stringify({ shopName: 'Demo Buyer' }), joined);
  const ids = new Map();
  sampleListings.forEach((listing, index) => {
    const id = digest(listing.id).slice(0, 24);
    ids.set(listing.id, id);
    const image = readFileSync(resolve('public', '.' + listing.image));
    insertListing.run(id, 1, 'Active', image, 'image/webp', JSON.stringify({
      title: listing.title, description: '', category: listing.category,
      price: listing.price, language: 'en-IN', materials: [],
    }), new Date(Date.now() - index * 1000).toISOString());
  });
  sampleOrders.forEach((order) => {
    const id = digest(order.id).slice(0, 12).toUpperCase();
    insertOrder.run(id, ids.get(order.listing), 1, 2, order.status, JSON.stringify({
      title: order.title, quantity: order.quantity, amount: order.amount,
      name: 'Demo Buyer', contact: 'demo-buyer@example.test', note: '',
    }), order.created, order.delivered);
  });
  return database;
}

export function inDemoStorage(database, run) {
  return demoScope.run(database, run);
}

const sessionCookie = 'karigar_session';
const digest = (token) => createHash('sha256').update(token).digest('hex');
const now = () => Math.floor(Date.now() / 1000);
export const field = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';

export function fault(status, message) {
  return Object.assign(new Error(message), { status });
}

function tokenFrom(req) {
  return (req.headers.cookie || '').match(/(?:^|;\s*)karigar_session=([a-f0-9]{64})(?:;|$)/)?.[1];
}

function account(row) {
  if (!row) return null;
  return { id: row.id, phone: row.google_sub ? '' : row.phone, role: row.role, joined: row.joined, profile: JSON.parse(row.profile) };
}

export async function currentAccount(req) {
  const demo = demoScope.getStore();
  if (demo) return { ...account(demo.prepare('SELECT * FROM accounts WHERE id=?').get(1)), demo: true };
  const token = tokenFrom(req);
  if (!token) return null;
  return account(await storage().prepare('SELECT a.* FROM sessions s JOIN accounts a ON a.id=s.owner WHERE s.token=? AND s.expires>?').get(digest(token), now()));
}

export function demoBuyer() {
  const demo = demoScope.getStore();
  return demo && account(demo.prepare('SELECT * FROM accounts WHERE id=?').get(2));
}

export async function requireAccount(req, role) {
  const user = await currentAccount(req);
  if (!user) throw fault(401, 'Sign in required');
  if (role && user.role !== role) throw fault(403, 'Action unavailable for this account');
  return user;
}

function writeCookie(req, res, value, expiry) {
  const secure = req.socket.encrypted || process.env.KARIGAR_HTTPS === '1';
  res.appendHeader('Set-Cookie', `${sessionCookie}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${expiry}${secure ? '; Secure' : ''}`);
}

export async function authenticate(req, res, body, register) {
  const phone = field(body.phone, 25).replace(/[^\d]/g, '').replace(/^91(?=[6-9]\d{9}$)/, '');
  const password = body.password;
  if (!/^[6-9]\d{9}$/.test(phone) || typeof password !== 'string' || password.length < 8 || password.length > 128) {
    throw fault(400, 'Invalid phone or password');
  }
  const database = storage();
  let row = await database.prepare('SELECT * FROM accounts WHERE phone=?').get(phone);
  if (register) {
    const name = field(body.name, 120);
    if (!name || !['seller', 'buyer'].includes(body.role)) throw fault(400, 'Name and role are required');
    if (row) throw fault(409, 'Account already exists');
    const salt = randomBytes(16).toString('hex');
    const secret = Buffer.from(await derive(password, salt, 64)).toString('hex');
    const profile = { name, shopName: name, contactNumber: phone, location: '', gstNumber: '', tagline: '' };
    try {
      await database.prepare('INSERT INTO accounts (phone,password,role,profile,joined) VALUES (?,?,?,?,?)')
        .run(phone, `${salt}:${secret}`, body.role, JSON.stringify(profile), new Date().toISOString());
    } catch (error) {
      if (await database.prepare('SELECT id FROM accounts WHERE phone=?').get(phone)) throw fault(409, 'Account already exists');
      throw error;
    }
    row = await database.prepare('SELECT * FROM accounts WHERE phone=?').get(phone);
  } else {
    const [salt, secret] = (row?.password || `${'0'.repeat(32)}:${'0'.repeat(128)}`).split(':');
    const computed = Buffer.from(await derive(password, salt, 64));
    if (!timingSafeEqual(Buffer.from(secret, 'hex'), computed) || !row) throw fault(401, 'Invalid credentials');
  }
  return startSession(req, res, database, row);
}

export async function authenticateGoogle(req, res, identity, role) {
  const database = storage();
  const find = database.prepare('SELECT * FROM accounts WHERE google_sub=?');
  const name = field(identity.name, 120) || field(identity.email.split('@')[0], 120);
  let row = await find.get(identity.sub);
  if (!row) {
    const profile = { name, shopName: name, contactNumber: '', location: '', gstNumber: '', tagline: '' };
    try {
      await database.prepare('INSERT INTO accounts (phone,password,role,profile,joined,google_sub,email) VALUES (?,?,?,?,?,?,?)')
        .run(`google:${digest(identity.sub)}`, '', role, JSON.stringify(profile), new Date().toISOString(), identity.sub, identity.email);
    } catch (error) {
      if (!await find.get(identity.sub)) throw error;
    }
    row = await find.get(identity.sub);
  }
  if (row.email !== identity.email) await database.prepare('UPDATE accounts SET email=? WHERE id=?').run(identity.email, row.id);
  const profile = JSON.parse(row.profile);
  if (!profile.name || !profile.shopName) {
    const previous = row.profile;
    row.profile = JSON.stringify({ ...profile, name: profile.name || name, shopName: profile.shopName || name });
    const updated = await database.prepare('UPDATE accounts SET profile=? WHERE id=? AND profile=?').run(row.profile, row.id, previous);
    if (!updated.changes) row = await find.get(identity.sub);
  }
  return startSession(req, res, database, row);
}

async function startSession(req, res, database, row) {
  const token = randomBytes(32).toString('hex');
  await database.prepare('DELETE FROM sessions WHERE expires<=?').run(now());
  const previous = tokenFrom(req);
  if (previous) await database.prepare('DELETE FROM sessions WHERE token=?').run(digest(previous));
  await database.prepare('INSERT INTO sessions VALUES (?,?,?)').run(digest(token), row.id, now() + week);
  writeCookie(req, res, token, week);
  return account(row);
}

export async function logout(req, res) {
  const token = tokenFrom(req);
  if (token) await storage().prepare('DELETE FROM sessions WHERE token=?').run(digest(token));
  writeCookie(req, res, '', 0);
}

export async function updateProfile(user, input) {
  const profile = {
    name: field(input.name, 120) || user.profile.name || user.profile.shopName,
    shopName: field(input.shopName, 120), contactNumber: field(input.contactNumber, 40),
    location: field(input.location, 150), gstNumber: field(input.gstNumber, 30), tagline: field(input.tagline, 240),
  };
  if (!profile.shopName) throw fault(400, 'Shop name required');
  await storage().prepare('UPDATE accounts SET profile=? WHERE id=?').run(JSON.stringify(profile), user.id);
  return { ...user, profile };
}

function publicListing(row) {
  const details = JSON.parse(row.details);
  return {
    id: row.id, status: row.status, image: listingImage(row.id), ...details,
    name: details.title, artisanName: row.shopName, location: row.location,
  };
}

function listingImage(id) {
  return `/api${demoScope.getStore() ? '/demo' : ''}/catalog/${id}/photo`;
}

export async function catalog(user) {
  const database = storage();
  const fields = 'SELECT l.id,l.status,l.details,a.profile FROM listings l JOIN accounts a ON a.id=l.owner';
  const rows = await (user
    ? database.prepare(`${fields} WHERE l.owner=? AND l.status IN ('Active','Paused') ORDER BY l.created DESC`).all(user.id)
    : database.prepare(`${fields} WHERE l.status='Active' ORDER BY l.created DESC LIMIT 250`).all());
  return rows.map((row) => publicListing({ ...JSON.parse(row.profile), ...row }));
}

function reference(type, owner, key, length) {
  if (!key) return randomBytes(length / 2).toString('hex');
  if (typeof key !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(key)) throw fault(400, 'Invalid request reference');
  return digest([type, owner, key].join('/')).slice(0, length);
}

export async function saveListing(user, input, id, image) {
  const database = storage();
  const existing = id ? await database.prepare("SELECT status,details FROM listings WHERE id=? AND owner=? AND status<>'Deleted'").get(id, user.id) : null;
  if (id && !existing) throw fault(404, 'Listing not found');
  const current = existing ? JSON.parse(existing.details) : {};
  const details = {
    title: field(input.title ?? current.title, 150), description: field(input.description ?? current.description, 2000),
    category: field(input.category ?? current.category, 90), price: Number(input.price ?? current.price),
    language: SUPPORTED_LANGUAGES.find((locale) => locale.code === input.language)?.speechCode || current.language || 'en-IN',
    materials: (Array.isArray(input.materials) ? input.materials : current.materials || []).slice(0, 12).map((value) => field(value, 100)).filter(Boolean),
  };
  const status = input.status ?? existing?.status ?? 'Active';
  if (!details.title || !details.category || !Number.isInteger(details.price) || details.price < 1 || details.price > 50_000_000 || !['Active', 'Paused'].includes(status)) {
    throw fault(400, 'Invalid listing details');
  }
  if (existing) {
    const updated = await database.prepare("UPDATE listings SET status=?,details=? WHERE id=? AND owner=? AND status<>'Deleted'")
      .run(status, JSON.stringify(details), id, user.id);
    if (!updated.changes) throw fault(404, 'Listing not found');
  } else {
    if (!image) throw fault(400, 'Listing photo required');
    id = reference('listing', user.id, input.requestKey, 24);
    if (demoScope.getStore() && (await database.prepare("SELECT count(*) AS count FROM listings WHERE status<>'Deleted'").get()).count >= 16
      && !await database.prepare('SELECT id FROM listings WHERE id=?').get(id)) {
      throw fault(429, 'Demo listing limit reached');
    }
    const inserted = await database.prepare(insertSql(database, 'INSERT INTO listings VALUES (?,?,?,?,?,?,?)'))
      .run(id, user.id, status, image.bytes, image.mime, JSON.stringify(details), new Date().toISOString());
    if (!inserted.changes) {
      const stored = await database.prepare('SELECT id,status,details FROM listings WHERE id=? AND owner=?').get(id, user.id);
      if (!stored || stored.status === 'Deleted') throw fault(409, 'Listing reference already used');
      return publicListing({ ...stored, ...user.profile });
    }
  }
  return publicListing({ id, status, details: JSON.stringify(details), ...user.profile });
}

function insertSql(database, sql) {
  return database.dialect === 'mysql' ? sql : `${sql} ON CONFLICT(id) DO NOTHING`;
}

export async function deleteListing(user, id) {
  // Orders still reference the listing and use its photo in the seller's history.
  const result = await storage().prepare("UPDATE listings SET status='Deleted' WHERE id=? AND owner=?").run(id, user.id);
  if (!result.changes) throw fault(404, 'Listing not found');
  return { ok: true };
}

export function listingPhoto(id, user) {
  return storage().prepare("SELECT image,image_type FROM listings WHERE id=? AND (status='Active' OR owner=?)").get(id, user?.id ?? -1);
}

export async function placeEnquiry(user, body) {
  const database = storage();
  const listing = await database.prepare("SELECT id,owner,details FROM listings WHERE id=? AND status='Active'").get(field(body.listing, 30));
  if (!listing) throw fault(404, 'Craft not available');
  if (user.id === listing.owner) throw fault(400, 'This listing belongs to your shop');
  const quantity = Number(body.quantity);
  const name = field(body.name, 120);
  const contact = field(body.contact, 150);
  const note = field(body.note, 1200);
  if (!name || !contact || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000) throw fault(400, 'Invalid enquiry details');
  const { title, price } = JSON.parse(listing.details);
  const id = reference('enquiry', user.id, body.requestKey, 12).toUpperCase();
  const details = { title, quantity, amount: quantity * price, name, contact, note };
  const inserted = await database.prepare(insertSql(database, 'INSERT INTO orders VALUES (?,?,?,?,?,?,?,NULL)'))
    .run(id, listing.id, listing.owner, user.id, 'Pending', JSON.stringify(details), new Date().toISOString());
  if (!inserted.changes && !await database.prepare('SELECT id FROM orders WHERE id=? AND buyer=? AND listing=?').get(id, user.id, listing.id)) {
    throw fault(409, 'Enquiry reference already used');
  }
  return { id };
}

export async function getOrders(user) {
  return (await storage().prepare('SELECT id,listing,status,details,created,delivered FROM orders WHERE seller=? ORDER BY created DESC').all(user.id))
    .map(({ details, ...row }) => {
      const parsed = JSON.parse(details);
      return { ...row, ...parsed, image: parsed.image || listingImage(row.listing) };
    });
}

export async function updateOrder(user, id, status) {
  const from = { Shipped: 'Pending', Delivered: 'Shipped' }[status];
  if (!from) throw fault(400, 'Invalid order status');
  const result = await storage().prepare('UPDATE orders SET status=?,delivered=? WHERE id=? AND seller=? AND status=?')
    .run(status, status === 'Delivered' ? new Date().toISOString() : null, id, user.id, from);
  if (!result.changes) throw fault(409, 'Order status could not change');
  return getOrders(user);
}

const DEFAULT_ORDER_SELLER_PHONE = '7648806623';

async function ensureCatalogListing(database, sellerId, product) {
  const listingId = digest('heritage:' + product.id).slice(0, 24);
  const details = {
    title: product.name,
    description: product.description || '',
    category: product.category || 'Handcrafted',
    price: product.price,
    language: 'en-IN',
    materials: [],
    image: product.image || '',
  };
  await database.prepare(insertSql(database, 'INSERT INTO listings VALUES (?,?,?,?,?,?,?)'))
    .run(listingId, sellerId, 'Catalogue', Buffer.alloc(0), 'image/webp', JSON.stringify(details), new Date().toISOString());
  return listingId;
}

export async function placeCatalogOrder(user, body) {
  const database = storage();
  const product = heritageById.get(field(body.listing, 64));
  if (!product) throw fault(404, 'Craft not available');
  const quantity = Number(body.quantity);
  const name = field(body.name, 120);
  const contact = field(body.contact, 150);
  const note = field(body.note, 1200);
  if (!name || !contact || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000) {
    throw fault(400, 'Invalid order details');
  }
  const seller = await database.prepare("SELECT id FROM accounts WHERE phone=? AND role='seller' LIMIT 1").get(DEFAULT_ORDER_SELLER_PHONE)
    || await database.prepare("SELECT id FROM accounts WHERE role='seller' ORDER BY id ASC LIMIT 1").get();
  if (!seller) throw fault(409, 'No seller account available to receive orders');
  const listingId = await ensureCatalogListing(database, seller.id, product);
  const id = reference('catalog-order', user.id, body.requestKey, 12).toUpperCase();
  const created = new Date().toISOString();
  const details = {
    title: product.name,
    quantity,
    amount: quantity * product.price,
    name,
    contact,
    note,
    artisanName: product.artisanName || '',
    location: product.location || '',
    image: product.image || '',
    source: 'catalog',
  };
  const inserted = await database.prepare(insertSql(database, 'INSERT INTO orders VALUES (?,?,?,?,?,?,?,NULL)'))
    .run(id, listingId, seller.id, user.id, 'Pending', JSON.stringify(details), created);
  if (!inserted.changes && !await database.prepare('SELECT id FROM orders WHERE id=? AND buyer=? AND listing=?').get(id, user.id, listingId)) {
    throw fault(409, 'Order reference already used');
  }
  return { id, listing: listingId, status: 'Pending', ...details, created };
}

export async function getBuyerOrders(user) {
  const database = storage();
  const rows = await database.prepare('SELECT id,listing,status,details,created,delivered FROM orders WHERE buyer=? ORDER BY created DESC').all(user.id);
  return rows.map(({ details, ...row }) => {
    const parsed = JSON.parse(details);
    return {
      ...row,
      ...parsed,
      image: parsed.image || listingImage(row.listing),
      source: parsed.source || 'live',
    };
  });
}
