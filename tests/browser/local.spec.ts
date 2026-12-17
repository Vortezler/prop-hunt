import { expect, test, type Page } from '@playwright/test';

// Three local tabs (BroadcastChannel transport) play a Rotate match: one round on
// each map. Test hooks on window.propHunt fast-forward timers on the host.
const base = 'http://127.0.0.1:5178/prop-hunt/';

async function open(page: Page, query: string) {
  await page.goto(base + '?dev=local&' + query);
  await expect(page.locator('.panel.setup')).toBeVisible();
}

async function host<T>(page: Page, fn: string): Promise<T> {
  return page.evaluate(fn) as Promise<T>;
}

const skipTimer = `(() => { const s = window.propHunt; s.host.state.round.endsAt = s.host.state.now; })()`;

async function waitPhase(page: Page, phase: string) {
  await expect.poll(() => page.evaluate(() => (window as any).propHunt.client?.phase), { timeout: 15000 }).toBe(phase);
}

test('three tabs play a full Rotate match: found, survive, and health rounds', async ({ browser }) => {
  const context = await browser.newContext();
  const room = 'pw' + Date.now();
  const [a, b, c] = [await context.newPage(), await context.newPage(), await context.newPage()];
  await open(a, `host=1&room=${room}&name=Ana`);
  await open(b, `room=${room}&name=Ben`);
  await open(c, `room=${room}&name=Cy`);
  await expect(a.locator('.roster li')).toHaveCount(3);
  await a.selectOption('#setup-map', 'rotate');
  await a.selectOption('#setup-length', 'short');
  await a.click('#setup-start');
  for (const page of [a, b, c]) await waitPhase(page, 'hiding');

  // Rotate: each round on a different map, in a shuffled order.
  const maps = [await host<string>(a, `window.propHunt.host.state.round.map`)];
  // Round 1: Ana seeks and finds both hiders.
  await host(a, skipTimer);
  await waitPhase(b, 'seeking');
  const found = await host<number>(a, `(async () => {
    const s = window.propHunt; const st = s.host.state; const seeker = st.players.find(p => p.seat === 1);
    let n = 0;
    for (const seat of [2, 3]) {
      const h = st.players.find(p => p.seat === seat);
      seeker.x = h.x - 60; seeker.y = h.y;
      st.lastShotAt = {};
      s.sendAction({ t: 'shoot', aim: 0, id: seat });
      if (h.found) n++;
    }
    return n;
  })()`);
  expect(found).toBe(2);
  await waitPhase(c, 'roundEnd');
  await expect(b.locator('.banner')).toContainText('found everyone');

  // Round 2: Ben seeks, time runs out, hiders survive.
  await host(a, skipTimer);
  await waitPhase(b, 'hiding');
  maps.push(await host<string>(a, `window.propHunt.host.state.round.map`));
  expect(await host(a, `window.propHunt.host.state.round.seekerSeat`)).toBe(2);
  // The seeker sees the whole bare map while hiders hide: zoomed out, no players drawn.
  await expect(b.locator('.map-preview')).toBeVisible();
  const scene = `window.propHunt.game.scene.getScene('Match')`;
  await expect.poll(() => b.evaluate(`${scene}.cameras.main.zoom < ${scene}.baseZoom * 0.9`)).toBe(true);
  expect(await b.evaluate(`[...${scene}.sprites.values()].some(s => s.body.visible)`)).toBe(false);
  await host(a, skipTimer);
  await waitPhase(a, 'seeking');
  await expect(b.locator('.map-preview')).toBeHidden();
  await host(a, skipTimer);
  await waitPhase(c, 'roundEnd');
  expect(await host(a, `window.propHunt.host.state.round.result`)).toBe('timer');
  // Time ran out: everyone, the seeker included, sees the two hiders outlined on the zoomed-out map.
  await expect.poll(() => b.evaluate(`${scene}.revealed.slice().sort()`)).toEqual([1, 3]);
  await expect.poll(() => b.evaluate(`${scene}.cameras.main.zoom < ${scene}.baseZoom * 0.9`)).toBe(true);
  await expect(b.locator('.hud-hint')).toContainText('Outlined in red');

  // Round 3: Cy seeks and loses all health on real objects.
  await host(a, skipTimer);
  await waitPhase(c, 'hiding');
  maps.push(await host<string>(a, `window.propHunt.host.state.round.map`));
  expect(new Set(maps).size).toBe(3);
  await host(a, skipTimer);
  await waitPhase(c, 'seeking');
  await host(a, `(() => {
    const s = window.propHunt; const st = s.host.state; const seeker = st.players.find(p => p.seat === 3);
    const map = st.maps(st.round.map);
    const free = (x, y) => !'#w'.includes(map.def.grid[y][x]) && !map.props.some(q => Math.floor(q.x / 32) === x && Math.floor(q.y / 32) === y);
    const crate = map.props.find(p => p.type.w === 1 && p.type.h === 1 && free(Math.floor(p.x / 32) - 1, Math.floor(p.y / 32)));
    seeker.x = crate.x - 32; seeker.y = crate.y;
    for (const p of st.players) if (p.seat !== 3) { p.x = 50 * 32; p.y = 0; }
    st.round.seekerHealth = 5;
  })()`);
  // Cy clicks toward the crate through their own page.
  const shot = await c.evaluate(async () => {
    const s = (window as any).propHunt;
    s.sendAction({ t: 'shoot', aim: 0, id: 99 });
    await new Promise(r => setTimeout(r, 400));
    return s.client.round.hp;
  });
  expect(shot).toBe(0);
  await waitPhase(a, 'roundEnd');
  expect(await host(a, `window.propHunt.host.state.round.result`)).toBe('health');

  // Match end: results on every tab.
  await host(a, skipTimer);
  for (const page of [a, b, c]) await expect(page.locator('.panel.results')).toBeVisible({ timeout: 10000 });
  const scores = await host<number[]>(a, `window.propHunt.host.state.players.map(p => p.score)`);
  // Ana: 2 finds + 2 bonus, then survived rounds 2 and 3 (+2, +2). Ben and Cy survive two rounds each.
  expect(scores).toEqual([8, 2, 2]);
  await context.close();
});

test('Infection: a found hider becomes a seeker with 20 bullets; the last hider wins', async ({ browser }) => {
  const context = await browser.newContext();
  const room = 'pw-inf' + Date.now();
  const [a, b, c, d] = [await context.newPage(), await context.newPage(), await context.newPage(), await context.newPage()];
  await open(a, `host=1&room=${room}&name=Ana`);
  await open(b, `room=${room}&name=Ben`);
  await open(c, `room=${room}&name=Cy`);
  await open(d, `room=${room}&name=Dee`);
  await expect(a.locator('.roster li')).toHaveCount(4);
  await a.selectOption('#setup-mode', 'infection');
  await expect(a.locator('.panel.setup')).toContainText('last hider standing wins');
  await a.selectOption('#setup-length', 'short');
  await a.click('#setup-start');
  for (const page of [a, b, c, d]) await waitPhase(page, 'hiding');
  await host(a, skipTimer);
  await waitPhase(b, 'seeking');
  await expect(a.locator('.hud-ammo')).toHaveText('Bullets 20 / 20');
  await expect(a.locator('.hud-health')).toBeHidden();

  // Ana finds Ben: Ben turns into a seeker on the spot.
  await host(a, `(() => {
    const s = window.propHunt; const st = s.host.state;
    const ana = st.players.find(p => p.seat === 1), ben = st.players.find(p => p.seat === 2);
    ana.x = ben.x - 60; ana.y = ben.y;
    s.sendAction({ t: 'shoot', aim: 0, id: 1 });
  })()`);
  expect(await host(a, `window.propHunt.host.state.players.find(p => p.seat === 2).role`)).toBe('seeker');
  await expect(b.locator('.toast')).toContainText('Now you are a seeker');
  await expect(b.locator('.hud-ammo')).toHaveText('Bullets 20 / 20');
  await expect(b.locator('.hud-hint')).toContainText('join the seekers in a moment');
  await expect(a.locator('.hud-ammo')).toHaveText('Bullets 19 / 20');
  await expect(b.locator('.hud-hint')).toContainText('bullets left', { timeout: 6000 });

  // Ben (a guest) finds Cy, leaving Dee as the last hider.
  await host(a, `(() => {
    const st = window.propHunt.host.state;
    const ben = st.players.find(p => p.seat === 2), cy = st.players.find(p => p.seat === 3);
    ben.x = cy.x - 60; ben.y = cy.y;
  })()`);
  await b.evaluate(() => (window as any).propHunt.sendAction({ t: 'shoot', aim: 0, id: 7 }));
  await waitPhase(d, 'roundEnd');
  expect(await host(a, `window.propHunt.host.state.round.result`)).toBe('lastHider');
  await expect(c.locator('.banner')).toContainText('Dee is the last hider standing and wins!');
  expect(await host(a, `window.propHunt.host.state.players.find(p => p.seat === 4).score`)).toBe(3);
  await context.close();
});

test('a hider drags themselves onto a tile and lands exactly on its centre', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1024, height: 640 } });
  const room = 'pw-drag' + Date.now();
  const [a, b] = [await context.newPage(), await context.newPage()];
  await open(a, `host=1&room=${room}&name=Ana`);
  await open(b, `room=${room}&name=Ben`);
  await expect(a.locator('.roster li')).toHaveCount(2);
  await a.selectOption('#setup-length', 'short');
  await a.click('#setup-start');
  await waitPhase(b, 'hiding');
  // Nudge Ben (a guest hider) off-centre on the host.
  const start = await host<{ x: number; y: number }>(a, `(() => {
    const ben = window.propHunt.host.state.players.find(p => p.seat === 2);
    ben.x += 9; ben.y -= 6; return { x: ben.x, y: ben.y };
  })()`);
  await b.bringToFront();
  await expect(b.locator('.hud-hint')).toContainText('Off-centre', { timeout: 5000 });
  const toScreen = (wx: number, wy: number) => b.evaluate(([x, y]) => {
    const s = (window as any).propHunt; const cam = s.game.scene.getScene('Match').cameras.main;
    const r = s.game.canvas.getBoundingClientRect();
    return { x: (x - cam.worldView.x) * cam.zoom + r.left, y: (y - cam.worldView.y) * cam.zoom + r.top };
  }, [wx, wy]);
  const [from, to] = [await toScreen(start.x, start.y), await toScreen(start.x + 32, start.y)];
  await b.mouse.move(from.x, from.y);
  await b.mouse.down();
  await b.mouse.move(to.x, to.y, { steps: 6 });
  await expect(b.locator('.hud-hint')).toContainText('Drop nearby');
  await b.mouse.up();
  const target = { x: (Math.floor((start.x + 32) / 32) + 0.5) * 32, y: (Math.floor(start.y / 32) + 0.5) * 32 };
  await expect.poll(() => host(a, `(() => { const p = window.propHunt.host.state.players.find(p => p.seat === 2); return [p.x, p.y]; })()`))
    .toEqual([target.x, target.y]);
  await expect(b.locator('.hud-hint')).not.toContainText('Off-centre');
  // Q snaps in place too.
  await host(a, `(() => { const ben = window.propHunt.host.state.players.find(p => p.seat === 2); ben.x += 5; ben.y += 4; })()`);
  await expect(b.locator('.hud-hint')).toContainText('Off-centre', { timeout: 5000 });
  await b.keyboard.press('KeyQ');
  await expect.poll(() => host(a, `(() => { const p = window.propHunt.host.state.players.find(p => p.seat === 2); return [p.x, p.y]; })()`))
    .toEqual([target.x, target.y]);
  await context.close();
});

test('setup offers every mode and map; found players spectate the whole map with the host\'s extra info', async ({ browser }) => {
  const context = await browser.newContext();
  const room = 'pw-spec' + Date.now();
  const [a, b, c] = [await context.newPage(), await context.newPage(), await context.newPage()];
  await open(a, `host=1&room=${room}&name=Ana`);
  await open(b, `room=${room}&name=Ben`);
  await open(c, `room=${room}&name=Cy`);
  await expect(a.locator('.roster li')).toHaveCount(3);
  await expect(a.locator('#setup-mode option')).toHaveCount(6);
  await expect(a.locator('#setup-map option')).toHaveCount(14); // 13 maps and Rotate
  await expect(a.locator('#setup-miss')).toBeHidden();
  await a.selectOption('#setup-mode', 'infection');
  await expect(a.locator('#setup-miss')).toBeVisible();
  await a.selectOption('#setup-mode', 'classic');
  await a.check('#setup-spectators');
  await a.selectOption('#setup-map', 'hotel');
  await a.selectOption('#setup-length', 'short');
  await a.click('#setup-start');
  await waitPhase(b, 'hiding');
  expect(await host(a, `window.propHunt.host.state.round.map`)).toBe('hotel');
  await host(a, skipTimer);
  await waitPhase(b, 'seeking');
  // Ana finds Ben; Ben now spectates.
  await host(a, `(() => {
    const s = window.propHunt; const st = s.host.state;
    const ana = st.players.find(p => p.seat === 1), ben = st.players.find(p => p.seat === 2);
    ana.x = ben.x - 60; ana.y = ben.y;
    s.sendAction({ t: 'shoot', aim: 0, id: 1 });
  })()`);
  const scene = `window.propHunt.game.scene.getScene('Match')`;
  await b.bringToFront();
  await expect.poll(() => b.evaluate(`${scene}.mode`)).toBe('overview');
  await expect.poll(() => b.evaluate(`${scene}.revealed`)).toEqual([3]); // Cy, outlined for the spectator
  await expect(b.locator('.hud-health')).toContainText('Ana: Health 100');
  await expect(b.locator('.hud-hint')).toContainText('outlined in yellow');
  // Cy, still hiding, sees no such thing.
  expect(await c.evaluate(`${scene}.revealed`)).toEqual([]);
  await context.close();
});

test('a guest leaving mid-round does not end the match', async ({ browser }) => {
  const context = await browser.newContext();
  const room = 'pw-leave' + Date.now();
  const [a, b, c] = [await context.newPage(), await context.newPage(), await context.newPage()];
  await open(a, `host=1&room=${room}&name=Ana`);
  await open(b, `room=${room}&name=Ben`);
  await open(c, `room=${room}&name=Cy`);
  await expect(a.locator('.roster li')).toHaveCount(3);
  await a.selectOption('#setup-length', 'short');
  await a.click('#setup-start');
  await waitPhase(c, 'hiding');
  await c.close();
  await expect.poll(() => host(a, `window.propHunt.host.state.players.find(p => p.seat === 3).connected`), { timeout: 15000 }).toBe(false);
  expect(await host(a, `window.propHunt.host.state.phase`)).toBe('hiding');
  await host(a, skipTimer);
  await waitPhase(b, 'seeking');
  await context.close();
});

test('a disguised hider looks identical to the real prop', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 960, height: 544 } });
  const room = 'pw-look' + Date.now();
  const [a, b] = [await context.newPage(), await context.newPage()];
  await open(a, `host=1&room=${room}&name=Ana`);
  await open(b, `room=${room}&name=Ben`);
  await expect(a.locator('.roster li')).toHaveCount(2);
  await a.selectOption('#setup-length', 'short');
  await a.click('#setup-start');
  await waitPhase(a, 'hiding');
  // Put Ben, disguised as a box, on the tile right of a real box on the same floor, then start seeking.
  const spot = await host<{ x: number; y: number }>(a, `(() => {
    const s = window.propHunt; const st = s.host.state; const map = st.maps(st.round.map);
    const box = map.props.find(p => p.type.id === 'box' && p.index > 3 && map.def.grid[Math.floor(p.y/32)][Math.floor(p.x/32)+1] === map.def.grid[Math.floor(p.y/32)][Math.floor(p.x/32)]
      && !map.props.some(q => Math.abs(q.x - p.x - 32) < 20 && Math.abs(q.y - p.y) < 20));
    const ben = st.players.find(p => p.seat === 2);
    ben.x = box.x + 32; ben.y = box.y; ben.disguise = 'box';
    const ana = st.players.find(p => p.seat === 1);
    ana.x = box.x + 32; ana.y = box.y + 32 * 3;
    st.round.endsAt = st.now;
    return { x: box.x, y: box.y };
  })()`);
  await waitPhase(a, 'seeking');
  await host(a, `(() => { const s = window.propHunt; const ana = s.host.state.players.find(p => p.seat === 1); s.client.x = ana.x; s.client.y = ana.y; })()`);
  await a.waitForTimeout(800);
  const view = () => a.evaluate(() => {
    const scene = (window as any).propHunt['game'].scene.getScene('Match');
    const v = scene.cameras.main.worldView;
    return { x: v.x, y: v.y, zoom: scene.cameras.main.zoom };
  });
  await expect.poll(async () => (await view()).zoom).toBe(1); // after the seeker's zoom-in from the map preview
  // Poll until the view settles (interpolation, camera), then the two tiles must match exactly.
  await expect.poll(async () => {
    const cam = await view();
    const clip = (wx: number) => ({ x: Math.round(wx - 16 - cam.x), y: Math.round(spot.y - 16 - cam.y), width: 32, height: 32 });
    const real = await a.screenshot({ clip: clip(spot.x) });
    const fake = await a.screenshot({ clip: clip(spot.x + 32) });
    if (process.env.SAVE_SHOTS) {
      const fs = await import('node:fs');
      fs.writeFileSync('test-results/look-real.png', real);
      fs.writeFileSync('test-results/look-fake.png', fake);
      await a.screenshot({ path: 'test-results/look-full.png' });
    }
    return fake.equals(real);
  }, { timeout: 5000 }).toBe(true);
  await context.close();
});

test('guest movement stays smooth with 150 ms lag and 5% loss', async ({ browser }) => {
  const context = await browser.newContext();
  const room = 'lag' + Date.now();
  const [a, b] = [await context.newPage(), await context.newPage()];
  await open(a, `host=1&room=${room}&name=Ana&lag=150&loss=5`);
  await open(b, `room=${room}&name=Ben&lag=150&loss=5`);
  await expect(a.locator('.roster li')).toHaveCount(2);
  await a.click('#setup-start');
  await waitPhase(b, 'hiding');
  await b.bringToFront();
  const self = () => b.evaluate(() => { const c = (window as any).propHunt.client; return { x: c.x, y: c.y }; });
  const start = await self();
  await b.keyboard.down('KeyS');
  const ys: number[] = [];
  for (let i = 0; i < 12; i++) { await b.waitForTimeout(100); ys.push((await self()).y); }
  await b.keyboard.up('KeyS');
  // Predicted position never jumps backwards while moving.
  for (let i = 1; i < ys.length; i++) expect(ys[i]).toBeGreaterThanOrEqual(ys[i - 1] - 0.5);
  expect(ys[ys.length - 1]).toBeGreaterThan(start.y + 20);
  // After settling, prediction agrees with the host.
  await b.waitForTimeout(1000);
  const mine = await self();
  const server = await a.evaluate(() => { const p = (window as any).propHunt.host.state.players.find((q: any) => q.seat === 2); return { x: p.x, y: p.y }; });
  expect(Math.abs(mine.y - server.y)).toBeLessThan(2);
  expect(Math.abs(mine.x - server.x)).toBeLessThan(2);
});
