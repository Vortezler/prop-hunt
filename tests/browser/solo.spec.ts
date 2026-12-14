import { expect, test } from '@playwright/test';

// Solo play from the start page: the tab hosts and bots fill the other seats.
const base = 'http://127.0.0.1:5178/prop-hunt/';

test('solo play against bots from the start page', async ({ page }) => {
  await page.goto(base);
  await expect(page.locator('.panel.landing')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open Game Hub' })).toBeVisible();
  await page.getByLabel('Your name').fill('Ana');
  await page.getByLabel('Computer players').selectOption('4');
  await page.getByRole('button', { name: 'Play against bots' }).click();

  await expect(page.locator('.roster li')).toHaveCount(5);
  await expect(page.locator('.roster')).toContainText('Ana');
  await expect(page.locator('.roster')).toContainText('(bot)');
  await page.selectOption('#setup-map', 'school');
  await page.click('#setup-start');
  await expect.poll(() => page.evaluate(() => (window as any).propHunt.client?.phase)).toBe('hiding');

  // Round 1: you seek. The bots walk to their spots and copy something during hiding.
  await expect.poll(() => page.evaluate(() => (window as any).propHunt.host.state.players
    .filter((p: any) => p.seat > 1 && p.disguise).length), { timeout: 40000 }).toBe(4);

  // Round 2: a bot seeks and you hide. Skip ahead and make sure the bot moves and acts.
  await page.evaluate(() => { const st = (window as any).propHunt.host.state; st.round.endsAt = st.now; });
  await expect.poll(() => page.evaluate(() => (window as any).propHunt.client?.phase)).toBe('seeking');
  await page.evaluate(() => { const st = (window as any).propHunt.host.state; st.round.endsAt = st.now; });
  await expect.poll(() => page.evaluate(() => (window as any).propHunt.host.state.round.index), { timeout: 20000 }).toBe(1);
  await page.evaluate(() => { const st = (window as any).propHunt.host.state; if (st.phase === 'roundEnd') st.round.endsAt = st.now; });
  await expect.poll(() => page.evaluate(() => (window as any).propHunt.host.state.phase), { timeout: 15000 }).toBe('hiding');
  await page.evaluate(() => { const st = (window as any).propHunt.host.state; st.round.endsAt = st.now; });
  await expect.poll(() => page.evaluate(() => (window as any).propHunt.client?.phase)).toBe('seeking');
  const seeker = () => page.evaluate(() => { const st = (window as any).propHunt.host.state; const p = st.players.find((q: any) => q.seat === st.round.seekerSeat); return [p.x, p.y]; });
  const start = await seeker();
  await expect.poll(async () => { const [x, y] = await seeker(); return Math.hypot(x - start[0], y - start[1]); }, { timeout: 10000 }).toBeGreaterThan(64);

  // Leaving returns to the start page.
  await page.evaluate(() => (window as any).propHunt.leave());
  await expect(page.locator('.panel.landing')).toBeVisible();
  await expect(page.getByLabel('Your name')).toHaveValue('Ana');
});
