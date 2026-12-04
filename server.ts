import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { validateRuntimeSecrets } from './server/core/auth.ts';
import { userRegistry } from './server/core/users.ts';
import { apiV1Router } from './server/routes/apiV1.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApiApp() {
  validateRuntimeSecrets();
  userRegistry.provisionFromEnv();

  const app = express();

  const trustedProxyHops = Number(process.env.TRUSTED_PROXY_HOPS || 0);
  if (trustedProxyHops > 0) {
    app.set('trust proxy', trustedProxyHops);
  }

  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      service: 'clientops-ai-pro-core',
      status: 'healthy',
      releaseStage: 'R0.1-security-corrected',
      apiVersion: 'v1',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/v1', apiV1Router);
  return app;
}

async function startServer() {
  const app = createApiApp();
  const PORT = 3000;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ClientOps AI Pro (R0.1) running at http://0.0.0.0:${PORT}`);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  startServer().catch((err) => {
    console.error('Failed to start ClientOps AI Pro server:', err);
    process.exit(1);
  });
}
