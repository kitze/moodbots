# BotAvatarKit

Bot avatars for iOS 16 and macOS 14, in SwiftUI, UIKit and AppKit. The engine is the same JavaScript
as on the web, run by the system's own JavaScriptCore; Swift draws what it works out. So an avatar
looks and moves the same everywhere, and a new shape or expression needs no Swift.

Add the repository as a package in Xcode and import `BotAvatarKit`.

```swift
BotAvatar(.cat, state: .debugging, size: 96)
BotAvatar("piggy-bank", state: bot.isBusy ? .working : .idle, mood: .happy, color: "#1f7cf2", size: 64)
BotAvatar(.ghost, color: AvatarColor(.accentColor), lookAt: CGPoint(x: 0.6, y: -0.2))
```

- `AvatarShape.all` has every built-in avatar. `AvatarShape(try AvatarDefinition(json: data))` is one of your own.
- `AvatarState.allCases` has the six states and every expression; `AvatarState.groups` has them as a picker shows them. A change of state eases by itself.
- `BotAvatarView(.cat)` is the same as a `UIView` or `NSView`. Set `options` to change it.
- `AvatarOptions(.cat).image(size: 64)` is a still picture, for a widget or a notification.
- Props reach up to about 30% of the size outside the avatar's frame. Don't clip it.

Avatars stop while they are off screen, hidden or in the background, and hold still under Reduce
Motion. Frames are worked out and drawn off the main thread, 60 a second at most, 30 for small or
calm avatars. The first frame of a shape takes about a tenth of a second on that thread.

`Example/` is an app for both platforms: run `xcodegen` in it, then open the project.

## Working on it

`Sources/BotAvatarKit/Resources/engine.js` and `Generated.swift` are built from `packages/core` and
`gallery/`. After a change to either, run `pnpm --filter bot-avatar-swift-engine build` (a test fails
until you do). `swift test` on a Mac runs the Swift tests; `tools/parity` compares its pixels with the web's.
