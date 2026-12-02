import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
const key = secret => {
  if (!secret || secret.length < 32) throw new Error('A strong server secret is required.');
  return createHash('sha256').update('hypergear-integration:' + secret).digest();
};
export function seal(value, secret = process.env.JWT_SECRET) {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key(secret), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map(b => b.toString('base64url')).join('.');
}
export function unseal(value, secret = process.env.JWT_SECRET) {
  const [iv, tag, encrypted] = value.split('.').map(b => Buffer.from(b, 'base64url'));
  const cipher = createDecipheriv('aes-256-gcm', key(secret), iv);cipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([cipher.update(encrypted), cipher.final()]).toString());
}
