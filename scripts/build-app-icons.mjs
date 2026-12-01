// Export install icons from the existing brand logo without redrawing it.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage();
  const logo = 'data:image/png;base64,' + readFileSync('public/aibit-logo.png').toString('base64');
  mkdirSync('public/icons', { recursive: true });
  for (const [filename, size, ratio] of [['app-192.png', 192, .76], ['app-512.png', 512, .76], ['app-maskable-512.png', 512, .56], ['apple-touch-icon.png', 180, .76]]) {
    const data = await page.evaluate(async ({ logo, size, ratio }) => {
      const image = new Image(); image.src = logo; await image.decode();
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
      const context = canvas.getContext('2d'); context.fillStyle = '#ffffff'; context.fillRect(0, 0, size, size);
      const width = size * ratio, height = width * image.height / image.width;
      context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
      return canvas.toDataURL('image/png').split(',')[1];
    }, { logo, size, ratio });
    writeFileSync('public/icons/' + filename, Buffer.from(data, 'base64'));
  }
} finally { await browser.close(); }
