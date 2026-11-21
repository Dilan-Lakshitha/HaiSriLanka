/**
 * Keep vercel.json redirects in sync with LEGACY_HTML.
 * Apex host rules map to clean www URLs (never preserve .html via /:path*).
 *
 *   node scripts/sync-vercel-redirects.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { LEGACY_HTML } from '../seo-indexability.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const VERCEL = path.join(ROOT, 'vercel.json');
const SITE = 'https://www.haisrilanka.com';

const CASING_EXTRAS = [
  ['/dayTours.html', '/en/day-tours'],
  ['/DayTours.html', '/en/day-tours'],
  ['/Destination.html', '/en/destinations'],
  ['/eightDaysTours.html', '/en/multi-day-tours'],
  ['/classicSrilanka.html', '/en/multi-day-tours'],
  ['/ClassicSrilanka.html', '/en/multi-day-tours'],
  ['/FifteenDaysTours.html', '/en/multi-day-tours'],
  ['/FiveTours.html', '/en/multi-day-tours'],
  ['/Yalpanam.html', '/en'],
  ['/multiDayTours.html', '/en/multi-day-tours'],
  ['/MultiDayTours.html', '/en/multi-day-tours'],
  ['/FiveDaysTours.html', '/en/multi-day-tours'],
];

function buildRedirects() {
  const pairs = new Map(Object.entries(LEGACY_HTML));
  for (const [src, dest] of CASING_EXTRAS) {
    if (!pairs.has(src)) pairs.set(src, dest);
  }

  const www = [];
  const apex = [];
  for (const [src, dest] of pairs) {
    const destination = `${SITE}${dest}`;
    www.push({ source: src, destination, permanent: true });
    apex.push({
      source: src,
      has: [{ type: 'host', value: 'haisrilanka.com' }],
      destination,
      permanent: true,
    });
  }

  const space = [
    {
      source: '/:lang/multi day tours',
      destination: `${SITE}/:lang/multi-day-tours`,
      permanent: true,
    },
    {
      source: '/:lang/multi%20day%20tours',
      destination: `${SITE}/:lang/multi-day-tours`,
      permanent: true,
    },
    {
      source: '/:lang/multi_day_tours',
      destination: `${SITE}/:lang/multi-day-tours`,
      permanent: true,
    },
    {
      source: '/:lang/day tours',
      destination: `${SITE}/:lang/day-tours`,
      permanent: true,
    },
    {
      source: '/:lang/things to do',
      destination: `${SITE}/:lang/things-to-do`,
      permanent: true,
    },
    {
      source: '/:lang/sri lanka tours',
      destination: `${SITE}/:lang/sri-lanka-tours`,
      permanent: true,
    },
  ];

  return [
    // Apex legacy first — must beat /:path* catch-all that would keep .html
    ...apex,
    ...www,
    { source: '/', destination: `${SITE}/en`, permanent: true },
    ...space,
    {
      source: '/:path*',
      has: [{ type: 'host', value: 'haisrilanka.com' }],
      destination: `${SITE}/:path*`,
      permanent: true,
    },
  ];
}

const vercel = JSON.parse(fs.readFileSync(VERCEL, 'utf8'));
vercel.redirects = buildRedirects();
fs.writeFileSync(VERCEL, `${JSON.stringify(vercel, null, 2)}\n`);
console.log(`Updated vercel.json redirects (${vercel.redirects.length} rules)`);
