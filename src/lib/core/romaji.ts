// Romaji for Japanese lyrics, from a morphological analyzer's tokens
// (kuromoji with the IPA dictionary: part of speech in Japanese, reading in
// katakana). Kept free of the analyzer so it can be tested on its own.
import { toRomaji } from 'wanakana';
import type { LyricReading } from './models';

/** The parts of a kuromoji token this needs. */
export interface ReadingToken {
  surface_form: string;
  pos: string;
  pos_detail_1?: string;
  basic_form?: string;
  reading?: string;
}

const KANA = /[぀-ヿ]/;
const JAPANESE = /[぀-ヿ㐀-䶿一-鿿々〆ー]/;
const KANA_ONLY = /^[぀-ヿー]+$/;

/** Whether a line has any Japanese (kana or kanji) to read. */
export function isJapanese(text: string): boolean {
  return JAPANESE.test(text);
}

/** Lyrics are Japanese when some line has kana (Chinese has none). */
export function hasJapanese(lines: { text: string }[]): boolean {
  return lines.some(line => KANA.test(line.text));
}

/**
 * Whether a token belongs to the word before it rather than starting one:
 * inflections (よかっ|た → yokatta, 帰っ|て → kaette) and suffixes. The
 * copula (だ, です: なら, でしょ) and helper verbs (てき|た) stand alone, as
 * do particles, as in Hepburn: "yume nara", "kaette kita".
 */
function joinsPrevious(token: ReadingToken): boolean {
  const detail = token.pos_detail_1 ?? '';
  if (token.pos === '助動詞') return token.basic_form !== 'だ' && token.basic_form !== 'です';
  if ((token.pos === '動詞' || token.pos === '形容詞') && detail === '接尾') return true;
  if (token.pos === '名詞' && detail === '接尾') return true;
  if (token.pos === '助詞' && detail === '接続助詞' && (token.surface_form === 'て' || token.surface_form === 'で')) return true;
  return false;
}

/** Particles written は, へ, を are read wa, e, o. */
const PARTICLES: Record<string, string> = { は: 'wa', へ: 'e', を: 'o' };

function kanaOf(token: ReadingToken): string | undefined {
  if (token.reading && token.reading !== '*') return token.reading;
  if (KANA_ONLY.test(token.surface_form)) return token.surface_form;
  return undefined;
}

/** A long-vowel mark becomes the vowel before it (ラーメン → raamen). */
function romanize(kana: string): string {
  return toRomaji(kana).replace(/([aeiou])-/g, '$1$1').replace(/-/g, '');
}

/**
 * The line split into words, each with its romaji (with a trailing space
 * where another word follows), and the whole line in romaji. Null when the
 * line has no Japanese.
 */
export function readLine(tokens: ReadingToken[]): { reading: LyricReading[]; romanized: string } | null {
  if (!tokens.some(token => JAPANESE.test(token.surface_form))) return null;
  // Group each word with the endings that join it.
  const groups: ReadingToken[][] = [];
  for (const token of tokens) {
    const last = groups[groups.length - 1];
    if (last && JAPANESE.test(token.surface_form) && joinsPrevious(token)) last.push(token);
    else groups.push([token]);
  }
  const reading: LyricReading[] = groups.map(group => {
    const text = group.map(token => token.surface_form).join('');
    if (!JAPANESE.test(text)) return { text };
    const single = group.length === 1 ? group[0] : undefined;
    if (single?.pos === '助詞' && PARTICLES[single.surface_form]) return { text, romanized: PARTICLES[single.surface_form] };
    const kana = group.map(kanaOf);
    if (kana.some(part => part === undefined)) return { text };
    return { text, romanized: romanize(kana.join('')) };
  });
  // A space after each Japanese word that another word follows.
  reading.forEach((piece, index) => {
    const next = reading[index + 1];
    if (piece.romanized && next && (next.romanized || /^[\p{L}\p{N}]/u.test(next.text))) piece.romanized += ' ';
  });
  // The line: words separated by spaces, none before punctuation.
  const romanized = reading.map(piece => (piece.romanized ?? piece.text).trim()).filter(Boolean).join(' ')
    .replace(/\s+(?=[、。，．,.!?！？…)」』])/gu, '').replace(/\s+/g, ' ').trim();
  return { reading, romanized };
}
