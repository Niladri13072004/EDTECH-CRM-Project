import { app } from './app.js';
import { config } from './config.js';
import { pool } from './db.js';

try {
  await pool.query('SELECT 1');
  const server = app.listen(config.PORT, '0.0.0.0', () => {
    console.log(JSON.stringify({ level: 'info', event: 'api_started', port: config.PORT, database: 'connected' }));
  });

  const shutdown = async (signal) => {
    console.log(JSON.stringify({ level: 'info', event: 'shutdown_started', signal }));
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
} catch (error) {
  console.error(JSON.stringify({ level: 'error', event: 'startup_failed', message: error.message }));
  await pool.end();
  process.exit(1);
}
