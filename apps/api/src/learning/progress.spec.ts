import { describe, expect, it } from 'vitest';
import { isVideoComplete, mergeRanges, watchedSeconds } from './progress.js';

describe('progress ranges', () => {
  it('unions duplicate and overlapping ranges without double counting', () => {
    const ranges = mergeRanges([
      { start: 0, end: 30 },
      { start: 20, end: 50 },
      { start: 0, end: 30 },
    ]);
    expect(ranges).toEqual([{ start: 0, end: 50 }]);
    expect(watchedSeconds(ranges)).toBe(50);
  });

  it('only completes video once watched duration reaches 90 percent', () => {
    expect(isVideoComplete([{ start: 0, end: 89.9 }], 100)).toBe(false);
    expect(isVideoComplete([{ start: 0, end: 90 }], 100)).toBe(true);
  });
});
