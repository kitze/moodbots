# Parity check

Compares the pixels of the native renderers with the web's, at some 335 moments: every state twice,
every avatar at another angle, and changes of state part way.

```sh
node tools/parity/cases.ts /tmp/parity     # the moments, and the web's SVG of each
node tools/parity/web.mjs /tmp/parity      # draw those in Chromium (PLAYWRIGHT_FROM, CHROMIUM)
node tools/parity/skia.mjs /tmp/parity     # draw them with the React Native package (install its example first)
BOT_AVATAR_PARITY=/tmp/parity swift test   # draw them with Core Graphics, on a Mac
node tools/parity/compare.ts /tmp/parity skia
node tools/parity/compare.ts /tmp/parity swift
```
