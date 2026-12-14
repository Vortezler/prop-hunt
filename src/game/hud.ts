// DOM overlay: setup screen, in-match HUD, scoreboard, results. Player names
// are untrusted and only ever set with textContent.
import { MAG_SIZE, MIN_PLAYERS, SEEKER_HEALTH } from '../shared/constants';
import type { GameMode, MapChoice, RosterEntry, RoundLength, RoundResult, Settings } from '../shared/types';
import type { GameClient } from './client';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

const MAP_LABELS: Record<MapChoice, string> = { house: 'House', school: 'School', warehouse: 'Warehouse', rotate: 'Rotate' };
const LENGTH_LABELS: Record<RoundLength, string> = {
  short: 'Short (20 s hide, 2 min seek)', normal: 'Normal (30 s hide, 3 min seek)', long: 'Long (45 s hide, 5 min seek)',
};
const RESULT_TEXT: Record<Exclude<RoundResult, null>, string> = {
  allFound: 'The seeker found everyone!', timer: 'Time is up. Hiders win!', health: 'The seeker ran out of health. Hiders win!',
  seekerLeft: 'The seeker left. Round over.', hidersLeft: 'No hiders left. Round over.',
  lastHider: 'Last hider standing wins!', noAmmo: 'The seekers ran out of bullets. Hiders win!',
};
const MODE_LABELS: Record<GameMode, string> = {
  classic: 'Classic', infection: 'Infection (found hiders join the seekers)',
};
const setupNote = (mode: GameMode) => mode === 'infection'
  ? 'Everyone takes one turn as the first seeker. Found hiders become seekers; each seeker has 20 bullets. The last hider standing wins.'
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
    this.hud.append(top, seeker, this.parts.hint);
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
      for (const id of ['house', 'school', 'warehouse', 'rotate'] as MapChoice[]) {
        const option = el('option', '', MAP_LABELS[id]);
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
      for (const id of ['classic', 'infection'] as GameMode[]) {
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
      start.onclick = () => opts.onStart?.({ map: map.value as MapChoice, length: length.value as RoundLength, mode: mode.value as GameMode });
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
    this.parts.seeker.hidden = !seeker || (phase !== 'seeking' && phase !== 'hiding');
    if (seeker) {
      // Infection has no health: real objects only waste a bullet.
      this.parts.health.hidden = !!r.inf;
      this.parts.healthBar.parentElement!.hidden = !!r.inf;
      setText(this.parts.health, `Health ${r.hp}`);
      this.parts.healthBar.style.width = `${(r.hp / SEEKER_HEALTH) * 100}%`;
      setText(this.parts.ammo, r.inf ? client.ammoText() : r.rl > 0 ? 'Reloading…' : `Ammo ${r.ammo} / ${MAG_SIZE}`);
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
    const intro = el('p', '', 'Hiders disguise themselves as objects. The seeker has one pistol, and every shot that hits a real object costs health.');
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
