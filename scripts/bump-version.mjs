// Sets the app version everywhere it is recorded.
// Usage: node scripts/bump-version.mjs 0.2.0
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) {
  console.error('usage: node scripts/bump-version.mjs <major.minor.patch>');
  process.exit(1);
}
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// Only the top-level "version" line changes, so the files keep their own formatting.
const editJson = (file) => {
  const path = join(root, file);
  const text = readFileSync(path, 'utf8');
  const updated = text.replace(/^(\s{2}"version":\s*)"[^"]*"/m, `$1"${version}"`);
  if (JSON.parse(updated).version !== version) throw new Error(`Could not set the version in ${file}`);
  writeFileSync(path, updated);
};
editJson('package.json');
editJson('src-tauri/tauri.conf.json');

const lockPath = join(root, 'package-lock.json');
const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
lock.version = version;
if (lock.packages?.['']) lock.packages[''].version = version;
writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');

const cargo = join(root, 'src-tauri', 'Cargo.toml');
writeFileSync(cargo, readFileSync(cargo, 'utf8').replace(/^version = ".*"$/m, `version = "${version}"`));

// Cargo.lock records the app's own version too; keep it in step so a release build doesn't change it.
const cargoLock = join(root, 'src-tauri', 'Cargo.lock');
const lockText = readFileSync(cargoLock, 'utf8');
const lockUpdated = lockText.replace(/(\[\[package\]\]\r?\nname = "worldtime"\r?\nversion = )"[^"]*"/, `$1"${version}"`);
if (!lockUpdated.includes(`name = "worldtime"\nversion = "${version}"`) && !lockUpdated.includes(`name = "worldtime"\r\nversion = "${version}"`)) {
  throw new Error('Could not set the version in src-tauri/Cargo.lock');
}
writeFileSync(cargoLock, lockUpdated);

console.log(`Version set to ${version}. Commit, then: git tag v${version} && git push origin main --tags`);
