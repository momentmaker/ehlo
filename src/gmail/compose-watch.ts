export interface ComposeWatchOptions {
  countUnclaimed(): number;
  onChange(unattended: boolean): void;
  intervalMs: number;
  checksBeforeWarning: number;
}

export function unclaimedComposeForms(page: ParentNode, claimed: Iterable<Element>): number {
  const owners = [...claimed];
  return [...page.querySelectorAll('input[name="composeid"]')].filter(
    (input) => !owners.some((owner) => owner.contains(input)),
  ).length;
}

export function startComposeWatch(options: ComposeWatchOptions): () => void {
  let checksInARow = 0;
  let warned = false;

  const timer = setInterval(() => {
    checksInARow = options.countUnclaimed() > 0 ? checksInARow + 1 : 0;
    const unattended = checksInARow >= options.checksBeforeWarning;
    if (unattended === warned) return;
    warned = unattended;
    options.onChange(unattended);
  }, options.intervalMs);

  return () => clearInterval(timer);
}
