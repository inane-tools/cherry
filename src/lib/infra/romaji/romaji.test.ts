import { afterEach, expect, it, vi } from 'vitest';
import { ROMAJI_IDLE_MS, readJapaneseLines, setRomajiWorkerFactory, stopRomajiWorker } from './romaji';

afterEach(() => { stopRomajiWorker(); vi.useRealTimers(); });
function fakeWorker() {
  const worker = { onmessage: null as ((event: MessageEvent) => void) | null, terminate: vi.fn(), posted: [] as { id: number; base: string; lines: string[] }[],
    postMessage(message: { id: number; base: string; lines: string[] }) { worker.posted.push(message); } };
  return worker;
}

it('starts one worker, answers each request, and ends it after a quiet while', async () => {
  vi.useFakeTimers();
  const worker = fakeWorker(); const factory = vi.fn(() => worker);
  setRomajiWorkerFactory(factory);
  const first = readJapaneseLines(['夢']); const second = readJapaneseLines(['恋']);
  expect(factory).toHaveBeenCalledOnce();
  expect(worker.posted[0]).toMatchObject({ lines: ['夢'], base: new URL('kuromoji/', document.baseURI).href });
  worker.onmessage!({ data: { id: worker.posted[1].id, result: [{ romanized: 'koi', reading: [] }] } } as MessageEvent);
  worker.onmessage!({ data: { id: worker.posted[0].id, error: 'Dictionary file base.dat.gz: HTTP 404' } } as MessageEvent);
  await expect(second).resolves.toEqual([{ romanized: 'koi', reading: [] }]);
  await expect(first).rejects.toThrow('HTTP 404');
  vi.advanceTimersByTime(ROMAJI_IDLE_MS - 1);
  expect(worker.terminate).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(worker.terminate).toHaveBeenCalledOnce();
  // The next request starts a new one.
  void readJapaneseLines(['夢']).catch(() => {});
  expect(factory).toHaveBeenCalledTimes(2);
});
