const fs = require('node:fs/promises');
const path = require('node:path');
const icons = path.resolve(__dirname, '../icons');
const playwright = require(process.env.DISCORDIA_PLAYWRIGHT || 'playwright');
const sizes = [16, 32, 48, 64, 128, 192, 256, 512];

async function main() {
  const symbol = await fs.readFile(path.join(icons, 'discordia-symbol.svg'), 'utf8');
  const browser = await playwright.chromium.launch({ executablePath: process.env.DISCORDIA_EDGE, headless: true });
  const frames = new Map();
  try {
    const page = await browser.newPage();
    async function render(size, svg, filename) {
      await page.setViewportSize({ width: size, height: size });
      await page.setContent('<style>html,body{margin:0}svg{display:block;width:100vw;height:100vh}</style>' + svg);
      return page.screenshot({ path: path.join(icons, filename), omitBackground: true });
    }
    for (const size of sizes) frames.set(size, await render(size, symbol, 'discordia-' + size + '.png'));
    const maskable = symbol.replace('viewBox="0 0 64 64">', 'viewBox="0 0 64 64"><path fill="#09090B" d="M0 0h64v64H0z"/><g transform="translate(10 10) scale(.6875)">').replace('</svg>', '</g></svg>');
    await render(512, maskable, 'icon-maskable-512.png');
  } finally { await browser.close(); }
  for (const size of [192, 512]) await fs.writeFile(path.join(icons, 'icon-' + size + '.png'), frames.get(size));
  const entries = [16, 32, 48, 64, 128, 256];
  const header = Buffer.alloc(6 + entries.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  let offset = header.length;
  for (const [index, size] of entries.entries()) {
    const entry = 6 + index * 16;
    const length = frames.get(size).length;
    header[entry] = header[entry + 1] = size % 256;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += length;
  }
  await fs.writeFile(path.join(icons, 'discordia.ico'), Buffer.concat([header, ...entries.map(size => frames.get(size))]));
  await fs.writeFile(path.join(icons, 'icon.svg'), symbol);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
