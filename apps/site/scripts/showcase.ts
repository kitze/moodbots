#!/usr/bin/env node
/**
 * Generate the four GitHub README showcase graphics in assets/:
 *   - assets/finishes.png     (7 finishes: Flat, Fluffy, Glass, Pixel, Clay, Chrome, Holo)
 *   - assets/shapes.png       (all 123 built-in shapes)
 *   - assets/expressions.png  (all 64 states & expressions with labels)
 *   - assets/morphing.png     (real frame-by-frame gooey shape-shifting strips)
 *
 *   node apps/site/scripts/showcase.ts
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import {
  EXPRESSION_GROUPS,
  examples,
  renderAvatarSvg,
  type AvatarDefinition,
  type AvatarState,
  type RenderOptions,
} from '../../../packages/core/src/index.ts';
import { BOLD, COLORS, REGULAR, avatarStills, num, textPath, type Placed } from './artwork.ts';

const root = fileURLToPath(new URL('../../..', import.meta.url));
const galleryDir = join(root, 'gallery');

const galleryAvatars: AvatarDefinition[] = readdirSync(galleryDir)
  .filter((f) => f.endsWith('.json') && f !== 'colors.json')
  .sort()
  .map((f) => JSON.parse(readFileSync(join(galleryDir, f), 'utf8')) as AvatarDefinition);

const allAvatars: AvatarDefinition[] = [...examples, ...galleryAvatars];
const byId = new Map<string, AvatarDefinition>(allAvatars.map((a) => [a.id, a]));
const getAvatar = (id: string): AvatarDefinition => {
  const found = byId.get(id);
  if (!found) throw new Error(`Unknown avatar id: ${id}`);
  return found;
};

const measure = (font: typeof BOLD, text: string, size: number, letterSpacing = 0) =>
  font.getAdvanceWidth(text, size, { letterSpacing });

function dotPattern(w: number, h: number, step = 24): string {
  const out: string[] = [];
  for (let x = step; x < w; x += step) {
    for (let y = step; y < h; y += step) {
      out.push(`<circle cx="${x}" cy="${y}" r="1.1" fill="#CFC7B9" opacity="0.45"/>`);
    }
  }
  return out.join('');
}

function cardShell(w: number, h: number, radius: number, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs>
  <clipPath id="card"><rect width="${w}" height="${h}" rx="${radius}"/></clipPath>
  <linearGradient id="paper" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#FCF9F3"/>
    <stop offset="100%" stop-color="#F4EDE1"/>
  </linearGradient>
</defs>
<g clip-path="url(#card)">
  <rect width="${w}" height="${h}" fill="url(#paper)"/>
  ${dotPattern(w, h, 26)}
  ${body}
</g>
<rect x="0.75" y="0.75" width="${w - 1.5}" height="${h - 1.5}" rx="${radius - 0.75}" fill="none" stroke="#181613" stroke-opacity="0.10" stroke-width="1.5"/>
</svg>`;
}

function headerBar(eyebrow: string, title: string, subtitle: string, w: number): string {
  const ew = Math.round(measure(BOLD, eyebrow, 11, 0.07) + 38);
  const subW = measure(REGULAR, subtitle, 15);
  return [
    `<rect x="36" y="28" width="${ew}" height="26" rx="13" fill="#16161B"/>`,
    `<circle cx="50" cy="41" r="4" fill="#FF5A2C"/>`,
    textPath(BOLD, eyebrow, 61, 45, 11, '#FAF6EF', 0.07),
    textPath(BOLD, title, 36 + ew + 16, 48, 24, '#131317', -0.025),
    textPath(REGULAR, subtitle, w - 36 - subW, 46, 15, '#6B655C'),
  ].join('');
}

function inlineAvatar(def: AvatarDefinition, cx: number, cy: number, size: number, opts: RenderOptions): string {
  const raw = renderAvatarSvg(def, {
    color: COLORS[def.id] ?? '#ff6a1a',
    size,
    ...opts,
  }).replace(/<title>.*?<\/title>/, '');
  // Preserve nested svg with exact x/y positioning
  return raw.replace('<svg ', `<svg x="${num(cx - size / 2)}" y="${num(cy - size / 2)}" `);
}

function writePng(name: string, svg: string, widthPx: number) {
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: widthPx } }).render().asPng();
  const out = join(root, 'assets', name);
  writeFileSync(out, png);
  console.log(`wrote assets/${name} (${widthPx}px wide, ${png.length} bytes)`);
}

// ============================================================================
// 1. assets/finishes.png — All 7 Finishes (WebGL2 rendered in Chromium)
// ============================================================================
async function buildFinishes() {
  const W = 1280;
  const H = 480;
  const COLS = 7;
  const PAD_X = 36;
  const GAP = 12;
  const CARD_W = (W - PAD_X * 2 - GAP * (COLS - 1)) / COLS;
  const CARD_H = 172;
  const Y1 = 80;
  const Y2 = Y1 + CARD_H + 14;

  const cols = [
    { id: 'flat', label: 'FLAT', bg: '#FFFFFF', stroke: '#E2DACD', badgeBg: '#16161B', badgeText: '#FAF6EF', bot2: { id: 'taco', state: 'love' as AvatarState } },
    { id: 'fluffy', label: 'FLUFFY', bg: '#F3ECFF', stroke: '#DECFFE', badgeBg: '#231340', badgeText: '#D6B8FF', bot2: { id: 'duck', mood: 'happy' as const } },
    { id: 'glass', label: 'GLASS', bg: '#181A22', stroke: '#2C3040', badgeBg: '#262A38', badgeText: '#FDBA74', bot2: { id: 'unicorn', state: 'sparkle' as AvatarState } },
    { id: 'pixel', label: 'PIXEL', bg: '#E6F9EE', stroke: '#BBEAD0', badgeBg: '#111815', badgeText: '#7CF0B0', bot2: { id: 'crab', state: 'furious' as AvatarState } },
    { id: 'clay', label: 'CLAY', bg: '#FFF0E4', stroke: '#FCD5B5', badgeBg: '#2A140A', badgeText: '#FFB085', bot2: { id: 'frog', state: 'vibing' as AvatarState } },
    { id: 'chrome', label: 'CHROME', bg: '#13151C', stroke: '#272B38', badgeBg: '#232734', badgeText: '#E2E7F0', bot2: { id: 'ghost', state: 'detective' as AvatarState } },
    { id: 'hologram', label: 'HOLO', bg: '#0E1226', stroke: '#212B54', badgeBg: '#192247', badgeText: '#56F0FF', bot2: { id: 'dragon', state: 'cool' as AvatarState } },
  ] as const;

  const cards: string[] = [];
  const placed: Placed[] = [];

  cols.forEach((col, i) => {
    const x = PAD_X + i * (CARD_W + GAP);
    const tw = measure(BOLD, col.label, 10.5, 0.08);
    const bw = Math.round(tw + 18);

    // Row 1: Same Cat across all 7 finishes
    cards.push(
      `<rect x="${num(x)}" y="${Y1}" width="${num(CARD_W)}" height="${CARD_H}" rx="20" fill="${col.bg}" stroke="${col.stroke}" stroke-width="1.5"/>` +
      `<rect x="${num(x + 10)}" y="${Y1 + 10}" width="${bw}" height="21" rx="10.5" fill="${col.badgeBg}"/>` +
      textPath(BOLD, col.label, x + 10 + (bw - tw) / 2, Y1 + 24.5, 10.5, col.badgeText, 0.08)
    );
    placed.push({
      id: 'cat',
      material: col.id,
      size: 106,
      cx: x + CARD_W / 2,
      cy: Y1 + CARD_H / 2 + 12,
      gaze: { x: 0.25, y: -0.05 },
      time: 0.2,
    });

    // Row 2: Distinct bot + expression in each finish
    const b2 = col.bot2;
    const tag = 'state' in b2 ? `${b2.id} · ${b2.state}` : `${b2.id} · happy`;
    const tagW = measure(REGULAR, tag, 11.5);
    const isDark = col.bg.startsWith('#0') || col.bg.startsWith('#1');
    cards.push(
      `<rect x="${num(x)}" y="${Y2}" width="${num(CARD_W)}" height="${CARD_H}" rx="20" fill="${col.bg}" stroke="${col.stroke}" stroke-width="1.5"/>` +
      textPath(REGULAR, tag, x + (CARD_W - tagW) / 2, Y2 + CARD_H - 13, 11.5, isDark ? '#9DA4B8' : '#6B655C')
    );
    placed.push({
      id: b2.id,
      material: col.id,
      ...('state' in b2 ? { state: b2.state } : { mood: b2.mood }),
      size: 98,
      cx: x + CARD_W / 2,
      cy: Y2 + CARD_H / 2 - 8,
      gaze: { x: -0.15, y: 0.0 },
      time: 0.35,
    });
  });

  const stills = await avatarStills(placed);
  const body =
    headerBar('7 FINISHES', 'One avatar, seven materials', 'Tree-shakeable WebGL2 shaders · instant switching', W) +
    cards.join('') +
    stills;

  writePng('finishes.png', cardShell(W, H, 26, body), W * 2);
}

// ============================================================================
// 2. assets/shapes.png — All 123 Built-in Shapes
// ============================================================================
function buildShapes() {
  const W = 1280;
  const COLS = 14;
  const ROWS = Math.ceil(allAvatars.length / COLS);
  const PAD_X = 36;
  const TOP = 82;
  const CELL_W = (W - PAD_X * 2) / COLS;
  const CELL_H = 84;
  const H = TOP + ROWS * CELL_H + 34;

  const cells: string[] = [];
  const avatarsMarkup: string[] = [];

  allAvatars.forEach((def, i) => {
    const r = Math.floor(i / COLS);
    const c = i % COLS;
    const cx = PAD_X + c * CELL_W + CELL_W / 2;
    const cy = TOP + r * CELL_H + 34;

    // Subtle tile container so even light shapes pop cleanly
    cells.push(
      `<rect x="${num(PAD_X + c * CELL_W + 4)}" y="${num(TOP + r * CELL_H + 4)}" width="${num(CELL_W - 8)}" height="${CELL_H - 8}" rx="14" fill="#FFFFFF" fill-opacity="0.72" stroke="#E5DEC9" stroke-width="1"/>`
    );

    const gx = ((i % 5) - 2) * 0.22;
    const gy = ((Math.floor(i / 5) % 3) - 1) * 0.14;
    avatarsMarkup.push(
      inlineAvatar(def, cx, cy, 52, {
        gaze: { x: gx, y: gy },
        mood: i % 7 === 0 ? 'happy' : 'neutral',
        reducedMotion: true,
      })
    );

    const shortName = def.id;
    const fontSize = shortName.length > 13 ? 7.6 : shortName.length > 11 ? 8.4 : 9.2;
    const tw = measure(REGULAR, shortName, fontSize);
    cells.push(textPath(REGULAR, shortName, cx - tw / 2, TOP + r * CELL_H + CELL_H - 11, fontSize, '#6B655C'));
  });

  // Cute "+ your JSON" tile filling the trailing slot
  const extraIdx = allAvatars.length;
  const er = Math.floor(extraIdx / COLS);
  const ec = extraIdx % COLS;
  const ex = PAD_X + ec * CELL_W + 4;
  const ey = TOP + er * CELL_H + 4;
  const ew = CELL_W - 8;
  const eh = CELL_H - 8;
  const plusW = measure(BOLD, '+ JSON', 12);
  cells.push(
    `<rect x="${num(ex)}" y="${num(ey)}" width="${num(ew)}" height="${eh}" rx="14" fill="#16161B"/>` +
    textPath(BOLD, '+ JSON', ex + (ew - plusW) / 2, ey + eh / 2 + 4, 12, '#FAF6EF')
  );

  const body =
    headerBar(`${allAvatars.length} SHAPES`, 'Built-in gallery', '7 starters + 116 gallery avatars · or bring any SVG path', W) +
    cells.join('') +
    avatarsMarkup.join('');

  writePng('shapes.png', cardShell(W, H, 26, body), W * 2);
}

// ============================================================================
// 3. assets/expressions.png — All 64 States & Expressions
// ============================================================================
function buildExpressions() {
  const core: AvatarState[] = ['idle', 'thinking', 'working', 'waiting', 'blocked', 'done'];
  const allStates: AvatarState[] = [
    ...core,
    ...EXPRESSION_GROUPS.work,
    ...EXPRESSION_GROUPS.feelings,
    ...EXPRESSION_GROUPS.vibes,
  ];

  // Rotate across iconic high-contrast shapes so the 64-state wall feels vibrant & shows universal props
  const cast = ['ghost', 'cat', 'taco', 'crab', 'duck', 'fox', 'frog', 'lightbulb', 'dragon', 'octopus', 'bunny', 'panda'];

  const W = 1280;
  const COLS = 8;
  const ROWS = Math.ceil(allStates.length / COLS);
  const PAD_X = 36;
  const TOP = 82;
  const CELL_W = (W - PAD_X * 2) / COLS;
  const CELL_H = 112;
  const H = TOP + ROWS * CELL_H + 34;

  const tiles: string[] = [];
  const avatarsMarkup: string[] = [];

  allStates.forEach((state, i) => {
    const r = Math.floor(i / COLS);
    const c = i % COLS;
    const x = PAD_X + c * CELL_W + 5;
    const y = TOP + r * CELL_H + 5;
    const w = CELL_W - 10;
    const h = CELL_H - 10;
    const cx = x + w / 2;
    const cy = y + 44;

    const isCore = i < 6;
    tiles.push(
      `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${h}" rx="16" fill="${isCore ? '#16161B' : '#FFFFFF'}" fill-opacity="${isCore ? '1' : '0.82'}" stroke="${isCore ? '#2A2A35' : '#E5DEC9'}" stroke-width="1.2"/>`
    );

    const botId = cast[i % cast.length];
    const def = getAvatar(botId);
    avatarsMarkup.push(
      inlineAvatar(def, cx, cy, 62, {
        state,
        time: state === 'working' ? 1.55 : state === 'done' ? 0.32 : 0.42,
        stateAge: state === 'done' ? 0.32 : 0.6,
        gaze: { x: 0.15, y: 0 },
      })
    );

    const tw = measure(BOLD, state, 11.5);
    tiles.push(textPath(BOLD, state, cx - tw / 2, y + h - 12, 11.5, isCore ? '#FAF6EF' : '#262420'));
  });

  const body =
    headerBar(`${allStates.length} STATES`, '6 core states + 58 expressions', 'Works on every avatar shape · dark cards = core states', W) +
    tiles.join('') +
    avatarsMarkup.join('');

  writePng('expressions.png', cardShell(W, H, 26, body), W * 2);
}

// ============================================================================
// 4. assets/morphing.png — Real Frame-by-Frame Shape-Shifting Strips
// ============================================================================
function buildMorphing() {
  const W = 1280;
  const H = 456;
  const PAD_X = 36;

  interface Step {
    label: string;
    isKey?: boolean;
    opts: RenderOptions;
  }

  const row1: { bot: string; title: string; badge: string; steps: Step[] } = {
    bot: 'cat',
    title: 'Body-to-Mark Goo Morph',
    badge: 'IDLE -> THINKING -> BLOCKED',
    steps: [
      { label: 'idle', isKey: true, opts: { state: 'idle', time: 0.2, gaze: { x: 0.2, y: 0 } } },
      { label: '38%', opts: { state: 'thinking', time: 0.4, motionBlend: { from: { state: 'idle' }, t: 0.38 } } },
      { label: '64%', opts: { state: 'thinking', time: 0.4, motionBlend: { from: { state: 'idle' }, t: 0.64 } } },
      { label: 'thinking', isKey: true, opts: { state: 'thinking', time: 0.4 } },
      { label: '42%', opts: { state: 'blocked', time: 0.4, motionBlend: { from: { state: 'thinking' }, t: 0.42 } } },
      { label: '68%', opts: { state: 'blocked', time: 0.4, motionBlend: { from: { state: 'thinking' }, t: 0.68 } } },
      { label: 'blocked', isKey: true, opts: { state: 'blocked', time: 0.4 } },
    ],
  };

  const row2: { bot: string; title: string; badge: string; steps: Step[] } = {
    bot: 'taco',
    title: 'Prop-to-Prop Expression Morph',
    badge: 'CODING -> BUILDING -> FURIOUS -> LOVE',
    steps: [
      { label: 'coding', isKey: true, opts: { state: 'coding', time: 0.4 } },
      { label: 'morph', opts: { state: 'building', time: 0.4, motionBlend: { from: { state: 'coding' }, t: 0.5 } } },
      { label: 'building', isKey: true, opts: { state: 'building', time: 0.4 } },
      { label: 'morph', opts: { state: 'furious', time: 0.4, motionBlend: { from: { state: 'building' }, t: 0.5 } } },
      { label: 'furious', isKey: true, opts: { state: 'furious', time: 0.4 } },
      { label: 'morph', opts: { state: 'love', time: 0.4, motionBlend: { from: { state: 'furious' }, t: 0.5 } } },
      { label: 'love', isKey: true, opts: { state: 'love', time: 0.4 } },
    ],
  };

  const tracks = [row1, row2];
  const TRACK_H = 166;
  const GAP_Y = 16;
  const Y0 = 80;
  const markup: string[] = [];

  tracks.forEach((track, ti) => {
    const ty = Y0 + ti * (TRACK_H + GAP_Y);
    const tw = W - PAD_X * 2;
    const isDark = ti === 0;
    const cardBg = isDark ? '#15161D' : '#FFFFFF';
    const cardStroke = isDark ? '#292D3B' : '#E2DACD';
    const titleCol = isDark ? '#FAF6EF' : '#16161B';
    const badgeBg = isDark ? '#252938' : '#F3EDE2';
    const badgeCol = isDark ? '#FFB085' : '#6B655C';

    markup.push(`<rect x="${PAD_X}" y="${ty}" width="${tw}" height="${TRACK_H}" rx="22" fill="${cardBg}" stroke="${cardStroke}" stroke-width="1.5"/>`);
    markup.push(textPath(BOLD, track.title, PAD_X + 20, ty + 29, 15, titleCol, -0.01));
    const bw = Math.round(measure(BOLD, track.badge, 10.5, 0.06) + 20);
    markup.push(
      `<rect x="${PAD_X + tw - bw - 18}" y="${ty + 13}" width="${bw}" height="22" rx="11" fill="${badgeBg}"/>` +
      textPath(BOLD, track.badge, PAD_X + tw - bw - 8, ty + 27.5, 10.5, badgeCol, 0.06)
    );

    const n = track.steps.length;
    const innerX = PAD_X + 26;
    const innerW = tw - 52;
    const stepW = innerW / n;
    const def = getAvatar(track.bot);

    track.steps.forEach((st, si) => {
      const cx = innerX + si * stepW + stepW / 2;
      const cy = ty + 90;

      // Subtle timeline connector arrow between steps
      if (si < n - 1) {
        const ax = cx + stepW / 2;
        const arrowCol = isDark ? '#4B5268' : '#C9C0B0';
        markup.push(`<path d="M${num(ax - 5)} ${cy - 4} L${num(ax + 3)} ${cy} L${num(ax - 5)} ${cy + 4}" fill="none" stroke="${arrowCol}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`);
      }

      if (st.isKey) {
        markup.push(`<rect x="${num(cx - 50)}" y="${ty + 42}" width="100" height="104" rx="16" fill="${isDark ? '#1E212C' : '#FAF6EF'}" stroke="${isDark ? '#32374A' : '#E6DEC9'}" stroke-width="1.2"/>`);
      }

      markup.push(inlineAvatar(def, cx, cy, 72, st.opts));

      const lw = measure(st.isKey ? BOLD : REGULAR, st.label, 11.5);
      const labelCol = st.isKey ? (isDark ? '#FAF6EF' : '#16161B') : (isDark ? '#7E869D' : '#8C8477');
      markup.push(textPath(st.isKey ? BOLD : REGULAR, st.label, cx - lw / 2, ty + TRACK_H - 13, 11.5, labelCol));
    });
  });

  const body =
    headerBar('SHAPE SHIFTING', 'Zero jumps between states', 'Distance-field goo morphs for bodies, eyes, and floating props', W) +
    markup.join('');

  writePng('morphing.png', cardShell(W, H, 26, body), W * 2);
}

const only = new Set(process.argv.slice(2));
const want = (name: string) => only.size === 0 || only.has(name);

if (want('finishes')) await buildFinishes();
if (want('shapes')) buildShapes();
if (want('expressions')) buildExpressions();
if (want('morphing')) buildMorphing();
