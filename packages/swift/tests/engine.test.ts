/** The checked-in engine is the core as it is now, and it runs with nothing but plain JavaScript. */
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import type { Engine } from '../engine/entry.ts';
import { ENGINE, GENERATED, engineSource, generatedSource } from '../scripts/build-engine.ts';

const REBUILD = 'run: pnpm --filter bot-avatar-swift-engine build';

describe('the Swift package', () => {
  it('has an engine built from the core as it is', async () => {
    expect(readFileSync(ENGINE, 'utf8') === await engineSource(), REBUILD).toBe(true);
    expect(readFileSync(GENERATED, 'utf8') === generatedSource(), REBUILD).toBe(true);
  });

  it('runs without a browser, and names a lasting outline once', () => {
    // A context like JavaScriptCore's own: no console, performance, document or timers.
    const context = createContext({});
    runInContext(readFileSync(ENGINE, 'utf8'), context);
    const engine = runInContext('BotAvatarEngine', context) as Engine;
    const config = { shape: 'cat', state: 'love', mood: 'neutral', size: 96, reducedMotion: false };
    const id = engine.configure(0, JSON.stringify(config));
    expect(engine.frame(id, 0, 0).split('\n').length).toBeGreaterThan(5);
    const seen = engine.frame(id, 16, 0.016).split('\n').length;
    expect(seen).toBeLessThan(5);
    expect(engine.buffer[0]).toBeGreaterThan(50);
    expect(() => engine.configure(0, JSON.stringify({ ...config, shape: 'nobody' }))).toThrow('nobody');
    engine.destroy(id);
    expect(() => engine.frame(id, 0, 0)).toThrow();
  });
});
