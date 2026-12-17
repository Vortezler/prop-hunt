import Phaser from 'phaser';
import { TICK_HZ, TILE } from '../../shared/constants';
import { propType } from '../../maps/props';
import { anchorCenter, centerTarget, nearestDisguise, shapeOf, snapAnchor, type CompiledMap, type PropInstance } from '../../sim/world';
import type { WireEvent } from '../../shared/types';
import { CHAOS_TEXT } from '../hud';
import type { Session } from '../session';
import { FLOOR_KEYS } from './Boot';
import { playFound, playPhase, playReload, playShot, playStab, playWhistle } from '../audio';

const VIEW_W = 30 * TILE; // about 30 x 17 tiles on screen
const VIEW_H = 17 * TILE;
const HUD_MARGIN = 60; // screen px kept clear above and below the map overview (HUD bars)
const SIDE_PANEL = 352; // screen px kept clear on the right during the reveal: a 320 px scoreboard plus margins
const SIDE_MIN_WIDTH = 900; // narrower screens skip the side scoreboard

type CameraMode = 'follow' | 'overview' | 'reveal';
const CUE_MS = 2500; // how long a sound's arrow stays up
const CUE_RADIUS = 64; // screen px from your character to the arrows
const GRAB_RADIUS = 26; // px around your own sprite where a press starts a drag
const OFF_CENTER = 1; // px from the grid-aligned spot that counts as off-centre

interface PlayerSprites { body: Phaser.GameObjects.Image; gun: Phaser.GameObjects.Image }

export class Match extends Phaser.Scene {
  private session!: Session;
  private mapId = '';
  private floor?: Phaser.GameObjects.RenderTexture;
  private props: Phaser.GameObjects.Image[] = [];
  private sprites = new Map<number, PlayerSprites>();
  private fx!: Phaser.GameObjects.Graphics;
  private outlines!: Phaser.GameObjects.Graphics;
  private labels: Phaser.GameObjects.Text[] = [];
  private baseZoom = 1;
  private zoom = 1;
  private mode: CameraMode = 'follow';
  private ease = 0; // seconds of smoothing left after a camera mode change
  /** Recent sounds, drawn as arrows around you so they work without headphones. */
  private cues: { x: number; y: number; color: number; until: number }[] = [];
  private cueFx!: Phaser.GameObjects.Graphics;
  private dragging = false;
  /** Chaos blackout: a 2D canvas over the game, dark except for the flashlight. */
  private dark: HTMLCanvasElement | null = null;
  /** Your current aim (seekers): the flashlight follows it. */
  private aim = 0;
  private ghost!: Phaser.GameObjects.Image;
  private dropBox!: Phaser.GameObjects.Graphics;
  /** Seats outlined by the last frame's reveal (read by the browser tests). */
  revealed: number[] = [];
  private highlight!: Phaser.GameObjects.Graphics;
  private marker!: Phaser.GameObjects.Triangle;
  private accum = 0;
  private target: PropInstance | null = null;
  private tracers: { x1: number; y1: number; x2: number; y2: number; hit: string; until: number; slash?: boolean }[] = [];
  private lastPhase = '';

  constructor() { super('Match'); }

  create() {
    this.session = this.registry.get('session') as Session;
    this.sprites.clear();
    this.props = [];
    this.mapId = '';
    this.fx = this.add.graphics().setDepth(1e6);
    this.outlines = this.add.graphics().setDepth(1e6 + 3);
    this.dropBox = this.add.graphics().setDepth(1e6 + 5);
    this.cueFx = this.add.graphics().setDepth(1e6 + 6);
    this.cues = [];
    this.ghost = this.add.image(0, 0, 'player0').setScale(2).setAlpha(0.6).setDepth(1e6 + 4).setVisible(false);
    this.dragging = false;
    this.labels = [];
    this.mode = 'follow';
    this.revealed = [];
    this.highlight = this.add.graphics().setDepth(1e6 - 1);
    this.marker = this.add.triangle(0, 0, 0, 0, 10, 0, 5, 7, 0xffe066).setDepth(1e6 + 1).setVisible(false);
    this.cameras.main.setBackgroundColor('#0d0e12');
    this.cameras.main.roundPixels = true;
    this.scale.on('resize', this.fit, this);
    this.fit();
    this.input.mouse?.disableContextMenu();
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      window.focus();
      if (pointer.button !== 0) return;
      if (this.canDrag() && this.overSelf(pointer)) this.dragging = true;
      else this.tryShoot(pointer);
    });
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (!this.dragging) return;
      this.dragging = false;
      const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      this.centerOn(world.x, world.y);
    });
    this.events.once('shutdown', () => { this.scale.off('resize', this.fit, this); this.dark?.remove(); this.dark = null; });
    this.game.events.emit('scene', 'Match');
  }

  private fit() {
    const { width, height } = this.scale;
    this.baseZoom = Math.max(0.25, Math.min(width / VIEW_W, height / VIEW_H));
    if (this.mode === 'follow') { this.zoom = this.baseZoom; this.cameras.main.setZoom(this.zoom); }
  }

  private buildMap(map: CompiledMap) {
    this.floor?.destroy();
    for (const p of this.props) p.destroy();
    this.props = [];
    const rt = this.add.renderTexture(0, 0, map.w * 16, map.h * 16).setOrigin(0).setScale(2).setDepth(-10);
    rt.beginDraw();
    map.def.grid.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) rt.batchDrawFrame(FLOOR_KEYS[row[x]] ?? 'floor-wood', undefined, x * 16, y * 16);
    });
    rt.endDraw();
    this.floor = rt;
    for (const prop of map.props) {
      const img = this.add.image(prop.x, prop.y, 'prop-' + prop.type.id).setScale(2);
      img.setDepth(prop.y + prop.type.h * TILE / 2);
      this.props.push(img);
    }
    this.mapId = map.id;
  }

  private spritesFor(seat: number): PlayerSprites {
    let s = this.sprites.get(seat);
    if (!s) {
      s = {
        body: this.add.image(0, 0, 'player' + ((seat - 1) % 6)).setScale(2),
        gun: this.add.image(0, 0, 'pistol').setScale(2).setVisible(false),
      };
      this.sprites.set(seat, s);
    }
    return s;
  }

  /** Hiders still in play may drag themselves onto a tile centre. */
  private canDrag() {
    const client = this.session.client;
    const me = client?.me();
    return !!client && !!me && me.r === 0 && !me.f && client.canMove();
  }

  private overSelf(pointer: Phaser.Input.Pointer) {
    const [x, y] = this.session.client!.selfDraw(0);
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    return Math.abs(world.x - x) <= GRAB_RADIUS && Math.abs(world.y - y) <= GRAB_RADIUS;
  }

  /** Your footprint (disguise size) and the grid-aligned spot nearest a world point. */
  private snapSpot(x: number, y: number) {
    const client = this.session.client!;
    const [w, h] = shapeOf(client.me()?.d ?? null);
    const [ax, ay] = snapAnchor(x, y, w, h);
    return { ax, ay, w, h, ok: !!centerTarget(client.map, client.x, client.y, ax, ay, w, h) };
  }

  /** Ask the host to line you up with the grid nearest (x, y) (it checks range and space). */
  private centerOn(x: number, y: number) {
    if (!this.canDrag()) return;
    const spot = this.snapSpot(x, y);
    if (spot.ok) this.session.sendAction({ t: 'center', tx: spot.ax, ty: spot.ay });
  }

  /** While dragging: a see-through copy of you on the tile you would land on, boxed green or red. */
  private drawDrag(hider: boolean) {
    const client = this.session.client!;
    if (this.dragging && (!hider || !this.canDrag() || !this.input.activePointer.isDown)) this.dragging = false;
    this.dropBox.clear();
    this.ghost.setVisible(this.dragging);
    const canvas = this.game.canvas;
    const cursor = this.dragging ? 'grabbing' : hider && this.canDrag() && this.overSelf(this.input.activePointer) ? 'grab' : '';
    if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
    if (!this.dragging) return;
    const world = this.cameras.main.getWorldPoint(this.input.activePointer.x, this.input.activePointer.y);
    const { ax, ay, w, h, ok } = this.snapSpot(world.x, world.y);
    const me = client.me()!;
    this.ghost.setTexture(me.d ? 'prop-' + me.d : 'player' + ((client.seat - 1) % 6)).setFlipX(false);
    this.ghost.setPosition(...anchorCenter(ax, ay, w, h));
    this.dropBox.lineStyle(2 / this.zoom, ok ? 0x6dff8a : 0xff5b5b, 1);
    this.dropBox.strokeRect(ax * TILE, ay * TILE, w * TILE, h * TILE);
  }

  private tryShoot(pointer: Phaser.Input.Pointer) {
    const client = this.session.client;
    if (!client) return;
    const now = performance.now();
    if (!client.canShoot(now)) return;
    const [sx, sy] = client.selfDraw(0);
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const aim = Math.atan2(world.y - sy, world.x - sx);
    client.noteShot(now);
    this.session.sendAction({ t: 'shoot', aim, id: Math.floor(now) });
    // Muzzle flash right away; the host's shot event draws the real tracer.
    if (!client.knife && client.me()?.wp !== 'knife') this.tracers.push({ x1: sx, y1: sy, x2: sx + Math.cos(aim) * 22, y2: sy + Math.sin(aim) * 22, hit: 'flash', until: now + 60 });
  }

  update(_time: number, deltaMs: number) {
    const client = this.session.client;
    if (!client) return;
    const dt = Math.min(deltaMs, 100) / 1000;
    const now = performance.now();
    const keys = this.session.keys;
    if (this.mapId !== client.map.id) this.buildMap(client.map);

    // Aim follows the mouse for the seeker.
    const [selfX, selfY] = client.selfDraw(0);
    const pointer = this.input.activePointer;
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const aim = Math.atan2(world.y - selfY, world.x - selfX);
    this.aim = aim;

    // Fixed 30 Hz input ticks with prediction.
    this.accum += dt;
    while (this.accum >= 1 / TICK_HZ) {
      this.accum -= 1 / TICK_HZ;
      this.session.sendInput(client.inputTick({ up: keys.up, down: keys.down, left: keys.left, right: keys.right, aim }));
    }

    const me = client.me();
    const hider = !!me && me.r === 0;
    const spectating = !!me && (!!me.f || !me.c) && client.phase !== 'matchEnd';
    this.target = null;
    const cooldown = client.phase === 'seeking' ? Math.max(0, client.disguiseReadyAt - now) : 0;
    if (hider && !me!.f && (client.phase === 'hiding' || client.phase === 'seeking')) {
      this.target = nearestDisguise(client.map, client.x, client.y, undefined, me!.d);
      if (this.target && keys.take('KeyE') && cooldown <= 0) this.session.sendAction({ t: 'disguise', propIndex: this.target.index });
    } else keys.take('KeyE');
    if (keys.take('KeyR') && client.isSeeker()) this.session.sendAction({ t: 'reload' });
    if (keys.take('KeyQ') && hider) this.centerOn(client.x, client.y);
    this.drawDrag(hider);

    // Seeker during hiding: the bare map. Round over with hiders left: show where they were.
    const survivors = client.phase === 'roundEnd'
      ? [...client.players.values()].filter(p => p.r === 0 && p.c && !p.f).map(p => p.s) : [];
    // Spectators (found or away) watch the whole map at once.
    const preview = client.isSeeker() && client.phase === 'hiding';
    const mode: CameraMode = preview || (spectating && !survivors.length) ? 'overview' : survivors.length ? 'reveal' : 'follow';
    // The host may let spectators see who the remaining hiders are.
    const watch = spectating && !!client.round?.si && client.phase === 'seeking'
      ? [...client.players.values()].filter(p => p.r === 0 && p.c && !p.f).map(p => p.s) : [];
    this.drawPlayers(now, dt, preview);
    this.drawCamera(dt, mode);
    this.drawReveal(mode === 'reveal' ? survivors : watch, mode === 'reveal' ? 0xff3b3b : 0xffc83d);
    this.drawEffects(now);
    this.handleEvents(client.drainEvents());
    this.drawCues(now, mode !== 'follow');
    this.drawBlackout(spectating);

    // HUD
    let hint = '';
    if (spectating) hint = me && !me.c ? '' : watch.length ? 'You were found. Spectating: remaining hiders are outlined in yellow. Hold Tab for scores.'
      : 'You were found. Spectating the whole map. Hold Tab for scores.';
    else if (client.phase === 'hiding' && hider) {
      const current = me?.d ? propType(me.d).name : null;
      hint = this.target ? `Press E to copy: ${this.target.type.name}` + (current ? ` (now: ${current})` : '')
        : current ? `Disguised as ${current}. Find another object to switch.` : 'Walk up to any object and press E to copy it.';
    } else if (client.phase === 'seeking' && hider && me?.wp) {
      hint = me.wp === 'knife' ? 'Armed with a knife: click to stab the seeker within a tile. A hit stuns them for 5 s.'
        : (me.ws ?? 0) > 0 ? `Armed with a gun (${me.ws} shots): click to shoot the seeker. A hit stuns them for 5 s.`
        : 'Out of shots. Stay hidden.';
    } else if (client.phase === 'seeking' && hider && me?.d) {
      const current = propType(me.d).name;
      hint = !this.target ? `You are a ${current}. Blend in, or walk up to another object to switch.`
        : cooldown > 0 ? `Switch again in ${Math.ceil(cooldown / 1000)} s (now: ${current})`
        : `Press E to copy: ${this.target.type.name} (now: ${current})`;
    }
    else if (client.phase === 'seeking' && client.isSeeker()) {
      if ((client.round?.sn ?? 0) > 0) hint = `Stunned by a hider! ${Math.ceil(client.round!.sn! / 1000)} s`;
      else if (client.knife) hint = 'Click to stab (about a tile of reach) · Stabbing a real object chips the knife';
      else if (client.mode === 'revolver') hint = 'Click to shoot: the bullet goes through everything to the next wall · R to reload';
      else if (client.mode === 'health') hint = 'Click to shoot · Hiders take 5 hits to find · R to reload';
      else if (!client.infection) hint = 'Click to shoot · R to reload · Hitting a real object costs 5 health';
      else if (me?.tu) hint = 'You were found! You join the seekers in a moment…';
      else if (me?.hl === 0) hint = 'Out of health: you can still walk around, but cannot shoot.';
      else hint = (me?.am ?? 0) > 0 ? `Click to shoot · ${me!.am} bullets left, no reloads` : 'Out of bullets: you can still walk around, but cannot shoot.';
    }
    // Off-centre hiders get told how to line up exactly with the grid.
    if (hider && !me!.f && (client.phase === 'hiding' || client.phase === 'seeking') && !this.dragging) {
      const { ax, ay, w, h } = this.snapSpot(client.x, client.y);
      const [sx, sy] = anchorCenter(ax, ay, w, h);
      const off = Math.hypot(client.x - sx, client.y - sy);
      if (off > OFF_CENTER) hint += (hint ? ' · ' : '') + 'Off-centre: drag yourself onto a tile, or press Q';
    }
    if (this.dragging) hint = 'Drop nearby to line up exactly with the floor tiles, like a real object.';
    if (mode === 'reveal') hint = 'Outlined in red: where the remaining hiders were hiding.';
    // During the reveal the scoreboard sits beside the map when there is room; otherwise it waits for Tab.
    const side = mode === 'reveal' && this.scale.width > SIDE_MIN_WIDTH;
    if (mode === 'reveal' && !side) hint += ' Hold Tab for scores.';
    const autoScores = client.phase === 'roundEnd' && (mode !== 'reveal' || side);
    this.session.overlay.update(client, { spectating, hint, scoreboard: keys.scoreboard || autoScores, reveal: side });
    if (client.phase !== this.lastPhase) {
      if (this.lastPhase && client.phase !== 'matchEnd') playPhase();
      this.lastPhase = client.phase;
    }
  }

  private drawPlayers(now: number, dt: number, bare = false) {
    const client = this.session.client!;
    const seen = new Set<number>();
    for (const v of client.views(now, dt)) {
      seen.add(v.seat);
      const s = this.spritesFor(v.seat);
      const visible = !bare && v.connected && !v.found && !v.hidden && client.phase !== 'lobby';
      s.body.setVisible(visible);
      s.gun.setVisible(visible && v.role === 'seeker');
      if (!visible) continue;
      if (v.disguise) {
        const type = propType(v.disguise);
        s.body.setTexture('prop-' + v.disguise).setFlipX(false);
        s.body.setPosition(v.x, v.y).setDepth(v.y + type.h * TILE / 2);
      } else {
        s.body.setTexture('player' + ((v.seat - 1) % 6));
        s.body.setFlipX(v.role === 'seeker' && Math.cos(v.aim) < 0);
        s.body.setPosition(v.x, v.y).setDepth(v.y + TILE / 2);
      }
      if (v.role === 'seeker') {
        s.gun.setTexture(client.knife ? 'knife' : 'pistol');
        s.gun.setPosition(v.x + Math.cos(v.aim) * 14, v.y + 4 + Math.sin(v.aim) * 14);
        s.gun.setRotation(v.aim).setFlipY(Math.cos(v.aim) < 0).setDepth(v.y + TILE / 2 + 1);
      }
    }
    for (const [seat, s] of this.sprites) if (!seen.has(seat)) { s.body.setVisible(false); s.gun.setVisible(false); }
    // Own-screen marker only: other players never see it.
    const me = client.me();
    const [x, y] = client.selfDraw(0);
    this.marker.setVisible(!!me && !me.f && me.c === 1 && !(client.isSeeker() && client.phase === 'hiding'));
    this.marker.setPosition(x - 5, y - 30);
    this.highlight.clear();
    if (this.target) {
      this.highlight.lineStyle(2, 0xffe066, 0.9);
      const w = this.target.type.w * TILE + 2, h = this.target.type.h * TILE + 2;
      this.highlight.strokeRect(this.target.x - w / 2, this.target.y - h / 2, w, h);
    }
  }

  private drawCamera(dt: number, mode: CameraMode) {
    const client = this.session.client!;
    const cam = this.cameras.main;
    const mapW = client.map.w * TILE, mapH = client.map.h * TILE;
    if (mode !== this.mode) { this.mode = mode; this.ease = 0.8; }
    this.ease = Math.max(0, this.ease - dt);
    const blend = this.ease > 0 ? Math.min(1, dt * 6) : 1;
    const { width, height } = this.scale;
    let zoom = this.baseZoom, cx: number, cy: number;
    if (mode !== 'follow') {
      // Fit the whole map between the HUD bars (and left of the scoreboard during the reveal).
      const side = mode === 'reveal' && width > SIDE_MIN_WIDTH ? SIDE_PANEL : 0;
      zoom = Math.max(0.1, Math.min((width - side - 24) / mapW, (height - 2 * HUD_MARGIN) / mapH));
      // Screen centre shows this world point, so the map's centre lands in the free area.
      cx = mapW / 2 + side / 2 / zoom; cy = mapH / 2;
    } else {
      // Follow yourself, kept inside the map; a map smaller than the screen sits centred.
      const [x, y] = client.selfDraw(0);
      const halfW = width / 2 / zoom, halfH = height / 2 / zoom;
      cx = mapW <= halfW * 2 ? mapW / 2 : Phaser.Math.Clamp(x, halfW, mapW - halfW);
      cy = mapH <= halfH * 2 ? mapH / 2 : Phaser.Math.Clamp(y, halfH, mapH - halfH);
    }
    this.zoom += (zoom - this.zoom) * blend;
    cam.useBounds = false;
    cam.setZoom(this.zoom);
    const mid = cam.midPoint;
    cam.centerOn(mid.x + (cx - mid.x) * blend, mid.y + (cy - mid.y) * blend);
  }

  /** Red boxes and names over the hiders still hidden when the round ended. */
  private drawReveal(seats: number[], color = 0xff3b3b) {
    const client = this.session.client!;
    this.outlines.clear();
    const scale = 1 / this.zoom; // constant thickness and text size on screen
    const shown: number[] = [];
    for (const v of client.views(performance.now(), 0)) {
      if (!seats.includes(v.seat)) continue;
      const type = v.disguise ? propType(v.disguise) : null;
      const w = (type?.w ?? 1) * TILE + 8, h = (type?.h ?? 1) * TILE + 8;
      this.outlines.lineStyle(3 * scale, color, 1);
      this.outlines.strokeRect(v.x - w / 2, v.y - h / 2, w, h);
      let label = this.labels[shown.length];
      if (!label) {
        label = this.add.text(0, 0, '', { fontFamily: 'system-ui', fontSize: '14px', color: '#ff6b6b', stroke: '#000', strokeThickness: 3 })
          .setOrigin(0.5, 1).setDepth(1e6 + 4);
        this.labels.push(label);
      }
      const name = client.names[v.seat] ?? 'Hider';
      label.setColor(color === 0xff3b3b ? '#ff6b6b' : '#ffd66b');
      label.setText(type ? `${name} · ${type.name}` : name).setScale(scale).setPosition(v.x, v.y - h / 2 - 2 * scale).setVisible(true);
      shown.push(v.seat);
    }
    for (let i = shown.length; i < this.labels.length; i++) this.labels[i].setVisible(false);
    this.revealed = shown;
  }

  private drawEffects(now: number) {
    this.fx.clear();
    this.tracers = this.tracers.filter(t => t.until > now);
    for (const t of this.tracers) {
      if (t.slash) {
        // Knife: a short arc swept around the aim, with a dot where it struck.
        const alpha = Math.min(1, (t.until - now) / 200);
        const aim = Math.atan2(t.y2 - t.y1, t.x2 - t.x1);
        this.fx.lineStyle(3, 0xe8eef5, alpha);
        this.fx.beginPath();
        this.fx.arc(t.x1, t.y1, 36, aim - 0.7, aim + 0.7);
        this.fx.strokePath();
        if (t.hit !== 'none') {
          this.fx.fillStyle(t.hit === 'hider' ? 0x6dff8a : t.hit === 'prop' ? 0xff6b5b : 0xcccccc, alpha);
          this.fx.fillCircle(t.x2, t.y2, t.hit === 'hider' ? 7 : 4);
        }
        continue;
      }
      if (t.hit === 'flash') {
        this.fx.fillStyle(0xfff1a8, 1);
        this.fx.fillCircle(t.x2, t.y2, 5);
        continue;
      }
      const alpha = Math.min(1, (t.until - now) / 200);
      this.fx.lineStyle(2, 0xfff1a8, alpha);
      this.fx.lineBetween(t.x1, t.y1, t.x2, t.y2);
      const color = t.hit === 'hider' ? 0x6dff8a : t.hit === 'prop' ? 0xff6b5b : 0xcccccc;
      this.fx.fillStyle(color, alpha);
      this.fx.fillCircle(t.x2, t.y2, t.hit === 'hider' ? 7 : 4);
    }
  }

  /** Seen-sound cues: an arrow around you pointing at each recent sound, and a ring where it came from. */
  private drawCues(now: number, overview: boolean) {
    const g = this.cueFx;
    g.clear();
    this.cues = this.cues.filter(c => c.until > now);
    if (!this.cues.length) return;
    const [mx, my] = this.session.client!.selfDraw(0);
    const s = 1 / this.zoom; // constant size on screen
    for (const c of this.cues) {
      const life = (c.until - now) / CUE_MS; // 1 -> 0
      const alpha = Math.min(1, life * 2);
      // Only an arrow around your own character: nothing is drawn at the source, which
      // would point straight at a hider.
      const dx = c.x - mx, dy = c.y - my;
      const dist = Math.hypot(dx, dy);
      if (overview || dist < 40) continue; // the whole map is on screen, or it is right here
      const ux = dx / dist, uy = dy / dist;
      const r = CUE_RADIUS * s;
      const tipX = mx + ux * (r + 16 * s), tipY = my + uy * (r + 16 * s);
      const baseX = mx + ux * r, baseY = my + uy * r;
      g.fillStyle(c.color, alpha);
      g.lineStyle(2 * s, 0x000000, alpha * 0.8);
      const pts = [
        new Phaser.Math.Vector2(tipX, tipY),
        new Phaser.Math.Vector2(baseX - uy * 10 * s, baseY + ux * 10 * s),
        new Phaser.Math.Vector2(baseX + uy * 10 * s, baseY - ux * 10 * s),
      ];
      g.fillPoints(pts, true);
      g.strokePoints(pts, true);
    }
  }

  /**
   * Chaos blackout. The seeker sees only a flashlight cone along their aim (and a little
   * around themselves); hiders see a small circle around themselves. Spectators see all.
   */
  private drawBlackout(spectating: boolean) {
    const client = this.session.client!;
    const on = client.round?.cx === 'blackout' && client.phase === 'seeking' && !spectating;
    if (!on) { if (this.dark) this.dark.hidden = true; return; }
    const canvas = this.game.canvas;
    if (!this.dark) {
      this.dark = document.createElement('canvas');
      this.dark.className = 'blackout-layer';
      canvas.parentElement!.append(this.dark);
    }
    const dark = this.dark;
    dark.hidden = false;
    const rect = canvas.getBoundingClientRect();
    const parent = canvas.parentElement!.getBoundingClientRect();
    Object.assign(dark.style, { left: `${rect.left - parent.left}px`, top: `${rect.top - parent.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    if (dark.width !== canvas.width || dark.height !== canvas.height) { dark.width = canvas.width; dark.height = canvas.height; }
    const ctx = dark.getContext('2d')!;
    const cam = this.cameras.main;
    const k = canvas.width / this.scale.width; // canvas pixels per game pixel
    const toScreen = (wx: number, wy: number) => [(wx - cam.worldView.x) * cam.zoom * k, (wy - cam.worldView.y) * cam.zoom * k];
    const [sx, sy] = toScreen(...client.selfDraw(0));
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, dark.width, dark.height);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.95)';
    ctx.fillRect(0, 0, dark.width, dark.height);
    ctx.globalCompositeOperation = 'destination-out';
    const tile = TILE * cam.zoom * k;
    const glow = (r: number, solid = 0.4) => {
      const g = ctx.createRadialGradient(sx, sy, r * solid, sx, sy, r);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      return g;
    };
    if (client.isSeeker()) {
      const reach = 10 * tile;
      ctx.fillStyle = glow(reach);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.arc(sx, sy, reach, this.aim - 0.45, this.aim + 0.45);
      ctx.closePath();
      ctx.fill();
      // A little light around the seeker, enough to see the sound arrows.
      ctx.fillStyle = glow(2.8 * tile, 0.75);
      ctx.beginPath(); ctx.arc(sx, sy, 2.8 * tile, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = glow(3.5 * tile);
      ctx.beginPath(); ctx.arc(sx, sy, 3.5 * tile, 0, Math.PI * 2); ctx.fill();
    }
  }

  private cue(x: number, y: number, color: number) {
    this.cues.push({ x, y, color, until: performance.now() + CUE_MS });
  }

  private listener() {
    const cam = this.cameras.main;
    return { x: cam.midPoint.x, y: cam.midPoint.y };
  }

  private handleEvents(events: WireEvent[]) {
    const client = this.session.client!;
    const listener = this.listener();
    for (const ev of events) {
      switch (ev.kind) {
        case 'shot':
          this.tracers.push({ ...ev, until: performance.now() + 250, slash: client.knife });
          if (client.knife) playStab(listener, ev.x1, ev.y1);
          else playShot(listener, ev.x1, ev.y1);
          if (ev.seat !== client.seat) this.cue(ev.x1, ev.y1, 0xffffff);
          if (ev.seat === client.seat && ev.hit === 'prop') {
            this.session.overlay.showToast(client.knife ? 'That was a real object: the knife chipped' : client.infection ? 'That was a real object' : 'That was a real object: −5 health', 1500);
          }
          break;
        case 'found': {
          const p = client.players.get(ev.seat);
          const name = client.names[ev.seat] ?? 'A hider';
          if (client.infection) this.session.overlay.showToast(ev.seat === client.seat ? 'You were found! Now you are a seeker.' : `${name} was found and joins the seekers!`);
          else this.session.overlay.showToast(ev.seat === client.seat ? 'You were found!' : `${name} was found!`);
          if (p) {
            playFound(listener, p.x, p.y);
            const text = this.add.text(p.x, p.y - 20, 'Found!', { fontFamily: 'system-ui', fontSize: '16px', color: '#6dff8a' })
              .setOrigin(0.5).setDepth(1e6 + 2);
            this.tweens.add({ targets: text, y: p.y - 60, alpha: 0, duration: 1200, onComplete: () => text.destroy() });
          }
          break;
        }
        case 'hit': {
          const name = client.names[ev.seat] ?? 'A hider';
          if (ev.seat === client.seat) this.session.overlay.showToast(`You were hit! Health ${ev.hp}`, 1500);
          else if (ev.by === client.seat) this.session.overlay.showToast(`Hit! That one has ${ev.hp} health left`, 1500);
          else if (client.me()?.r === 0) this.session.overlay.showToast(`${name} was hit (${ev.hp} health)`, 1500);
          break;
        }
        case 'hiderShot':
          // Only a sound and an arrow: nothing is drawn where the hider is.
          if (ev.weapon === 'gun') playShot(listener, ev.x, ev.y); else playStab(listener, ev.x, ev.y);
          if (ev.seat !== client.seat) this.cue(ev.x, ev.y, 0xff7a5c);
          break;
        case 'stun':
          if (ev.seat === client.seat) this.session.overlay.showToast('A hider got you! Stunned for 5 s', 2500);
          else if (ev.by === client.seat) this.session.overlay.showToast('You stunned the seeker!', 2000);
          else this.session.overlay.showToast('The seeker was stunned', 1500);
          break;
        case 'chaos': {
          const [title, text] = CHAOS_TEXT[ev.event];
          this.session.overlay.showToast(`Chaos: ${title}! ${text}`, 3500);
          playPhase();
          break;
        }
        case 'whistle':
          playWhistle(listener, ev.x, ev.y);
          if (ev.seat !== client.seat) this.cue(ev.x, ev.y, 0xffd23f);
          if (ev.seat === client.seat) this.session.overlay.showToast('You whistled!', 1500);
          break;
        case 'reload':
          if (ev.seat === client.seat) playReload();
          break;
        case 'phase':
          if (ev.phase === 'seeking') this.session.overlay.showToast(client.isSeeker()
            ? client.infection ? 'Go find them! 20 bullets, no reloads.' : client.knife ? 'Go find them! Get close and stab.' : 'Go find them!'
            : client.infection ? 'Seeker released! Anyone found joins the seekers.' : 'Seeker released! Switching disguise now has a 5 s cooldown.');
          break;
      }
    }
  }
}
