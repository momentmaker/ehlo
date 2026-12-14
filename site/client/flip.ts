const PASSING = '·';

// A departures board: the letters arrive from the left, one per frame, with a passing mark on
// the letter that is turning.
export function flipFrames(from: string, to: string): string[] {
  if (from === to) return [];
  let same = 0;
  while (same < from.length && from[same] === to[same]) same += 1;
  const length = Math.max(from.length, to.length);
  const frames: string[] = [];
  for (let turning = same; turning < length; turning += 1)
    frames.push(`${to.slice(0, turning)}${PASSING}${from.slice(turning + 1)}`.slice(0, length));
  frames.push(to);
  return frames;
}
