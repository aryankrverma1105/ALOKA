import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { prisma } from './config/prisma.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info(`ALOKA API server listening on http://localhost:${env.PORT}`);
  logger.info(`Health check: http://localhost:${env.PORT}${env.API_PREFIX}/health`);
});

async function shutdown(signal: string) {
  logger.info(`Received ${signal} — shutting down gracefully...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
