import type { ArtistRef } from './models';

/** One person in a song's credits, with every role they hold. */
export interface CreditPerson {
  name: string;
  roles: string[];
  /** The matching track artist, when the name is one, for linking. */
  artist?: ArtistRef;
}

// "Performed by" → "Performer" and so on; unknown titles keep their wording
// without a trailing "by".
const ROLE_NAMES: Record<string, string> = {
  'performed by': 'Performer',
  'written by': 'Writer',
  'produced by': 'Producer',
  'composed by': 'Composer',
  'lyrics by': 'Lyricist',
  'arranged by': 'Arranger',
  'mixed by': 'Mixing engineer',
  'mastered by': 'Mastering engineer',
};
function roleName(title: string): string {
  const key = title.trim().toLowerCase();
  return ROLE_NAMES[key] ?? title.trim().replace(/\s+by$/i, '');
}

const COMPANY_SUFFIX = /^(inc|ltd|llc|co|corp|gmbh|s\.a)\.?$/i;
/** Credit entries can hold several names ("Alice, Bob; Carol"); company
 *  suffixes ("A label, Inc.") stay with their name. */
function splitNames(entry: string): string[] {
  const names: string[] = [];
  for (const part of entry.split(/\s*[,;]\s*/)) {
    const name = part.trim();
    if (!name) continue;
    if (COMPANY_SUFFIX.test(name) && names.length) names[names.length - 1] += `, ${name}`;
    else names.push(name);
  }
  return names;
}

/**
 * Turn credit sections (one per role, listing names) into one entry per
 * person with all their roles, like a "Credits" card: the track's own artists
 * first as "Main artist", then everyone else in the order they appear.
 * Source/label sections are left out.
 */
export function creditPeople(sections: { title: string; entries: string[] }[], artists: ArtistRef[] = []): CreditPerson[] {
  const people = new Map<string, CreditPerson>();
  const add = (name: string, role: string, artist?: ArtistRef) => {
    const key = name.toLowerCase();
    const person = people.get(key) ?? { name, roles: [], artist };
    if (!person.roles.includes(role)) person.roles.push(role);
    people.set(key, person);
  };
  for (const artist of artists) if (artist.name.trim()) add(artist.name.trim(), 'Main artist', artist);
  for (const section of sections) {
    if (/^source\b/i.test(section.title.trim())) continue;
    const role = roleName(section.title);
    for (const entry of section.entries) for (const name of splitNames(entry)) add(name, role);
  }
  return [...people.values()];
}
