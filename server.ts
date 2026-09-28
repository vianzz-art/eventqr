import app from './src/server/app';
import { createServer as createViteServer } from 'vite';

async function startDevServer() {
  const PORT = 3000;

  // Mount Vite development middlewares for SPA hot reload & asset serving in local dev
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });

  app.use(vite.middlewares);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[EventQR Full-Stack] Dev Server running on http://0.0.0.0:${PORT}`);
  });
}

startDevServer().catch((err) => {
  console.error('Failed to start dev server:', err);
  process.exit(1);
});
