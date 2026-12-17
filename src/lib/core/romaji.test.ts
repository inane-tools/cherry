import { beforeAll, expect, it } from 'vitest';
import * as kuromoji from '@patdx/kuromoji';
import NodeDictionaryLoader from '@patdx/kuromoji/node';
import { hasJapanese, readLine } from './romaji';

let tokenizer: Awaited<ReturnType<kuromoji.TokenizerBuilder['build']>>;
beforeAll(async () => {
  tokenizer = await new kuromoji.TokenizerBuilder({ loader: new NodeDictionaryLoader({ dic_path: 'node_modules/@patdx/kuromoji/dict/' }) }).build();
}, 30000);
const read = (text: string) => readLine(tokenizer.tokenize(text));

it('reads real lyric lines into romaji, words joined with their endings', () => {
  const lines: Record<string, string> = {
    // 未だに and どれほど are one word each in the dictionary.
    '夢ならばどれほどよかったでしょう': 'yume nara ba dorehodo yokatta deshou',
    '未だにあなたのことを夢にみる': 'imadani anata no koto o yume ni miru',
    '帰ってきた': 'kaette kita',
    '忘れた物を取りに帰るように': 'wasureta mono o tori ni kaeru you ni',
    '私はラーメンへ行った': 'watashi wa raamen e itta',
  };
  const out = Object.fromEntries(Object.keys(lines).map(text => [text, read(text)?.romanized]));
  for (const [text, expected] of Object.entries(lines)) expect.soft(out[text], text).toBe(expected);
});

it('keeps Latin words and punctuation, and pieces line up with the text', () => {
  const result = read('Lemonみたいに、苦い')!;
  expect(result.reading.map(piece => piece.text).join('')).toBe('Lemonみたいに、苦い');
  expect(result.romanized).toBe('Lemon mitai ni、 nigai');
  expect(read('Just English')).toBeNull();
  expect(hasJapanese([{ text: '你好' }])).toBe(false);
  expect(hasJapanese([{ text: 'ok' }, { text: 'すき' }])).toBe(true);
});
