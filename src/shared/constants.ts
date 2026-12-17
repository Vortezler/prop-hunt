// Every tuning number from the build plan, section 2. Change values here only.

export const TILE = 32; // world pixels per tile (16 px art drawn at 2x)
export const MAP_W = 40;
export const MAP_H = 30;

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;

export const TICK_HZ = 30;
export const SNAP_HZ = 20;
export const RELAY_HZ = 5;

export const ROUND_LENGTHS = {
  short: { hide: 20, seek: 120 },
  normal: { hide: 30, seek: 180 },
  long: { hide: 45, seek: 300 },
} as const;
export const DEFAULT_LENGTH = 'normal';
export const ROUND_END_SECONDS = 8;

export const SEEKER_SPEED = 150; // px/s
export const HIDER_SPEED = 140; // px/s
export const BODY_SIZE = 22; // px, movement box and undisguised hit box

/** How close (px) a hider must be to the edge of an object's footprint to copy it. */
export const DISGUISE_RANGE = 1 * TILE;
/** Seconds between disguise changes once seeking starts (none while hiding). */
export const DISGUISE_COOLDOWN = 5;
/** How far (px, centre to centre) a hider may drag themselves to snap onto a tile centre. */
export const CENTER_RANGE = 1.5 * TILE;

export const SEEKER_HEALTH = 100;
export const MISS_COST = 5; // health lost when a shot hits a real object
export const MAG_SIZE = 17;
export const RELOAD_SECONDS = 1.5;
export const FIRE_DELAY = 0.25;
export const FIRE_TOLERANCE = 0.04; // network jitter allowance on the host
export const SHOT_RANGE = 40 * TILE;

export const WHISTLE_INTERVAL = 60; // seconds into seeking
export const WHISTLE_STAGGER = 2; // seconds between hiders

export const SCORE_FIND = 1;
export const SCORE_FIND_ALL = 2;
export const SCORE_SURVIVE = 2;

// Infection mode
export const INFECTION_AMMO = 20; // bullets per seeker for the whole round, no reloads
export const INFECTION_TURN_SECONDS = 3; // a newly infected seeker cannot move or shoot for this long
export const SCORE_LAST_HIDER = 3;

// Health and Revolver modes
export const HIDER_HEALTH = 100;
export const HIT_DAMAGE = 20; // a pistol hit; five to find a hider
export const REVOLVER_FACTOR = 1.5; // revolver hits, and misses, count 1.5x
export const REVOLVER_MAG = 6;
export const REVOLVER_RELOAD_SECONDS = 2;
export const REVOLVER_DELAY = 0.6;

// Infection extras
export const LAST_HIDERS = 2; // this many hiders left: they get a speed boost and no disguise cooldown
export const LAST_HIDERS_SPEED = 2;
export const MISS_DAMAGE_CHOICES = [0, 5, 10, 20] as const;

// Chaos mode
export const CHAOS_FIRST_SECONDS = 20; // into seeking
export const CHAOS_GAP_SECONDS: [number, number] = [25, 40];
export const CHAOS_SECONDS = { blackout: 20, sprint: 15, freeShots: 12, armed: 20 } as const;
/** Chaos 'armed': hiders get a gun (3 shots) or a knife and can stun the seeker. */
export const ARMED_GUN_SHOTS = 3;
export const ARMED_DELAY = 0.8;
export const STUN_SECONDS = 5;
/** After a stun ends the seeker cannot be stunned again for this long. */
export const STUN_GRACE_SECONDS = 2;
export const CHAOS_SPRINT = 1.6;

// Knife mode
export const KNIFE_RANGE = 1.5 * TILE; // reach from the seeker's centre
export const KNIFE_DELAY = 0.5; // seconds between stabs
export const KNIFE_DURABILITY = 12; // stabs into real objects before the knife breaks

// Networking
export const WEBRTC_TIMEOUT_MS = 18000;
export const MAX_PACKET_CHARS = 16000;
export const INTERP_DELAY_MS = 100;
export const RELAY_INTERP_DELAY_MS = 350;
export const RELAY_EVENT_REPEATS = 3;
export const INPUT_KEEPALIVE_MS = 1000;
