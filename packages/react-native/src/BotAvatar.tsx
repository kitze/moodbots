import { Skia, SkiaPictureView } from '@shopify/react-native-skia';
import { createAnimator, liveFrame, type AvatarDefinition } from 'open-bot-avatar';
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { cancel, reducedMotion as system, request, type Subscriber } from './clock';
import { createPainter, type Painter } from './draw';
import { colorOf, definitionOf, MARGIN, type BotAvatarProps } from './options';

/** Below this size, or in calm steady motion, an avatar redraws at 30 frames a second instead of 60. */
const SMALL = 128;

/** What Skia's own views hand a picture to, without a React render. Read late: the native module makes it. */
const views = () => (globalThis as unknown as { SkiaViewApi: { setJsiProperty(nativeId: number, name: string, value: unknown): void } }).SkiaViewApi;

let shared: Painter | undefined;
/** Definitions drawn before: the core has them ready. */
const prepared = new WeakSet<AvatarDefinition>();

type Live = Required<Pick<BotAvatarProps, 'state' | 'mood' | 'size'>> & Pick<BotAvatarProps, 'color' | 'eyeColor' | 'depth' | 'lookAt' | 'view'> & {
  definition: AvatarDefinition;
  reducedMotion: boolean;
};

/** The part of a mounted avatar that lives between frames, outside React. */
class Player implements Subscriber {
  view: SkiaPictureView | null = null;
  #live: Live;
  readonly #animator = createAnimator();
  #failed = false;

  constructor(live: Live) { this.#live = live; }

  update(live: Live) {
    this.#live = live;
    this.#failed = false;
  }

  get heavy() { return !prepared.has(this.#live.definition); }

  draw(time: number): number | null {
    const { view } = this;
    if (!view || this.#failed) return null;
    const { definition, state, mood, size, color, eyeColor, depth, lookAt, view: turn, reducedMotion } = this.#live;
    try {
      const step = this.#animator.step({ now: performance.now(), state, mood, target: lookAt ?? null, reducedMotion });
      const frame = liveFrame(definition, {
        color: colorOf(color, definition), eyeColor, depth, size, state, mood, view: turn, reducedMotion, time,
        stateAge: step.stateAge, motionBlend: step.motionBlend, gaze: step.gaze,
      });
      prepared.add(definition);
      shared ??= createPainter(Skia);
      const recorder = Skia.PictureRecorder();
      const side = size * (1 + 2 * MARGIN);
      const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, side, side));
      canvas.translate(size * MARGIN, size * MARGIN);
      canvas.scale(size / 100, size / 100);
      shared.draw(canvas, frame);
      // Straight to the native view: a React render each frame would do nothing but pass this on.
      views().setJsiProperty(view.nativeId, 'picture', recorder.finishRecordingAsPicture());
      view.redraw();
      recorder.dispose();
      if (reducedMotion && !step.moving) return null;
      const calm = !step.moving && mood !== 'happy' && (state === 'idle' || state === 'waiting');
      return size < SMALL || calm ? 1 / 30 : 1 / 60;
    } catch (error) {
      // Once, not every frame: the next change of options tries again.
      this.#failed = true;
      console.error('BotAvatar:', error);
      return null;
    }
  }
}

/** A live avatar, drawn by the same engine as on the web. */
export function BotAvatar({
  avatar, state = 'idle', mood = 'neutral', color, eyeColor, size = 96, depth, lookAt, view: turn, reducedMotion = 'system', paused = false, label, style,
}: BotAvatarProps) {
  const definition = useMemo(() => definitionOf(avatar), [avatar]);
  const systemReduced = useSyncExternalStore(system.subscribe, system.get, system.get);
  const live: Live = { definition, state, mood, color, eyeColor, size, depth, lookAt, view: turn, reducedMotion: reducedMotion === 'system' ? systemReduced : reducedMotion };
  const player = useRef<Player>(null);
  player.current ??= new Player(live);

  const lookX = lookAt?.x, lookY = lookAt?.y, yaw = turn?.yaw, pitch = turn?.pitch;
  useEffect(() => {
    const p = player.current as Player;
    p.update(live);
    if (paused) cancel(p);
    else request(p);
    // `live` is made anew by every render; these are what it is made of.
  }, [definition, state, mood, color, eyeColor, size, depth, lookX, lookY, yaw, pitch, live.reducedMotion, paused]);
  useEffect(() => () => cancel(player.current as Player), []);

  const name = label ?? definition.name;
  return (
    <View
      style={[{ width: size, height: size }, style]}
      pointerEvents="none"
      accessible={name !== ''}
      accessibilityRole="image"
      accessibilityLabel={name}
      accessibilityElementsHidden={name === ''}
      importantForAccessibility={name === '' ? 'no-hide-descendants' : 'yes'}
    >
      <SkiaPictureView
        ref={(view) => { (player.current as Player).view = view; }}
        style={{ position: 'absolute', left: -size * MARGIN, top: -size * MARGIN, width: size * (1 + 2 * MARGIN), height: size * (1 + 2 * MARGIN) }}
      />
    </View>
  );
}
