import { div } from "gpui-kit";
import { checking, closeOverlay, panes, props, run, setShared, settings, shared, theme, window as win } from "herdr";
import { FAMILY, POSES } from "./poses.js";
import { Finder, isCurrent, isShown, OPEN } from "./stage.js";

const COLORS = { body: "#d97757", steel: "#9fb3c8", light: "#f5e6e4", gold: "#ffd60a", ink: "#d97757" };
const WIDE = 96, TALL = 72, UNIT = 2; // a frame, and one of art/make.py's units, in px
const FRAME = 33;
const TICK = 150;
const SPEED = 75; // walking, px a second
const ROAM = 190; // how far it strolls from where you put it
const LEAST = 700; // a tool can be over in no time: show what it did at least this long
const LASTS = { party: 2900, dizzy: 2400, giggle: 1600 };
const POSE = { idle: "sit", done: "sit", think: "think", edit: "edit", run: "run", search: "search", ask: "ask", compact: "compact" };
const JOB = 0.56; // a wheel's size next to the avatar's
const SMALL = 3, STEP = 40; // how many small ones of a kind, and how far apart
const WORKING = new Set(["think", "edit", "run", "search"]);
const HOME = "claude-buddy.home", WAS = "claude-buddy.was";

const cache = new Map();
// A layer's frames, each a character of the font; `shift` starts it elsewhere in the loop.
function frames(pose, layer, shift = 0) {
  const key = `${pose}.${layer}.${shift}`;
  if (!cache.has(key)) {
    const { count, layers } = POSES[pose];
    cache.set(key, Array.from({ length: count }, (_, i) => String.fromCodePoint(layers[layer] + (i + Math.round(shift * count)) % count)));
  }
  return cache.get(key);
}

export class Buddy {
  constructor(cx) {
    this.pane = props()?.pane;
    this.signal = null;
    this.act = "idle";
    this.since = 0;
    this.extra = null; // a short reaction: { pose, until }
    this.walk = null; // { from, to, start, end }
    this.held = null; // { grab, moved }
    this.eyes = null; // where the pointer is over it, -1..1
    this.x = null;
    this.stroll = Date.now() + 3000;
    // It is opened anew whenever the prompt moves: go on from where the last one was.
    const was = shared(WAS)?.[this.pane];
    if (was) { this.act = was.act; this.signal = was.signal; this.extra = was.extra; }
    if (checking()) return;
    this.tick(cx);
    cx.timer.every(TICK, cx => this.tick(cx));
  }

  // Herdr closes windows by itself when the look changes: its pane then opens a new one.
  close() {
    if (isCurrent(this.pane, props()?.token)) setShared(OPEN, { ...shared(OPEN), [this.pane]: null });
  }

  width() { return this.room ?? 0; }
  most() { return Math.max(0, this.width() - WIDE); }
  clamp(x) { return Math.min(this.most(), Math.max(0, x)); }
  home() { return this.clamp((shared(HOME) ?? 0.12) * this.most()); }

  // Where it is right now, also halfway through a walk.
  here() {
    const w = this.walk;
    if (!w) return this.x ?? this.home();
    return w.from + (w.to - w.from) * Math.min(1, (Date.now() - w.start) / (w.end - w.start));
  }
  stop() { this.x = this.here(); this.walk = null; }

  react(pose) { this.stop(); this.extra = { pose, until: Date.now() + LASTS[pose] }; }

  tick(cx) {
    if (!isCurrent(this.pane, props()?.token) || !isShown(this.pane)) { closeOverlay(props()?.overlay); return; }
    if (!this.room) return; // not laid out yet: nowhere to stand
    this.x ??= this.clamp(shared(WAS)?.[this.pane]?.x ?? this.home());
    const before = this.looks();
    const now = Date.now();
    const p = panes().find(p => p.pane === this.pane);
    if (p?.terminal && this.finder?.terminal !== p.terminal) this.finder = new Finder(p.terminal);
    const next = this.finder?.look()?.signal ?? null;
    const last = this.signal;
    if (next) this.signal = next;
    const act = p?.status === "blocked" ? "ask" : next?.act ?? this.act;

    if (last && next && next.errors !== last.errors) this.react("dizzy");
    if (act !== this.act && (act === "ask" || this.act === "ask" || now - this.since >= LEAST)) {
      if (act === "ask") { this.stop(); this.extra = null; }
      if (act === "done" && last) this.react("party");
      this.act = act;
      this.since = now;
    }
    if (this.extra && now >= this.extra.until) this.extra = null;
    if (this.walk && now >= this.walk.end) { this.x = this.walk.to; this.walk = null; }
    if (!WORKING.has(this.act) && this.walk) this.stop();
    if (WORKING.has(this.act) && !this.walk && !this.extra && !this.held && !this.eyes && now >= this.stroll) this.go(now);
    this.remember(Boolean(next));
    if (this.looks() !== before) cx.notify();
  }

  // On a question's box it is only visiting: its place on the prompt stays the one it had.
  remember(isHome) {
    const all = shared(WAS) ?? {}, old = all[this.pane];
    const was = { x: isHome && !this.held ? Math.round(this.walk ? this.walk.to : this.x) : old?.x, act: this.act, signal: this.signal, extra: this.extra };
    if (JSON.stringify(was) === JSON.stringify(old)) return;
    const live = new Set(panes().map(p => p.pane));
    setShared(WAS, { ...Object.fromEntries(Object.entries(all).filter(([id]) => live.has(id))), [this.pane]: was });
  }

  go(now) {
    const from = this.here(), home = this.home();
    const to = this.clamp(home + (Math.random() * 2 - 1) * ROAM);
    this.stroll = now + 6000 + Math.random() * 6000;
    if (Math.abs(to - from) < 50) return;
    const end = now + Math.abs(to - from) / SPEED * 1000 * (this.signal?.tired ? 1.6 : 1);
    this.walk = { from, to, start: now, end };
    this.stroll += end - now;
  }

  pose() {
    if (this.held?.moved) return "held";
    if (this.act === "ask") return "ask";
    if (this.extra) return this.extra.pose;
    if (this.eyes) return "look";
    if (this.walk) return this.walk.to > this.walk.from ? "walkRight" : "walkLeft";
    return POSE[this.act];
  }

  // Nobody is looking: what only breathes can stand still.
  unseen() { const w = win(); return !(w?.active && w?.visible); }
  still() { return this.pose() === "sit" && this.unseen(); }
  looks() { return [this.pose(), this.walk?.to, this.signal?.helpers, this.signal?.tired, this.signal?.jobs, this.unseen()].join(); }

  figure(pose, { size = TALL, shift = 0, slow = 1, still = false } = {}) {
    return div().absolute().left(0).top(0).w(WIDE * size / TALL).h(size)
      .children(Object.keys(POSES[pose].layers).map(layer => {
        const list = frames(pose, layer, shift);
        const el = div().absolute().left(0).top(0).w(WIDE * size / TALL).h(size).whitespace_nowrap()
          .font_family(FAMILY).text_size(size).line_height(`${size}px`).text_color(COLORS[layer]);
        return still || list.length === 1 ? el.child(list[0]) : el.frames(list, Math.round(FRAME * slow));
      }));
  }

  // Follow the pointer with the eyes: art/make.py's "look" leaves them out.
  pupils(t) {
    return [-5.25, 5.25].map(x => div().absolute().w(1.6 * UNIT).h(2.9 * UNIT).bg(t.background)
      .left((24 + x - 0.8 + 2.4 * this.eyes.x) * UNIT).top((36 - 11.95 + 1.7 * this.eyes.y) * UNIT));
  }

  // The small ones beside it: a helper for every subagent, a wheel for every background job.
  small(x, pose) {
    if (this.room < WIDE + 2 * SMALL * STEP) return []; // only visiting a question's box
    const helpers = Math.min(SMALL, this.signal?.helpers ?? 0), jobs = Math.min(SMALL, this.signal?.jobs ?? 0);
    const one = (id, place, size, figure) => this.slide(div().id(id).absolute().top(TALL - size).w(WIDE * size / TALL).h(size),
      x + (place < 0 ? (place + 1) * STEP - WIDE * size / TALL + 14 : WIDE + place * STEP - 14)).child(figure);
    // Helpers to its left, jobs to its right. At an end of the line, all on the side with room.
    const left = x > helpers * STEP, right = this.most() - x > jobs * STEP;
    const place = (i, isJob) => isJob ? (right ? i + (left ? 0 : helpers) : -1 - i - helpers) : (left ? -1 - i : i);
    return [
      ...Array.from({ length: helpers }, (_, i) => one(`helper-${i}`, place(i, false), TALL * 0.55,
        this.figure(this.walk ? pose : ["run", "edit", "search"][i], { size: TALL * 0.55, shift: (i + 1) * 0.29 }))),
      ...Array.from({ length: jobs }, (_, i) => one(`job-${i}`, place(i, true), TALL * JOB,
        this.figure("job", { size: TALL * JOB, shift: i * 0.37, slow: this.unseen() ? 2 : 1, still: win()?.visible === false }))
        .tooltip(this.signal.jobs === 1 ? "1 background job is running" : `${this.signal.jobs} background jobs are running`)),
    ];
  }

  slide(el, left) {
    if (!this.walk) return el.left(left);
    const w = this.walk;
    return el.left(left + w.to - this.here()).transition("left", { duration: Math.max(1, Math.round(w.end - Date.now())), easing: "linear" });
  }

  aim(e) {
    const b = e.bounds, at = e.position;
    if (!b || !at) return;
    const f = v => Math.max(-1, Math.min(1, v));
    this.eyes = { x: f((at.x - b.x) / b.width * 2 - 1), y: f(((at.y - b.y) / b.height - 0.7) * 2.5) };
  }

  render() {
    const t = theme(), zoom = settings().zoom ?? 1;
    const pose = this.pose(), x = this.here(), tired = this.signal?.tired ?? 0;
    const slow = tired && (WORKING.has(this.act) || this.act === "idle") ? 1 + 0.35 * tired : 1;
    return div().id("claude-buddy").size_full().relative()
      .on_size_change((size, cx) => { this.room = size.width / zoom; cx.notify(); })
      // A window is dragged by any press left to it; this one stays, and hands the press to its terminal.
      .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); run("pane.focus", { pane: this.pane }); })
      .on_window_mouse_move((e, cx) => {
        if (!this.held) return;
        if (e.pressed_button !== "left") { this.drop(cx); return; }
        const to = this.clamp(e.local_position.x / zoom - this.held.grab);
        if (!this.held.moved && Math.abs(to - this.x) < 4) return;
        this.held.moved = true;
        this.x = to;
        cx.notify();
      })
      .on_window_mouse_up("left", (_e, cx) => { if (this.held) this.drop(cx); })
      .children(this.small(x, pose))
      .child(this.slide(div().id("buddy").absolute().top(0).w(WIDE).h(TALL), x)
        .child(this.figure(pose, { slow, still: this.still() }))
        .when(pose === "look", el => el.children(this.pupils(t)))
        .when(tired > 0 && pose !== "party" && pose !== "held", el => el.child(this.figure("sweat", { slow: 1.4 - 0.2 * tired })))
        // Only the body takes the pointer, not the air around it.
        .child(div().id("buddy-body").absolute().left(20).top(TALL - 38).w(56).h(38).cursor_pointer()
          .on_hover((over, cx) => { if (!over) this.eyes = null; cx.notify(); })
          .on_mouse_move((e, cx) => { if (this.held) return; this.stop(); this.aim(e); cx.notify(); })
          .on_mouse_down("left", (e, cx) => {
            cx.stop_propagation();
            this.stop();
            this.held = { grab: e.local_position ? e.local_position.x / zoom + 20 : WIDE / 2, moved: false };
            cx.notify();
          })));
  }

  drop(cx) {
    if (this.held.moved) {
      if (this.most()) setShared(HOME, this.x / this.most());
      this.stroll = Date.now() + 6000;
    } else this.react("giggle");
    this.held = null;
    this.eyes = null;
    cx.notify();
  }
}
