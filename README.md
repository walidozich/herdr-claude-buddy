# Claude Buddy for Herdr

A small Claude that lives on the line above the Claude Code prompt in the [Herdr](https://herdr.dev) desktop app and acts out what Claude is doing.

![Claude Buddy](preview.png)

## What it does

### While Claude works

<table>
<tr>
<td align="center" valign="top" width="33%"><img src="docs/think.png" alt="Thinking"><br><b>Thinking</b><br>It ponders, with a thought bubble.</td>
<td align="center" valign="top" width="33%"><img src="docs/edit.png" alt="Editing files"><br><b>Editing files</b><br>It types on a keyboard.</td>
<td align="center" valign="top" width="33%"><img src="docs/run.png" alt="Running a command"><br><b>Running a command</b><br>It hammers on an anvil.</td>
</tr>
<tr>
<td align="center" valign="top" width="33%"><img src="docs/search.png" alt="Reading or searching"><br><b>Reading or searching</b><br>It follows the lines with a magnifying glass.</td>
<td align="center" valign="top" width="33%"><img src="docs/walk.png" alt="Strolling"><br><b>Strolling</b><br>Now and then it walks along the line.</td>
<td align="center" valign="top" width="33%"><img src="docs/compact.png" alt="Compacting"><br><b>Compacting</b><br>It jumps on a stack of pages until it is flat.</td>
</tr>
</table>

### When something happens

<table>
<tr>
<td align="center" valign="top" width="33%"><img src="docs/ask.png" alt="Claude needs you"><br><b>Claude needs you</b><br>It jumps and waves.</td>
<td align="center" valign="top" width="33%"><img src="docs/done.png" alt="Finished"><br><b>Finished</b><br>It celebrates with confetti.</td>
<td align="center" valign="top" width="33%"><img src="docs/idle.png" alt="Waiting for you"><br><b>Waiting for you</b><br>It sits down on the line.</td>
</tr>
<tr>
<td align="center" valign="top" width="33%"><img src="docs/error.png" alt="Something failed"><br><b>Something failed</b><br>It gets dizzy and sees stars.</td>
<td align="center" valign="top" width="33%"><img src="docs/tired.png" alt="Near the 5-hour limit"><br><b>Near the 5-hour limit</b><br>It sweats from 75%, more from 90%.</td>
<td></td>
</tr>
</table>

### Helpers and background jobs

**Subagents:** a small helper for each one, up to three.

![Three small helpers beside the avatar](docs/subagents.png)

**Background jobs:** a tiny Claude running in a hamster wheel for each one, up to three. It leaves when the job ends.

![One background job](docs/job.png)

![Three background jobs](docs/jobs.png)

### With the mouse

<table>
<tr>
<td align="center" valign="top" width="33%"><img src="docs/look.png" alt="Point at it"><br><b>Point at it</b><br>Its eyes follow the pointer.</td>
<td align="center" valign="top" width="33%"><img src="docs/giggle.png" alt="Click it"><br><b>Click it</b><br>It giggles.</td>
<td align="center" valign="top" width="33%"><img src="docs/held.png" alt="Drag it"><br><b>Drag it</b><br>Put it anywhere along its line.</td>
</tr>
</table>

### Session names

It stops before the session's name, so the name stays readable.

![The avatar stops before the session's name](docs/name.png)

The screenshots show the real mod in Herdr, with a stand-in for Claude Code that plays each state. The red background is a theme of its own: [herdr-blood](https://github.com/walidozich/herdr-blood).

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
