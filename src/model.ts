export const ages = ['Kind', 'Jugendlicher', 'Erwachsener'] as const;
export type Age = typeof ages[number];
export const figures = ['🦊', '🐼', '🐸', '🐙', '🦉', '🐯', '🐨', '🐰', '🐧', '🐝', '🦄', '🐻'];
export const symbols = ['☄', '✦', '☾', '♦', '✸', '❆', '♥', '♫', '☀', '♣'];
export const colors = ['#fa7798', '#70ddf5', '#ffc866', '#b69bff', '#81eaaa', '#ff9e7d'];
const teamNames = ['Kometen', 'Polarlichter', 'Goldfunken', 'Mondlichter', 'Raketen', 'Schneeflocken', 'Glücksklee', 'Sternschnuppen', 'Sonnenstrahlen', 'Schatzjäger'];

export interface Person {
  id: string;
  first: string;
  last: string;
  age: Age | '';
  avatar: string;
  photo?: string;
  family: string;
  notes: string;
}
export interface Team { id: string; name: string; color: string; symbol: string; max: number | null }
export type Mode = 'off' | 'prefer' | 'required';
export type Pair = { a: string; b: string; kind: 'together' | 'apart'; mode: Exclude<Mode, 'off'> };
export type Pin = { person: string; team: string; mode: Exclude<Mode, 'off'> };
export interface Config {
  title?: string;
  people: Person[];
  teams: Team[];
  rules: { size: Mode; age: Mode; adult: Mode; family: Mode; pairs: Pair[]; pins: Pin[] };
}
export type Assignment = Record<string, string>;
export interface Game { started: boolean; ended?: boolean; current?: string; turns: { person: string; team: string; face: number }[] }
export const emptyGame = (): Game => ({ started: false, turns: [] });
export const personName = (person: Person) => [person.first, person.last].filter(Boolean).join(' ');
export const validPhoto = (value: string) => /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
export const newId = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(36)).join('-');
export const makePerson = (index: number): Person => ({ id: newId(), first: '', last: '', age: '', avatar: figures[index % figures.length], family: '', notes: '' });
export const makeTeam = (index: number, max: number | null = null): Team => ({
  id: newId(), name: teamNames[index] ?? 'Team ' + (index + 1), color: colors[index % colors.length], symbol: symbols[index % symbols.length], max,
});
export const defaultTitle = 'Team Challenge';
export const gameTitle = (config: Config) => config.title?.trim() || defaultTitle;
export const defaultConfig = (): Config => ({
  title: defaultTitle,
  people: 'Thomas Rebecca Paul Karl Annett Jörg Johanna Henriette Stephan Anja Annabell Rosalie Roy Andrea Christoph Sofia Matthias Franziska Leo Therese'.split(' ').map((first, i) => ({ ...makePerson(i), first })),
  teams: Array.from({ length: 5 }, (_, i) => makeTeam(i)),
  rules: { size: 'prefer', age: 'prefer', adult: 'prefer', family: 'off', pairs: [], pins: [] },
});

const modes = new Set(['off', 'prefer', 'required']);
export function validateConfig(config: Config): string | undefined {
  if (!Array.isArray(config?.people) || !Array.isArray(config.teams) || !config.rules ||
      !Array.isArray(config.rules.pairs) || !Array.isArray(config.rules.pins)) return 'Die Konfigurationsdatei hat ein ungültiges Format.';
  if (config.title !== undefined && (typeof config.title !== 'string' || !config.title.trim())) return 'Der Spieltitel muss Text enthalten.';
  const keys = new Set<string>();
  const validId = (id: unknown) => typeof id === 'string' && /^[a-zA-Z0-9-]+$/.test(id) && !['constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty'].includes(id);
  for (const p of config.people) {
    if (!p || !validId(p.id) || keys.has(p.id) || typeof p.first !== 'string' || !p.first.trim() ||
        ![p.last, p.family, p.notes].every(field => typeof field === 'string') ||
        !figures.includes(p.avatar) || (p.age !== '' && !ages.includes(p.age)) ||
        (p.photo !== undefined && (typeof p.photo !== 'string' || !validPhoto(p.photo)))) return 'Mindestens eine Person enthält ungültige Daten oder eine doppelte ID.';
    keys.add(p.id);
  }
  const teams = new Set<string>();
  for (const t of config.teams) {
    if (!t || !validId(t.id) || teams.has(t.id) || typeof t.name !== 'string' || !t.name.trim() ||
        !/^#[0-9a-f]{6}$/i.test(t.color) || !symbols.includes(t.symbol) ||
        (t.max !== null && (!Number.isSafeInteger(t.max) || t.max < 1))) return 'Mindestens ein Team enthält ungültige Daten oder eine doppelte ID.';
    teams.add(t.id);
  }
  const { size, age, adult, family, pairs, pins } = config.rules;
  if (![size, age, adult, family].every(mode => modes.has(mode)) ||
      pairs.some(p => !p || p.a === p.b || !keys.has(p.a) || (p.b !== '' && !keys.has(p.b)) || !['together', 'apart'].includes(p.kind) || !['prefer', 'required'].includes(p.mode)) ||
      pins.some(p => !p || !keys.has(p.person) || !teams.has(p.team) || !['prefer', 'required'].includes(p.mode))) return 'Mindestens eine Regel verweist auf eine unbekannte Person, ein unbekanntes Team oder eine ungültige Einstellung.';
  return undefined;
}

export function randomIndex(length: number) {
  const values = new Uint32Array(1);
  const limit = 2 ** 32 - (2 ** 32 % length);
  do { crypto.getRandomValues(values); } while (values[0] >= limit);
  return values[0] % length;
}
