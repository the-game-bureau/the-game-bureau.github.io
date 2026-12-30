// Puts a ?v= stamp on every file the page loads, so phones never keep an old one. Run after any change: node parlay-cards/app/stamp.mjs
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const page = new URL('./index.html', import.meta.url), folder = new URL('../', import.meta.url);
const html = readFileSync(page, 'utf8').replace(/((?:href|src)="|":")(\.\/[\w./-]+\.(?:js|css))(?:\?v=\w+)?"/g, (_, a, path) => {
  return `${a}${path}?v=${createHash('sha256').update(readFileSync(new URL(path, folder))).digest('hex').slice(0, 8)}"`;
});
writeFileSync(page, html);
