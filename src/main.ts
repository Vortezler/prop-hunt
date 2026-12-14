import './style.css';
import { Session } from './game/session';
import { Overlay } from './game/hud';
import { LocalTransport, localOptions } from './net/local';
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
  new Overlay(ui).showMessage(
    'Prop Hunt',
    'Prop Hunt is played from a Game Hub lobby. Open Game Hub, choose Prop Hunt, create or join a lobby, and open the match when the host starts it.',
    { href: hub.hubUrl() + '?game=prop-hunt', label: 'Open Game Hub' },
  );
}

void boot();
