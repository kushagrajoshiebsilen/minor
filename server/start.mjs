import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import sirv from 'sirv';
import { apiMiddleware } from './api.mjs';

const onRailway = Boolean(process.env.RAILWAY_ENVIRONMENT_ID);
if (onRailway) {
  const mount = process.env.RAILWAY_VOLUME_MOUNT_PATH;
  if (!mount && (!process.env.KARIGAR_MYSQL_URL || process.env.KARIGAR_SQLITE_MIGRATE === '1')) {
    throw new Error('Attach the persistent Railway volume before starting KarigarBazaar.');
  }
  if (mount) process.env.KARIGAR_DATABASE ||= join(mount, 'karigar.sqlite');
  process.env.KARIGAR_HTTPS ||= '1';

  // These public values belong to the Google client registered for this production site.
  if (process.env.RAILWAY_ENVIRONMENT_ID === '29ac42b6-ff31-48e5-bed7-b72d03834f14') {
    process.env.KARIGAR_ORIGIN ||= 'https://minor-production-a3a0f2a2.up.railway.app';
    process.env.GOOGLE_CLIENT_ID ||= '111869397925-r58jcqdobjgd3vitop0nkri9nmthvtq6.apps.googleusercontent.com';
  }
  if (process.env.RAILWAY_PUBLIC_DOMAIN) process.env.KARIGAR_ORIGIN ||= `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
}

const api = apiMiddleware(process.env);
const serve = sirv(resolve('dist'), { gzip: true, etag: true, single: true });
const port = Number(process.env.PORT || 4173);
const server = createServer({ requestTimeout: 60_000, headersTimeout: 15_000, maxHeaderSize: 16_384 }, (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'microphone=(self), camera=(self)');
  api(req, res, () => serve(req, res, () => {
    res.writeHead(404);
    res.end('Not found');
  }));
});
server.listen(port, process.env.HOST || (onRailway ? '0.0.0.0' : '127.0.0.1'), () => console.log(`KarigarBazaar listening on port ${port}`));
