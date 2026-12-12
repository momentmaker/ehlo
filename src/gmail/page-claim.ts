export function claimPage(root: HTMLElement, instanceId: string): boolean {
  const owner = root.dataset.ehlo;
  if (owner !== undefined && owner !== instanceId) return false;
  root.dataset.ehlo = instanceId;
  return true;
}
