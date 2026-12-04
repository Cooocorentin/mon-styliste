// Collecte quotidienne d'actualités mode homme depuis des flux RSS publics.
// - Une seule requête par flux et par jour (tâche planifiée GitHub Actions, gratuite).
// - On ne conserve que titre, lien, date, source et un court extrait : le lecteur est renvoyé vers l'article original.
// - Un flux indisponible est simplement ignoré.
import { XMLParser } from 'fast-xml-parser';
import { readFile, writeFile } from 'node:fs/promises';

const FEEDS = [
  { source: 'GQ', url: 'https://www.gq.com/feed/style/rss' },
  { source: 'Esquire', url: 'https://www.esquire.com/rss/style.xml' },
  { source: 'Permanent Style', url: 'https://www.permanentstyle.com/feed' },
  { source: 'Put This On', url: 'https://putthison.com/feed/' },
  { source: 'Highsnobiety', url: 'https://www.highsnobiety.com/feed/' },
  { source: 'Fashionista', url: 'https://fashionista.com/.rss/full/' },
];

const MENSWEAR = /\b(men|men's|menswear|homme|masculin|tailoring|suit|blazer|jacket|coat|sweater|knit|shirt|denim|jeans|trousers|chinos|sneakers|loafers|boots|derby|style|trend|fall|winter|spring|summer|runway|collection|wardrobe|outfit|look)\b/i;
const EXCLUDE = /\b(deal|sale|discount|coupon|promo|% off|best .* to buy|horoscope)\b/i;
const TAGS = {
  couleur: /\b(colou?rs?|brown|navy|burgundy|olive|grey|gray|black|cream|beige|camel)\b/i,
  tailoring: /\b(tailor|suit|blazer|trousers)\b/i,
  maille: /\b(knit|sweater|cardigan|turtleneck|polo)\b/i,
  denim: /\b(denim|jeans)\b/i,
  chaussures: /\b(shoes?|sneakers?|loafers?|boots?|derby|derbies)\b/i,
  manteau: /\b(coat|overcoat|jacket|parka)\b/i,
  défilés: /\b(runway|fashion week|collection|show)\b/i,
};

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@' });
const strip = (s = '') => String(s).replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const text = (v) => (typeof v === 'object' && v !== null ? v['#text'] ?? '' : v ?? '');

async function fetchFeed({ source, url }) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'MonStylisteBot/1.0 (lecteur RSS personnel, 1 requête/jour)', Accept: 'application/rss+xml, application/atom+xml, application/xml' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return parseFeed(await res.text(), source);
  } catch (e) {
    console.warn(`· ${source} ignoré (${e.message})`);
    return [];
  } finally { clearTimeout(t); }
}

export function parseFeed(xml, source) {
  const doc = parser.parse(xml);
  const rssItems = doc?.rss?.channel?.item ?? [];
  const atomItems = doc?.feed?.entry ?? [];
  const items = [...(Array.isArray(rssItems) ? rssItems : [rssItems]), ...(Array.isArray(atomItems) ? atomItems : [atomItems])];
  return items.filter(Boolean).map((it) => {
    const link = typeof it.link === 'string' ? it.link : it.link?.['@href'] ?? (Array.isArray(it.link) ? it.link[0]?.['@href'] : '');
    const title = strip(text(it.title));
    const excerpt = strip(text(it.description ?? it.summary ?? '')).slice(0, 260);
    const date = new Date(it.pubDate ?? it.published ?? it.updated ?? Date.now());
    const blob = `${title} ${excerpt}`;
    const tags = Object.entries(TAGS).filter(([, re]) => re.test(blob)).map(([k]) => k);
    return { title, link: String(link).trim(), source, date: isNaN(date) ? new Date().toISOString() : date.toISOString(), excerpt: excerpt ? excerpt + (excerpt.length >= 260 ? '…' : '') : undefined, tags };
  }).filter((i) => i.title && /^https:\/\//.test(i.link) && MENSWEAR.test(`${i.title} ${i.excerpt ?? ''}`) && !EXCLUDE.test(i.title));
}

async function main() {
  const out = process.argv[2] ?? 'public/trends.json';
  const all = (await Promise.all(FEEDS.map(fetchFeed))).flat();
  const seen = new Set();
  const items = all
    .filter((i) => (seen.has(i.link) ? false : seen.add(i.link)))
    .filter((i) => Date.now() - new Date(i.date).getTime() < 60 * 864e5)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 40);
  if (!items.length) {
    // On conserve la version précédente plutôt que d'écrire un fichier vide
    try { await readFile(out); console.log('Aucun article récupéré : fichier précédent conservé.'); return; } catch { /* premier lancement */ }
  }
  await writeFile(out, JSON.stringify({ updatedAt: new Date().toISOString(), items }, null, 1));
  console.log(`${items.length} articles écrits dans ${out}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
