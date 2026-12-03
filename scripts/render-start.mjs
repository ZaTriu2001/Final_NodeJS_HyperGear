import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const { MONGODB_URI, JWT_SECRET, RENDER_EXTERNAL_URL, PUBLIC_ORIGIN } = process.env;
if (!MONGODB_URI || !JWT_SECRET || JWT_SECRET.length < 32 || !(PUBLIC_ORIGIN || RENDER_EXTERNAL_URL)) {
  throw new Error('Set MONGODB_URI, JWT_SECRET (at least 32 characters) and a public origin before startup.');
}
const env = { ...process.env, HYPERGEAR_HOSTED: '1',
  PUBLIC_ORIGIN: new URL(PUBLIC_ORIGIN || RENDER_EXTERNAL_URL).origin };
const children = new Set();
let stopping = false;

function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill('SIGTERM');
  const timer = setTimeout(() => {
    for (const child of children) child.kill('SIGKILL');
    process.exit(code);
  }, 5000);
  timer.unref();
  process.exitCode = code;
}

process.once('SIGTERM', () => stop(0));
process.once('SIGINT', () => stop(0));

function launch(script, overrides = {}) {
  const child = spawn(process.execPath, [script], { env: { ...env, ...overrides }, stdio: 'inherit' });
  children.add(child);
  child.once('exit', () => children.delete(child));
  child.once('error', () => {
    console.error('Could not start ' + script);
    stop(1);
  });
  return child;
}

function service(script, port, options = {}) {
  const child = launch(script, { HOST: '127.0.0.1', PORT: String(port), ...options });
  child.once('exit', code => {
    if (stopping) return;
    console.error(script + ' exited (' + code + ').');
    stop(1);
  });
}

async function waitForService(port) {
  for (let attempt = 0; attempt < 60 && !stopping; attempt++) {
    try {
      const response = await fetch('http://127.0.0.1:' + port + '/healthz', { signal: AbortSignal.timeout(1000) });
      if (response.ok) return;
    } catch {
      // The service can take a few seconds to connect to MongoDB.
    }
    await delay(1000);
  }
  throw new Error('Service did not become ready on port ' + port + '.');
}

try {
  const seed = launch('scripts/seed.mjs');
  const seedStatus = await new Promise((resolve, reject) => {
    seed.once('exit', resolve);
    seed.once('error', reject);
  });
  if (seedStatus !== 0 || stopping) throw new Error('Catalog startup failed.');
  const internal = [
    ['auth-service', 3001], ['catalog-service', 3002], ['order-service', 3003], ['ai-service', 3005],
  ];
  for (const [name, port] of internal) service('services/' + name + '/src/index.js', port);
  if (((env.MAIL_PROVIDER === 'gmail' && env.MAIL_SENDER_EMAIL) || (env.BREVO_API_KEY && env.EMAIL_FROM)) && env.EMAIL_DELIVERY_START_AT) {
    service('services/notification-service/src/hosted.js', 3006);
  } else if (env.RABBITMQ_URL && env.SMTP_HOST) {
    service('services/notification-service/src/index.js', 3006);
  }
  await Promise.all(internal.map(([, port]) => waitForService(port)));
  const targets = Object.fromEntries(internal.map(([name, port]) =>
    [name.toUpperCase().replaceAll('-', '_') + '_URL', 'http://127.0.0.1:' + port]));
  service('services/api-gateway/src/index.js', env.PORT || '10000', { ...targets, HOST: '0.0.0.0' });
} catch (error) {
  if (!stopping) console.error(error.message);
  stop(1);
}
