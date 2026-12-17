// Reads Japanese lyric lines into romaji off the main thread. The dictionary
// (~17 MB gzipped, more in memory) loads on the first request and stays until
// the page ends the worker after a while without requests (see romaji.ts).
import { TokenizerBuilder } from '@patdx/kuromoji';
import { readLine } from '$lib/core/romaji';

type Tokenizer = Awaited<ReturnType<TokenizerBuilder['build']>>;

export interface RomajiRequest { id: number; base: string; lines: string[] }
export type RomajiResponse = { id: number; result: ReturnType<typeof readLine>[] } | { id: number; error: string };

let tokenizer: Promise<Tokenizer> | null = null;

/** The dictionary files are gzip; a server that already decoded them is fine too. */
async function gunzip(buffer: ArrayBuffer): Promise<ArrayBuffer> {
  const bytes = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return buffer;
  return new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

function build(base: string): Promise<Tokenizer> {
  return new TokenizerBuilder({ loader: { async loadArrayBuffer(name: string) {
    const response = await fetch(new URL(name, base));
    if (!response.ok) throw new Error(`Dictionary file ${name}: HTTP ${response.status}`);
    return gunzip(await response.arrayBuffer());
  } } }).build();
}

self.onmessage = async (event: MessageEvent<RomajiRequest>) => {
  const { id, base, lines } = event.data;
  try {
    tokenizer ??= build(base);
    const ready = await tokenizer;
    (self as unknown as Worker).postMessage({ id, result: lines.map(text => readLine(ready.tokenize(text))) } satisfies RomajiResponse);
  } catch (error) {
    tokenizer = null; // try the dictionary again next time
    (self as unknown as Worker).postMessage({ id, error: String(error) } satisfies RomajiResponse);
  }
};
