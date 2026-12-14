const NO_ERROR = 0;
const NO_SUCH_NAME = 3;
const TXT = 16;

// A long TXT value travels as several quoted strings that belong together.
function unquoted(data: string): string {
  if (!data.startsWith('"')) return data;
  const parts = data.match(/"((?:[^"\\]|\\.)*)"/g) ?? [];
  return parts.map((part) => part.slice(1, -1).replace(/\\(.)/g, '$1')).join('');
}

// Reads the JSON that https://dns.google/resolve returns. Null means the service gave no usable
// answer, which is different from an answer that holds no records.
export function readTxtAnswer(body: unknown): string[] | null {
  if (typeof body !== 'object' || body === null) return null;
  const { Status, Answer } = body as { Status?: unknown; Answer?: unknown };
  if (Status === NO_SUCH_NAME) return [];
  if (Status !== NO_ERROR) return null;
  if (!Array.isArray(Answer)) return [];

  const records: string[] = [];
  for (const entry of Answer as unknown[]) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { type, data } = entry as { type?: unknown; data?: unknown };
    if (type === TXT && typeof data === 'string') records.push(unquoted(data));
  }
  return records;
}
