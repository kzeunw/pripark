// `npm run build`: refresh the news, then write the complete static site to _site/.
// This is what GitHub Actions runs. Add `-- --offline` to rebuild without fetching.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { refresh } from './pipeline.js';
import { applyEdits } from './desk.js';
import { DATA, ROOT, readJson, readJsonStrict } from './store.js';

if (!process.argv.includes('--offline')) await refresh({ log: console.log });

const site = path.join(ROOT, '_site');
rmSync(site, { recursive: true, force: true });
mkdirSync(site, { recursive: true });
cpSync(path.join(ROOT, 'public'), site, { recursive: true });
writeFileSync(path.join(site, 'feed.json'), JSON.stringify(applyEdits(readJsonStrict('feed.json'), readJson('edits.json', {}))));
if (existsSync(path.join(DATA, 'archive'))) cpSync(path.join(DATA, 'archive'), path.join(site, 'archive'), { recursive: true });
console.log(`Site written to ${site} (${readJsonStrict('archive/index.json').total} archived entries)`);
