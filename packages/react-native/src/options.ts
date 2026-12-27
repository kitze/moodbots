import type { AvatarDefinition, AvatarMood, AvatarState } from 'open-bot-avatar';
import { examples } from 'open-bot-avatar';
import { avatarColors, gallery } from 'open-bot-avatar/gallery';
import type { StyleProp, ViewStyle } from 'react-native';

/**
 * Room round the avatar's box for its props, as a share of its size: the canvas clips. The
 * farthest any reaches is 0.295 (a test measures it).
 */
export const MARGIN = 0.34;

export interface BotAvatarProps {
  /** A built-in avatar by its id (see `avatars`), or a definition of your own. */
  avatar: string | AvatarDefinition;
  /** What it is doing (default `idle`). Changes ease from what is on screen. */
  state?: AvatarState;
  mood?: AvatarMood;
  /** Body and eye color as #rgb or #rrggbb. Without one the body has the avatar's own color. */
  color?: string;
  eyeColor?: string;
  /** Width and height (default 96). Props reach up to about a third of it outside: don't clip them. */
  size?: number;
  /** Volume, 0 (flat) to 14 (default 6). */
  depth?: number;
  /** Where it looks, -1..1 per axis (x right, y down). Without it the eyes wander. */
  lookAt?: { x: number; y: number } | null;
  /** Extra turn in radians. */
  view?: { yaw: number; pitch: number };
  /** true or false to force; 'system' (default) follows the system's Reduce Motion setting. */
  reducedMotion?: boolean | 'system';
  /** Stop where it is, e.g. on a screen that is not in front. */
  paused?: boolean;
  /** What a screen reader says; the avatar's name by default, and nothing if it is ''. */
  label?: string;
  style?: StyleProp<ViewStyle>;
}

/** Every built-in avatar, in the order of their ids. */
export const avatars: readonly AvatarDefinition[] = [...examples, ...gallery].sort((a, b) => (a.id < b.id ? -1 : 1));
const byId = new Map(avatars.map((definition) => [definition.id, definition]));

export function definitionOf(avatar: string | AvatarDefinition): AvatarDefinition {
  if (typeof avatar !== 'string') return avatar;
  const known = byId.get(avatar);
  if (!known) throw new Error(`BotAvatar: no avatar is called "${avatar}"`);
  return known;
}

export const colorOf = (color: string | undefined, definition: AvatarDefinition) => color ?? avatarColors[definition.id];
