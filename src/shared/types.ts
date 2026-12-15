export type MapId = 'house' | 'school' | 'warehouse';
export type MapChoice = MapId | 'rotate';
export type RoundLength = 'short' | 'normal' | 'long';
export type Phase = 'lobby' | 'hiding' | 'seeking' | 'roundEnd' | 'matchEnd';
export type Role = 'seeker' | 'hider';
export type GameMode = 'classic' | 'infection';
export type RoundResult = 'allFound' | 'timer' | 'health' | 'seekerLeft' | 'hidersLeft' | 'lastHider' | 'noAmmo' | null;

/** mode is optional so older settings objects (and the hub) still mean Classic. */
export interface Settings { map: MapChoice; length: RoundLength; mode?: GameMode }

export interface RosterEntry { seat: number; name: string; connected: boolean }

export interface Player {
  seat: number; name: string; role: Role;
  x: number; y: number; aim: number;
  disguise: string | null; found: boolean; connected: boolean; score: number;
}

export interface Round {
  index: number; map: MapId; phase: 'hiding' | 'seeking' | 'roundEnd';
  endsAt: number; seekStartedAt: number;
  seekerSeat: number; seekerHealth: number; ammo: number; reloadingUntil: number;
  result: RoundResult;
  /** Infection: hiders when seeking started (the "last hider" rule needs at least 2). */
  startHiders: number;
}

export interface InputState { up: boolean; down: boolean; left: boolean; right: boolean; aim: number }

// Events emitted by the rules. Sent reliably to every player.
export type GameEvent =
  | { kind: 'shot'; seat: number; x1: number; y1: number; x2: number; y2: number; hit: 'wall' | 'prop' | 'hider' | 'none' }
  | { kind: 'found'; seat: number; by: number }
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
  tu?: 1; // Infection: just infected, cannot move or shoot yet
}
export interface SnapRound {
  i: number; m: MapId; p: Phase; left: number; hp: number; ammo: number; rl: number; res: RoundResult;
  seeker: number; total: number;
  inf?: 1; // Infection mode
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
