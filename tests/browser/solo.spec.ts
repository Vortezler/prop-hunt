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
  // You hide this round: switching disguise while seeking has a 5 s cooldown.
  const spot = await page.evaluate(() => {
    const s = (window as any).propHunt; const st = s.host.state; const map = st.maps(st.round.map);
    for (let ty = 1; ty < 29; ty++) for (let tx = 1; tx < 39; tx++) {
      const cx = (tx + 0.5) * 32, cy = (ty + 0.5) * 32;
      if ('#w'.includes(map.def.grid[ty][tx]) || map.props.some((p: any) => Math.abs(p.x - cx) < 32 && Math.abs(p.y - cy) < 32 && p.type.solid)) continue;
      const near = map.props.filter((p: any) => p.type.disguisable && Math.hypot(p.x - cx, p.y - cy) <= 40);
      const kinds = [...new Set(near.map((p: any) => p.type.id))];
      if (kinds.length >= 2 && !map.props.some((p: any) => Math.abs(p.x - cx) < 16 && Math.abs(p.y - cy) < 16)) {
        const me = st.players.find((p: any) => p.seat === 1);
        me.x = cx; me.y = cy;
        me.disguise = map.disguisable.find((k: string) => !kinds.includes(k));
        return kinds;
      }
    }
    return null;
  });
  expect(spot).not.toBeNull();
  await page.locator('#game canvas').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await expect(page.locator('.hud-hint')).toContainText('Press E to copy', { timeout: 5000 });
  await page.keyboard.press('KeyE');
  await expect.poll(() => page.evaluate(k => k.includes((window as any).propHunt.host.state.players[0].disguise), spot!)).toBe(true);
  await expect(page.locator('.hud-hint')).toContainText('Switch again in', { timeout: 5000 });
  const first = await page.evaluate(() => (window as any).propHunt.host.state.players[0].disguise);
  expect(spot).toContain(first);
  await page.keyboard.press('KeyE'); // still cooling down: nothing changes
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as any).propHunt.host.state.players[0].disguise)).toBe(first);
  await expect(page.locator('.hud-hint')).toContainText('Press E to copy', { timeout: 7000 });
  await page.keyboard.press('KeyE');
  await expect.poll(() => page.evaluate(() => (window as any).propHunt.host.state.players[0].disguise)).not.toBe(first);

  const seeker = () => page.evaluate(() => { const st = (window as any).propHunt.host.state; const p = st.players.find((q: any) => q.seat === st.round.seekerSeat); return [p.x, p.y]; });
  const start = await seeker();
  await expect.poll(async () => { const [x, y] = await seeker(); return Math.hypot(x - start[0], y - start[1]); }, { timeout: 10000 }).toBeGreaterThan(64);

  // Leaving returns to the start page.
  await page.evaluate(() => (window as any).propHunt.leave());
  await expect(page.locator('.panel.landing')).toBeVisible();
  await expect(page.getByLabel('Your name')).toHaveValue('Ana');
});
