# Moodbots for React Native and Expo

The web's engine, drawn with [React Native Skia](https://shopify.github.io/react-native-skia/). It
works in Expo Go, which has Skia built in. In a browser it uses the web renderer and no Skia.

```sh
npx expo install moodbots @shopify/react-native-skia
```

```tsx
import { Moodbot } from 'moodbots/react-native';

<Moodbot avatar="cat" state="debugging" size={96} />
<Moodbot avatar={myDefinition} state={busy ? 'working' : 'idle'} mood="happy" color="#1f7cf2" />
```

- `avatars` has every built-in avatar, `STATES` and `EXPRESSION_GROUPS` every state. A change of state eases by itself.
- `lookAt={{ x, y }}` (-1..1) turns it toward something. `reducedMotion` follows the system unless given.
- Avatars stop in the background. Give one on a screen that is not in front `paused`.
- Props reach up to about 30% of the size outside the avatar's box. Don't give its parent `overflow: 'hidden'`.

Frames are worked out on the JavaScript thread. A shape's first one takes about a tenth of a second
there, so a page of many different shapes fills in one by one, and holds up other JavaScript while it does.

Why Skia rather than react-native-svg: an avatar is 20 to 90 paths that all move each frame. In Skia
that is one picture handed to one view; in SVG it is as many native views, updated through React.

`example/` is an Expo app: build the core (`pnpm build:package`), then `npm install`
and `npx expo start` in it. `npm run typecheck` there checks this package too.
