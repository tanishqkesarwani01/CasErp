import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const BACKUPS_DIR = path.resolve(process.cwd(), process.env.BACKUPS_DIR || './backups');

function sha256(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

function main() {
  const manifestPath = path.join(BACKUPS_DIR, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    console.error(`[DR Verify] FAIL: Manifest not found at ${manifestPath}`);
    process.exit(1);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const backupPath = path.join(BACKUPS_DIR, manifest.backupFile);
  if (!fs.existsSync(backupPath)) {
    console.error(`[DR Verify] FAIL: Backup file missing at ${backupPath}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(backupPath, 'utf8');
  const actualSha = sha256(raw);
  if (actualSha !== manifest.sha256) {
    console.error(`[DR Verify] FAIL: SHA-256 mismatch.`);
    console.error(`  Expected: ${manifest.sha256}`);
    console.error(`  Actual:   ${actualSha}`);
    process.exit(1);
  }

  const parsed = JSON.parse(raw);
  const collectionNames = Object.keys(parsed.collections || {});
  const docTotal = collectionNames.reduce((sum, name) => {
    const arr = parsed.collections[name];
    return sum + (Array.isArray(arr) ? arr.length : 0);
  }, 0);

  if (docTotal !== manifest.totalDocuments) {
    console.error(
      `[DR Verify] FAIL: Document count mismatch (manifest=${manifest.totalDocuments}, actual=${docTotal})`
    );
    process.exit(1);
  }

  console.log(`[DR Verify] OK: ${manifest.backupFile}`);
  console.log(`[DR Verify] Collections: ${collectionNames.length}, Documents: ${docTotal}`);
  console.log(`[DR Verify] SHA-256 verified: ${actualSha}`);
}

main();
