import { readFile, writeFile } from 'node:fs/promises';

const [sha, date, repo] = process.argv.slice(2);
if (!/^[a-f0-9]{40}$/.test(sha) || !Number.isFinite(Date.parse(date)) || !/^[\w.-]+\/[\w.-]+$/.test(repo)) {
  throw Error('Invalid application revision');
}
const build = JSON.stringify({ sha, date: new Date(date).toISOString(), repo });
await writeFile('_site/version.json', build);
for (const file of ['index.html', 'app.js', 'sw.js']) {
  const path = `_site/${file}`;
  let text = await readFile(path, 'utf8');
  if (file === 'app.js') {
    const marker = "'__APP_BUILD__'";
    if (!text.includes(marker)) throw Error('Missing build marker');
    text = text.replace(marker, build);
  }
  // Version document resources and module imports, including the worker's imports.
  text = text.replace(/((?:src=|href=|from )['"](?:\.\/)?[\w-]+\.(?:js|css))(?=['"])/g, `$1?v=${sha}`);
  await writeFile(path, text);
}
