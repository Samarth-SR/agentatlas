// Records the Judge-mode walkthrough against a server on :3101 (LLM_PROVIDER=gemini, no key).
const { chromium } = require('@playwright/test');
const fs = require('fs'), path = require('path');
const dir = __dirname;
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: path.join(dir, 'tmp'), size: { width: 1440, height: 900 } } });
  const page = await ctx.newPage();
  await page.goto('http://localhost:3101/');
  await page.getByText(/toxic flows/).first().waitFor();
  await page.waitForTimeout(3500);
  await page.screenshot({ path: path.join(dir, 'landing.png') });
  await page.mouse.move(700, 300, { steps: 15 });
  await page.getByRole('button', { name: 'Judge mode', exact: true }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByText('VERIFIED').first().waitFor({ timeout: 90000 });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: path.join(dir, 'attack.png') });
  await dlg.getByText('BLOCKED').first().waitFor({ timeout: 90000 });
  await page.waitForTimeout(5000);
  await page.screenshot({ path: path.join(dir, 'blocked.png') });
  await dlg.getByText('Step 6/6').waitFor({ timeout: 120000 });
  await page.waitForTimeout(5000);
  const v = page.video();
  await ctx.close();
  fs.copyFileSync(await v.path(), path.join(dir, 'agentatlas-demo.webm'));
  fs.rmSync(path.join(dir, 'tmp'), { recursive: true, force: true });
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
