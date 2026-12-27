---
"open-bot-avatar": minor
---

58 expressions, as more names for `state`: `coding`, `debugging`, `love`, `furious`, `sleeping`, `dizzy`, `cool` and so on. Each has eyes, a motion and mostly a small prop of its own, in every renderer and material, and eases to and from every other state. `EXPRESSIONS`, `EXPRESSION_GROUPS` and `isExpression` list and test them.

`AvatarState` includes the new names; `AvatarCoreState` is the six it had. `STATES` still lists those six. A custom state's pose can set `face`, `emotes` and `shift`. Frames of an expression have shapes of a new kind, `emote`: a renderer of your own that draws frames needs a case for it. The six states draw exactly as before.
