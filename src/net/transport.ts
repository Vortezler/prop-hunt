// The game's view of the hub's model: one host, up to five guests, numbered
// seats, joins and drops. Every transport (hub, local test) behaves the same.
import type { RosterEntry } from '../shared/types';

export interface TransportEvents {
  /** A packet from another seat. Guests only ever hear from the host. */
  message(from: number, data: unknown): void;
  /** A guest's game connection opened or closed (host side). */
  peer(seat: number, connected: boolean): void;
  /** Seats and names from the hub (or the local stand-in). */
  roster(entries: RosterEntry[]): void;
  /** Human-readable connection status; empty string clears it. */
  status(text: string): void;
  /** The lobby ended (host left, hub closed the room). */
  ended(message: string): void;
}

export interface Transport {
  readonly isHost: boolean;
  readonly seat: number;
  readonly hostSeat: number;
  roster: RosterEntry[];
  /** Solo play: seats run by computer players on this host. */
  readonly botSeats?: number[];
  /** Host: send to one guest seat. Guest: send to the host (seat ignored). */
  send(seat: number, data: object, reliable: boolean): void;
  /** Host: one shared packet for every relayed guest. */
  broadcastRelay(data: object): void;
  /** Host: whether a guest is on the relay. Guest: whether this seat is. */
  isRelayed(seat: number): boolean;
  /** Ask to return to the hub (releases the seat). */
  leave(): void;
  close(): void;
  on: Partial<TransportEvents>;
}
