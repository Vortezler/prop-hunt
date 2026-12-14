// Glue between a Transport, the host simulation (when this seat hosts),
// the client view, the DOM overlay, and Phaser scenes.
import Phaser from 'phaser';
import { DEFAULT_LENGTH, INPUT_KEEPALIVE_MS, RELAY_HZ } from '../shared/constants';
import type { GuestMessage, HostMessage, RosterEntry, Settings } from '../shared/types';
import type { Transport } from '../net/transport';
import { HostSim } from '../sim/host';
import { BotDriver } from '../bots/bots';
import { getMap } from '../maps/index';
import { GameClient } from './client';
import { Overlay } from './hud';
import { Keys } from './input';
import { Boot } from './scenes/Boot';
import { Setup } from './scenes/Setup';
import { Match } from './scenes/Match';
import { Results } from './scenes/Results';

type InputMsg = Extract<GuestMessage, { t: 'input' }>;

export class Session {
  client: GameClient | null = null;
  host: HostSim | null = null;
  private bots: BotDriver | null = null;
  readonly keys = new Keys();
  readonly overlay: Overlay;
  private game: Phaser.Game;
  private settings: Settings = { map: 'house', length: DEFAULT_LENGTH };
  private worker: Worker | null = null;
  private screen: 'setup' | 'match' | 'results' | 'ended' = 'setup';
  private booted = false;
  private lastSent: InputMsg | null = null;
  private lastSentAt = 0;
  private helloTimer = 0;

  constructor(private transport: Transport, uiRoot: HTMLElement, private exit: () => void) {
    this.overlay = new Overlay(uiRoot);
    if (transport.botSeats?.length) this.overlay.leaveLabel = 'Back to menu';
    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: 'game',
      pixelArt: true,
      backgroundColor: '#1b1d24',
      scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
      scene: [Boot, Setup, Match, Results],
      input: { keyboard: false },
      audio: { noAudio: true },
      banner: false,
    });
    this.game.registry.set('session', this);
    this.game.events.once('booted', () => { this.booted = true; this.render(); });

    transport.on.roster = roster => this.onRoster(roster);
    transport.on.peer = (seat, connected) => this.host?.peer(seat, connected);
    transport.on.message = (from, data) => this.onMessage(from, data);
    transport.on.status = text => this.overlay.setStatus(text);
    transport.on.ended = message => this.end(message);
    if (!transport.isHost) {
      // Ask the host for the current match (covers a reloaded frame).
      this.helloTimer = window.setInterval(() => {
        if (this.transport.seat && !this.client) this.transport.send(this.transport.hostSeat, { t: 'hello' }, true);
      }, 2000);
    }
    document.addEventListener('visibilitychange', () => {
      if (this.transport.isHost && !this.solo && document.hidden && this.host && this.host.state.phase !== 'matchEnd') {
        this.overlay.setStatus('Keep this tab visible: you are the host.');
      } else if (!document.hidden) this.overlay.setStatus('');
    });
  }

  get isHost() { return this.transport.isHost; }
  get solo() { return !!this.transport.botSeats?.length; }

  private onRoster(roster: RosterEntry[]) {
    this.host?.roster(roster);
    if (this.screen === 'setup') {
      if (this.booted) this.overlay.updateSetupRoster(roster);
      if (this.booted && !document.querySelector('.panel.setup:not([hidden])')) this.render();
    }
  }

  private render() {
    if (!this.booted || this.screen === 'ended') return;
    if (this.screen === 'setup') {
      this.switchScene('Setup');
      this.overlay.showSetup({
        isHost: this.isHost, solo: this.solo, roster: this.transport.roster, settings: this.settings,
        onStart: s => this.startMatch(s), onLeave: () => this.leave(),
        message: this.transport.seat ? undefined : 'Joining the lobby…',
      });
    } else if (this.screen === 'match') {
      this.switchScene('Match');
      this.overlay.showHud();
    } else if (this.screen === 'results' && this.client) {
      this.switchScene('Results');
      this.overlay.showResults(this.client, {
        isHost: this.isHost, onAgain: this.isHost ? () => this.backToSetup() : undefined, onLeave: () => this.leave(),
      });
    }
  }

  private switchScene(key: string) {
    for (const scene of ['Setup', 'Match', 'Results']) {
      if (scene !== key && this.game.scene.isActive(scene)) this.game.scene.stop(scene);
    }
    if (!this.game.scene.isActive(key)) this.game.scene.start(key);
  }

  // ---------------------------------------------------------------- host

  private startMatch(settings: Settings) {
    if (!this.isHost || this.host) return;
    this.settings = settings;
    const t = this.transport;
    this.host = new HostSim(settings, t.roster.map(r => ({ ...r })), t.seat, getMap, {
      sendReliable: (seat, msg) => t.send(seat, msg, true),
      sendState: (seat, msg) => t.send(seat, msg, false),
      broadcastRelay: msg => t.broadcastRelay(msg),
      isRelayed: seat => t.isRelayed(seat),
    });
    this.bots = t.botSeats?.length ? new BotDriver(this.host, t.botSeats) : null;
    this.host.start();
    this.client = new GameClient(t.seat, this.host.mapId());
    this.client.welcome({
      t: 'welcome', settings, mapId: this.host.mapId(), seat: t.seat,
      names: Object.fromEntries(t.roster.map(r => [r.seat, r.name])), phase: this.host.state.phase,
    });
    this.feedHostClient();
    this.worker?.terminate();
    this.worker = new Worker(new URL('../sim/tick.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = ({ data }) => {
      for (let i = 0; i < Number(data); i++) {
        if (!this.host) return;
        this.bots?.tick();
        this.host.update();
        this.feedHostClient();
      }
    };
    this.screen = 'match';
    this.render();
  }

  private feedHostClient() {
    if (!this.host || !this.client) return;
    const events = this.host.drainEvents();
    for (const ev of events) this.client.event(ev);
    this.bots?.hear(events);
    this.client.receive(this.host.snapshotFor(this.transport.seat));
    this.checkMatchEnd();
  }

  private backToSetup() {
    this.worker?.terminate();
    this.worker = null;
    this.host = null;
    this.bots = null;
    this.client = null;
    for (const r of this.transport.roster) {
      if (r.seat !== this.transport.seat && r.connected) this.transport.send(r.seat, { t: 'setup' }, true);
    }
    this.screen = 'setup';
    this.render();
  }

  // ---------------------------------------------------------------- messages

  private onMessage(from: number, data: unknown) {
    if (!data || typeof data !== 'object') return;
    if (this.isHost) {
      if (this.host) this.host.receive(from, data);
      else if ((data as { t?: string }).t === 'hello') this.transport.send(from, { t: 'setup' }, true);
      return;
    }
    if (from !== this.transport.hostSeat) return;
    const msg = data as HostMessage | { t: 'setup' };
    switch (msg.t) {
      case 'welcome':
        if (!this.client) this.client = new GameClient(msg.seat, msg.mapId);
        this.client.welcome(msg);
        this.client.relayed = this.transport.isRelayed(this.transport.seat);
        if (this.screen !== 'match') { this.screen = 'match'; this.render(); }
        break;
      case 'setup':
        this.client = null;
        if (this.screen !== 'setup') { this.screen = 'setup'; this.render(); }
        break;
      case 'ended':
        this.end(msg.message);
        break;
      default:
        if (this.client && (msg.t === 'snap' || msg.t === 'event' || msg.t === 'roster')) {
          this.client.receive(msg);
          this.checkMatchEnd();
        }
    }
  }

  private checkMatchEnd() {
    if (this.client?.phase === 'matchEnd' && this.screen === 'match') {
      this.screen = 'results';
      window.setTimeout(() => this.render(), 1500);
    }
  }

  /** Called by the Match scene every 30 Hz input tick. */
  sendInput(msg: InputMsg) {
    if (this.isHost) { this.host?.receive(this.transport.seat, msg); return; }
    const now = performance.now();
    const relayed = this.transport.isRelayed(this.transport.seat);
    if (this.client) this.client.relayed = relayed;
    if (relayed) {
      // Relay budget: only on change, at most RELAY_HZ, plus a slow keepalive.
      const prev = this.lastSent;
      const changed = !prev || prev.up !== msg.up || prev.down !== msg.down || prev.left !== msg.left
        || prev.right !== msg.right || Math.abs(prev.aim - msg.aim) > 0.05;
      if (now - this.lastSentAt < 1000 / RELAY_HZ) return;
      if (!changed && now - this.lastSentAt < INPUT_KEEPALIVE_MS) return;
    }
    this.lastSent = msg;
    this.lastSentAt = now;
    this.transport.send(this.transport.hostSeat, msg, false);
  }

  sendAction(msg: GuestMessage) {
    if (this.isHost) this.host?.receive(this.transport.seat, msg);
    else this.transport.send(this.transport.hostSeat, msg, true);
  }

  // ---------------------------------------------------------------- leaving

  private end(message: string) {
    if (this.screen === 'ended') return;
    this.screen = 'ended';
    this.worker?.terminate();
    clearInterval(this.helloTimer);
    this.keys.release();
    this.game.scene.getScenes(true).forEach(s => this.game.scene.stop(s.scene.key));
    this.overlay.showMessage('Match ended', message);
    const back = document.createElement('button');
    back.className = 'button';
    back.textContent = this.overlay.leaveLabel;
    back.onclick = () => this.leave();
    document.querySelector('.panel.message')?.append(back);
  }

  leave() {
    this.worker?.terminate();
    clearInterval(this.helloTimer);
    this.transport.leave();
    this.exit();
  }
}
