# Claude Buddy for Herdr

A small Claude that lives on the line above the Claude Code prompt in the [Herdr](https://herdr.dev) desktop app and acts out what Claude is doing.

![Claude Buddy](preview.png)

- **Working:** it ponders, and has a different act for editing, running commands and searching. It strolls along the line meanwhile.
- **Needs you:** it jumps and waves.
- **Done:** it celebrates, then sits down. An error makes it dizzy.
- **Subagents:** small helpers beside it.
- **Background jobs:** a tiny Claude running in a hamster wheel for each one (up to three are drawn).
- **Compacting:** an act of its own.
- **Tired:** it sweats from 75% of the 5-hour limit, more from 90%.
- **Mouse:** its eyes follow the pointer, a click makes it giggle, and you can drag it along the line.

## How it works

```mermaid
flowchart LR
  CC[Claude Code] -->|events| P[herdr-buddy plugin]
  P -->|4 blank rows above the prompt, their length is the state| T[Herdr terminal]
  T -->|signal.js reads the rows| M[claude-buddy mod]
  M --> A[Avatar over the prompt line]
```

Both halves are needed. Neither uses the network.

## Install

Developed on Linux only.

### 1. The Claude Code half

At the prompt of a terminal session:

```
/plugin install herdr-buddy --marketplace walidozich/herdr-claude-buddy
```

Or from a shell:

```
claude plugin install herdr-buddy --marketplace walidozich/herdr-claude-buddy
```

While this repository is private, you must be invited to it and have a git credential for github.com (`gh auth login`, then `gh auth setup-git`).

Claude sessions that are already open need `/reload-plugins`.

### 2. The Herdr half

```
git clone https://github.com/walidozich/herdr-claude-buddy
cp -r herdr-claude-buddy/mods/claude-buddy ~/.config/herdr-app/mods/
herdr-app check ~/.config/herdr-app/mods/claude-buddy
```

Then make it the pane header of your layout. In `~/.config/herdr-app/layouts/<your layout>.json`, find the pane's `header` and change its `content` from `{ "mod": "sheet-pane" }` to:

```json
{ "mod": "claude-buddy", "props": { "part": "header" } }
```

Restart Herdr, or switch to another layout and back once, so that it loads the font. With split panes, move the mouse once: that is how the avatar learns where each pane is.

## Changing it

- The poses are drawn by `mods/claude-buddy/art/make.py` (needs Python with fontTools), which writes the font and `poses.js`.
- `signal.js` and `herdr-buddy/hooks/register.tsx` share one format: keep them in step.
- Test: `node --test mods/claude-buddy/test_signal.mjs`

## Credits

- Unofficial fan project, not made or endorsed by Anthropic. The avatar is based on the Claude Code logo, which belongs to Anthropic.
- `mods/claude-buddy/header.js` is a changed copy of Herdr's own `sheet-pane` mod, under the [Apache License 2.0](LICENSES/Apache-2.0.txt).
