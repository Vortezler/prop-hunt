import './style.css';
import { Session } from './game/session';
import { Overlay } from './game/hud';
import { LocalTransport, localOptions } from './net/local';
import { clampBots, DEFAULT_BOTS, MAX_BOTS, MIN_BOTS, SoloTransport } from './net/solo';
import type { Transport } from './net/transport';

const ui = document.querySelector<HTMLElement>('#ui')!;
const params = new URLSearchParams(location.search);

function start(transport: Transport, exit: () => void) {
  const session = new Session(transport, ui, exit);
  (window as unknown as { propHunt?: Session }).propHunt = session; // test hook
}

async function boot() {
  const hub = await import('./net/hub');
  const launch = hub.connectHubLaunch();
  if (launch) {
    const overlay = new Overlay(ui);
    overlay.setStatus('Connecting to the Game Hub lobby…');
    try {
      const transport = await launch;
      start(transport, () => hub.exitToHub());
    } catch (error) {
      overlay.showMessage('Could not open the match', (error as Error).message, { href: hub.hubUrl() + '?game=prop-hunt', label: 'Back to Game Hub' });
    }
    return;
  }
  if (import.meta.env.DEV && params.get('dev') === 'local') {
    start(new LocalTransport(localOptions(params)), () => { location.href = location.pathname; });
    return;
  }
  const savedName = () => { try { return localStorage.getItem('prop-hunt-name') ?? ''; } catch { return ''; } };
  const solo = (name: string, bots: number) => {
    try { localStorage.setItem('prop-hunt-name', name); } catch { /* storage blocked */ }
    overlay.hideLanding();
    start(new SoloTransport(name, bots), () => { location.href = location.pathname; });
  };
  const overlay = new Overlay(ui);
  // ?solo=1 (optionally &bots=3&name=Ann) skips the start page.
  if (params.get('solo') === '1') {
    solo((params.get('name') ?? savedName()).slice(0, 24), clampBots(params.get('bots') ?? DEFAULT_BOTS));
    return;
  }
  overlay.showLanding({
    hubHref: hub.hubUrl() + '?game=prop-hunt', name: savedName(), bots: DEFAULT_BOTS, min: MIN_BOTS, max: MAX_BOTS,
    onSolo: solo,
  });
}

void boot();
