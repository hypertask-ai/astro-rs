import * as stylex from "@stylexjs/stylex";

export const site = stylex.defineVars({
  accent: "#ffffff",
  background: "#000000",
  border: "#222226",
  borderStrong: "oklch(0.3 0 0)",
  fontBody:
    'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  fontMono: "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
  fontSans: "'IBM Plex Sans', system-ui, sans-serif",
  muted: "#a1a1aa",
  mutedFaint: "#6b6b73",
  nav: "#cccccc",
  onAccent: "#000000",
  overlay: "rgba(255, 255, 255, 0.1)",
  text: "#fafafa",
});

export const gradientAlpha = stylex.defineVars({
  card: "0.05",
  glow: "0.25",
  glowVia: "0.2",
});
