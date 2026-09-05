// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
function luminance(value: string) {
  const [L, C, h] = value.match(/[\d.]+/g)!.map(Number);
  const a = C * Math.cos((h * Math.PI) / 180),
    b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  return (
    0.2126 * clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) +
    0.7152 * clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) +
    0.0722 * clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  );
}
for (const theme of [":root", ".dark"]) {
  const block = css.slice(css.indexOf(theme + " {")).split("}")[0];
  const tokens = Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(oklch\([^;)]+\))/g)].map((match) => [match[1], luminance(match[2])])
  );
  describe(theme + " Basiskontraste (keine vollständige visuelle Abnahme)", () => {
    for (const [foreground, background, minimum] of [
      ["foreground", "background", 4.5],
      ["muted-foreground", "card", 4.5],
      ["muted-foreground", "muted", 4.5],
      ["primary-foreground", "primary", 4.5],
      ["success", "card", 4.5],
      ["destructive", "card", 4.5],
      ["input", "card", 3],
    ] as const) {
      it(foreground + " auf " + background, () => {
        const a = tokens[foreground],
          b = tokens[background];
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        expect(ratio).toBeGreaterThanOrEqual(minimum);
      });
    }
  });
}
