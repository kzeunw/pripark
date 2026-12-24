// `npm run check-sources`: fetch everything once, fresh, and list what is broken.
import { collect } from './collect.js';

const t0 = Date.now();
const { articles, signals, health } = await collect({});
const bad = health.filter((h) => !h.ok);
const quiet = health.filter((h) => h.ok && h.count === 0);
console.log(`${health.length} sources in ${((Date.now() - t0) / 1000).toFixed(1)}s: ${articles.length} articles, ${signals.length} signals`);
if (bad.length) console.log('\nFailing:\n' + bad.map((h) => `  ${h.name} [${h.id}]: ${h.error}`).join('\n'));
if (quiet.length) console.log('\nReachable but nothing recent:\n  ' + quiet.map((h) => h.name).join(', '));
