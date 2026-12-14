import { randomBytes } from 'node:crypto';
import { createDemoStorage, fault } from './store.mjs';

const lifetime = 2 * 60 * 60 * 1000;
const sessions = new Map();
const keyFor = (req) => (req.headers.cookie || '').match(/(?:^|;\s*)karigar_demo=([a-f0-9]{64})(?:;|$)/)?.[1];

function cookie(req, res, token, maxAge, env) {
  const secure = req.socket.encrypted || env.KARIGAR_HTTPS === '1';
  res.setHeader('Set-Cookie', `karigar_demo=${token}; Path=/api/demo; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`);
}

export function demoSession(req) {
  const entry = sessions.get(keyFor(req));
  return entry?.expires > Date.now() ? entry : null;
}

export function openDemo(req, res, env) {
  let entry = demoSession(req);
  if (entry) return entry;
  // In-flight requests can finish with their existing database reference.
  for (const [key, value] of sessions) if (value.expires <= Date.now()) sessions.delete(key);
  if (sessions.size >= 32) throw fault(503, 'Demo is temporarily full');
  const token = randomBytes(32).toString('hex');
  entry = { database: createDemoStorage(), expires: Date.now() + lifetime };
  sessions.set(token, entry);
  cookie(req, res, token, lifetime / 1000, env);
  return entry;
}

export function closeDemo(req, res, env) {
  sessions.delete(keyFor(req));
  cookie(req, res, '', 0, env);
}
