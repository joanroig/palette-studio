import type { ExportMode, Palette } from "../types";
import { rgbToHex } from "../utils/color";
import { sanitizeFileName } from "../utils/text";

export const selectExportTargets = (mode: ExportMode, palettes: Palette[], activePaletteId: string | null) => {
  if (mode === "single") {
    const palette = palettes.find((item) => item.id === activePaletteId) ?? palettes[0] ?? null;
    return palette ? [palette] : [];
  }
  return [...palettes];
};

export const selectPrimaryExportPalette = (targets: Palette[], palettes: Palette[], activePaletteId: string | null) => {
  if (targets.length === 1) {
    return targets[0];
  }
  return palettes.find((item) => item.id === activePaletteId) ?? targets[0] ?? null;
};

export const getUniquePaletteFileStems = (names: readonly string[]) => {
  const bases = names.map(sanitizeFileName);
  const reserved = new Set(bases.map((base) => base.toLowerCase()));
  const used = new Set<string>();

  return bases.map((base) => {
    let candidate = base;
    let suffix = 2;
    if (used.has(base.toLowerCase())) {
      // Preserve names that already have a suffix and avoid collisions on case-insensitive filesystems.
      do {
        candidate = `${base}-${suffix}`;
        suffix += 1;
      } while (reserved.has(candidate.toLowerCase()) || used.has(candidate.toLowerCase()));
    }
    used.add(candidate.toLowerCase());
    return candidate;
  });
};

export const getPaletteHexes = (palette: Palette) => palette.colors.map((color) => rgbToHex(color.rgb).replace("#", "").toLowerCase());
