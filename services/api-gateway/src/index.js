import 'dotenv/config';
import express from 'express';
import { fileURLToPath } from 'node:url';
import helmet from 'helmet';
import { createProxyMiddleware } from 'http-proxy-middleware';

const app = express();
const port = Number(process.env.PORT ?? 3000);
const instance = process.env.INSTANCE_NAME ?? 'gateway-local';
const hosted = process.env.HYPERGEAR_HOSTED === '1';
const dist = fileURLToPath(new URL('../../../apps/web/dist/', import.meta.url));
const socketProxy = createProxyMiddleware({ target: process.env.CATALOG_SERVICE_URL ?? 'http://localhost:3002', changeOrigin: true, ws: true });

app.disable('x-powered-by');
app.use(helmet());
if (hosted) {
  if (process.env.RENDER === 'true') app.set('trust proxy', 1);
  app.use((request, _response, next) => {
    request.headers['x-real-ip'] = request.ip;
    next();
  });
}

app.get('/healthz', (_request, response) => {
  response.json({ service: 'api-gateway', instance, status: 'ok', timestamp: new Date().toISOString() });
});
app.get('/api/healthz', (_request, response) => {
  response.json({ service: 'api-gateway', instance, status: 'ok', timestamp: new Date().toISOString() });
});

const services = [
  ['/api/auth', process.env.AUTH_SERVICE_URL ?? 'http://localhost:3001'],
  ['/api/catalog', process.env.CATALOG_SERVICE_URL ?? 'http://localhost:3002'],
  ['/api/orders', process.env.ORDER_SERVICE_URL ?? 'http://localhost:3003'],
  ['/api/ai', process.env.AI_SERVICE_URL ?? 'http://localhost:3005'],
];

services.forEach(([route, target]) => {
  app.use(route, createProxyMiddleware({ target, changeOrigin: true, xfwd: true,
    on: { error: (_error, _request, response) => {
      if (!response.headersSent) response.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ message: 'Dịch vụ đang kết nối lại. Vui lòng thử lại sau ít phút.' }));
    } },
  }));
});

if (hosted) {
  app.use(express.static(dist, { index: false }));
  app.get(/^(?!\/api(?:\/|$)|\/socket\.io(?:\/|$)|\/assets\/|\/products\/).*/, (_request, response) => {
    response.sendFile('index.html', { root: dist });
  });
}
app.use((_request, response) => response.status(404).json({ message: 'API route not found' }));

const server = app.listen(port, process.env.HOST ?? '0.0.0.0', () => {
  console.log(`[${instance}] listening on port ${port}`);
});
server.on('upgrade', (request, socket, head) => {
  if (hosted && !request.url.startsWith('/socket.io/')) return socket.destroy();
  socketProxy.upgrade(request, socket, head);
});
