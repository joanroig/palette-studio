import assert from "node:assert/strict";
import { test } from "node:test";

import { buildSyncPayload, parseSyncPayload, resolveSyncedPreferences } from "../../web/src/app/cloud/serializer.js";
import type { Palette, Preferences } from "../../web/src/app/types.js";

const samplePalette: Palette = {
  id: "palette-1",
  name: "Cloud palette",
  colors: [
    { id: "color-1", name: "Sky", rgb: [0.2, 0.4, 0.9] },
    { id: "color-2", name: "Sun", rgb: [1, 0.7, 0.2] },
  ],
  isPublic: true,
  publicId: "public-1",
};

const samplePreferences: Preferences = {
  theme: "studio",
  colorNameFormat: "pantone",
  addBlackWhite: false,
  exportFormat: "all",
  colorNotation: "hex",
  generateStyle: "shade",
  motion: "system",
  language: "system",
};

test("buildSyncPayload includes palettes, preferences, and revision", () => {
  const payload = buildSyncPayload([samplePalette], [], "palette-1", samplePreferences, ["palette:palette-1"]);
  assert.equal(payload.activePaletteId, "palette-1");
  assert.equal(payload.palettes[0].name, "Cloud palette");
  assert.equal(payload.preferences.theme, "studio");
  assert.deepEqual(payload.libraryOrder, ["palette:palette-1"]);
  assert.ok(payload.revision);
});

test("Chinese language and color names stay local while the library uses v4-compatible preferences", () => {
  const local: Preferences = { ...samplePreferences, language: "zh", colorNameFormat: "chinese" };
  const payload = buildSyncPayload([samplePalette], [], samplePalette.id, local, []);

  assert.equal(payload.preferences.language, "system");
  assert.equal(payload.preferences.colorNameFormat, "pantone");
  assert.equal(parseSyncPayload(payload)?.palettes[0].name, samplePalette.name);
  assert.deepEqual(resolveSyncedPreferences(payload.preferences, local), local);
});

test("remote theme, language and color names still sync for existing preferences", () => {
  const remote = { ...samplePreferences, language: "es", theme: "noir", colorNameFormat: "html" } as const;
  const { preferences } = buildSyncPayload([samplePalette], [], samplePalette.id, remote, []);
  assert.deepEqual(resolveSyncedPreferences(preferences, samplePreferences), remote);
  assert.deepEqual(resolveSyncedPreferences(preferences, { language: "zh", colorNameFormat: "chinese" }), {
    ...remote,
    language: "zh",
    colorNameFormat: "chinese",
  });
});

test("parseSyncPayload validates a sync payload", () => {
  const payload = buildSyncPayload([samplePalette], [], "palette-1", samplePreferences, ["palette:palette-1"]);
  const parsed = parseSyncPayload(payload);
  assert.ok(parsed);
  assert.equal(parsed?.palettes[0].publicId, "public-1");
});

test("parseSyncPayload returns null for invalid input", () => {
  const parsed = parseSyncPayload({ bad: true });
  assert.equal(parsed, null);
});

test("parseSyncPayload rejects pre-v4 cloud shapes that were never released", () => {
  const payload = buildSyncPayload([samplePalette], [], "palette-1", samplePreferences, ["palette:palette-1"]);
  const withoutOrder = { ...payload } as Record<string, unknown>;
  delete withoutOrder.libraryOrder;
  assert.equal(parseSyncPayload(withoutOrder), null);

  const withoutFolders = { ...payload } as Record<string, unknown>;
  delete withoutFolders.folders;
  assert.equal(parseSyncPayload(withoutFolders), null);
});
