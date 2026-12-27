#!/usr/bin/env node
/**
 * Draw the Moodbots Open Graph / X social card (apps/site/public/og.png):
 * warm editorial studio paper paired with a 2x3 bento showcase of real Moodbots
 * across 6 distinct finishes (Pixel, Clay, Chrome, Holo, Fluffy, Glass).
 * 1200x630 rendered at 2x (2400x1260).
 *
 *   node apps/site/scripts/og.ts
 */
import { writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { BOLD, REGULAR, avatarStills, textPath, type Placed } from './artwork.ts';

const W = 1200;
const H = 630;
const SCALE = 2;

interface Card {
  x: number;
  y: number;
  w: number;
  h: number;
  bg: string;
  stroke: string;
  badgeBg: string;
  badgeText: string;
  label: string;
  avatar: Omit<Placed, 'cx' | 'cy'>;
}

const CARD_W = 242;
const CARD_H = 180;
const GAP = 16;
const GX = 656;
const GY = 29;

const CARDS: Card[] = [
  {
    x: GX,
    y: GY,
    w: CARD_W,
    h: CARD_H,
    bg: '#E6F9EE',
    stroke: '#BBEAD0',
    badgeBg: '#111815',
    badgeText: '#7CF0B0',
    label: 'PIXEL',
    avatar: { id: 'cat', material: 'pixel', mood: 'happy', size: 118, gaze: { x: -0.25, y: 0.05 }, time: 0.2 },
  },
  {
    x: GX + CARD_W + GAP,
    y: GY,
    w: CARD_W,
    h: CARD_H,
    bg: '#FFF0E4',
    stroke: '#FCD5B5',
    badgeBg: '#2A140A',
    badgeText: '#FFB085',
    label: 'CLAY',
    avatar: { id: 'crab', material: 'clay', state: 'furious', size: 120, gaze: { x: -0.1, y: 0.05 }, time: 0.4 },
  },
  {
    x: GX,
    y: GY + CARD_H + GAP,
    w: CARD_W,
    h: CARD_H,
    bg: '#13151C',
    stroke: '#272B38',
    badgeBg: '#232734',
    badgeText: '#E2E7F0',
    label: 'CHROME',
    avatar: { id: 'ghost', material: 'chrome', state: 'detective', size: 118, gaze: { x: -0.3, y: 0.0 }, time: 0.35 },
  },
  {
    x: GX + CARD_W + GAP,
    y: GY + CARD_H + GAP,
    w: CARD_W,
    h: CARD_H,
    bg: '#0E1226',
    stroke: '#212B54',
    badgeBg: '#192247',
    badgeText: '#56F0FF',
    label: 'HOLO',
    avatar: { id: 'dragon', material: 'hologram', state: 'cool', size: 120, gaze: { x: 0.2, y: -0.05 }, time: 0.4 },
  },
  {
    x: GX,
    y: GY + (CARD_H + GAP) * 2,
    w: CARD_W,
    h: CARD_H,
    bg: '#F3ECFF',
    stroke: '#DECFFE',
    badgeBg: '#231340',
    badgeText: '#D6B8FF',
    label: 'FLUFFY',
    avatar: { id: 'taco', material: 'fluffy', state: 'love', size: 120, gaze: { x: 0.0, y: 0.0 }, time: 0.35 },
  },
  {
    x: GX + CARD_W + GAP,
    y: GY + (CARD_H + GAP) * 2,
    w: CARD_W,
    h: CARD_H,
    bg: '#181A22',
    stroke: '#2C3040',
    badgeBg: '#262A38',
    badgeText: '#FDBA74',
    label: 'GLASS',
    avatar: { id: 'unicorn', material: 'glass', mood: 'happy', size: 118, gaze: { x: -0.35, y: -0.05 }, time: 0.2 },
  },
];

const placed: Placed[] = CARDS.map((card) => ({
  ...card.avatar,
  cx: card.x + card.w / 2,
  cy: card.y + card.h / 2 + 12,
}));

const stillsMarkup = await avatarStills(placed);

const dots: string[] = [];
for (let x = 28; x < 640; x += 26) {
  for (let y = 28; y < H; y += 26) {
    dots.push(`<circle cx="${x}" cy="${y}" r="1.25" fill="#CFC7B9" opacity="0.55"/>`);
  }
}

const TX = 60;
const measure = (text: string, size: number, letterSpacing = 0) => BOLD.getAdvanceWidth(text, size, { letterSpacing });
const cardsSvg = CARDS.map((c) => {
  const tw = measure(c.label, 11, 0.08);
  const bw = Math.round(tw + 20);
  return (
    `<rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="24" fill="${c.bg}" stroke="${c.stroke}" stroke-width="1.5"/>` +
    `<rect x="${c.x + 14}" y="${c.y + 14}" width="${bw}" height="24" rx="12" fill="${c.badgeBg}"/>` +
    textPath(BOLD, c.label, c.x + 14 + (bw - tw) / 2, c.y + 30.5, 11, c.badgeText, 0.08)
  );
}).join('');

const eyebrowText = 'OPEN SOURCE · MIT · BY KITZE';
const eyebrowW = Math.round(measure(eyebrowText, 12.5, 0.07) + 48);
const titleW = measure('Moodbots', 104, -0.04);
const urlText = 'kitze.io/p/moodbots';
const urlTW = measure(urlText, 19, -0.01);
const urlW = Math.round(urlTW + 48);

const words = [
  `<rect x="${TX}" y="82" width="${eyebrowW}" height="32" rx="16" fill="#16161B"/>`,
  `<circle cx="${TX + 17}" cy="98" r="5" fill="#FF5A2C"/>`,
  textPath(BOLD, eyebrowText, TX + 31, 103, 12.5, '#FAF6EF', 0.07),

  textPath(BOLD, 'Moodbots', TX - 4, 244, 104, '#131317', -0.04),
  `<circle cx="${Math.round(TX - 4 + titleW + 17)}" cy="234" r="10.5" fill="#FF5A2C"/>`,

  textPath(BOLD, '123 shapes · 64 states · 7 finishes', TX + 2, 314, 26, '#262420', -0.01),
  textPath(REGULAR, 'Living avatars that shape-shift smoothly', TX + 2, 362, 23, '#6B655C'),
  textPath(REGULAR, 'for Web, React Native, and Swift.', TX + 2, 396, 23, '#6B655C'),

  `<rect x="${TX}" y="476" width="${urlW}" height="44" rx="22" fill="#FFFFFF" stroke="#DCD3C4" stroke-width="1.5"/>`,
  textPath(BOLD, urlText, TX + (urlW - urlTW) / 2, 504.5, 19, '#16161B', -0.01),
];

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
  <linearGradient id="paper" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#FCF9F3"/>
    <stop offset="100%" stop-color="#F4EDE1"/>
  </linearGradient>
</defs>
<rect width="${W}" height="${H}" fill="url(#paper)"/>
${dots.join('')}
${cardsSvg}
${stillsMarkup}
${words.join('')}
</svg>
`;

const png = new Resvg(svg, { fitTo: { mode: 'width', value: W * SCALE } }).render().asPng();
writeFileSync(new URL('../public/og.png', import.meta.url), png);
console.log(`wrote apps/site/public/og.png (${W * SCALE}x${H * SCALE}, ${png.length} bytes)`);
