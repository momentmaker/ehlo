import type { VisitEvent } from '../policy';

declare global {
  interface Window {
    // Set by the Umami script, when the site loads it and it is allowed to run.
    umami?: { track(name: string): void };
  }
}

// For a name read from the page's own markup (data-count).
export function trackByName(name: string): void {
  window.umami?.track(name);
}

// By name only. Nothing a visitor typed is ever passed here.
export function track(name: VisitEvent): void {
  trackByName(name);
}
