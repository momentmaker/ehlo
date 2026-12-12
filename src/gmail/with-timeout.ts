import { DraftReadError } from '../send/compose-handle';

export function withTimeout<T>(work: Promise<T>, milliseconds: number, part: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new DraftReadError(part)), milliseconds);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
