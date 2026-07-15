import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '..');
const sourceRoot = path.join(root, 'node_modules', 'lucide-static', 'icons');
const svgOutput = path.join(root, 'miniprogram', 'assets', 'icons', 'svg');
const pngOutput = path.join(root, 'miniprogram', 'assets', 'icons');

const icons = {
  'alert-circle': 'circle-alert',
  'calendar-clock': 'calendar-clock',
  'chevron-left': 'chevron-left',
  'chevron-right': 'chevron-right',
  'circle-check': 'circle-check',
  'clock-3': 'clock-3',
  'file-text': 'file-text',
  'headset': 'headset',
  'heart': 'heart',
  'home': 'house',
  'map-pin': 'map-pin',
  'minus': 'minus',
  'package-check': 'package-check',
  'phone': 'phone',
  'plus': 'plus',
  'receipt-text': 'receipt-text',
  'refresh-cw': 'refresh-cw',
  'search': 'search',
  'settings': 'settings',
  'shield-check': 'shield-check',
  'shopping-basket': 'shopping-basket',
  'store': 'store',
  'trash-2': 'trash-2',
  'user-round': 'user-round',
  'utensils': 'utensils',
  'x': 'x',
};

const colors = {
  green: '#173D32',
  red: '#C94A32',
  muted: '#81786B',
  paper: '#FFFDF8',
};

await mkdir(svgOutput, { recursive: true });
await mkdir(pngOutput, { recursive: true });

for (const [icon, source] of Object.entries(icons)) {
  const sourcePath = path.join(sourceRoot, `${source}.svg`);
  const raw = await readFile(sourcePath, 'utf8');
  await cp(sourcePath, path.join(svgOutput, `${icon}.svg`));
  const green = raw.replaceAll('currentColor', colors.green);
  await sharp(Buffer.from(green)).resize(48, 48).png().toFile(path.join(pngOutput, `${icon}.png`));
  for (const [variant, color] of Object.entries(colors)) {
    const colored = raw.replaceAll('currentColor', color);
    await sharp(Buffer.from(colored)).resize(48, 48).png().toFile(path.join(pngOutput, `${icon}-${variant}.png`));
  }
}

await writeFile(
  path.join(pngOutput, 'LICENSE.txt'),
  'Lucide icons, ISC License. Source package: lucide-static. https://lucide.dev/license\n',
  'utf8',
);
