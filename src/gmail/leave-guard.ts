export interface LeaveGuard {
  set(owner: object, busy: boolean): void;
}

function askBeforeLeaving(event: Event): void {
  event.preventDefault();
  (event as BeforeUnloadEvent).returnValue = true;
}

export function createLeaveGuard(target: EventTarget): LeaveGuard {
  const busyOwners = new Set<object>();

  return {
    set(owner, busy) {
      const wasBusy = busyOwners.size > 0;
      if (busy) busyOwners.add(owner);
      else busyOwners.delete(owner);
      const isBusy = busyOwners.size > 0;

      if (isBusy && !wasBusy) target.addEventListener('beforeunload', askBeforeLeaving);
      if (!isBusy && wasBusy) target.removeEventListener('beforeunload', askBeforeLeaving);
    },
  };
}
