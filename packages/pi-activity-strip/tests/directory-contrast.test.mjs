// Verify the emitted colours on the actual composed directory surfaces, not the terminal swatches.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { FALLBACK_PALETTE, paletteDefinitions } from "../src/common/ghostty-theme.mjs";

const sheet = readFileSync(new URL("../native/panel/src/style.css", import.meta.url), "utf8");
const native = readFileSync(new URL("../native/panel/src/runtime.rs", import.meta.url), "utf8");
function property(selector, key) {
  const body = [...sheet.matchAll(/([^{}]+)\{([^{}]+)\}/g)]
    .filter(([, selectors]) =>
      selectors
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .split(",")
        .some((s) => s.trim() === selector),
    )
    .map(([, , declarations]) => declarations.trim())
    .join(" ");
  const value = body?.match(new RegExp(`(?:^|;)\\s*${key}: ([^;]+);`))?.[1];
  assert.ok(value, `${selector} ${key} is present`);
  return value;
}
const rgb = (hex) =>
  hex
    .slice(1)
    .match(/../g)
    .map((s) => Number.parseInt(s, 16));
function over(ink, base, alpha) {
  return ink.map((c, i) => Math.round(c * alpha + base[i] * (1 - alpha)));
}
function luminance(color) {
  return color.reduce((sum, x, i) => {
    const c = x / 255;
    return (
      sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    );
  }, 0);
}
function assertReadable(definitions, theme) {
  const roles = Object.fromEntries(
    [...definitions.matchAll(/@define-color (\w+) (#[0-9a-f]{6});/g)].map(([, k, v]) => [
      k,
      rgb(v),
    ]),
  );
  function color(css, base) {
    if (css === "transparent") return base;
    const ref = /^(?:@(\w+))$/.exec(css);
    if (ref) {
      assert.ok(roles[ref[1]], css);
      return roles[ref[1]];
    }
    const alpha = /^alpha\(@(\w+), ([\d.]+)\)$/.exec(css);
    if (alpha) return over(roles[alpha[1]], base, Number(alpha[2]));
    const mix = /^mix\(@(\w+), @(\w+), ([\d.]+)\)$/.exec(css);
    assert.ok(mix, css);
    return over(roles[mix[2]], roles[mix[1]], Number(mix[3]));
  }
  for (const id of [".card-window", ".ak-task"]) {
    assert.equal(property(id, "font-size"), "7pt"); // Previously 8 CSS px = 6 pt.
    assert.equal(property(id, "font-weight"), "700");
  }
  for (const surface of [".card", ".card.open", ".card.current", ".card.hidden-tab"]) {
    const bg = color(property(surface, "background"), roles.pi_background);
    for (const label of [
      ".card-window",
      ".ak-task",
      ".ak-task.ak-active",
      ".ak-task.ak-orphaned",
      ".ak-task.ak-deferred",
    ]) {
      const fg = color(property(label, "color"), bg);
      const [a, b] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
      assert.ok((a + 0.05) / (b + 0.05) >= 4.5, `${theme}: ${label} on ${surface}`);
    }
  }
  for (const selector of [
    ".directory-row",
    ".directory-row:focus-visible",
    ".directory-row.chosen",
  ]) {
    const bg = color(property(selector, "background"), roles.pi_background);
    for (const item of [
      ".directory-workspace",
      ".directory-id",
      ".directory-row",
      ".directory-match",
      ".directory-match.ak-active",
      ".directory-match.ak-deferred",
      ".directory-match.ak-orphaned",
      ".directory-match.session-match",
    ]) {
      const fg = color(property(item, "color"), bg);
      const [a, b] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
      const ratio = (a + 0.05) / (b + 0.05);
      assert.ok(ratio >= 4.5, `${theme}, ${selector} ${item}: ${ratio.toFixed(3)}:1`);
    }
  }
}
for (const [name, colors] of Object.entries({
  startup: null,
  fallback: FALLBACK_PALETTE,
  light: { ...FALLBACK_PALETTE, background: "#efebd4", foreground: "#5c6a72" },
  lowContrast: {
    ...FALLBACK_PALETTE,
    background: "#777777",
    foreground: "#888888",
    accent: "#333333",
  },
  blueDark: {
    ...FALLBACK_PALETTE,
    background: "#002b36",
    foreground: "#839496",
    accent: "#268bd2",
  },
})) {
  test(`directory and footer inks readable on plain, hovered and chosen surfaces: ${name}`, () =>
    assertReadable(colors ? paletteDefinitions(colors) : native, name));
}

test("readable terminal colours stay exact, including before the controller publishes its theme", () => {
  const css = paletteDefinitions(FALLBACK_PALETTE);
  for (const pair of [
    ["dir_text", "foreground"],
    ["dir_accent", "accent"],
    ["dir_tool", "tool"],
  ]) {
    assert.ok(css.includes(`@define-color pi_${pair[0]} ${FALLBACK_PALETTE[pair[1]]};`));
  }
  for (const role of css.match(/@define-color pi_(?:dir|card)_\w+ #[\da-f]{6};/g))
    assert.ok(native.includes(role), "startup palette parity");
  // Geometry-independent cues remain intelligible with a monochrome theme: ring = current,
  // inset leading mark = Enter target. They can coexist without adding or moving any widget.
  assert.equal(property(".directory-row.current", "border-color"), "@pi_dir_accent");
  assert.match(property(".directory-row.chosen", "box-shadow"), /^inset 3px 0 @pi_dir_accent$/);
});
