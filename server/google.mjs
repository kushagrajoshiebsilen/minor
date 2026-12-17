import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import { authenticateGoogle, fault } from './store.mjs';

const cookieName = 'karigar_google';
const callback = '/api/auth/google/callback';
const maxAge = 600;

export function googleAuth(env) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.KARIGAR_ORIGIN) return null;
  const origin = new URL(env.KARIGAR_ORIGIN);
  const secure = origin.protocol === 'https:';
  if (!secure && (origin.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname))) {
    throw new Error('Google sign-in requires HTTPS or a local loopback origin');
  }
  const redirectUri = new URL(callback, origin).href;
  const client = new OAuth2Client(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, redirectUri);
  const random = () => randomBytes(32).toString('base64url');
  const sign = (value) => createHmac('sha256', env.GOOGLE_CLIENT_SECRET).update(`google-login:${value}`).digest('base64url');
  function redirect(res, location) {
    res.writeHead(303, { Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
    res.end();
  }
  function cookie(res, value, age) {
    res.appendHeader('Set-Cookie', `${cookieName}=${value}; Path=${callback}; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? '; Secure' : ''}`);
  }
  function pending(req) {
    const raw = (req.headers.cookie || '').match(/(?:^|;\s*)karigar_google=([\w-]+)\.([\w-]{43})(?:;|$)/);
    if (!raw || !timingSafeEqual(Buffer.from(sign(raw[1])), Buffer.from(raw[2]))) return null;
    const data = JSON.parse(Buffer.from(raw[1], 'base64url').toString());
    return data.expires > Date.now() ? data : null;
  }
  return async function handle(req, res, url) {
    if (url.pathname !== callback) {
      const role = url.searchParams.get('role') === 'buyer' ? 'buyer' : 'seller';
      const state = random();
      const nonce = random();
      const codeVerifier = random();
      const challenge = createHash('sha256').update(codeVerifier).digest('base64url');
      const value = Buffer.from(JSON.stringify({ role, state, nonce, codeVerifier, expires: Date.now() + maxAge * 1000 })).toString('base64url');
      cookie(res, `${value}.${sign(value)}`, maxAge);
      return redirect(res, client.generateAuthUrl({
        scope: ['openid', 'email', 'profile'], state, nonce, code_challenge_method: 'S256', code_challenge: challenge,
      }));
    }
    cookie(res, '', 0);
    try {
      const data = pending(req);
      const code = url.searchParams.get('code');
      if (!data || !code || url.searchParams.get('state') !== data.state) throw fault(400, 'Google sign-in was interrupted');
      const { tokens } = await client.getToken({ code, codeVerifier: data.codeVerifier });
      if (!tokens.id_token) throw fault(401, 'Google did not return an identity');
      const verified = await client.verifyIdToken({ idToken: tokens.id_token, audience: env.GOOGLE_CLIENT_ID });
      const identity = verified.getPayload();
      if (identity?.nonce !== data.nonce || !identity.email_verified || !identity.sub || !identity.email) throw fault(401, 'Google identity could not be verified');
      const account = await authenticateGoogle(req, res, identity, data.role);
      return redirect(res, account.role === 'seller' ? '/artisan' : '/shop');
    } catch (error) {
      if (!error.status) console.error('Google sign-in failed', error.code || error.name);
      return redirect(res, '/login?auth=google-error');
    }
  };
}
