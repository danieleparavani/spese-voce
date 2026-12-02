// Genera le icone PNG dell'app da un disegno SVG, usando Playwright (Chromium).
// Uso: node scripts/icone.mjs
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

// Disco d'inchiostro con il simbolo dell'euro e due onde sonore.
function svg(scala) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#26337A"/>
  <g transform="translate(256 256) scale(${scala}) translate(-256 -256)">
    <path d="M300 168a96 96 0 1 0 0 176" fill="none" stroke="#FFFFFF" stroke-width="40" stroke-linecap="round"/>
    <path d="M136 232h132M136 280h132" stroke="#FFFFFF" stroke-width="34" stroke-linecap="round"/>
    <path d="M352 210a64 64 0 0 1 0 92" fill="none" stroke="#AEBBFF" stroke-width="26" stroke-linecap="round"/>
    <path d="M394 176a112 112 0 0 1 0 160" fill="none" stroke="#AEBBFF" stroke-width="26" stroke-linecap="round" opacity=".7"/>
  </g>
</svg>`;
}

const ICONE = [
  { file: 'icons/icon-192.png', lato: 192, scala: 0.92 },
  { file: 'icons/icon-512.png', lato: 512, scala: 0.92 },
  { file: 'icons/icon-maskable-512.png', lato: 512, scala: 0.72 }, // dentro la zona sicura
  { file: 'icons/apple-touch-icon.png', lato: 180, scala: 0.86 },
];

await mkdir('icons', { recursive: true });
const browser = await chromium.launch();
for (const i of ICONE) {
  const page = await browser.newPage({ viewport: { width: i.lato, height: i.lato } });
  await page.setContent(`<html><body style="margin:0">${svg(i.scala).replace('<svg ', `<svg width="${i.lato}" height="${i.lato}" `)}</body></html>`);
  await page.screenshot({ path: i.file, omitBackground: false });
  await page.close();
  console.log('creata', i.file);
}
await browser.close();
