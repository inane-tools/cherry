// The page side of the romaji worker: one worker, started on the first
// Japanese lyrics and ended after a while without requests, since the
// dictionary takes a lot of memory and most songs need none.
import type { readLine } from '$lib/core/romaji';
import type { RomajiRequest, RomajiResponse } from './romajiWorker';

export type LineReading = ReturnType<typeof readLine>;
type WorkerLike = Pick<Worker, 'postMessage' | 'terminate'> & { onmessage: ((event: MessageEvent<RomajiResponse>) => void) | null };

/** How long the worker (and its dictionary) stays after the last request. */
export const ROMAJI_IDLE_MS = 30_000; // the dictionary loads in ~0.4 s; each song is read once

let createWorker = (): WorkerLike => new Worker(new URL('./romajiWorker.ts', import.meta.url), { type: 'module' });
let worker: WorkerLike | null = null;
let nextId = 0;
let idle: ReturnType<typeof setTimeout> | undefined;
const pending = new Map<number, { resolve: (value: LineReading[]) => void; reject: (error: Error) => void }>();

/** Tests swap in a fake worker. */
export function setRomajiWorkerFactory(factory: () => WorkerLike): void {
  stopRomajiWorker(); createWorker = factory;
}

export function stopRomajiWorker(): void {
  clearTimeout(idle);
  worker?.terminate(); worker = null;
  for (const request of pending.values()) request.reject(new Error('Romaji reader stopped'));
  pending.clear();
}

/** Each line's romaji pieces, or null for a line with no Japanese. */
export function readJapaneseLines(lines: string[]): Promise<LineReading[]> {
  clearTimeout(idle);
  if (!worker) {
    worker = createWorker();
    worker.onmessage = ({ data }) => {
      const request = pending.get(data.id);
      if (!request) return;
      pending.delete(data.id);
      if ('error' in data) request.reject(new Error(data.error)); else request.resolve(data.result);
      if (!pending.size) idle = setTimeout(stopRomajiWorker, ROMAJI_IDLE_MS);
    };
  }
  const id = ++nextId;
  const base = new URL('kuromoji/', document.baseURI).href;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker!.postMessage({ id, base, lines } satisfies RomajiRequest);
  });
}
