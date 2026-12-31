import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { normalize, validate } from '../catalog.js';

const directory = new URL('../data/', import.meta.url);
const file = new URL('catalog.json', directory);
const tmp = new URL('catalog.json.tmp', directory);
async function get(path) {
  const response = await fetch(`https://ai.zhongygod.com${path}`, {
    credentials: 'omit',
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}
const [pricing, status] = await Promise.all([get('/api/pricing'), get('/api/status')]);
const fresh = normalize(pricing, status);
console.log(`${fresh.models.length} models, ${fresh.groups.length} groups`);
const checkedAt = new Date().toISOString();
let old;
try {
  old = validate(JSON.parse(await readFile(file, 'utf8')));
} catch (err) {
  if (err.code !== 'ENOENT') console.warn('Replacing invalid local catalog:', err.message);
}

function serialize(c) {
  // One model per line keeps price changes reviewable in the Git history.
  const rows = c.models.map((m) => `    ${JSON.stringify(m)}`).join(',\n');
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
if (process.env.GITHUB_ACTIONS === 'true') {
  await writeFile(new URL('checked.json', directory), JSON.stringify({ checkedAt }));
}
