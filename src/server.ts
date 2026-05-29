import express, { Request, Response, NextFunction } from 'express';
import { config } from 'dotenv';
import cors from 'cors';
import { ENV } from './utils/envConfig';
import dbConnection from './db/mongoDbClient';
import routes from './routes/index';
import { errorHandler } from './utils/errorHandler';
import { startRetryWorker, stopRetryWorker } from './services/retryService';
import { logger } from './utils/logger';

config();

const app = express();

app.use(cors());
app.use(express.json());

// Mount the main API routes
app.use('/', routes);

// Global Error Handler
app.use((error: any, req: Request, res: Response, next: NextFunction) => {
  errorHandler(error, req, res, next);
});

const port = ENV.PORT || 3000;
const dbUrl = ENV.DATABASE_URL;

let server: any;

const startServer = async () => {
  try {
    await dbConnection(dbUrl);
    server = app.listen(port, () => {
      logger.info(`🚀 Server running on port ${port}`);
      logger.info(`API: http://localhost:${port}/api/payments`);
      
      // Start BullMQ background worker
      startRetryWorker();
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

// Start the server if it's not run by a test framework
if (process.env.NODE_ENV !== 'test') {
  startServer();
}

// Graceful shutdown
const shutdown = async () => {
  logger.info('Shutting down server gracefully...');
  await stopRetryWorker();
  if (server) {
    server.close(() => {
      logger.info('Server stopped');
      process.exit(0);
    });
  } else {
    process.exit(0);
  }
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

export { app, server };
