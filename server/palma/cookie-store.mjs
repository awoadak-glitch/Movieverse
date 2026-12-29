import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';

export const IDENTITY_COOKIE = 'mv_palma_id';
const COOKIE_MAX_AGE = 30 * 24 * 3600; // 30 days
const devSecret = crypto.randomBytes(32).toString('hex');
let deploymentSecret;

function baseSecret() {
  if (process.env.PALMA_IDENTITY_SECRET) return process.env.PALMA_IDENTITY_SECRET;
  if (process.env.MEDIA_TICKET_SECRET) return process.env.MEDIA_TICKET_SECRET;
  if (!deploymentSecret) {
    try {
      const key = JSON.parse(readFileSync(new URL('../generated/media-key.json', import.meta.url), 'utf8')).key;
      if (/^[a-f0-9]{64}$/.test(key)) deploymentSecret = key;
    } catch {}
  }
  return deploymentSecret || devSecret;
}

function cipherKey() {
  return crypto.createHash('sha256').update(`palma-cookie-v1:${baseSecret()}`).digest();
}

function parseCookies(header = '') {
  const out = {};
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (name) out[name] = val;
  }
  return out;
}

export function compactIdentity(identity) {
  if (!identity?.device_id || !identity?.private_key) return null;
  const der = crypto.createPrivateKey(identity.private_key).export({ type: 'pkcs8', format: 'der' }).toString('base64');
  return {
    d: identity.device_id,
    k: der,
    ...(identity.device_secret ? { s: identity.device_secret } : {}),
    ...(identity.hot_token ? { t: identity.hot_token } : {}),
    ...(identity.hot_exp ? { e: identity.hot_exp } : {}),
    ...(identity.hot_ttl ? { l: identity.hot_ttl } : {}),
    ...(identity.trust !== undefined ? { r: identity.trust } : {}),
  };
}

export function expandIdentity(compact) {
  if (!compact || typeof compact !== 'object') return null;
  if (compact.device_id && compact.private_key) {
    return {
      device_id: compact.device_id,
      private_key: compact.private_key,
      ...(compact.device_secret ? { device_secret: compact.device_secret } : {}),
      ...(compact.hot_token ? { hot_token: compact.hot_token } : {}),
      ...(compact.hot_exp ? { hot_exp: compact.hot_exp } : {}),
      ...(compact.hot_ttl ? { hot_ttl: compact.hot_ttl } : {}),
      ...(compact.trust !== undefined ? { trust: compact.trust } : {}),
    };
  }
  if (!compact.d || !compact.k) return null;
  const key = crypto.createPrivateKey({ key: Buffer.from(compact.k, 'base64'), format: 'der', type: 'pkcs8' });
  return {
    device_id: compact.d,
    private_key: key.export({ type: 'pkcs8', format: 'pem' }),
    ...(compact.s ? { device_secret: compact.s } : {}),
    ...(compact.t ? { hot_token: compact.t } : {}),
    ...(compact.e ? { hot_exp: compact.e } : {}),
    ...(compact.l ? { hot_ttl: compact.l } : {}),
    ...(compact.r !== undefined ? { trust: compact.r } : {}),
  };
}

export function encodeIdentityEnv(identity) {
  const compact = compactIdentity(identity);
  if (!compact) return '';
  return Buffer.from(JSON.stringify(compact), 'utf8').toString('base64');
}

export function parseIdentityEnv(raw = process.env.PALMA_IDENTITY_JSON) {
  const text = String(raw || '').trim();
  if (!text) return null;
  try {
    const jsonText = text.startsWith('{') ? text : Buffer.from(text, 'base64').toString('utf8');
    return expandIdentity(JSON.parse(jsonText));
  } catch {
    return null;
  }
}

export function sealIdentity(identity) {
  const compact = compactIdentity(identity);
  if (!compact) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', cipherKey(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(compact), 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), data.toString('base64url'), cipher.getAuthTag().toString('base64url')].join('.');
}

export function openIdentity(token) {
  if (!token || typeof token !== 'string' || token.length > 3500 || !token.startsWith('v1.')) return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 4) return null;
    const [iv, data, tag] = parts.slice(1).map(p => Buffer.from(p, 'base64url'));
    if (iv.length !== 12 || tag.length !== 16) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', cipherKey(), iv);
    decipher.setAuthTag(tag);
    const compact = JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8'));
    return expandIdentity(compact);
  } catch {
    return null;
  }
}

function appendSetCookie(res, cookie) {
  if (!res?.setHeader || res.headersSent) return;
  const existing = typeof res.getHeader === 'function' ? res.getHeader('Set-Cookie') : undefined;
  if (!existing) res.setHeader('Set-Cookie', cookie);
  else if (Array.isArray(existing)) res.setHeader('Set-Cookie', [...existing, cookie]);
  else res.setHeader('Set-Cookie', [existing, cookie]);
}

export function createCookieIdentityStore(req, res) {
  const cookies = parseCookies(req?.headers?.cookie);
  const initialIdentity = openIdentity(cookies[IDENTITY_COOKIE]);
  let lastSnapshot = initialIdentity ? JSON.stringify(compactIdentity(initialIdentity)) : '';

  return {
    async load() {
      return initialIdentity ? { identity: { ...initialIdentity } } : {};
    },
    async save(state) {
      const compact = compactIdentity(state?.identity);
      if (!compact) return;
      const snapshot = JSON.stringify(compact);
      if (snapshot === lastSnapshot) return;
      lastSnapshot = snapshot;
      const token = sealIdentity(state.identity);
      if (!token) return;
      const isHttps = Boolean(process.env.VERCEL) || req?.headers?.['x-forwarded-proto'] === 'https';
      const attrs = [
        `${IDENTITY_COOKIE}=${token}`,
        'Path=/api',
        'HttpOnly',
        'SameSite=Lax',
        `Max-Age=${COOKIE_MAX_AGE}`,
        ...(isHttps ? ['Secure'] : []),
      ];
      appendSetCookie(res, attrs.join('; '));
    },
  };
}
