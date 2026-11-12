export type WatchedRange = { start: number; end: number };

export function mergeRanges(ranges: WatchedRange[]): WatchedRange[] {
  return ranges
    .filter(
      (range) =>
        Number.isFinite(range.start) && Number.isFinite(range.end) && range.end > range.start,
    )
    .sort((a, b) => a.start - b.start)
    .reduce<WatchedRange[]>((merged, range) => {
      const previous = merged.at(-1);
      if (!previous || range.start > previous.end) merged.push({ ...range });
      else previous.end = Math.max(previous.end, range.end);
      return merged;
    }, []);
}

export function watchedSeconds(ranges: WatchedRange[]): number {
  return mergeRanges(ranges).reduce((total, range) => total + range.end - range.start, 0);
}

export function parseRanges(value: unknown): WatchedRange[] {
  if (!Array.isArray(value)) return [];
  return mergeRanges(
    value.flatMap((item) => {
      if (
        typeof item === 'object' &&
        item !== null &&
        'start' in item &&
        'end' in item &&
        typeof item.start === 'number' &&
        typeof item.end === 'number'
      ) {
        return [{ start: item.start, end: item.end }];
      }
      return [];
    }),
  );
}

export function isVideoComplete(ranges: WatchedRange[], durationSec: number): boolean {
  return durationSec > 0 && watchedSeconds(ranges) >= durationSec * 0.9;
}
