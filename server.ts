import express from 'express';
import path from 'path';
import { apiRouter } from './src/server/api';
import { checkpointDatabase } from './src/server/db';

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '15mb' }));
app.use('/api', apiRouter);

// Serve Vite production build
const distPath = path.resolve(process.cwd(), 'dist');
app.use(express.static(distPath));

app.get('*', (_req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`MEJ Materials Server running on http://0.0.0.0:${PORT}`);
});

function gracefulShutdown(signal: string) {
  console.log(`Received ${signal}. Checkpointing database and shutting down gracefully...`);
  try {
    checkpointDatabase();
  } catch (err) {
    console.error('Error during shutdown checkpoint:', err);
  }
  server.close(() => {
    console.log('Server closed cleanly.');
    process.exit(0);
  });
  // Force exit if not closed within 3 seconds
  setTimeout(() => {
    console.error('Forced shutdown timeout.');
    process.exit(0);
  }, 3000);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

