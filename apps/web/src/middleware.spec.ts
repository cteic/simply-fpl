import { NextRequest } from 'next/server';

import { describe, expect, it } from 'vitest';

import { middleware } from './middleware';

function run(path: string) {
  return middleware(new NextRequest(new URL(path, 'http://localhost:3000')));
}

describe('middleware', () => {
  it('sends the retired /rivals route to the rivals section of the home page', () => {
    const res = run('/rivals');
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('http://localhost:3000/#rivals');
  });

  it('lets a league rivals route through so the link from /leagues opens it', () => {
    const res = run('/rivals/999');
    expect(res.headers.get('location')).toBeNull();
    expect(res.headers.get('x-middleware-next')).toBe('1');
  });

  it('still rewrites a head-to-head route to the static shell', () => {
    const res = run('/h2h/1/2');
    expect(res.headers.get('x-middleware-rewrite')).toBe('http://localhost:3000/h2h');
  });
});
