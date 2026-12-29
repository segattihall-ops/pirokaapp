// City progress proof: /app/referrals as the fixture viewer, Dallas,
// phone viewport. Usage: node proof-city-progress.mjs <block.png> <page.png>
// Local app on :3100; external traffic goes through the relay (pv-proof pattern).
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { createRequire } from 'node:module';
const OUT_BLOCK = process.argv[2];
const OUT_PAGE = process.argv[3];
if (!OUT_BLOCK || !OUT_PAGE) { console.error('usage: node proof-city-progress.mjs <block.png> <page.png>'); process.exit(2); }
const { cookie } = JSON.parse(fs.readFileSync('/tmp/cityproof/cookie.json', 'utf8'));
setTimeout(() => { console.log('WATCHDOG EXIT'); process.exit(3); }, 3 * 60 * 1000);

const PROXY = new URL(process.env.https_proxy);
const pauth = 'Basic ' + Buffer.from(decodeURIComponent(PROXY.username) + ':' + decodeURIComponent(PROXY.password)).toString('base64');
const relay = http.createServer();
relay.on('connect', (req, clientSocket, head) => {
  const upstream = net.connect(Number(PROXY.port), PROXY.hostname, () => {
    upstream.write(`CONNECT ${req.url} HTTP/1.1\r\nHost: ${req.url}\r\nProxy-Authorization: ${pauth}\r\nProxy-Connection: keep-alive\r\n\r\n`);
  });
  let buf = Buffer.alloc(0);
  const onData = (d) => {
    buf = Buffer.concat([buf, d]);
    const idx = buf.indexOf('\r\n\r\n');
    if (idx === -1) return;
    upstream.off('data', onData);
    const header = buf.slice(0, idx).toString();
    const rest = buf.slice(idx + 4);
    if (/ 200 /.test(header)) {
      clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (rest.length) clientSocket.write(rest);
      if (head && head.length) upstream.write(head);
      upstream.pipe(clientSocket); clientSocket.pipe(upstream);
    } else { clientSocket.destroy(); upstream.destroy(); }
  };
  upstream.on('data', onData);
  upstream.on('error', () => clientSocket.destroy());
  clientSocket.on('error', () => upstream.destroy());
});
await new Promise((r) => relay.listen(18084, '127.0.0.1', r));

const require = createRequire(process.env.HOME + '/workspace/piroka-build-dec19/package.json');
const { chromium } = require('playwright');
const browser = await chromium.launch({
  proxy: { server: 'http://127.0.0.1:18084', bypass: 'localhost,127.0.0.1' },
  args: ['--use-gl=swiftshader'],
});
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, ignoreHTTPSErrors: true,
  geolocation: { latitude: 32.7767, longitude: -96.7970, accuracy: 30 }, permissions: ['geolocation'],
});
await ctx.addCookies([
  { name: 'sb-vgnqwdpsoosgatvrqvuo-auth-token', value: cookie, domain: 'localhost', path: '/' },
  { name: 'piroka_age_ack', value: '1', domain: 'localhost', path: '/' },
]);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto('http://localhost:3100/app/referrals', { waitUntil: 'domcontentloaded', timeout: 90000 });
await page.waitForSelector('section[aria-label="Your city opening progress"]', { timeout: 60000 });
await page.waitForTimeout(1500);
const block = page.locator('section[aria-label="Your city opening progress"]');
const probe = await block.evaluate((el) => ({
  text: el.innerText,
  bar: el.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow'),
  links: [...el.querySelectorAll('a')].map((a) => a.getAttribute('href')),
}));
console.log('probe:', JSON.stringify(probe));
console.log('pageerrors:', errors.length, errors.slice(0, 3).join(' | '));
await block.scrollIntoViewIfNeeded();
await page.waitForTimeout(600);
await block.screenshot({ path: OUT_BLOCK });
await page.screenshot({ path: OUT_PAGE, fullPage: true });
console.log('saved', OUT_BLOCK, OUT_PAGE);
await browser.close().catch(() => {});
relay.close();
process.exit(0);
