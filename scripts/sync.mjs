import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { fetchCatalog, validate } from '../catalog.js';

const directory = new URL('../data/', import.meta.url);
const file = new URL('catalog.json', directory);
const tmp = new URL('catalog.json.tmp', directory);
const fresh = await fetchCatalog('https://ai.zhongygod.com');
console.log(`${fresh.models.length} models, ${fresh.groups.length} groups`);
let old;
try {
  old = validate(JSON.parse(await readFile(file, 'utf8')));
} catch (err) {
  if (err.code !== 'ENOENT') console.warn('Replacing invalid local catalog:', err.message);
}

function serialize(c) {
  // One model per line keeps price changes reviewable in the Git history.
  const rows = c.models.map(m => `    ${JSON.stringify(m)}`).join(',\n');
  return `{
  "updatedAt": ${JSON.stringify(c.updatedAt)},
  "groups": ${JSON.stringify(c.groups)},
  "models": [
${rows}
  ]
}\n`;
}

if (old && serialize(old) === serialize({ ...fresh, updatedAt: old.updatedAt })) {
  console.log('No catalog changes.');
} else {
  await mkdir(directory, { recursive: true });
  await writeFile(tmp, serialize(fresh));
  await rename(tmp, file);
  console.log('Updated catalog.');
}
