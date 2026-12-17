import { expect, it } from 'vitest';
import { baseTitle, lyricsMatch, textSimilarity } from './lyricsMatch';

it('scores text by shared character pairs', () => {
  expect(textSimilarity('Hello world', 'hello  WORLD')).toBe(1);
  expect(textSimilarity('night', 'nacht')).toBeCloseTo(0.25);
  expect(textSimilarity('', 'x')).toBe(0);
  const lines = (text: string) => ({ synced: false, lines: text.split('\n').map(line => ({ text: line })) });
  expect(lyricsMatch(lines("We're no strangers to love\nYou know the rules"), lines("We're no strangers to love,\nyou know the rules and so do I"))).toBe(true);
  expect(lyricsMatch(lines("We're no strangers to love"), lines('Is this the real life? Is this just fantasy?'))).toBe(false);
});

it('drops the title decorations YouTube Music adds', () => {
  expect(baseTitle('Song (feat. Someone)')).toBe('Song');
  expect(baseTitle('Song [Remastered 2009]')).toBe('Song');
  expect(baseTitle('Song (Official Music Video)')).toBe('Song');
  expect(baseTitle('Song - Radio Edit')).toBe('Song');
  expect(baseTitle('Song - Remastered 2011')).toBe('Song');
  expect(baseTitle('Song (Part II)')).toBe('Song (Part II)');
  expect(baseTitle('(Feat. Nobody)')).toBe('(Feat. Nobody)');
});
