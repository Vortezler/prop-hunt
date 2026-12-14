// Solo play outside Game Hub: this tab hosts, and computer players fill the other
// seats. Nothing leaves the browser.
import { MAX_PLAYERS } from '../shared/constants';
import type { RosterEntry } from '../shared/types';
import { BOT_NAMES } from '../bots/bots';
import type { Transport, TransportEvents } from './transport';

export const MIN_BOTS = 1;
export const MAX_BOTS = MAX_PLAYERS - 1;
export const DEFAULT_BOTS = 3;

export function clampBots(value: unknown) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.max(MIN_BOTS, Math.min(MAX_BOTS, n)) : DEFAULT_BOTS;
}

export class SoloTransport implements Transport {
  readonly isHost = true;
  readonly seat = 1;
  readonly hostSeat = 1;
  readonly botSeats: number[];
  roster: RosterEntry[];
  on: Partial<TransportEvents> = {};

  constructor(name: string, bots: number) {
    const count = clampBots(bots);
    const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    this.botSeats = Array.from({ length: count }, (_, i) => i + 2);
    this.roster = [
      { seat: 1, name: (name.trim() || 'You').slice(0, 24), connected: true },
      ...this.botSeats.map((seat, i) => ({ seat, name: `${names[i % names.length]} (bot)`, connected: true })),
    ];
    queueMicrotask(() => this.on.roster?.(this.roster.map(r => ({ ...r }))));
  }

  send() { /* bots read the host simulation directly */ }
  broadcastRelay() {}
  isRelayed() { return false; }
  leave() {}
  close() {}
}
