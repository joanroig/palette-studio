import { readFile } from "node:fs/promises";

import playwright from "@playwright/test";
import JSZip from "jszip";

const { expect, test } = playwright;

const seedOnePalette = async (page) => {
  await page.addInitScript(() => {
    localStorage.clear();
  });
  await page.goto("/");
  await page.locator("#open-generate").click();
  await page.locator("#generate-style").selectOption("empty");
  await page.locator("#save-generated-palette").click();

  const card = page.locator(".palette-card");
  await expect(card).toHaveCount(1);
  return card;
};

test("export modal shows format tiles and quick actions", async ({ page }) => {
  const card = await seedOnePalette(page);
  await card.getByRole("button", { name: "Export" }).click();

  await expect(page.getByRole("heading", { name: "Export palettes" })).toBeVisible();
  await expect(page.locator("[data-export-format]")).toHaveCount(4);
  await expect(page.locator("[data-export-format='all']")).toBeEnabled();
  await expect(page.locator("[data-export-action='coolors']")).toBeEnabled();
  await expect(page.locator("[data-export-action='css'] svg")).toBeVisible();
});

/*
 * Everything that lands in the Downloads folder sits under Download; everything that hands the
 * palette to someone else sits under Share. They used to be one undifferentiated wall of tiles.
 */
test("quick exports are split into a download group and a share group", async ({ page }) => {
  const card = await seedOnePalette(page);
  await card.getByRole("button", { name: "Export" }).click();

  const download = page.locator(".export-section--download");
  const share = page.locator(".export-section--share");
  await expect(download.getByRole("heading", { name: "Download" })).toBeVisible();
  await expect(share.getByRole("heading", { name: "Share" })).toBeVisible();

  // The formats stay on top of their own group, with the extra downloads beneath them.
  await expect(download.locator("[data-export-format]")).toHaveCount(4);
  for (const action of ["pdf", "image", "svg", "css", "tailwind", "code", "embed"]) {
    await expect(download.locator(`[data-export-action='${action}']`)).toBeVisible();
  }
  for (const action of ["url", "coolors", "x", "pinterest"]) {
    await expect(share.locator(`[data-export-action='${action}']`)).toBeVisible();
  }
});

/* No share sheet, no button — pressing it would open nothing. */
test("the native share button only appears where the browser has a share sheet", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { configurable: true, value: () => Promise.resolve() });
  });
  const card = await seedOnePalette(page);
  await card.getByRole("button", { name: "Export" }).click();

  const shareButton = page.locator("[data-export-action='share']");
  await expect(shareButton).toBeVisible();
  // Next to the copy-link button, at the head of the share group.
  await expect(page.locator(".export-section--share [data-export-action]").nth(1)).toHaveAttribute("data-export-action", "share");
});

/*
 * The tile is the button. Choosing a format used to select a radio and leave you to find a Download
 * button underneath, which the tile already looked like it had been.
 */
test("pressing a format tile downloads that format outright", async ({ page }) => {
  const card = await seedOnePalette(page);
  await card.getByRole("button", { name: "Export" }).click();

  const download = page.waitForEvent("download");
  await page.locator("[data-export-format='gpl']").click();

  expect((await download).suggestedFilename()).toMatch(/\.gpl$/);
});

/* More than one file per palette, so it has to arrive as one archive. */
test("the all-formats tile downloads a zip", async ({ page }) => {
  const card = await seedOnePalette(page);
  await card.getByRole("button", { name: "Export" }).click();

  const download = page.waitForEvent("download");
  await page.locator("[data-export-format='all']").click();

  expect((await download).suggestedFilename()).toMatch(/\.zip$/);
});

test("a batch ZIP preserves palettes whose names sanitize to the same filename", async ({ page }) => {
  await page.goto("/");
  await page.click("#open-import");
  await page.setInputFiles("#file-input", [
    {
      name: "山色.gpl",
      mimeType: "text/plain",
      buffer: Buffer.from("GIMP Palette\nName: 山色\n#\n255 0 0 Red\n"),
    },
    {
      name: "海色.gpl",
      mimeType: "text/plain",
      buffer: Buffer.from("GIMP Palette\nName: 海色\n#\n0 0 255 Blue\n"),
    },
  ]);
  await expect(page.locator(".palette-card")).toHaveCount(2);
  await page.locator('#import-modal button[data-close="true"]').click();
  await page.click("#open-export");

  const download = page.waitForEvent("download");
  await page.locator("[data-export-format='all']").click();
  const archive = await JSZip.loadAsync(await readFile(await (await download).path()));
  expect(Object.keys(archive.files).sort()).toEqual([
    "palette-2.ase",
    "palette-2.gpl",
    "palette-2.swatches",
    "palette.ase",
    "palette.gpl",
    "palette.swatches",
  ]);
  const first = await archive.file("palette.gpl")?.async("string");
  const second = await archive.file("palette-2.gpl")?.async("string");
  expect(first).toContain("Name: 山色");
  expect(first).toContain("255 0 0");
  expect(second).toContain("Name: 海色");
  expect(second).toContain("0 0 255");
});
