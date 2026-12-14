import type { Transport } from './transport';

export function hubUrl(): string {
  const parent = new URLSearchParams(location.hash.slice(1)).get('parent');
  if (location.hostname === '127.0.0.1' && parent === 'http://127.0.0.1:4175') return parent + '/game-hub/';
  if (import.meta.env.DEV) return 'http://127.0.0.1:5173/game-hub/';
  return location.hostname === 'vortezler.github.io' ? 'https://kumori1313.github.io/game-hub/' : '/game-hub/';
}

export function connectHubLaunch(): Promise<Transport> | null {
  return null;
}

export function exitToHub() {
  location.href = hubUrl() + '?game=prop-hunt';
}
