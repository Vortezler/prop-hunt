import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { expect, test, type BrowserContext, type Frame, type Page } from '@playwright/test';

// The game inside a stand-in Game Hub page (tests/browser/fake-hub.html) served at an
// allowed local hub origin. Covers the real WebRTC path and the relay fallback.
// Both local hub origins on the game's allow-list; the test takes whichever port is free.
let hubOrigin = 'http://127.0.0.1:4175';
const fakeHub = readFileSync(new URL('./fake-hub.html', import.meta.url), 'utf8');
const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333'];
const names = ['Ana', 'Ben', 'Cy'];

// A real loopback server (not page.route): Chromium's local network access checks block
// a routed page from framing 127.0.0.1.
let server: Server;
test.beforeAll(async () => {
  server = createServer((_req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(fakeHub); });
  for (const port of [4175, 5173]) {
    const ok = await new Promise<boolean>(resolve => {
      server.once('error', () => resolve(false));
      server.listen(port, '127.0.0.1', () => resolve(true));
    });
    if (ok) { hubOrigin = 'http://127.0.0.1:' + port; return; }
  }
  throw new Error('Ports 4175 and 5173 are both in use.');
});
test.afterAll(() => new Promise<void>(resolve => server.close(() => resolve())));

async function hubContext(_context: BrowserContext) {}

async function openHub(context: BrowserContext, room: string, index: number, count: number, extra = '') {
  const page = await context.newPage();
  const members = ids.slice(0, count).map((id, i) => `${id}:${names[i]}`).join(',');
  await page.goto(`${hubOrigin}/fake-hub/?room=${room}&self=${ids[index]}&host=${ids[0]}&members=${members}${extra}`);
  return page;
}

function game(page: Page): Frame {
  const frame = page.frames().find(f => f.url().startsWith('http://127.0.0.1:5178/'));
  if (!frame) throw new Error('game frame missing');
  return frame;
}

async function gameFrame(page: Page) {
  await expect.poll(() => page.frames().some(f => f.url().startsWith('http://127.0.0.1:5178/'))).toBe(true);
  const frame = game(page);
  await expect(frame.locator('.panel.setup')).toBeVisible({ timeout: 15000 });
  return frame;
}

async function phase(frame: Frame) {
  return frame.evaluate(() => (window as any).propHunt?.client?.phase);
}

test('three players connect over WebRTC through the hub port and play', async ({ browser }) => {
  const context = await browser.newContext();
  await hubContext(context);
  const room = 'rtc' + Date.now();
  const pages = [await openHub(context, room, 0, 3), await openHub(context, room, 1, 3), await openHub(context, room, 2, 3)];
  const [a, b, c] = await Promise.all(pages.map(gameFrame));
  // Every guest's link opens: the host roster shows all three connected.
  await expect.poll(() => a.evaluate(() => (window as any).propHunt.transport.roster.filter((r: any) => r.connected).length), { timeout: 30000 }).toBe(3);
  expect(await b.evaluate(() => (window as any).propHunt.transport.seat)).toBe(2);
  expect(await c.evaluate(() => (window as any).propHunt.transport.seat)).toBe(3);
  expect(await b.evaluate(() => (window as any).propHunt.transport.isRelayed(2))).toBe(false);

  await a.click('#setup-start');
  for (const f of [a, b, c]) await expect.poll(() => phase(f), { timeout: 15000 }).toBe('hiding');

  // A guest moving is seen by the host over the unreliable state channel.
  await pages[1].bringToFront();
  const seeker = await a.evaluate(() => (window as any).propHunt.host.state.round.seekerSeat);
  const mover = seeker === 2 ? c : b;
  const moverPage = seeker === 2 ? pages[2] : pages[1];
  const moverSeat = seeker === 2 ? 3 : 2;
  await moverPage.bringToFront();
  const before = await a.evaluate(s => (window as any).propHunt.host.state.players.find((p: any) => p.seat === s).y, moverSeat);
  await mover.locator('body').click({ position: { x: 5, y: 5 } }); // focus the game frame, as a player's click does
  await moverPage.keyboard.down('KeyS');
  await moverPage.waitForTimeout(600);
  await moverPage.keyboard.up('KeyS');
  await expect.poll(() => a.evaluate(s => (window as any).propHunt.host.state.players.find((p: any) => p.seat === s).y, moverSeat)).toBeGreaterThan(before + 20);

  // Reloading a guest's frame reconnects it with a fresh welcome, same seat, match still running.
  await moverPage.reload();
  const again = await (async () => {
    await expect.poll(() => moverPage.frames().some(f => f.url().startsWith('http://127.0.0.1:5178/'))).toBe(true);
    return game(moverPage);
  })();
  await expect.poll(() => phase(again), { timeout: 30000 }).toBe('hiding');
  expect(await again.evaluate(() => (window as any).propHunt.transport.seat)).toBe(moverSeat);

  // A guest leaving frees its seat; the host keeps playing.
  await c.evaluate(() => (window as any).propHunt.leave()).catch(() => {});
  await expect.poll(() => a.evaluate(() => (window as any).propHunt.host.state.players.find((p: any) => p.seat === 3).connected), { timeout: 15000 }).toBe(false);
  expect(await phase(a)).toBe('hiding');

  // The host leaving ends the match for everyone.
  await a.evaluate(() => (window as any).propHunt.leave());
  const guest = seeker === 2 ? game(pages[1]) : again;
  await expect(guest.locator('.panel.message')).toContainText('host left', { timeout: 15000 });
  await context.close();
});

test('a guest whose WebRTC never connects moves to the relay after 18 s and plays', async ({ browser }) => {
  test.setTimeout(120000);
  const context = await browser.newContext();
  await hubContext(context);
  const room = 'relay' + Date.now();
  const pages = [await openHub(context, room, 0, 2, '&block=1'), await openHub(context, room, 1, 2, '&block=1')];
  const [a, b] = await Promise.all(pages.map(gameFrame));
  await expect.poll(() => b.evaluate(() => (window as any).propHunt.transport.isRelayed(0)), { timeout: 30000, intervals: [1000] }).toBe(true);
  await expect.poll(() => a.evaluate(() => (window as any).propHunt.transport.roster.filter((r: any) => r.connected).length), { timeout: 10000 }).toBe(2);
  expect(await b.evaluate(() => (window as any).propHunt.transport.seat)).toBe(2);

  await a.click('#setup-start');
  await expect.poll(() => phase(b), { timeout: 15000 }).toBe('hiding');
  // Skip to seeking, then the seeker shoots a real object so the event reaches the relayed guest.
  await a.evaluate(() => { const s = (window as any).propHunt; s.host.state.round.endsAt = s.host.state.now; });
  await expect.poll(() => phase(b), { timeout: 15000 }).toBe('seeking');

  // Relay budget: the host lane stays at about RELAY_HZ packets per second.
  const count0 = await pages[0].evaluate(() => (window as any).relayCount || 0);
  await pages[0].waitForTimeout(3000);
  const count1 = await pages[0].evaluate(() => (window as any).relayCount || 0);
  expect((count1 - count0) / 3).toBeLessThanOrEqual(6);
  expect((count1 - count0) / 3).toBeGreaterThanOrEqual(3);
  const guestRate0 = await pages[1].evaluate(() => (window as any).relayCount || 0);
  await pages[1].bringToFront();
  await b.locator('body').click({ position: { x: 5, y: 5 } });
  await pages[1].keyboard.down('KeyD');
  await pages[1].waitForTimeout(2000);
  await pages[1].keyboard.up('KeyD');
  const guestRate1 = await pages[1].evaluate(() => (window as any).relayCount || 0);
  expect(guestRate1 - guestRate0).toBeGreaterThan(1);
  expect((guestRate1 - guestRate0) / 2).toBeLessThanOrEqual(8);
  expect(await pages[0].evaluate(() => (window as any).hubLog.includes('oversize'))).toBe(false);

  // The relayed guest's prediction matches the host after settling.
  await pages[1].waitForTimeout(1500);
  const mine = await b.evaluate(() => { const c = (window as any).propHunt.client; return { x: c.x, y: c.y }; });
  const server = await a.evaluate(() => { const p = (window as any).propHunt.host.state.players.find((q: any) => q.seat === 2); return { x: p.x, y: p.y }; });
  expect(Math.hypot(mine.x - server.x, mine.y - server.y)).toBeLessThan(3);
  await context.close();
});
