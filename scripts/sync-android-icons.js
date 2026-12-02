const fs = require('fs');
const path = require('path');
const { generateImageAsync } = require('@expo/image-utils');

const root = path.join(__dirname, '..');
const sourceArg = process.argv[2];
const source = sourceArg ? path.resolve(sourceArg) : path.join(root, 'assets', 'images', 'icon.png');

const androidRes = path.join(root, 'android', 'app', 'src', 'main', 'res');

const launcherSizes = {
  mdpi: 48,
  hdpi: 72,
  xhdpi: 96,
  xxhdpi: 144,
  xxxhdpi: 192,
};

/** Matches the dark square background in the custom launcher art. */
const ICON_BACKGROUND = '#1a1a1a';

const splashSizes = {
  mdpi: 288,
  hdpi: 432,
  xhdpi: 576,
  xxhdpi: 864,
  xxxhdpi: 1152,
};

async function writeImage(relativePath, buffer) {
  const out = path.join(androidRes, relativePath);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, buffer);
}

async function resize(sourcePath, width, height, format) {
  const { source } = await generateImageAsync(
    { projectRoot: root },
    {
      src: sourcePath,
      width,
      height,
      resizeMode: 'contain',
      backgroundColor: ICON_BACKGROUND,
      format,
    },
  );
  return source;
}

async function main() {
  if (!fs.existsSync(source)) {
    throw new Error(`Icon source not found: ${source}`);
  }

  const masterPng = await resize(source, 1024, 1024, 'png');
  fs.writeFileSync(path.join(root, 'assets', 'images', 'icon.png'), masterPng);

  for (const [density, size] of Object.entries(launcherSizes)) {
    const launcher = await resize(source, size, size, 'webp');
    const foreground = await resize(source, size, size, 'webp');
    await writeImage(`mipmap-${density}/ic_launcher.webp`, launcher);
    await writeImage(`mipmap-${density}/ic_launcher_round.webp`, launcher);
    await writeImage(`mipmap-${density}/ic_launcher_foreground.webp`, foreground);
  }

  for (const [density, size] of Object.entries(splashSizes)) {
    const splash = await resize(source, size, size, 'png');
    await writeImage(`drawable-${density}/splashscreen_logo.png`, splash);
  }

  const colorsPath = path.join(androidRes, 'values', 'colors.xml');
  if (fs.existsSync(colorsPath)) {
    let colors = fs.readFileSync(colorsPath, 'utf8');
    const bg = ICON_BACKGROUND;
    colors = colors.replace(/splashscreen_background">[^<]+/, `splashscreen_background">${bg}`);
    colors = colors.replace(/iconBackground">[^<]+/, `iconBackground">${bg}`);
    fs.writeFileSync(colorsPath, colors);
  }

  console.log(`Synced Android launcher + splash icons from ${source}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
