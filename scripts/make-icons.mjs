// Génère les icônes PNG de l'application à partir d'un dessin HTML (Playwright préinstallé ou installé à part).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // disponible globalement (NODE_PATH)
import { readFileSync, writeFileSync } from 'node:fs';

const font = readFileSync('node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff2').toString('base64');
const html = (size, pad) => `<html><head><style>
@font-face{font-family:C;src:url(data:font/woff2;base64,${font})}
html,body{margin:0;width:${size}px;height:${size}px;background:#121212}
.w{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#F6F3EE;font-family:C}
.m{font-size:${size * 0.42 * pad}px;letter-spacing:${size * 0.01}px;line-height:1;margin-top:${size * 0.02}px}
.l{width:${size * 0.2 * pad}px;height:${Math.max(1, size * 0.006)}px;background:#B8AB9B;margin-top:${size * 0.04 * pad}px}
</style></head><body><div class="w"><div class="m">MS</div><div class="l"></div></div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, pad] of [['icon-192', 192, 1], ['icon-512', 512, 1], ['icon-512-maskable', 512, 0.78], ['apple-touch-icon', 180, 1]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(html(size, pad));
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `public/icons/${name}.png` });
}
await browser.close();
writeFileSync('public/icons/icon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#121212"/><text x="32" y="41" text-anchor="middle" font-family="Georgia,serif" font-size="26" fill="#F6F3EE" letter-spacing="1">MS</text><rect x="25" y="47" width="14" height="1" fill="#B8AB9B"/></svg>`);
console.log('icônes générées');
