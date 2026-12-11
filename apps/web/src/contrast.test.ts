import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
// Standard sRGB relative-luminance contrast; UI colors only, no risk calculations.
function luminance(hex: string) {
  const channels = hex
    .match(/\w\w/g)!
    .map((x) => parseInt(x, 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
const pairs = [
  ["green", "9cf0cb", "15392f"],
  ["amber", "ffda8b", "3b3019"],
  ["red", "ffb0ba", "391e2a"],
  ["kill", "ffced4", "4d1d2a"],
  ["neutral candidate", "edf3fc", "202b3c"],
];
it.each(pairs)(
  "%s text palette exceeds the normal-text contrast threshold",
  (_name, foreground, background) => {
    const css = readFileSync("src/index.css", "utf8");
    expect(css).toContain(`#${foreground}`);
    expect(css).toContain(`#${background}`);
    const values = [luminance(foreground), luminance(background)].sort(
      (a, b) => b - a,
    );
    expect((values[0] + 0.05) / (values[1] + 0.05)).toBeGreaterThanOrEqual(4.5);
  },
);
