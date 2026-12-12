import dotenv from 'dotenv';

dotenv.config();

export const config = {
  port: Number(process.env.PORT) || 4000,
  mongoUri:
    process.env.MONGODB_URI ||
    'mongodb://localhost:27017/ipl_notify?replicaSet=rs0',
};
