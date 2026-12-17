import mongoose from 'mongoose';

let mongoConnected = false;

export async function connectDatabase(mongoUri, demoModeEnv = 'auto') {
  if (demoModeEnv === 'force') {
    mongoConnected = false;
    return { connected: false, mode: 'demo', reason: 'DEMO_MODE=force configured' };
  }

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 2500,
      connectTimeoutMS: 2500,
    });
    mongoConnected = true;
    return { connected: true, mode: 'mongodb', reason: 'Connected to MongoDB' };
  } catch (err) {
    mongoConnected = false;
    return {
      connected: false,
      mode: 'demo',
      reason: `MongoDB unavailable (${err.message}); running in deterministic Demo Data Mode`,
    };
  }
}

export function isMongoConnected() {
  return mongoConnected && mongoose.connection.readyState === 1;
}
