import { fluffy } from 'moodbots/materials/fluffy';
import { glass } from 'moodbots/materials/glass';
import { pixel } from 'moodbots/materials/pixel';
import { clay } from 'moodbots/materials/clay';
import { chrome } from 'moodbots/materials/chrome';
import { hologram } from 'moodbots/materials/hologram';
import type { MaterialName } from './studio/look';

import { useEffect, useRef, type CSSProperties } from 'react';
import { mountAvatar, type AvatarOptions, type MountedAvatar } from 'moodbots/dom';

const materials = { flat: 'flat', fluffy, glass, pixel, clay, chrome, hologram } as const;

export interface MoodbotProps extends Omit<AvatarOptions, 'material'> {
  material?: MaterialName;
  /** Width and height (the avatar is square): a number of pixels or any CSS length. Omit to fill the width. */
  size?: number | string;
  className?: string;
  style?: CSSProperties;
}

/**
 * The site's React wrapper around mountAvatar: a live avatar (painted to a canvas; it idles, blinks,
 * changes state and mood smoothly and, with `followPointer`, looks toward the cursor), or with `still` a
 * single static image. The Docs page shows the same pattern for other apps to copy.
 */
export function Moodbot({ size, className, style, ...options }: MoodbotProps) {
  const host = useRef<HTMLDivElement>(null);
  const avatar = useRef<MountedAvatar | null>(null);
  const latest = useRef(options);
  latest.current = options;

  useEffect(() => {
    if (!host.current) return;
    const mounted = mountAvatar(host.current, { ...latest.current, material: materials[latest.current.material ?? 'flat'] });
    avatar.current = mounted;
    return () => {
      mounted.destroy();
      avatar.current = null;
    };
  }, []);

  const { definition, material, color, eyeColor, depth, state, mood, followPointer, lookAt, holdGaze, view, reducedMotion, still, label } = options;
  useEffect(() => {
    avatar.current?.update({ ...latest.current, material: materials[latest.current.material ?? 'flat'] });
  }, [definition, material, color, eyeColor, depth, state, mood, followPointer, lookAt, holdGaze, view, reducedMotion, still, label]);

  return (
    <div
      ref={host}
      className={className}
      // mountAvatar makes a static box relative; a class or style may position it otherwise.
      style={{ aspectRatio: '1 / 1', width: size, ...style }}
    />
  );
}
