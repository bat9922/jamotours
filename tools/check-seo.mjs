// Run with Node 22+ from any directory. No network or installed packages needed.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFileSync(join(root, path), 'utf8');
const origin = 'https://' + read('CNAME').trim();
const files = new Set(readdirSync(root, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => join(entry.parentPath, entry.name).slice(root.length).replaceAll('\\', '/')));
const live = new Map();
const canonical = new Set();
const errors = [];
const titles = new Set();
const descriptions = new Set();
let trips = 0;

// These static exports use quoted attributes. Ignore inline JS, CSS and comments
// when collecting links so that only ordinary HTML navigation counts.
function attr(tag, key) {
  return tag.match(new RegExp(`\\s${key}=(["'])(.*?)\\1`, 'is'))?.[2];
}

for (const path of files) {
  if (!path.endsWith('.html') || /^(?:\.|wp-|node_modules\/|google[\da-f]+\.html$)/.test(path)) continue;
  const url = new URL('/' + path.replace(/(^|\/)index\.html$/, '$1'), origin).href;
  const source = read(path);
  const html = source.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  const head = html.split(/<\/head>/i)[0];
  const tags = head.match(/<(?:meta|link)\b[^>]+>/gi) || [];
  const issue = message => errors.push(path + ' — ' + message);
  function field(key, attribute = 'content') {
    const matches = tags.filter(t => (attr(t, 'name') || attr(t, 'property') || attr(t, 'rel')) === key);
    if (matches.length > 1) issue('Duplicate ' + key);
    return matches.length ? attr(matches[0], attribute) : '';
  }
  if (/\bnoindex\b/i.test(field('robots'))) continue;
  const target = field('canonical', 'href');
  canonical.add(target);
  if (target !== url) {
    if (!target) issue('Missing canonical URL');
    continue;
  }
  const title = head.match(/<title>([^<]+)<\/title>/i)?.[1].trim();
  const description = field('description').trim();
  if (!title || titles.has(title) || head.match(/<title>/gi)?.length !== 1) issue('Missing or duplicate title');
  if (!description || descriptions.has(description)) issue('Missing or duplicate description');
  titles.add(title);
  descriptions.add(description);
  if (html.match(/<h1\b/gi)?.length !== 1) issue('Expected one H1');
  if (!field('viewport') || !field('og:title') || !field('og:description') || !field('og:image') ||
      field('og:url') !== url) issue('Check viewport and Open Graph metadata');

  const links = new Set();
  live.set(url, links);
  function checkLink(href, image = false) {
    if (!href) return;
    const link = new URL(href, url);
    if (link.origin !== origin) return;
    const file = decodeURIComponent(link.pathname.slice(1)) + (link.pathname.endsWith('/') ? 'index.html' : '');
    if (!files.has(file)) issue('Missing file for ' + href);
    if (!image && file.endsWith('.html')) links.add(origin + link.pathname);
  }
  checkLink(field('og:image'), true);
  for (const tag of html.match(/<a\b[^>]*>/gi) || []) checkLink(attr(tag, 'href'));
  for (const tag of html.match(/<img\b[^>]*>/gi) || []) checkLink(attr(tag, 'src'), true);

  const data = [];
  for (const [, raw] of source.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)) {
    try {
      const obj = JSON.parse(raw);
      data.push(...(obj['@graph'] || [obj]));
    } catch (error) { issue('Invalid JSON-LD ' + error.message); }
  }
  const type = name => data.filter(obj => obj['@type'] === name);
  if (!data.length) issue('Missing JSON-LD');
  if (url !== origin + '/' && type('BreadcrumbList').length !== 1) issue('Expected one breadcrumb trail');
  for (const trail of type('BreadcrumbList')) {
    const items = trail.itemListElement;
    if (items.at(-1)?.item !== url || items.some((x, i) => !x.name || x.position !== i + 1)) issue('Invalid breadcrumb trail');
    for (const item of items) canonical.add(item.item);
  }
  if (type('TouristTrip').length > 1) issue('Duplicate tour data');
  for (const trip of type('TouristTrip')) {
    trips++;
    if (trip.url !== url) issue('Tour URL differs from canonical URL');
    const price = trip.offers?.price;
    if (price && !html.split(/<body\b/i).at(-1).includes(Number(price).toLocaleString('en-US'))) {
      issue('Offer price absent from page text ' + price);
    }
  }
}

const sitemap = read('sitemap.xml');
const locations = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
const listed = new Set(locations);
if (!read('robots.txt').includes('Sitemap: ' + origin + '/sitemap.xml')) errors.push('Missing sitemap in robots.txt');
if (!listed.size || listed.size !== locations.length) errors.push('Empty sitemap or duplicate URLs');
for (const url of [...listed, ...canonical]) {
  if (!live.has(url)) errors.push('Non-indexable sitemap or canonical target ' + url);
}
const reached = new Set([origin + '/']);
for (const page of reached) {
  for (const link of live.get(page) || []) {
    if (!live.has(link)) errors.push(page + ' links to non-canonical page ' + link);
    reached.add(link);
  }
}
for (const url of live.keys()) {
  if (!listed.has(url)) errors.push('Missing from sitemap ' + url);
  if (!reached.has(url)) errors.push('Unreachable from homepage ' + url);
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`SEO checks passed for ${live.size} canonical pages, ${trips} tours and ${listed.size} sitemap URLs.`);
}
