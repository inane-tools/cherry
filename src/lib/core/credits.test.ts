import { expect, it } from 'vitest';
import { creditPeople } from './credits';

it('groups credit sections into people with their roles, track artists first', () => {
  const people = creditPeople([
    { title: 'Performed by', entries: ['Sān-Z', 'han.irl'] },
    { title: 'Written by', entries: ['han.irl, Someone; Other'] },
    { title: 'Produced by', entries: ['A label, Inc.'] },
    { title: 'Source', entries: ['Some Records'] },
    { title: 'Remixed by', entries: ['DJ'] },
  ], [{ name: 'Sān-Z', browseId: 'UC1' }, { name: 'han.irl', browseId: 'UC2' }]);
  expect(people.map(person => [person.name, person.roles.join(' • ')])).toEqual([
    ['Sān-Z', 'Main artist • Performer'],
    ['han.irl', 'Main artist • Performer • Writer'],
    ['Someone', 'Writer'],
    ['Other', 'Writer'],
    ['A label, Inc.', 'Producer'],
    ['DJ', 'Remixed'],
  ]);
  expect(people[1].artist?.browseId).toBe('UC2');
  expect(people[2].artist).toBeUndefined();
});

it('still lists the track artists without any credits', () => {
  expect(creditPeople([], [{ name: 'Solo' }])).toEqual([{ name: 'Solo', roles: ['Main artist'], artist: { name: 'Solo' } }]);
});
