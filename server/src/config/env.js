import dotenv from 'dotenv';

dotenv.config();

export const config = {
  port: Number(process.env.PORT) || 4000,
  mongoUri:
    process.env.MONGODB_URI ||
    'mongodb://localhost:27017/ipl_notify?replicaSet=rs0',
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  adminUsername: process.env.ADMIN_USERNAME || 'admin',
  adminPassword: process.env.ADMIN_PASSWORD || 'admin123',
  simIntervalMs: Number(process.env.SIM_INTERVAL_MS) || 2000,
};
