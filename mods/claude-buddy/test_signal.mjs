import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Herdr loads .js as a module; Node may not, depending on the package.json above this folder.
const source = readFileSync(new URL("./signal.js", import.meta.url), "utf8");
const { ACTS, boxTop, encode, floorOf, nameAt, readSignal } = await import(`data:text/javascript,${encodeURIComponent(source)}`);
const stage = (...n) => n.map(encode);

test("reads every act and number back, and where the stage starts", () => ACTS.forEach((act, i) =>
  assert.deepEqual(readSignal(["text", "", ...stage(i, 3, 7, 2), "> prompt"]), { at: 2, act, helpers: 3, errors: 7, tired: 2, jobs: 0 })));
test("jobs share the last row with tired", () => {
  assert.deepEqual(readSignal(stage(0, 0, 0, 2 + 3 * 4)), { at: 0, act: "idle", helpers: 0, errors: 0, tired: 2, jobs: 4 });
  assert.equal(readSignal(stage(0, 0, 0, 3)).jobs, 1);
});
test("trailing spaces and marks at the row's end do not change a number", () =>
  assert.equal(readSignal(stage(4, 0, 0, 0).map(r => ` ${r}      [-]  `)).act, "run"));
test("the lowest stage counts, not an old one above it", () =>
  assert.equal(readSignal([...stage(2, 0, 0, 0), "x", ...stage(3, 0, 0, 0)]).act, "edit"));
test("no stage: ordinary text, a cut one, an act it does not know, an idle spinner", () => {
  assert.equal(readSignal(["hello", "", "  "]), null);
  assert.equal(readSignal(stage(2, 0, 0)), null);
  assert.equal(readSignal(stage(40, 0, 0, 0)), null);
  assert.equal(readSignal(["\u2800\u2801", "\u2800", "\u2800", "\u2800"]), null);
});
test("finds the last question box, not a prompt's line further up or a dotted one inside it", () => {
  const line = "\u2500".repeat(60), dots = "\u254c".repeat(60);
  assert.equal(boxTop([line, "text", ` ${line} `, "Bash command", dots, "Do you want to proceed?"]), 2);
  assert.equal(boxTop(["text", "\u2500 a \u2500", dots]), -1);
});
test("the floor is the prompt's line, with or without a row in between", () => {
  const line = "\u2500".repeat(60);
  assert.equal(floorOf(["a", ...stage(0, 0, 0, 0), line], 1), 5);
  assert.equal(floorOf(["a", ...stage(0, 0, 0, 0), "", `${line} name `], 1), 6);
  assert.equal(floorOf(["a", ...stage(0, 0, 0, 0), "", ""], 1), 5);
});
test("the session's name on the prompt's line, and where the line stops for it", () => {
  const line = "\u2500".repeat(60);
  assert.equal(nameAt(`${line} my-session \u2500\u2500`), 60);
  assert.equal(nameAt(` ${line} two words \u2500 `), 61);
  assert.equal(nameAt(line), null);
  assert.equal(nameAt(`${line}   `), null);
  assert.equal(nameAt(undefined), null);
});
