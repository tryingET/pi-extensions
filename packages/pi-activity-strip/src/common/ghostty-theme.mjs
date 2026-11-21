// ---
// summary: "resolves the colours Ghostty is currently using into the ribbon's palette"
// read_when:
//   - "changing how the ribbon follows the Ghostty theme or the day/night switch"
// ---

/**
 * Ghostty writes its palette as `key = value` lines, in its config and in each theme file. A theme
 * setting may name one theme, or one per colour scheme as `light:Name,dark:Name`. The ribbon reads
 * the same files the terminal does, so the two always agree without any configuration of its own.
 */

const HEX_COLOR = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
export const PALETTE_SIZE = 16;

/** @typedef {{background: string; foreground: string; accent: string; thinking: string; tool: string; waiting: string; success: string; error: string}} RibbonPalette */

/** Everforest-neutral defaults, used only when no theme can be read. */
/** @type {RibbonPalette} */
export const FALLBACK_PALETTE = Object.freeze({
  background: "#1e2326",
  foreground: "#d3c6aa",
  accent: "#7fbbb3",
  thinking: "#7fbbb3",
  tool: "#dbbc7f",
  waiting: "#e69875",
  success: "#a7c080",
  error: "#e67e80",
});

/** @param {unknown} value */
export function normalizeHexColor(value) {
  const raw = String(value ?? "").trim();
  if (!HEX_COLOR.test(raw)) return "";
  const body = raw.replace(/^#/, "").toLowerCase();
  const full =
    body.length === 3
      ? body
          .split("")
          .map((character) => character + character)
          .join("")
      : body;
  return `#${full}`;
}

/**
 * Read every `key = value` pair, ignoring comments and blank lines. Repeated keys are kept in
 * order, because `palette` appears once per colour index.
 * @param {string} text
 */
export function parseGhosttyConfig(text) {
  /** @type {Map<string, string[]>} */
  const entries = new Map();
  for (const line of String(text ?? "").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator <= 0) continue;
    const key = trimmed.slice(0, separator).trim().toLowerCase();
    const value = trimmed.slice(separator + 1).trim();
    entries.set(key, [...(entries.get(key) ?? []), value]);
  }
  return entries;
}

/**
 * Names of the themes a config selects. `light:A,dark:B` follows the desktop's colour scheme; a
 * bare name is used for both.
 * @param {string} value
 * @returns {{light: string; dark: string}}
 */
export function parseThemeSetting(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return { light: "", dark: "" };
  if (!/(^|,)\s*(light|dark)\s*:/i.test(raw)) return { light: raw, dark: raw };
  const themes = { light: "", dark: "" };
  for (const part of raw.split(",")) {
    const match = part.match(/^\s*(light|dark)\s*:\s*(.+?)\s*$/i);
    if (match) themes[match[1].toLowerCase() === "dark" ? "dark" : "light"] = match[2];
  }
  return themes;
}

/**
 * Colours from a theme file or a config that carries them inline.
 * @param {string} text
 */
export function parseGhosttyTheme(text) {
  const entries = parseGhosttyConfig(text);
  /** @type {string[]} */
  const palette = new Array(PALETTE_SIZE).fill("");
  for (const value of entries.get("palette") ?? []) {
    const match = String(value).match(/^\s*(\d+)\s*=\s*(.+?)\s*$/);
    if (!match) continue;
    const index = Number.parseInt(match[1], 10);
    const color = normalizeHexColor(match[2]);
    if (Number.isInteger(index) && index >= 0 && index < PALETTE_SIZE && color) {
      palette[index] = color;
    }
  }
  /** @param {string} key */
  const single = (key) => normalizeHexColor((entries.get(key) ?? []).at(-1));
  return {
    background: single("background"),
    foreground: single("foreground"),
    cursor: single("cursor-color"),
    selectionBackground: single("selection-background"),
    palette,
  };
}

/** @param {ReturnType<typeof parseGhosttyTheme>} theme @param {number} index @param {string} fallback */
function paletteColor(theme, index, fallback) {
  return theme?.palette?.[index] || fallback;
}

/**
 * Map terminal colours onto the ribbon's roles. State colours reuse the terminal's own semantics,
 * so a card reads the same way as output in the tab it points at: green settled, yellow working,
 * red failed, and the cursor colour for a session that wants the operator.
 * @param {ReturnType<typeof parseGhosttyTheme> | null} theme
 * @returns {RibbonPalette}
 */
export function buildRibbonPalette(theme) {
  if (!theme?.background || !theme?.foreground) return { ...FALLBACK_PALETTE };
  const blue = paletteColor(theme, 4, FALLBACK_PALETTE.thinking);
  return {
    background: theme.background,
    foreground: theme.foreground,
    accent: blue,
    thinking: blue,
    tool: paletteColor(theme, 3, FALLBACK_PALETTE.tool),
    waiting: theme.cursor || paletteColor(theme, 5, FALLBACK_PALETTE.waiting),
    success: paletteColor(theme, 2, FALLBACK_PALETTE.success),
    error: paletteColor(theme, 1, FALLBACK_PALETTE.error),
  };
}

/** @param {string} css */
function rgb(css) {
  const hex = normalizeHexColor(css).slice(1) || "000000";
  return [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
}

/** @param {number[]} color */
function hex(color) {
  return `#${color.map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}

/** @param {number[]} a @param {number[]} b @param {number} weight */
function mix(a, b, weight) {
  return a.map((x, i) => Math.round(x + (b[i] - x) * weight));
}

/** WCAG relative luminance of quantized sRGB. @param {number[]} color */
function luminance(color) {
  const [r, g, b] = color.map((x) => {
    const c = x / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Directory and card labels cross several surfaces during selection and hover. Keep
 * one stable ink per role, including through the state transition. Work in opaque sRGB so
 * GTK paints the exact colours tested here, regardless of its mix() interpolation policy.
 * @param {RibbonPalette} palette
 */
function panelColors(palette) {
  const bg = rgb(palette.background);
  const fg = rgb(palette.foreground);
  const accent = rgb(palette.accent);
  // Pick a fallback ink with at least 4.5:1 on the base. On middle-grey palettes a tint
  // may cross that limit; attenuate the tint instead of letting the label disappear.
  const lightInk = luminance(bg) < Math.sqrt(0.0525) - 0.05;
  const pole = lightInk ? [255, 255, 255] : [0, 0, 0];
  /** @param {number[]} ink @param {number[]} surface */
  const contrast = (ink, surface) => {
    const a = luminance(ink) + 0.05;
    const b = luminance(surface) + 0.05;
    return Math.max(a / b, b / a);
  };
  /** @param {number[]} tint @param {number} strength */
  function surface(tint, strength) {
    let color = mix(bg, tint, strength);
    while (contrast(pole, color) < 4.5) {
      strength /= 2;
      color = mix(bg, tint, strength);
    }
    return color;
  }
  const hover = surface(fg, 0.1);
  const chosen = surface(accent, 0.16);
  const card = surface(fg, 0.07);
  const cardHover = surface(fg, 0.14);
  const cardCurrent = surface(accent, 0.14);
  const surfaces = [bg, hover, chosen, card, cardHover, cardCurrent];
  /** @param {number[]} preferred */
  function readable(preferred) {
    for (let step = 0; step < 64; step++) {
      const ink = mix(preferred, pole, step / 64);
      if (surfaces.every((s) => contrast(ink, s) >= 4.5)) return hex(ink);
    }
    return hex(pole);
  }
  return {
    card_base: hex(card),
    card_hover: hex(cardHover),
    card_current: hex(cardCurrent),
    card_claim: readable(rgb(palette.success)),
    dir_hover: hex(hover),
    dir_chosen: hex(chosen),
    dir_text: readable(fg),
    dir_quiet: readable(mix(bg, fg, 0.5)),
    dir_accent: readable(accent),
    dir_error: readable(rgb(palette.error)),
    dir_tool: readable(rgb(palette.tool)),
  };
}

/**
 * The GTK colour definitions the panel prepends to its stylesheet. Everything else the ribbon
 * draws is derived from these in CSS, so a theme change is a handful of values.
 * @param {RibbonPalette} palette
 */
export function paletteDefinitions(palette) {
  const colors = { ...FALLBACK_PALETTE, ...(palette ?? {}) };
  return Object.entries({ ...colors, ...panelColors(colors) })
    .map(([name, value]) => `@define-color pi_${name} ${normalizeHexColor(value) || "#000000"};`)
    .join("\n");
}
