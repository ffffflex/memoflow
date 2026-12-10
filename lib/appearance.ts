const cloudThemes = ["default", "white", "warm", "blue", "purple", "dark", "system"] as const;
export type CloudTheme = (typeof cloudThemes)[number];

export function readCloudTheme(value: unknown): CloudTheme {
  return cloudThemes.find(theme => theme === value) ?? "default";
}

export type AppearanceMode = "preset" | "light" | "dark" | "system";

export type Appearance = {
  mode: AppearanceMode;
  background: string;
  accent: string;
};

export const defaultAppearance: Appearance = { mode: "preset", background: "", accent: "" };

export function normalizeHex(value: string): string {
  const hex = value.trim().replace(/^#/, "");
  if (/^[\da-f]{3}$/i.test(hex)) return "#" + [...hex].map((digit) => digit.repeat(2)).join("").toLowerCase();
  return /^[\da-f]{6}$/i.test(hex) ? "#" + hex.toLowerCase() : "";
}

export function readAppearance(raw: string): Appearance {
  try {
    const value = JSON.parse(raw);
    return {
      mode: ["light", "dark", "system"].includes(value?.mode) ? value.mode : "preset",
      background: typeof value?.background === "string" ? normalizeHex(value.background) : "",
      accent: typeof value?.accent === "string" ? normalizeHex(value.accent) : "",
    };
  } catch {
    return defaultAppearance;
  }
}

function rgb(hex: string) {
  return [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));
}

function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

export function readableInk(background: string) {
  return contrast(background, "#000000") >= contrast(background, "#ffffff") ? "#000000" : "#ffffff";
}

export function accentVariables(accent: string, surface: string) {
  const [r, g, b] = rgb(accent);
  const ink = readableInk(surface);
  const tint = rgb(surface).map((channel, index) => Math.round(channel * 0.84 + [r, g, b][index] * 0.16));
  const tintedSurface = "#" + tint.map((channel) => channel.toString(16).padStart(2, "0")).join("");
  return {
    "--accent": accent,
    "--accent-hover": accent,
    "--accent-foreground": readableInk(accent),
    "--accent-text-color": contrast(accent, surface) >= 4.5 && contrast(accent, tintedSurface) >= 4.5 ? accent : ink,
    "--accent-focus": contrast(accent, surface) >= 3 ? accent : ink,
    "--accent-soft": `rgba(${r},${g},${b},.09)`,
    "--accent-soft-hover": `rgba(${r},${g},${b},.16)`,
    "--accent-border": `rgba(${r},${g},${b},.36)`,
  };
}
