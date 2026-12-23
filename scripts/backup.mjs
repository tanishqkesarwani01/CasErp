import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/cas_erp';
const BACKUPS_DIR = path.resolve(process.cwd(), process.env.BACKUPS_DIR || './backups');

function sha256(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

async function main() {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('MongoDB connection established without database handle');
  }

  const collections = await db.listCollections().toArray();
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFile = `cas-erp-backup-${timestamp}.json`;
  const backupPath = path.join(BACKUPS_DIR, backupFile);

  const dump = {
    meta: {
      createdAt: new Date().toISOString(),
      database: db.databaseName,
      mongodbUri: MONGODB_URI.replace(/\/\/([^:]+):([^@]+)@/, '//***:***@'),
    },
    collections: {},
  };

  const counts = {};
  for (const col of collections) {
    if (col.name.startsWith('system.')) continue;
    const docs = await db.collection(col.name).find({}).toArray();
    dump.collections[col.name] = docs;
    counts[col.name] = docs.length;
  }

  const json = JSON.stringify(dump, null, 2);
  fs.writeFileSync(backupPath, json, 'utf8');

  const checksum = sha256(json);
  const manifest = {
    backupFile,
    createdAt: dump.meta.createdAt,
    database: db.databaseName,
    sizeBytes: Buffer.byteLength(json, 'utf8'),
    sha256: checksum,
    collectionCounts: counts,
    totalDocuments: Object.values(counts).reduce((sum, n) => sum + Number(n), 0),
  };

  const manifestPath = path.join(BACKUPS_DIR, 'manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

  console.log(`[DR Backup] Saved ${backupPath}`);
  console.log(`[DR Backup] Total collections: ${Object.keys(counts).length}, documents: ${manifest.totalDocuments}`);
  console.log(`[DR Backup] SHA-256: ${checksum}`);

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('[DR Backup] Failed:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
