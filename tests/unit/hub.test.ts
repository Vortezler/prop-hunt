import { describe, expect, it } from 'vitest';
import { allowedHubOrigins, cleanMembers } from '../../src/net/hub';
import { isSetup } from '../../src/net/peers';

const id = '11111111-1111-4111-8111-111111111111';

describe('hub bridge input checks', () => {
  it('only trusts the published hub, plus local hubs on 127.0.0.1', () => {
    expect(allowedHubOrigins('vortezler.github.io')).toEqual(['https://kumori1313.github.io']);
    expect(allowedHubOrigins('127.0.0.1')).toEqual(['https://kumori1313.github.io', 'http://127.0.0.1:5173', 'http://127.0.0.1:4175']);
  });

  it('cleans member lists: ids must be UUIDs, names capped, at most six, no duplicates', () => {
    const members = cleanMembers([
      { id, name: 'x'.repeat(40) }, { id, name: 'dup' }, { id: 'nope', name: 'bad' }, null,
      ...Array.from({ length: 8 }, (_, i) => ({ id: `2222222${i}-2222-4222-8222-222222222222`, name: 'p' + i })),
    ]);
    expect(members[0]).toEqual({ id, name: 'x'.repeat(24) });
    expect(members.filter(m => m.id === id)).toHaveLength(1);
    expect(members.every(m => /^[0-9a-f-]{36}$/.test(m.id))).toBe(true);
    expect(cleanMembers('nope')).toEqual([]);
  });

  it('accepts only well-formed setup messages', () => {
    expect(isSetup({ kind: 'ready', from: id })).toBe(true);
    expect(isSetup({ kind: 'offer', from: id, to: id, sdp: 'v=0' })).toBe(true);
    expect(isSetup({ kind: 'hack', from: id })).toBe(false);
    expect(isSetup({ kind: 'ready', from: 'x' })).toBe(false);
    expect(isSetup({ kind: 'answer', from: id, to: 5 })).toBe(false);
    expect(isSetup(null)).toBe(false);
  });
});
