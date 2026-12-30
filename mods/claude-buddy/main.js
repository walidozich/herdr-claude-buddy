import { View } from "gpui-kit";
import { props } from "herdr";
import { Buddy } from "./buddy.js";
import { Header } from "./header.js";

// Two parts of one mod, as a mod cannot import another's files: the pane header, and the avatar it opens.
export default class ClaudeBuddy extends View {
  init(_props, cx) { this.part = props()?.part === "header" ? new Header(cx) : new Buddy(cx); }
  async close() { this.part.close?.(); }
  render() { return this.part.render(); }
}
