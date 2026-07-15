import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..', 'miniprogram');
const limitBytes = 1.5 * 1024 * 1024;
const ignored = new Set(['node_modules', '.cache']);

async function directorySize(directory) {
  let total = 0;
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue;
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) total += await directorySize(absolute);
    else total += (await stat(absolute)).size;
  }
  return total;
}

const bytes = await directorySize(root);
const megabytes = bytes / 1024 / 1024;
console.log(`Mini program source package: ${megabytes.toFixed(2)} MB`);
if (bytes > limitBytes) {
  console.error(`Internal 1.50 MB budget exceeded by ${((bytes - limitBytes) / 1024).toFixed(1)} KB.`);
  process.exitCode = 1;
}
