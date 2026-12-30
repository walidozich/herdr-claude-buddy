# Claude Buddy

A small Claude lives on the line above the Claude Code prompt and acts out what Claude is doing: it ponders, types, hammers, searches, waves when it needs you and celebrates when it is done.

![Claude Buddy](preview.png)

It has two halves: this Herdr mod, and a Claude Code plugin in `herdr-buddy/` that tells it what Claude is doing. Without the plugin the avatar does not appear.

## What you see

- **The avatar:** the Claude Code logo in `#d97757`, in a 96 x 72px frame, its feet on the prompt's top line, over four blank rows that the plugin keeps free.
- **Helpers:** up to three small copies at 55% on its left, one for each running subagent.
- **Wheels:** up to three hamster wheels at 56% on its right, one for each background job, with a tiny avatar running inside.
- **Pane header:** the same as Herdr's `sheet-pane`: program, name, folder, status, and split, zoom and close on hover.
- Pictures of every state are in the [README](README.md).

## How it behaves

- **Working:** thinking has a thought bubble, editing a keyboard, running a command a hammer and anvil, reading or searching a magnifying glass. Now and then it strolls up to 190px from its place.
- **Blocked:** it jumps and waves under an exclamation mark, also on Claude's question boxes.
- **Done:** 2.9 seconds of confetti, then it sits. **Idle:** it sits.
- **Compacting:** it jumps on a stack of pages until it is flat.
- **A failed tool:** dizzy for 2.4 seconds. **5-hour limit:** sweat from 75%, more and slower from 90%.
- **Mouse:** its eyes follow the pointer, a click makes it giggle, dragging moves its place along the line. It stops before the session's name.
- At the ends of the line, helpers and wheels move to the side that has room.

## Built from

- `mods/claude-buddy/main.js` has two parts. `props.part: "header"` is the pane header (`header.js`), set in the layout as the pane's `header.content`. The other is the avatar (`buddy.js`), which the header opens with `openOverlay` as a frameless window (`stage.js`).
- **Signal:** the plugin's `AbovePrompt` band is four rows of U+2800. Each row is 8 of them plus its number: act, helpers, errors (0 to 7), and tired + 3 x jobs. `signal.js` reads them with `terminalRows`.
- **Drawing:** `art/make.py` (Python with fontTools) makes a font in which every frame of every pose is a character, one per color. The mod plays them with `.frames()`.
- **herdr functions:** `panes`, `terminals`, `terminalRows`, `openOverlay`, `closeOverlay`, `shared`, `setShared`, `layout`, `settings`, `focused`, `window`. Commands: `pane.focus`, `pane.split`, `pane.zoom`, `pane.close`.
- It runs no programs and does not use the network.

## Watch out

- The layout must be changed by hand: the pane header's `content` becomes `{ "mod": "claude-buddy", "props": { "part": "header" } }`.
- Herdr loads a mod's font at start or when the look changes, and keeps the first font it loaded under a name. That is why `make.py` names every version differently.
- Animated images stop while the window is not focused; `.frames()` text does not.
- A header learns its place from mouse moves. A pane alone in its tab is placed without one; with split panes, move the mouse once.
- Claude sessions that were already open need `/reload-plugins`.
- `signal.js` and the plugin's `register.tsx` must agree on the order of the acts.
- Made and tested on Linux, with Claude Code only.

## Done when

- `herdr-app check` passes and `node --test mods/claude-buddy/test_signal.mjs` passes.
- In a Claude session the avatar stands on the prompt's line, and changes when Claude thinks, runs a command and finishes.
- `sleep 30` in the background brings a wheel, which leaves when the job ends.
- Dragged all the way right in a named session, it does not cover the name.
