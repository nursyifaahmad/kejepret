import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { applyWatermarkToBuffer, WATERMARK_VARIANT_SPECS } from "../src/lib/watermark";

async function createSamplePhoto(width: number, height: number): Promise<Buffer> {
  const svg = Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <defs>
        <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#0f172a"/>
          <stop offset="50%" stop-color="#334155"/>
          <stop offset="100%" stop-color="#b45309"/>
        </linearGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#g)"/>
      <circle cx="${Math.round(width * 0.6)}" cy="${Math.round(height * 0.35)}" r="${Math.round(height * 0.25)}" fill="#f59e0b" opacity="0.4"/>
    </svg>
  `);
  return sharp(svg).jpeg({ quality: 90 }).toBuffer();
}

test("WATERMARK_VARIANT_SPECS uses lightweight Immich thumbnail for grid and compact caps", () => {
  assert.equal(WATERMARK_VARIANT_SPECS.grid.immichSource, "thumbnail");
  assert.equal(WATERMARK_VARIANT_SPECS.grid.maxDim, 400);
  assert.equal(WATERMARK_VARIANT_SPECS.card.maxDim, 560);
  assert.equal(WATERMARK_VARIANT_SPECS.preview.maxDim, 960);
});

test("applyWatermarkToBuffer produces bounded, compact WebP outputs across grid, card, and preview", async () => {
  const sample = await createSamplePhoto(1800, 1200);
  const config = {
    text: "KEJEPRET • PREVIEW",
    opacity: 32,
    pattern: "diagonal" as const,
    logoPath: "",
    version: 1,
  };

  const gridBuf = await applyWatermarkToBuffer(sample, "grid", config);
  const cardBuf = await applyWatermarkToBuffer(sample, "card", config);
  const previewBuf = await applyWatermarkToBuffer(sample, "preview", config);

  const gridMeta = await sharp(gridBuf).metadata();
  const cardMeta = await sharp(cardBuf).metadata();
  const previewMeta = await sharp(previewBuf).metadata();

  assert.equal(gridMeta.format, "webp");
  assert.equal(cardMeta.format, "webp");
  assert.equal(previewMeta.format, "webp");

  assert.ok((gridMeta.width ?? 9999) <= 400);
  assert.ok((cardMeta.width ?? 9999) <= 560);
  assert.ok((previewMeta.width ?? 9999) <= 960);
  assert.ok(gridBuf.length < previewBuf.length, "Grid WebP must be lighter than Lightbox preview");
});

test("applyWatermarkToBuffer renders cleanly for center_diagonal and grid patterns at 375px", async () => {
  const smallThumb = await createSamplePhoto(375, 250);
  for (const pattern of ["diagonal", "center_diagonal", "grid"] as const) {
    const out = await applyWatermarkToBuffer(smallThumb, "grid", {
      text: "KEJEPRET",
      opacity: 35,
      pattern,
      logoPath: "",
      version: 1,
    });
    const meta = await sharp(out).metadata();
    assert.equal(meta.format, "webp");
    assert.equal(meta.width, 375);
    assert.equal(meta.height, 250);
  }
});
