// Chrome stops an idle worker after 30 seconds. Any call to its API starts that time again.
const BEAT_MS = 20_000;

export function keepAwake(): () => void {
  const beat = setInterval(() => void chrome.runtime.getPlatformInfo(), BEAT_MS);
  return () => clearInterval(beat);
}

export function laterAwake(run: () => void, ms: number): () => void {
  const rest = keepAwake();
  const timer = setTimeout(() => {
    rest();
    run();
  }, ms);
  return () => {
    rest();
    clearTimeout(timer);
  };
}
