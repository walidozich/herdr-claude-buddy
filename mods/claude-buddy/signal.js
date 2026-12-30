// What the Claude Code mod claude-buddy says in the blank rows it keeps above the prompt (its register.tsx):
// every row is MARK blank braille characters, then as many more as its number; the last row is
// tired (0 to 2) plus 3 for every background job. Keep the two in step.
const BLANK = "\u2800";
const MARK = 8;
export const ACTS = ["idle", "done", "think", "edit", "run", "search", "ask", "compact"];
export const ROWS = 4;

// `rows`: each row's text, top to bottom. Returns null without a stage, else its first row and its numbers.
export function readSignal(rows) {
  const numbers = rows.map(text => {
    const m = /^\s*(\u2800+)/.exec(text);
    return m && m[1].length >= MARK ? m[1].length - MARK : null;
  });
  // The last one: older ones can stand in the scrollback.
  for (let at = rows.length - ROWS; at >= 0; at--) {
    const [act, helpers, errors, last] = numbers.slice(at, at + ROWS);
    if ([act, helpers, errors, last].includes(null) || !ACTS[act]) continue;
    return { at, act: ACTS[act], helpers, errors, tired: last % 3, jobs: Math.floor(last / 3) };
  }
  return null;
}
// Claude's question boxes take the prompt's place, stage included. The row of the last one's top border, or -1.
export const boxTop = rows => rows.findLastIndex(text => /^\s*─{20,}\s*$/.test(text));
// The row of the prompt's top line, the avatar's floor: Claude Code may leave a row or two under the stage.
export function floorOf(rows, at) {
  const under = rows.slice(at + ROWS, at + ROWS + 3).findIndex(text => /─{10,}/.test(text));
  return at + ROWS + Math.max(0, under);
}
// The session's name stands in that line, near its right end. The column where the line stops for it, or null.
export const nameAt = text => /^(\s*─{10,}) +[^\s─]/.exec(text ?? "")?.[1].length ?? null;
export const encode = n => BLANK.repeat(MARK + n);
