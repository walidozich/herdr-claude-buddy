// Where a pane's stage is in the window, and showing the avatar there. A pane header calls this: it is the
// one mod Herdr puts in every pane, and a mouse move tells it exactly where it is.
import { closeOverlay, focused, layout, openOverlay, panes, settings, setShared, shared, terminalRows, terminals } from "herdr";
import { boxTop, floorOf, nameAt, readSignal, ROWS } from "./signal.js";

const RECTS = "claude-buddy.rects";
export const OPEN = "claude-buddy.open";
const PAD = 8; // the layouts' terminal_padding, sideways
const HEADER = 32;
const EDGE = 8; // the layouts' padding
const COLLAPSE = 48; // Claude Code's own [-] at the right end of the band

const VISIT = 150; // how wide the avatar's place on a question box is

export const isShown = pane => {
  const p = panes().find(p => p.pane === pane);
  return Boolean(p) && p.tab === focused()?.tab && (!panes().some(o => o.tab === p.tab && o.zoomed) || p.zoomed);
};

// Finds the stage on a terminal's screen: its signal, and the screen's row it stands on. Asked many times a
// second, so it looks where the stage was before it reads the whole screen.
export class Finder {
  constructor(terminal) { this.terminal = terminal; this.row = null; }

  read(top, count) {
    const got = terminalRows(this.terminal, top, count);
    return got ? got.rows.map(r => r.cells.map(c => c.text || " ").join("")) : [];
  }

  look() {
    const total = terminalRows(this.terminal, 0, 0)?.total;
    const screen = terminals().find(t => t.address === this.terminal)?.rows;
    if (!screen || !total) return null;
    const top = Math.max(0, total - screen);
    const found = (row, text) => {
      const signal = readSignal(text);
      if (!signal) return null;
      this.row = row + signal.at;
      const floor = floorOf(text, signal.at);
      return { screen, signal, floor: row + floor, name: nameAt(text[floor]) };
    };
    const near = this.row === null ? null : found(this.row, this.read(top + this.row, ROWS + 3));
    if (near) return near;
    this.row = null;
    const text = this.read(top, Math.min(screen, 128));
    // No stage while Claude asks something: the question's box is the floor.
    return found(0, text) ?? { screen, signal: null, floor: boxTop(text) };
  }
}

// Text line height as Herdr rounds it, for JetBrains Mono.
const cell = zoom => Math.round((settings().font_size ?? 14) * zoom * 1.32);
// A column's width, the same way.
const column = zoom => Math.round((settings().font_size ?? 14) * zoom * 0.6);
const LEAST = 96; // the avatar's own width: with less line than that before the name, it uses the whole line

export class Stage {
  constructor(pane) { this.pane = pane; this.id = null; this.key = null; this.rect = null; }

  // `bounds`: this header's box in the window; `size`: the window's.
  moved(bounds, size) {
    const rect = { x: Math.round(bounds.x), y: Math.round(bounds.y), w: Math.round(bounds.width), win: [size.width, size.height].map(Math.round) };
    this.size = size;
    const all = shared(RECTS) ?? {};
    if (JSON.stringify(all[this.pane]) === JSON.stringify(rect)) return;
    const live = new Set(panes().map(p => p.pane));
    setShared(RECTS, { ...Object.fromEntries(Object.entries(all).filter(([id]) => live.has(id))), [this.pane]: rect });
  }

  // Before the mouse has moved, only a pane that is alone can be placed: it fills the work area.
  guess(width, size) {
    const zoom = settings().zoom ?? 1;
    const p = panes().find(p => p.pane === this.pane);
    if (!width || (!p?.zoomed && panes().filter(o => o.tab === p?.tab).length > 1)) return null;
    const find = (n, id) => n?.id === id ? n : (n?.children ?? []).map(c => find(c, id)).find(Boolean);
    const side = find(layout(), "sidebar"), tabs = find(layout(), "tabs");
    const x = (EDGE + (side && !side.hidden ? (side.size?.px ?? 0) + EDGE : 0)) * zoom;
    return { x: Math.round(x), y: Math.round((EDGE + (tabs && !tabs.hidden ? tabs.size?.px ?? 0 : 0)) * zoom), w: Math.round(width) };
  }

  place(width, size) {
    const zoom = settings().zoom ?? 1;
    const all = shared(RECTS) ?? {};
    const fits = r => r && Math.abs(r.win[0] - size.width) < 1 && Math.abs(r.win[1] - size.height) < 1;
    const own = all[this.pane];
    const rect = fits(own) && (!width || Math.abs(own.w - width) < 2) ? own : this.guess(width, size);
    const p = panes().find(p => p.pane === this.pane);
    if (!rect || !p?.terminal || p.scroll?.from_bottom > 0) return null;
    if (this.finder?.terminal !== p.terminal) this.finder = new Finder(p.terminal);
    const stage = this.finder.look();
    if (!stage) return null;
    // On a question's box it stands at the right end, clear of the text.
    const { signal, floor, screen, name } = stage;
    if (!signal && (p.status !== "blocked" || floor < ROWS)) return null;
    const row = floor - ROWS;
    const below = p.zoomed ? [] : panes().filter(o => o.pane !== this.pane && o.tab === p.tab).map(o => all[o.pane])
      .filter(r => fits(r) && r.y > rect.y && r.x < rect.x + rect.w && r.x + r.w > rect.x).map(r => r.y - EDGE * zoom);
    const top = rect.y + HEADER * zoom, bottom = Math.min(size.height - EDGE * zoom, ...below);
    const line = cell(zoom);
    let room = signal ? rect.w - (2 * PAD + COLLAPSE) * zoom : VISIT * zoom;
    if (signal && name !== null && name * column(zoom) >= LEAST * zoom) room = Math.min(room, name * column(zoom));
    return {
      x: Math.round(rect.x + (signal ? PAD * zoom : rect.w - (PAD + VISIT) * zoom)),
      y: Math.round((top + bottom - screen * line) / 2 + (row + 0.45) * line), // down to the prompt's line, drawn in the middle of its row
      width: Math.round(room), height: ROWS * line,
    };
  }

  update(width, size) {
    const at = isShown(this.pane) ? this.place(width, size) : null;
    const key = at && JSON.stringify(at);
    if (key === this.key && (!at || isCurrent(this.pane, this.token))) return;
    const old = this.id;
    this.key = key;
    this.id = null;
    const token = at ? `${Date.now()}` : null;
    this.token = token;
    // The avatar closes itself once its token is gone, so one can never be left behind.
    setShared(OPEN, { ...(shared(OPEN) ?? {}), [this.pane]: token });
    if (at) this.id = openOverlay({ mod: "claude-buddy", kind: "window", frame: "none", at: { x: at.x, y: at.y },
      width: at.width / (settings().zoom ?? 1), height: at.height / (settings().zoom ?? 1), props: { pane: this.pane, token } });
    if (old) closeOverlay(old);
  }
}
export const isCurrent = (pane, token) => shared(OPEN)?.[pane] === token;
