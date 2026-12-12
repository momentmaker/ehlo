export async function readIk(tabId: number): Promise<string | null> {
  try {
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: () => {
        const globals = (window as unknown as { GLOBALS?: unknown }).GLOBALS;
        const value: unknown = Array.isArray(globals) ? globals[9] : null;
        return typeof value === 'string' ? value : null;
      },
    });
    const result: unknown = injection?.result;
    return typeof result === 'string' && /^[0-9a-f]+$/i.test(result) ? result : null;
  } catch {
    return null;
  }
}
