// Keeps a button's work from being started twice when it is pressed again before the page has
// been redrawn to show that it is running.
export function createBusy() {
  const running = new Set<string>();
  return {
    has: (id: string): boolean => running.has(id),
    async run(id: string, work: () => Promise<void>): Promise<void> {
      if (running.has(id)) return;
      running.add(id);
      try {
        await work();
      } finally {
        running.delete(id);
      }
    },
  };
}
