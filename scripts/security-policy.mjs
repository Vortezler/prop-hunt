import { createHash } from 'node:crypto';

// The game never talks to Supabase: the hub relays everything through a
// MessagePort. WebRTC traffic is not governed by connect-src.
export function securityMeta(html, devPort) {
  const hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
    .map(match => `'sha256-${createHash('sha256').update(match[1].replace(/\r\n?/g, '\n')).digest('base64')}'`);
  const connect = ["'self'"];
  if (devPort) connect.push(`ws://127.0.0.1:${devPort}`);
  const content = [
    "default-src 'self'", `script-src 'self' ${hashes.join(' ')}`.trim(),
    "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
    `connect-src ${connect.join(' ')}`, "worker-src 'self' blob:", "media-src 'self' data: blob:",
    "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-src 'none'",
  ].join('; ');
  return [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content }, injectTo: 'head-prepend' },
    { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head-prepend' },
  ];
}
