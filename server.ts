/**
 * @fileoverview Entry point for the Guru AI Maths Tutor Express + WebSocket + Vite server.
 *
 * Boots the HTTP server on port 3000 with proxy trust, security headers, timeout bounds,
 * same-origin guards, modular rate-limited REST API routes (`/api/*`), real-time Gemini
 * Live WebSocket bridge (`/ws/live`), and Vite dev middleware or production `dist/` SPA.
 */

import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GURU_SERVER_CONFIG } from './server/config.ts';
import { logFunctionCall } from './server/logger.ts';
import { sameOriginApiGuard, securityHeadersMiddleware } from './server/middleware/security.ts';
import { createTutorRouter } from './server/routes/tutorRoutes.ts';
import { attachLiveBridge } from './server/live/liveBridge.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || GURU_SERVER_CONFIG.server.defaultPort);

async function startServer(): Promise<void> {
  logFunctionCall('startServer', { port: PORT, env: process.env.NODE_ENV || 'development' });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: GURU_SERVER_CONFIG.server.jsonBodyLimit }));
  app.use('/api', sameOriginApiGuard, createTutorRouter());

  const httpServer = http.createServer(app);
  httpServer.keepAliveTimeout = GURU_SERVER_CONFIG.server.keepAliveTimeoutMs;
  httpServer.headersTimeout = GURU_SERVER_CONFIG.server.headersTimeoutMs;
  httpServer.requestTimeout = GURU_SERVER_CONFIG.server.requestTimeoutMs;

  attachLiveBridge(httpServer);

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath, { maxAge: '1h', index: 'index.html' }));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Guru server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Guru server:', err);
  process.exit(1);
});
