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
  const argFile = process.argv[2];
  const manifestPath = path.join(BACKUPS_DIR, 'manifest.json');

  let backupPath;
  let expectedSha = null;

  if (argFile) {
    backupPath = path.isAbsolute(argFile) ? argFile : path.resolve(process.cwd(), argFile);
  } else {
    if (!fs.existsSync(manifestPath)) {
      throw new Error(`No manifest found at ${manifestPath}. Provide a backup file path.`);
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    backupPath = path.join(BACKUPS_DIR, manifest.backupFile);
    expectedSha = manifest.sha256;
  }

  if (!fs.existsSync(backupPath)) {
    throw new Error(`Backup file not found: ${backupPath}`);
  }

  const raw = fs.readFileSync(backupPath, 'utf8');
  if (expectedSha) {
    const actualSha = sha256(raw);
    if (actualSha !== expectedSha) {
      throw new Error(`Checksum mismatch! Expected ${expectedSha}, got ${actualSha}`);
    }
  }

  const dump = JSON.parse(raw);
  if (!dump || typeof dump.collections !== 'object') {
    throw new Error('Invalid backup format: missing collections object');
  }

  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('MongoDB connection established without database handle');
  }

  let restoredTotal = 0;
  for (const [colName, docs] of Object.entries(dump.collections)) {
    if (!Array.isArray(docs)) continue;
    const collection = db.collection(colName);
    await collection.deleteMany({});
    if (docs.length > 0) {
      const normalized = docs.map((doc) => {
        if (doc && typeof doc._id === 'string' && /^[0-9a-fA-F]{24}$/.test(doc._id)) {
          return { ...doc, _id: new mongoose.Types.ObjectId(doc._id) };
        }
        return doc;
      });
      await collection.insertMany(normalized, { ordered: false });
      restoredTotal += normalized.length;
    }
    console.log(`[DR Restore] ${colName}: restored ${docs.length} documents`);
  }

  console.log(`[DR Restore] Completed. Total documents restored: ${restoredTotal}`);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('[DR Restore] Failed:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
