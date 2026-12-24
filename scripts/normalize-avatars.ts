import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import {
  AVATAR_DEFAULT_ALPHA_THRESHOLD,
  AVATAR_DEFAULT_BOTTOM_MARGIN,
  AVATAR_DEFAULT_SIDE_MARGIN,
  AVATAR_DEFAULT_TOP_MARGIN,
  AVATAR_NORMALIZED_SIZE,
  computeAvatarFraming,
  findOpaqueBounds,
} from "../src/ui/mascot/avatarFraming.ts";

const MASCOTS_DIR = path.resolve(process.cwd(), "src/assets/mascots");

async function normalizeMascotFile(filePath: string) {
  const inputBuffer = fs.readFileSync(filePath);
  const { data, info } = await sharp(inputBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const bounds = findOpaqueBounds(data, info.width, info.height, AVATAR_DEFAULT_ALPHA_THRESHOLD);
  if (!bounds) {
    throw new Error(`No opaque pixels detected in ${path.basename(filePath)}`);
  }

  const framing = computeAvatarFraming(bounds, {
    canvasSize: AVATAR_NORMALIZED_SIZE,
    topMargin: AVATAR_DEFAULT_TOP_MARGIN,
    sideMargin: AVATAR_DEFAULT_SIDE_MARGIN,
    bottomMargin: AVATAR_DEFAULT_BOTTOM_MARGIN,
  });

  const croppedAndResized = await sharp(inputBuffer)
    .ensureAlpha()
    .extract({
      left: framing.sourceX,
      top: framing.sourceY,
      width: framing.sourceWidth,
      height: framing.sourceHeight,
    })
    .resize(framing.drawWidth, framing.drawHeight, {
      fit: "fill",
      kernel: sharp.kernel.lanczos3,
    })
    .png()
    .toBuffer();

  const normalizedBuffer = await sharp({
    create: {
      width: framing.canvasSize,
      height: framing.canvasSize,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      {
        input: croppedAndResized,
        left: framing.destX,
        top: framing.destY,
      },
    ])
    .webp({ quality: 92, alphaQuality: 100, effort: 6 })
    .toBuffer();

  fs.writeFileSync(filePath, normalizedBuffer);
  return {
    file: path.basename(filePath),
    before: `${info.width}x${info.height}`,
    bbox: `${bounds.width}x${bounds.height}`,
    placed: `${framing.drawWidth}x${framing.drawHeight} @ (${framing.destX},${framing.destY})`,
    margins: `T=${(framing.topMarginRatio * 100).toFixed(1)}% L=${(framing.leftMarginRatio * 100).toFixed(1)}% R=${(framing.rightMarginRatio * 100).toFixed(1)}% B=${(framing.bottomMarginRatio * 100).toFixed(1)}%`,
  };
}

async function main() {
  const files = fs
    .readdirSync(MASCOTS_DIR)
    .filter((name) => name.endsWith(".webp"))
    .sort();

  for (const name of files) {
    const result = await normalizeMascotFile(path.join(MASCOTS_DIR, name));
    console.log(
      `${result.file.padEnd(26)} ${result.before.padEnd(10)} bbox=${result.bbox.padEnd(10)} -> ${result.placed.padEnd(22)} ${result.margins}`,
    );
  }
  console.log(`Normalized ${files.length} mascot WebP files to ${AVATAR_NORMALIZED_SIZE}x${AVATAR_NORMALIZED_SIZE}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
