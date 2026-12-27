#!/usr/bin/env node
/**
 * Draw the Moodbots GitHub README header banner (assets/banner.png):
 * warm editorial studio paper on the left with bold Moodbots typography and finish pills,
 * paired with a 3x2 colorful bento stage on the right showcasing real rendered Moodbots
 * across 6 distinct finishes (Pixel, Clay, Chrome, Holo, Fluffy, Glass) and expressions.
 * 1280x420 rendered at 2x (2560x840).
 *
 *   node apps/site/scripts/banner.ts
 */
import { writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { BOLD, REGULAR, avatarStills, textPath, type Placed } from './artwork.ts';

const W = 1280;
const H = 420;
const SCALE = 2;
const RADIUS = 28;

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

const CARD_W = 204;
const CARD_H = 176;
const GAP = 14;
const GX = 594;
const GY = 27;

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
    avatar: { id: 'cat', material: 'pixel', mood: 'happy', size: 112, gaze: { x: -0.25, y: 0.05 }, time: 0.2 },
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
    avatar: { id: 'crab', material: 'clay', state: 'furious', size: 114, gaze: { x: -0.1, y: 0.05 }, time: 0.4 },
  },
  {
    x: GX + (CARD_W + GAP) * 2,
    y: GY,
    w: CARD_W,
    h: CARD_H,
    bg: '#13151C',
    stroke: '#272B38',
    badgeBg: '#232734',
    badgeText: '#E2E7F0',
    label: 'CHROME',
    avatar: { id: 'ghost', material: 'chrome', state: 'detective', size: 112, gaze: { x: -0.3, y: 0.0 }, time: 0.35 },
  },
  {
    x: GX,
    y: GY + CARD_H + GAP,
    w: CARD_W,
    h: CARD_H,
    bg: '#0E1226',
    stroke: '#212B54',
    badgeBg: '#192247',
    badgeText: '#56F0FF',
    label: 'HOLO',
    avatar: { id: 'dragon', material: 'hologram', state: 'cool', size: 114, gaze: { x: 0.2, y: -0.05 }, time: 0.4 },
  },
  {
    x: GX + CARD_W + GAP,
    y: GY + CARD_H + GAP,
    w: CARD_W,
    h: CARD_H,
    bg: '#F3ECFF',
    stroke: '#DECFFE',
    badgeBg: '#231340',
    badgeText: '#D6B8FF',
    label: 'FLUFFY',
    avatar: { id: 'taco', material: 'fluffy', state: 'love', size: 114, gaze: { x: 0.0, y: 0.0 }, time: 0.35 },
  },
  {
    x: GX + (CARD_W + GAP) * 2,
    y: GY + CARD_H + GAP,
    w: CARD_W,
    h: CARD_H,
    bg: '#181A22',
    stroke: '#2C3040',
    badgeBg: '#262A38',
    badgeText: '#FDBA74',
    label: 'GLASS',
    avatar: { id: 'unicorn', material: 'glass', mood: 'happy', size: 112, gaze: { x: -0.35, y: -0.05 }, time: 0.2 },
  },
];

const placed: Placed[] = CARDS.map((card) => ({
  ...card.avatar,
  cx: card.x + card.w / 2,
  cy: card.y + card.h / 2 + 12,
}));

const stillsMarkup = await avatarStills(placed);

// Subtle warm architectural dot pattern on the left studio paper
const dots: string[] = [];
for (let x = 24; x < 580; x += 24) {
  for (let y = 24; y < H; y += 24) {
    dots.push(`<circle cx="${x}" cy="${y}" r="1.15" fill="#CFC7B9" opacity="0.55"/>`);
  }
}

const TX = 52;
const measure = (text: string, size: number, letterSpacing = 0) => BOLD.getAdvanceWidth(text, size, { letterSpacing });
const finishes = ['Flat', 'Fluffy', 'Glass', 'Pixel', 'Clay', 'Chrome', 'Holo'];
let pillX = TX;
const finishPills = finishes.map((name) => {
  const tw = measure(name, 12.5, 0.01);
  const pw = Math.round(tw + 24);
  const markup =
    `<rect x="${pillX}" y="334" width="${pw}" height="28" rx="14" fill="#FFFFFF" stroke="#DFD7CA" stroke-width="1.2"/>` +
    textPath(BOLD, name, pillX + (pw - tw) / 2, 352.5, 12.5, '#2C2925', 0.01);
  pillX += pw + 8;
  return markup;
});

const cardsSvg = CARDS.map((c) => {
  const tw = measure(c.label, 10.5, 0.08);
  const bw = Math.round(tw + 18);
  return (
    `<rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="22" fill="${c.bg}" stroke="${c.stroke}" stroke-width="1.5"/>` +
    `<rect x="${c.x + 12}" y="${c.y + 12}" width="${bw}" height="22" rx="11" fill="${c.badgeBg}"/>` +
    textPath(BOLD, c.label, c.x + 12 + (bw - tw) / 2, c.y + 27, 10.5, c.badgeText, 0.08)
  );
}).join('');

const eyebrowText = 'OPEN SOURCE · WEB / RN / SWIFT';
const eyebrowW = Math.round(measure(eyebrowText, 11.5, 0.06) + 42);
const titleW = measure('Moodbots', 84, -0.04);

const words = [
  // Top category pill
  `<rect x="${TX}" y="52" width="${eyebrowW}" height="28" rx="14" fill="#16161B"/>`,
  `<circle cx="${TX + 15}" cy="66" r="4.5" fill="#FF5A2C"/>`,
  textPath(BOLD, eyebrowText, TX + 27, 70.5, 11.5, '#FAF6EF', 0.06),

  // Display title
  textPath(BOLD, 'Moodbots', TX - 3, 174, 84, '#131317', -0.04),
  `<circle cx="${Math.round(TX - 3 + titleW + 14)}" cy="166" r="8.5" fill="#FF5A2C"/>`,

  // Crisp value prop
  textPath(BOLD, '123 shapes · 64 states · 7 finishes', TX + 2, 224, 21, '#262420', -0.01),
  textPath(REGULAR, 'Living avatars that shape-shift smoothly', TX + 2, 260, 18.5, '#6B655C'),
  textPath(REGULAR, 'across web, React Native, and Swift.', TX + 2, 286, 18.5, '#6B655C'),

  // Finish pills
  ...finishPills,
];

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
  <clipPath id="card"><rect width="${W}" height="${H}" rx="${RADIUS}"/></clipPath>
  <linearGradient id="paper" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#FCF9F3"/>
    <stop offset="100%" stop-color="#F4EDE1"/>
  </linearGradient>
</defs>
<g clip-path="url(#card)">
  <rect width="${W}" height="${H}" fill="url(#paper)"/>
  ${dots.join('')}
  ${cardsSvg}
  ${stillsMarkup}
  ${words.join('')}
</g>
<rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="${RADIUS - 0.75}" fill="none" stroke="#181613" stroke-opacity="0.10" stroke-width="1.5"/>
</svg>
`;

const png = new Resvg(svg, { fitTo: { mode: 'width', value: W * SCALE } }).render().asPng();
writeFileSync(new URL('../../../assets/banner.png', import.meta.url), png);
console.log(`wrote assets/banner.png (${W * SCALE}x${H * SCALE}, ${png.length} bytes)`);
