import mongoose from 'mongoose';
import fs from 'node:fs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { env } from './env.js';

let memoryServer: MongoMemoryServer | null = null;
let activeMode: 'external' | 'embedded' = 'external';

export function getDatabaseMode(): 'external' | 'embedded' {
  return activeMode;
}

export async function connectDatabase(): Promise<void> {
  mongoose.set('strictQuery', true);
  fs.mkdirSync(env.uploadsDir, { recursive: true });

  // Attempt configured MongoDB URI first (short timeout so fallback feels instant)
  try {
    await mongoose.connect(env.mongodbUri, {
      serverSelectionTimeoutMS: 2500,
    });
    activeMode = 'external';
    console.log(`[DB] Connected to MongoDB at ${env.mongodbUri}`);
    return;
  } catch (err) {
    if (!env.mongodbFallbackEmbedded) {
      throw err;
    }
    console.warn(
      `[DB] No local MongoDB reachable at ${env.mongodbUri}. Starting persistent embedded MongoDB at ${env.embeddedDbPath}...`
    );
  }

  fs.mkdirSync(env.embeddedDbPath, { recursive: true });

  try {
    memoryServer = await MongoMemoryServer.create({
      instance: {
        dbName: 'cas_erp',
        dbPath: env.embeddedDbPath,
        storageEngine: 'wiredTiger',
      },
    });
  } catch {
    // Fallback if wiredTiger path lock or engine flag differs
    memoryServer = await MongoMemoryServer.create({
      instance: {
        dbName: 'cas_erp',
        dbPath: env.embeddedDbPath,
      },
    });
  }

  const uri = memoryServer.getUri('cas_erp');
  await mongoose.connect(uri);
  activeMode = 'embedded';
  console.log(`[DB] Embedded persistent MongoDB running at ${uri} (path: ${env.embeddedDbPath})`);
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
