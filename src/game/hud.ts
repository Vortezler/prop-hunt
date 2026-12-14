// DOM overlay: setup screen, in-match HUD, scoreboard, results. Player names
// are untrusted and only ever set with textContent.
import { MAG_SIZE, MIN_PLAYERS, SEEKER_HEALTH } from '../shared/constants';
import type { MapChoice, RosterEntry, RoundLength, RoundResult, Settings } from '../shared/types';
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
};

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
    this.blackout = el('div', 'blackout');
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
    isHost: boolean; roster: RosterEntry[]; settings: Settings;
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
      const start = el('button', 'button', 'Start match');
      start.type = 'button';
      start.id = 'setup-start';
      const connected = opts.roster.filter(r => r.connected).length;
      start.disabled = connected < MIN_PLAYERS;
      const note = el('p', 'hint', connected < MIN_PLAYERS
        ? 'Waiting for at least one more player to open the match.'
        : 'Everyone takes one turn as the seeker, in seat order.');
      const warn = el('p', 'hint warn', 'You are the host: keep this tab open and visible until the match ends.');
      form.append(mapLabel, map, lenLabel, length, start);
      start.onclick = () => opts.onStart?.({ map: map.value as MapChoice, length: length.value as RoundLength });
      panel.append(form, note, warn);
    } else {
      panel.append(el('p', 'hint', opts.message ?? 'Waiting for the host to choose a map and start.'));
    }
    const leave = el('button', 'secondary', 'Return to Game Hub');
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
    if (note) note.textContent = connected < MIN_PLAYERS
      ? 'Waiting for at least one more player to open the match.'
      : 'Everyone takes one turn as the seeker, in seat order.';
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

  update(client: GameClient, opts: { spectating: boolean; hint: string; scoreboard: boolean }) {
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
      setText(this.parts.health, `Health ${r.hp}`);
      this.parts.healthBar.style.width = `${(r.hp / SEEKER_HEALTH) * 100}%`;
      setText(this.parts.ammo, r.rl > 0 ? 'Reloading…' : `Ammo ${r.ammo} / ${MAG_SIZE}`);
    }
    setText(this.parts.hint, opts.hint);
    this.parts.hint.hidden = !opts.hint;

    // The seeker sees nothing but the countdown while hiders hide.
    const blind = seeker && phase === 'hiding';
    this.blackout.hidden = !blind;
    if (blind) setText(this.blackout, `Hiders are hiding… ${formatTime(client.timeLeft(now))}`);

    if (phase === 'roundEnd' && r.res) {
      this.banner.hidden = false;
      setText(this.banner, `${RESULT_TEXT[r.res]} Next round in ${Math.ceil(client.timeLeft(now) / 1000)} s`);
    } else this.banner.hidden = true;

    this.scoreboard.hidden = !opts.scoreboard;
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
    const leave = el('button', 'secondary', 'Return to Game Hub');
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
}
