import { describe, expect, it } from 'vitest';
import { flight } from './dot';

describe('flight', () => {
  const logo = { left: 100, top: 20, width: 10, height: 10 };
  const strike = { left: 200, top: 300, width: 320, height: 60 };
  const target = { left: 700, top: 180, width: 480, height: 400 };

  it('starts at the middle of the dot in the logo', () => {
    expect(flight(logo, strike, target)[0]).toEqual({ x: 105, y: 25 });
  });

  it('runs along the struck words at the height of the line through them', () => {
    const [, start, end] = flight(logo, strike, target);
    expect(start).toEqual({ x: 200, y: 333 });
    expect(end).toEqual({ x: 520, y: 333 });
  });

  it('comes to rest just inside the top left corner of the window', () => {
    expect(flight(logo, strike, target)[3]).toEqual({ x: 718, y: 200 });
  });
});
