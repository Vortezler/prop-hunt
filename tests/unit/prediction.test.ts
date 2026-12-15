import { describe, expect, it } from 'vitest';
import { HostSim, type HostLink } from '../../src/sim/host';
import { GameClient } from '../../src/game/client';
import { getMap } from '../../src/maps/index';
import { seededRng } from '../../src/bots/bots';
import type { HostMessage, InputState } from '../../src/shared/types';

/**
 * A guest predicting its own movement over a jittery connection: inputs reach the
 * host in bursts, snapshots arrive a few ticks late. With correct acks the host
 * ends up exactly where the guest predicted, so there is nothing to correct.
 */
function play(burstiness: number, ticks = 450, seed = 5) {
  const rng = seededRng(seed);
  const snaps: { at: number; msg: HostMessage }[] = [];
  let tick = 0;
  const link: HostLink = {
    sendReliable: (seat, msg) => { if (seat === 2 && msg.t === 'welcome') client.welcome(msg); },
    sendState: (seat, msg) => { if (seat === 2) snaps.push({ at: tick + 3, msg }); },
    broadcastRelay: () => {},
    isRelayed: () => false,
  };
  const client = new GameClient(2, 'house');
  const host = new HostSim({ map: 'house', length: 'normal' }, [
    { seat: 1, name: 'Host', connected: true },
    { seat: 2, name: 'Guest', connected: true },
  ], 1, getMap, link, 7);
  host.start(); // seat 1 seeks first, so the guest hides and can move right away
  const outbox: ReturnType<GameClient['inputTick']>[] = [];
  const dirs: Partial<InputState>[] = [{ right: true }, { down: true }, { left: true }, { up: true }, {}, { right: true, down: true }];
  let corrected = 0;
  for (tick = 0; tick < ticks; tick++) {
    const dir = dirs[Math.floor(tick / 25) % dirs.length];
    outbox.push(client.inputTick({ up: false, down: false, left: false, right: false, aim: 0, ...dir }));
    // Hold packets back now and then, then deliver the whole backlog at once.
    if (rng() >= burstiness) while (outbox.length) host.receive(2, outbox.shift()!);
    host.update();
    while (snaps.length && snaps[0].at <= tick) {
      const sx = client.smoothX, sy = client.smoothY;
      client.receive(snaps.shift()!.msg);
      // Ignore the 0.1 px rounding of snapshot positions.
      const d = Math.hypot(client.smoothX - sx, client.smoothY - sy);
      if (d > 0.5) corrected += d;
    }
  }
  const server = host.state.players.find(p => p.seat === 2)!;
  return { corrected, moved: Math.hypot(server.x, server.y) > 0, client, server };
}

describe('guest prediction', () => {
  it('needs no corrections when packets arrive evenly', () => {
    expect(play(0).corrected).toBeLessThan(1);
  });

  it('needs no corrections when inputs arrive in bursts', () => {
    // 60% of ticks hold the packet back: bursts of 2-5 inputs land in one host tick.
    const { corrected, client, server } = play(0.6);
    expect(corrected).toBeLessThan(3);
    expect(Math.hypot(client.x - server.x, client.y - server.y)).toBeLessThan(40); // only the in-flight inputs apart
  });

  it('stays exact under heavy bursts on every seed', () => {
    for (const seed of [1, 2, 3, 4, 9]) expect(play(0.8, 450, seed).corrected).toBeLessThan(3);
  });
});
