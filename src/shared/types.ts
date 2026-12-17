export const MAP_IDS = [
  'house', 'school', 'warehouse', 'diner', 'campsite', 'garage', 'office', 'gym',
  'library', 'apartments', 'hospital', 'hotel', 'harbor',
] as const;
export type MapId = typeof MAP_IDS[number];
export type MapChoice = MapId | 'rotate';
export type RoundLength = 'short' | 'normal' | 'long';
export type Phase = 'lobby' | 'hiding' | 'seeking' | 'roundEnd' | 'matchEnd';
export type Role = 'seeker' | 'hider';
export type GameMode = 'classic' | 'infection' | 'knife' | 'health' | 'revolver' | 'chaos';
export type ChaosKind = 'blackout' | 'whistles' | 'sprint' | 'shuffle' | 'freeShots' | 'armed';
export type RoundResult = 'allFound' | 'timer' | 'health' | 'seekerLeft' | 'hidersLeft' | 'lastHider' | 'noAmmo' | 'knifeBroke' | null;

/** mode is optional so older settings objects (and the hub) still mean Classic. */
export interface Settings {
  map: MapChoice; length: RoundLength; mode?: GameMode;
  /** Classic: found hiders who spectate see the remaining hiders outlined, and the seeker's health and ammo. */
  spectatorInfo?: boolean;
  /** Infection: health each seeker loses when a shot hits a real object (0 = none; each seeker has 100). */
  missDamage?: number;
}

export interface RosterEntry { seat: number; name: string; connected: boolean }

export interface Player {
  seat: number; name: string; role: Role;
  x: number; y: number; aim: number;
  disguise: string | null; found: boolean; connected: boolean; score: number;
  /** Hider health (Health and Revolver modes): found at 0. */
  hp: number;
}

export interface Round {
  index: number; map: MapId; phase: 'hiding' | 'seeking' | 'roundEnd';
  endsAt: number; seekStartedAt: number;
  seekerSeat: number; seekerHealth: number; ammo: number; reloadingUntil: number;
  result: RoundResult;
  /** Infection: hiders when seeking started (the "last hider" rule needs at least 2). */
  startHiders: number;
  /** Knife mode: stabs into real objects left before the knife breaks. */
  knife: number;
}

export interface InputState { up: boolean; down: boolean; left: boolean; right: boolean; aim: number }

// Events emitted by the rules. Sent reliably to every player.
export type GameEvent =
  | { kind: 'shot'; seat: number; x1: number; y1: number; x2: number; y2: number; hit: 'wall' | 'prop' | 'hider' | 'none' }
  | { kind: 'found'; seat: number; by: number }
  | { kind: 'hit'; seat: number; by: number; hp: number } // a hider hurt but not yet found
  | { kind: 'chaos'; event: ChaosKind }
  // Chaos 'armed': a hider fired or stabbed. Only where the sound came from, never a tracer.
  | { kind: 'hiderShot'; seat: number; x: number; y: number; weapon: 'gun' | 'knife'; hit: boolean }
  | { kind: 'stun'; seat: number; by: number; ms: number }
  | { kind: 'whistle'; seat: number; x: number; y: number }
  | { kind: 'phase'; phase: Phase; round: number; result: RoundResult }
  | { kind: 'reload'; seat: number };

// Wire messages. guest -> host
export type GuestMessage =
  | { t: 'input'; seq: number; up: boolean; down: boolean; left: boolean; right: boolean; aim: number }
  | { t: 'disguise'; propIndex: number }
  | { t: 'center'; tx: number; ty: number } // hider: snap to the centre of this tile
  | { t: 'shoot'; aim: number; id: number }
  | { t: 'reload' }
  | { t: 'hello' };

export interface SnapPlayer {
  s: number; r: 0 | 1; // seat, role (1 = seeker)
  x: number; y: number; a: number; d: string | null; f: 0 | 1; c: 0 | 1; sc: number;
  h?: 1; // position hidden from this recipient
  cd?: number; // ms until this hider may change disguise again (seeking only)
  am?: number; // Infection: bullets this seeker has left
  hl?: number; // Infection with miss damage: this seeker's health
  hp?: number; // Health and Revolver modes: this hider's health
  sp?: number; // speed multiplier when not 1 (boosts and Chaos sprints), for movement prediction
  tu?: 1; // Infection: just infected, cannot move or shoot yet
  wp?: 'gun' | 'knife'; // Chaos 'armed': this hider's weapon (owner only)
  ws?: number; // Chaos 'armed': gun shots left (owner only)
}
export interface SnapRound {
  i: number; m: MapId; p: Phase; left: number; hp: number; ammo: number; rl: number; res: RoundResult;
  seeker: number; total: number;
  inf?: 1; // Infection mode
  si?: 1; // spectators may see the remaining hiders and the seeker's status
  kn?: number; // Knife mode: the seeker's knife durability left
  mo?: GameMode; // the mode, when not Classic
  cx?: ChaosKind; // Chaos: the event running now
  cl?: number; // Chaos: ms left of it
  sn?: number; // ms the seeker is still stunned
}

// host -> guest
export type HostMessage =
  | { t: 'snap'; tick: number; ackSeq: number; acks?: Record<number, number>; players: SnapPlayer[]; round: SnapRound; ev?: WireEvent[] }
  | ({ t: 'event' } & WireEvent)
  | { t: 'welcome'; settings: Settings; mapId: MapId; seat: number; names: Record<number, string>; phase: Phase }
  | { t: 'roster'; names: Record<number, string> }
  | { t: 'setup' }
  | { t: 'ended'; message: string };

export type WireEvent = { id: number } & GameEvent;
