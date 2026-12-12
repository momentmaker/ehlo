export interface Countdown {
  cancel(): void;
}

export function startCountdown(
  seconds: number,
  onTick: (remaining: number) => void,
  onDone: () => void,
): Countdown {
  let remaining = seconds;
  const timer = setInterval(() => {
    remaining -= 1;
    if (remaining > 0) {
      onTick(remaining);
      return;
    }
    clearInterval(timer);
    onDone();
  }, 1000);
  return { cancel: () => clearInterval(timer) };
}
