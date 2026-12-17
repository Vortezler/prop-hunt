// DOM overlay: setup screen, in-match HUD, scoreboard, results. Player names
// are untrusted and only ever set with textContent.
import { HIDER_HEALTH, KNIFE_DURABILITY, MIN_PLAYERS, MISS_DAMAGE_CHOICES, SEEKER_HEALTH } from '../shared/constants';
import type { ChaosKind, GameMode, MapChoice, RosterEntry, RoundLength, RoundResult, Settings } from '../shared/types';
import type { GameClient } from './client';
import { MAP_DEFS } from '../maps/index';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** Setup menu: every map with its size, smallest first, then Rotate. */
function mapOptions(): [MapChoice, string][] {
  const size = (a: number) => a < 900 ? 'small' : a < 1500 ? 'medium' : a < 2400 ? 'large' : 'huge';
  const defs = [...MAP_DEFS].sort((a, b) => a.grid.length * a.grid[0].length - b.grid.length * b.grid[0].length);
  return [
    ...defs.map(d => [d.id, `${d.name} (${size(d.grid.length * d.grid[0].length)}, ${d.grid[0].length}×${d.grid.length})`] as [MapChoice, string]),
    ['rotate', 'Rotate (a different map each round)'],
  ];
}
const LENGTH_LABELS: Record<RoundLength, string> = {
  short: 'Short (20 s hide, 2 min seek)', normal: 'Normal (30 s hide, 3 min seek)', long: 'Long (45 s hide, 5 min seek)',
};
const RESULT_TEXT: Record<Exclude<RoundResult, null>, string> = {
  allFound: 'The seeker found everyone!', timer: 'Time is up. Hiders win!', health: 'The seeker ran out of health. Hiders win!',
  seekerLeft: 'The seeker left. Round over.', hidersLeft: 'No hiders left. Round over.',
  lastHider: 'Last hider standing wins!', noAmmo: 'The seekers ran out of bullets. Hiders win!',
  knifeBroke: 'The seeker\'s knife broke. Hiders win!',
};
const MODE_LABELS: Record<GameMode, string> = {
  classic: 'Classic', infection: 'Infection (found hiders join the seekers)',
  knife: 'Knife (the seeker stabs up close; the knife can break)',
  health: 'Health (hiders take 5 hits to find)',
  revolver: 'Revolver (shots go through everything, 1.5x damage)',
  chaos: 'Chaos (random events: blackouts, sprints, shuffles…)',
};
export const CHAOS_TEXT: Record<ChaosKind, [string, string]> = {
  blackout: ['Blackout', 'The lights are out: the seeker only sees along their flashlight.'],
  whistles: ['Whistle storm', 'Every hider just whistled!'],
  sprint: ['Sprint', 'Hiders run faster for a while.'],
  shuffle: ['Shuffle', 'Every hider turned into a random object!'],
  freeShots: ['Free shots', 'Misses cost the seeker nothing, and the gun fires twice as fast.'],
  armed: ['Armed hiders', 'Hiders have guns and knives: a hit stuns the seeker for 5 s.'],
};
const setupNote = (mode: GameMode) => mode === 'infection'
  ? 'Everyone takes one turn as the first seeker. Found hiders become seekers; each seeker has 20 bullets. The last hider standing wins.'
  : mode === 'knife'
    ? `Everyone takes one turn as the seeker. The seeker has a knife: each stab into a real object chips it, and after ${KNIFE_DURABILITY} the knife breaks and the seeker loses.`
    : mode === 'health'
      ? `Everyone takes one turn as the seeker. Hiders have ${HIDER_HEALTH} health and each hit does 20, so it takes 5 hits to find someone.`
      : mode === 'revolver'
        ? 'Everyone takes one turn as the seeker. The revolver (6 shots) goes through every object and hider until a wall; hits do 30 of a hider\'s 100 health, misses cost 7.5.'
        : mode === 'chaos'
          ? 'Everyone takes one turn as the seeker. Every 25-40 s something random happens: blackouts, sprints, disguise shuffles, whistle storms, free shots.'
          : 'Everyone takes one turn as the seeker, in seat order.';

export function formatTime(ms: number) {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

export class Overlay {
  readonly root: HTMLElement;
  private status: HTMLElement;
  private setupPanel: HTMLElement | null = null;
  private resultsPanel: HTMLElement | null = null;
  private hud: HTMLElement;
  private parts: Record<string, HTMLElement> = {};
  private scoreboard: HTMLElement;
  private blackout: HTMLElement;
  private banner: HTMLElement;
  private toast: HTMLElement;
  /** Label of the button that leaves the match ("Back to menu" in solo play). */
  leaveLabel = 'Return to Game Hub';
  private toastUntil = 0;

  constructor(root: HTMLElement) {
    this.root = root;
    root.replaceChildren();
    this.status = el('p', 'status');
    this.status.setAttribute('role', 'status');
    this.hud = el('div', 'hud');
    this.hud.hidden = true;
    for (const key of ['phase', 'timer', 'hiders', 'round']) this.parts[key] = el('span', 'hud-' + key);
    const top = el('div', 'hud-top');
    this.parts.relay = el('span', 'hud-relay', 'Relay');
    this.parts.relay.title = 'Connected through the Game Hub relay: other players update less often.';
    top.append(this.parts.round, this.parts.phase, this.parts.timer, this.parts.hiders, this.parts.relay);
    const seeker = el('div', 'hud-seeker');
    this.parts.healthBar = el('div', 'bar-fill');
    const bar = el('div', 'bar');
    bar.append(this.parts.healthBar);
    this.parts.health = el('span', 'hud-health');
    this.parts.ammo = el('span', 'hud-ammo');
    seeker.append(this.parts.health, bar, this.parts.ammo);
    this.parts.seeker = seeker;
    this.parts.hint = el('p', 'hud-hint');
    this.parts.chaos = el('div', 'hud-chaos');
    this.parts.chaos.hidden = true;
    this.hud.append(top, this.parts.chaos, seeker, this.parts.hint);
    this.scoreboard = el('div', 'scoreboard');
    this.scoreboard.hidden = true;
    this.blackout = el('div', 'map-preview');
    this.blackout.hidden = true;
    this.banner = el('div', 'banner');
    this.banner.hidden = true;
    this.toast = el('p', 'toast');
    this.toast.hidden = true;
    root.append(this.blackout, this.hud, this.scoreboard, this.banner, this.toast, this.status);
  }

  setStatus(text: string) { setText(this.status, text); this.status.hidden = !text; }

  showToast(text: string, ms = 2500) {
    setText(this.toast, text);
    this.toast.hidden = false;
    this.toastUntil = performance.now() + ms;
  }

  // ------------------------------------------------------------ setup

  showSetup(opts: {
    isHost: boolean; solo?: boolean; roster: RosterEntry[]; settings: Settings;
    onStart?: (settings: Settings) => void; onLeave: () => void; message?: string;
  }) {
    this.hideResults();
    this.hud.hidden = true;
    this.blackout.hidden = true;
    this.banner.hidden = true;
    if (!this.setupPanel) {
      const panel = el('section', 'panel setup');
      panel.setAttribute('aria-labelledby', 'setup-title');
      const title = el('h1', '', 'Prop Hunt');
      title.id = 'setup-title';
      panel.append(title);
      this.setupPanel = panel;
      this.root.append(panel);
    }
    const panel = this.setupPanel;
    panel.hidden = false;
    panel.replaceChildren(panel.firstChild!);
    const list = el('ul', 'roster');
    list.setAttribute('aria-label', 'Players');
    panel.append(list);
    this.renderRoster(list, opts.roster);
    if (opts.isHost) {
      // A div, not a form: the hub's sandboxed iframe (no allow-forms) blocks form submission.
      const form = el('div', 'settings');
      const mapLabel = el('label', '', 'Map');
      const map = el('select');
      map.id = 'setup-map';
      mapLabel.htmlFor = map.id;
      for (const [id, label] of mapOptions()) {
        const option = el('option', '', label);
        option.value = id;
        map.append(option);
      }
      map.value = opts.settings.map;
      const lenLabel = el('label', '', 'Round length');
      const length = el('select');
      length.id = 'setup-length';
      lenLabel.htmlFor = length.id;
      for (const id of ['short', 'normal', 'long'] as RoundLength[]) {
        const option = el('option', '', LENGTH_LABELS[id]);
        option.value = id;
        length.append(option);
      }
      length.value = opts.settings.length;
      const modeLabel = el('label', '', 'Mode');
      const mode = el('select');
      mode.id = 'setup-mode';
      modeLabel.htmlFor = mode.id;
      for (const id of ['classic', 'infection', 'knife', 'health', 'revolver', 'chaos'] as GameMode[]) {
        const option = el('option', '', MODE_LABELS[id]);
        option.value = id;
        mode.append(option);
      }
      mode.value = opts.settings.mode ?? 'classic';
      const start = el('button', 'button', 'Start match');
      start.type = 'button';
      start.id = 'setup-start';
      const connected = opts.roster.filter(r => r.connected).length;
      start.disabled = connected < MIN_PLAYERS;
      const note = el('p', 'hint', connected < MIN_PLAYERS
        ? 'Waiting for at least one more player to open the match.'
        : setupNote(mode.value as GameMode));
      mode.onchange = () => { if (connected >= MIN_PLAYERS) note.textContent = setupNote(mode.value as GameMode); };
      const warn = opts.solo
        ? el('p', 'hint', 'Solo match: computer players take the other seats.')
        : el('p', 'hint warn', 'You are the host: keep this tab open and visible until the match ends.');
      form.append(modeLabel, mode, mapLabel, map, lenLabel, length, start);
      const spectate = el('input');
      spectate.type = 'checkbox';
      spectate.id = 'setup-spectators';
      spectate.checked = !!opts.settings.spectatorInfo;
      const spectateLabel = el('label', 'check', 'Found players see the remaining hiders and the seeker\'s status');
      spectateLabel.htmlFor = spectate.id;
      const spectateRow = el('div', 'check-row');
      spectateRow.append(spectate, spectateLabel);
      form.insertBefore(spectateRow, start);
      // Infection only: what a miss costs each seeker.
      const missLabel = el('label', '', 'Missed shot damage (Infection)');
      const miss = el('select');
      miss.id = 'setup-miss';
      missLabel.htmlFor = miss.id;
      for (const n of MISS_DAMAGE_CHOICES) {
        const option = el('option', '', n ? `${n} of 100 health` : 'None (only bullets run out)');
        option.value = String(n);
        miss.append(option);
      }
      miss.value = String(opts.settings.missDamage ?? 0);
      form.insertBefore(missLabel, spectateRow);
      form.insertBefore(miss, spectateRow);
      const showMiss = () => { missLabel.hidden = miss.hidden = mode.value !== 'infection'; };
      showMiss();
      mode.addEventListener('change', showMiss);
      start.onclick = () => opts.onStart?.({
        map: map.value as MapChoice, length: length.value as RoundLength, mode: mode.value as GameMode,
        spectatorInfo: spectate.checked, missDamage: Number(miss.value),
      });
      panel.append(form, note, warn);
    } else {
      panel.append(el('p', 'hint', opts.message ?? 'Waiting for the host to choose a map and start.'));
    }
    const leave = el('button', 'secondary', this.leaveLabel);
    leave.type = 'button';
    leave.onclick = opts.onLeave;
    panel.append(leave);
  }

  /** Refresh only the roster and start button of an open setup panel. */
  updateSetupRoster(roster: RosterEntry[]) {
    const panel = this.setupPanel;
    if (!panel || panel.hidden) return;
    const list = panel.querySelector('ul.roster') as HTMLElement | null;
    if (list) this.renderRoster(list, roster);
    const start = panel.querySelector('#setup-start') as HTMLButtonElement | null;
    const connected = roster.filter(r => r.connected).length;
    if (start) start.disabled = connected < MIN_PLAYERS;
    const note = panel.querySelector('.settings + .hint');
    const mode = (panel.querySelector('#setup-mode') as HTMLSelectElement | null)?.value as GameMode | undefined;
    if (note) note.textContent = connected < MIN_PLAYERS
      ? 'Waiting for at least one more player to open the match.'
      : setupNote(mode ?? 'classic');
  }

  private renderRoster(list: HTMLElement, roster: RosterEntry[]) {
    list.replaceChildren(...[...roster].sort((a, b) => a.seat - b.seat).map(r => {
      const item = el('li', r.connected ? '' : 'away');
      item.append(el('span', 'seat', String(r.seat)), el('span', 'name', r.name));
      if (!r.connected) item.append(el('span', 'tag', 'not connected'));
      return item;
    }));
  }

  hideSetup() { if (this.setupPanel) this.setupPanel.hidden = true; }

  // ------------------------------------------------------------ in match

  showHud() { this.hideSetup(); this.hideResults(); this.hud.hidden = false; }

  update(client: GameClient, opts: { spectating: boolean; hint: string; scoreboard: boolean; reveal?: boolean }) {
    const r = client.round;
    if (!r) return;
    const now = performance.now();
    const seeker = client.isSeeker();
    const phase = client.phase;
    setText(this.parts.round, `Round ${r.i + 1} of ${r.total} · ${client.map.def.name}`);
    setText(this.parts.phase, phase === 'hiding' ? 'Hiding' : phase === 'seeking' ? 'Seeking' : phase === 'roundEnd' ? 'Round over' : 'Match over');
    setText(this.parts.timer, phase === 'matchEnd' ? '' : formatTime(client.timeLeft(now)));
    const hiders = [...client.players.values()].filter(p => !p.r && p.c && !p.f).length;
    setText(this.parts.hiders, `Hiders left: ${hiders}`);
    this.parts.relay.hidden = !client.relayed;
    // Spectators may watch the seeker's status if the host allowed it.
    const watching = !seeker && opts.spectating && !!r.si && phase === 'seeking';
    const me = client.me();
    const hurtable = !seeker && !opts.spectating && me?.hp !== undefined; // Health and Revolver: your own health
    this.parts.seeker.hidden = !(seeker || watching || hurtable) || (phase !== 'seeking' && phase !== 'hiding');
    // Chaos: the running event and its time left.
    this.parts.chaos.hidden = !r.cx || phase !== 'seeking';
    if (r.cx) setText(this.parts.chaos, `Chaos: ${CHAOS_TEXT[r.cx][0]} · ${Math.ceil((r.cl ?? 0) / 1000)} s`);
    if (hurtable) {
      this.parts.health.hidden = false;
      this.parts.healthBar.parentElement!.hidden = false;
      this.parts.ammo.hidden = true;
      setText(this.parts.health, `Your health ${me!.hp}`);
      this.parts.healthBar.style.width = `${(me!.hp! / HIDER_HEALTH) * 100}%`;
    } else if (seeker || watching) {
      // Infection has no health: real objects only waste a bullet. Knife mode shows the knife instead.
      const knife = r.kn !== undefined;
      const infectionHealth = !!r.inf && me?.hl !== undefined; // Infection with miss damage
      this.parts.health.hidden = !!r.inf && !infectionHealth;
      this.parts.healthBar.parentElement!.hidden = !!r.inf && !infectionHealth;
      const hp = infectionHealth ? me!.hl! : r.hp;
      const who = watching ? `${client.names[r.seeker] ?? 'Seeker'}: ` : '';
      setText(this.parts.health, knife ? `${who}Knife ${r.kn} / ${KNIFE_DURABILITY}` : `${who}Health ${hp}`);
      this.parts.healthBar.style.width = `${(knife ? r.kn! / KNIFE_DURABILITY : hp / SEEKER_HEALTH) * 100}%`;
      this.parts.ammo.hidden = knife;
      setText(this.parts.ammo, r.inf ? client.ammoText() : r.rl > 0 ? 'Reloading…' : `Ammo ${r.ammo} / ${client.magSize}`);
    }
    setText(this.parts.hint, opts.hint);
    this.parts.hint.hidden = !opts.hint;

    // While hiders hide, the seeker sees only the bare map (no players) and a countdown.
    const preview = seeker && phase === 'hiding';
    this.blackout.hidden = !preview;
    if (preview) setText(this.blackout, `Hiders are hiding… ${formatTime(client.timeLeft(now))} · Study the map: every object you see now is real.`);

    if (phase === 'roundEnd' && r.res) {
      this.banner.hidden = false;
      const winner = r.res === 'lastHider' ? [...client.players.values()].find(p => !p.r && p.c && !p.f) : undefined;
      const result = winner ? `${client.names[winner.s] ?? 'The last hider'} is the last hider standing and wins!` : RESULT_TEXT[r.res];
      setText(this.banner, `${result} Next round in ${Math.ceil(client.timeLeft(now) / 1000)} s`);
    } else this.banner.hidden = true;

    this.scoreboard.hidden = !opts.scoreboard;
    this.scoreboard.classList.toggle('side', !!opts.reveal); // keep the revealed map clear
    if (opts.scoreboard) this.renderScores(this.scoreboard, client);
    if (!this.toast.hidden && now > this.toastUntil) this.toast.hidden = true;
  }

  /** In a round the middle column is this round's role; on the results screen it only marks players who left. */
  private renderScores(target: HTMLElement, client: GameClient, final = false) {
    const rows = [...client.players.values()].sort((a, b) => b.sc - a.sc || a.s - b.s);
    const table = el('table');
    const head = el('tr');
    head.append(el('th', '', 'Player'), el('th', '', final ? '' : 'Role'), el('th', '', 'Score'));
    table.append(head);
    for (const p of rows) {
      const tr = el('tr', p.c ? '' : 'away');
      const name = (client.names[p.s] ?? 'Player ' + p.s) + (p.s === client.seat ? ' (you)' : '');
      const role = !p.c ? 'Left' : final ? '' : p.r ? 'Seeker' : p.f ? 'Found' : 'Hider';
      tr.append(el('td', '', name), el('td', '', role), el('td', '', String(p.sc)));
      table.append(tr);
    }
    target.replaceChildren(el('h2', '', 'Scoreboard'), table);
  }

  // ------------------------------------------------------------ results

  showResults(client: GameClient, opts: { isHost: boolean; onAgain?: () => void; onLeave: () => void }) {
    this.hud.hidden = true;
    this.blackout.hidden = true;
    this.banner.hidden = true;
    this.scoreboard.hidden = true;
    this.toast.hidden = true;
    if (!this.resultsPanel) {
      this.resultsPanel = el('section', 'panel results');
      this.root.append(this.resultsPanel);
    }
    const panel = this.resultsPanel;
    panel.hidden = false;
    const scores = el('div');
    this.renderScores(scores, client, true);
    const best = Math.max(...[...client.players.values()].map(p => p.sc));
    const winners = [...client.players.values()].filter(p => p.sc === best).map(p => client.names[p.s] ?? 'Player ' + p.s);
    const title = el('h1', '', 'Match over');
    const lead = el('p', 'lead', winners.length > 1 ? `Tie: ${winners.join(', ')}` : `Winner: ${winners[0]}`);
    panel.replaceChildren(title, lead, scores);
    if (opts.isHost && opts.onAgain) {
      const again = el('button', 'button', 'New match');
      again.type = 'button';
      again.onclick = opts.onAgain;
      panel.append(again);
    } else if (!opts.isHost) {
      panel.append(el('p', 'hint', 'The host can start a new match.'));
    }
    const leave = el('button', 'secondary', this.leaveLabel);
    leave.type = 'button';
    leave.onclick = opts.onLeave;
    panel.append(leave);
  }

  hideResults() { if (this.resultsPanel) this.resultsPanel.hidden = true; }

  /** A full-screen message with an optional link (errors, outside a hub launch). */
  showMessage(title: string, text: string, link?: { href: string; label: string }) {
    this.hideSetup(); this.hideResults();
    this.hud.hidden = true; this.blackout.hidden = true; this.banner.hidden = true;
    const panel = el('section', 'panel message');
    panel.append(el('h1', '', title), el('p', '', text));
    if (link) {
      const a = el('a', 'button', link.label);
      a.href = link.href;
      a.target = '_top';
      a.rel = 'noopener';
      panel.append(a);
    }
    this.root.querySelectorAll('.panel.message').forEach(n => n.remove());
    this.root.append(panel);
  }

  /** Start page outside a hub launch: solo play against bots, or a link to Game Hub. */
  showLanding(opts: {
    hubHref: string; name: string; bots: number; min: number; max: number;
    onSolo: (name: string, bots: number) => void;
  }) {
    this.hideSetup(); this.hideResults();
    this.hud.hidden = true; this.blackout.hidden = true; this.banner.hidden = true;
    const panel = el('section', 'panel landing');
    panel.setAttribute('aria-labelledby', 'landing-title');
    const title = el('h1', '', 'Prop Hunt');
    title.id = 'landing-title';
    const intro = el('p', '', 'Hiders disguise themselves as objects. The seeker hunts them with a pistol (or a knife), and every hit on a real object costs.');
    const solo = el('h2', '', 'Play solo');
    const settings = el('div', 'settings');
    const nameLabel = el('label', '', 'Your name');
    const name = el('input');
    name.id = 'landing-name';
    name.maxLength = 24;
    name.setAttribute('autocomplete', 'nickname');
    name.value = opts.name;
    nameLabel.htmlFor = name.id;
    const botsLabel = el('label', '', 'Computer players');
    const bots = el('select');
    bots.id = 'landing-bots';
    botsLabel.htmlFor = bots.id;
    for (let n = opts.min; n <= opts.max; n++) {
      const option = el('option', '', String(n));
      option.value = String(n);
      bots.append(option);
    }
    bots.value = String(opts.bots);
    const start = el('button', 'button', 'Play against bots');
    start.type = 'button';
    start.id = 'landing-solo';
    const go = () => opts.onSolo(name.value.trim().slice(0, 24), Number(bots.value));
    start.onclick = go;
    name.onkeydown = e => { if (e.key === 'Enter') go(); };
    settings.append(nameLabel, name, botsLabel, bots, start);
    const friends = el('h2', '', 'Play with friends');
    const hint = el('p', 'hint', 'Matches with 2–6 people are played from a Game Hub lobby: choose Prop Hunt, create or join a lobby, and open the match when the host starts it.');
    const hub = el('a', 'secondary', 'Open Game Hub');
    hub.href = opts.hubHref;
    hub.target = '_top';
    hub.rel = 'noopener';
    panel.append(title, intro, solo, settings, friends, hint, hub);
    this.root.querySelectorAll('.panel.message, .panel.landing').forEach(n => n.remove());
    this.root.append(panel);
  }

  hideLanding() { this.root.querySelectorAll('.panel.landing').forEach(n => n.remove()); }
}
