const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { once } = require('node:events');
const path = require('node:path');
const { chromium } = require(process.env.DISCORDIA_PLAYWRIGHT || 'playwright');
const packageDir = path.resolve(process.env.DISCORDIA_PREVIEW_DIR || path.join(__dirname, '../bin/discordia-beta-local'));
const server = require(path.join(packageDir, 'abrir.cjs'));

async function main() {
  if (!server.listening) await once(server, 'listening');
  const captures = path.join(packageDir, 'capturas');
  await fs.mkdir(captures, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.DISCORDIA_EDGE, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    const errors = [];
    const external = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      if (new URL(route.request().url()).hostname === '127.0.0.1') return route.continue();
      external.push(route.request().url());
      return route.abort();
    });
    const base = 'http://127.0.0.1:41739/';
    const nav = page.getByRole('navigation', { name: 'Telas de demonstração' });
    const representative = process.argv.includes('--representativas');
    const selected = new Set(['02-comunidade', '05-transmissao-sintetica', '07-mobile']);
    const capture = filename => {
      if (!representative || selected.has(filename)) {
        return page.screenshot({ path: path.join(captures, filename+'.png'), animations: 'disabled' });
      }
    };

    await page.goto(base+'?login');
    await page.locator('#auth').waitFor();
    assert.equal(await page.title(), 'DISCÓRDIA');
    await capture('01-login');
    await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
    await page.locator('#un').waitFor();
    assert.equal(await page.locator('#invite-code').count(),0);

    await page.goto(base);
    await page.locator('.community-chat #mmsg-9').waitFor();
    await capture('02-comunidade');
    await nav.getByRole('button',{ name: 'Amigos', exact: true }).click();
    await page.getByRole('button',{ name: 'Abrir perfil de Nina' }).waitFor();
    await capture('08-amigos');
    await page.getByRole('button',{ name: 'Abrir perfil de Nina' }).click();
    await page.getByText('Design, café e sessões de desenho.', { exact: true }).waitFor();
    await capture('03-perfil');
    await page.keyboard.press('Escape');
    await page.getByRole('button',{ name: 'Mensagem', exact: true }).first().click();
    await page.locator('.dm-head').waitFor();
    await capture('04-conversa');

    await nav.getByRole('button',{ name: 'Chamada', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.screen-share-tile video')?.videoWidth === 640);
    await capture('05-transmissao-sintetica');
    await nav.getByRole('button',{ name: 'Configurações', exact: true }).click();
    await page.getByRole('dialog',{ name: 'Configurações da DISCÓRDIA' }).waitFor();
    await capture('06-configuracoes');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base);
    await page.locator('.community-chat #mmsg-9').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await capture('07-mobile');
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log('PASS: capturas em Edge, sem rede externa ou erros JavaScript.');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => server.close());
