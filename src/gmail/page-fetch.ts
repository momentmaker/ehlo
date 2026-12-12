const SIGN_IN_PREFIX = 'https://accounts.google.com/';
const PAGE_FETCH_TIMEOUT_MS = 30_000;

export interface FetchedBytes {
  bytes: Uint8Array;
  contentType: string;
}

export interface PageFetcher {
  text(url: string): Promise<string>;
  bytes(url: string): Promise<FetchedBytes>;
}

export function createPageFetcher(fetchFn: typeof fetch): PageFetcher {
  async function get(url: string): Promise<Response> {
    const response = await fetchFn(url, {
      credentials: 'include',
      signal: AbortSignal.timeout(PAGE_FETCH_TIMEOUT_MS),
    });
    if (response.url.startsWith(SIGN_IN_PREFIX)) {
      throw new Error('Gmail asked to sign in again');
    }
    if (!response.ok) throw new Error(`Gmail answered ${response.status}`);
    return response;
  }

  return {
    async text(url) {
      return (await get(url)).text();
    },
    async bytes(url) {
      const response = await get(url);
      const declared = response.headers.get('content-type') ?? '';
      return {
        bytes: new Uint8Array(await response.arrayBuffer()),
        contentType: declared.split(';')[0]?.trim().toLowerCase() ?? '',
      };
    },
  };
}
