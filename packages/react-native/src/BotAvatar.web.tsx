import { mountAvatar, type MountedAvatar } from 'open-bot-avatar/dom';
import { useEffect, useRef, type ComponentRef } from 'react';
import { View } from 'react-native';
import { colorOf, definitionOf, type BotAvatarProps } from './options';

/** In a browser the web renderer itself draws the avatar, without Skia. */
export function BotAvatar({ avatar, size = 96, paused = false, style, lookAt, color, ...rest }: BotAvatarProps) {
  const host = useRef<ComponentRef<typeof View>>(null);
  const mounted = useRef<MountedAvatar>(null);
  const definition = definitionOf(avatar);
  // Undefined is a value to update(), so an option that is taken away goes back to its default.
  const { state, mood, eyeColor, depth, view, reducedMotion, label } = rest;
  const options = { definition, color: colorOf(color, definition), state, mood, eyeColor, depth, view, reducedMotion: paused || reducedMotion, label, lookAt };
  useEffect(() => {
    const avatar = mountAvatar(host.current as unknown as HTMLElement, options);
    mounted.current = avatar;
    return () => avatar.destroy();
    // The effect below keeps it up to date.
  }, []);
  useEffect(() => { mounted.current?.update(options); });
  return <View ref={host} style={[{ width: size, height: size }, style]} pointerEvents="none" />;
}
