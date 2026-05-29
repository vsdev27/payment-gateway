import mongoose from 'mongoose';
import { logger } from '../utils/logger';

export default async (databaseUrl: string | undefined): Promise<string> => {
  if (!databaseUrl) {
    throw new Error('Database URL not found in configuration!');
  }
  
  return new Promise((resolve, reject) => {
    mongoose
      .connect(databaseUrl)
      .then(() => {
        logger.info('🟢 Database connected successfully');
        resolve('Database connected successfully');
      })
      .catch((error) => {
        logger.error('Unable to connect to the db: ' + error?.message);
        reject(error);
      });

    mongoose.connection.on('disconnected', () => {
      logger.info('🔴 Database disconnected');
    });

    process.on('SIGINT', async () => {
      await mongoose.connection.close();
      process.exit(0);
    });
  });
};
