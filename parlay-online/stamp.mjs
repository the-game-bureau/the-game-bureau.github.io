// Puts a ?v= stamp on every file the page loads, so phones never keep an old one. Run after any change: node parlay-online/stamp.mjs
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const page = new URL('./index.html', import.meta.url), root = new URL('../', import.meta.url);
const html = readFileSync(page, 'utf8').replace(/((?:href|src)=")((?:\.\/|\/)[\w./-]+\.(?:js|css))(?:\?v=\w+)?"/g, (_, a, path) => {
  const file = path.startsWith('./') ? new URL('parlay-cards/' + path.slice(2), root) : new URL(path.slice(1), root);
  return `${a}${path}?v=${createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 8)}"`;
});
writeFileSync(page, html);
