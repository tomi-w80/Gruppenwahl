import { defaultConfig, emptyGame, validateConfig, type Config, type Game } from './model.ts';

export interface Settings { music: boolean; sound: boolean; volume: number; skip: boolean; auto: boolean }
export interface State { config: Config; game: Game; settings: Settings }
export const defaults = (): State => ({
  config: defaultConfig(), game: emptyGame(),
  settings: { music: false, sound: true, volume: 0.45, skip: false, auto: false },
});

let database: Promise<IDBDatabase> | undefined;
function openDatabase() {
  database ??= new Promise((resolve, reject) => {
    // Keep the database identifier so existing installations retain their data.
    const request = indexedDB.open('silvester-team-challenge', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('session');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}

export async function load(): Promise<State | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction('session').objectStore('session').get('current');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function save(state: State) {
  const db = await openDatabase();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('session', 'readwrite');
    transaction.objectStore('session').put(state, 'current');
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}
export async function readConfig(file: File): Promise<Config> {
  const data = JSON.parse(await file.text());
  if (data?.version !== 1) throw Error('Diese Konfigurationsversion wird nicht unterstützt.');
  const error = validateConfig(data.config);
  if (error) throw Error(error);
  return data.config;
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function exportConfig(config: Config) {
  download(new Blob([JSON.stringify({ version: 1, config }, null, 2)], { type: 'application/json' }), 'gruppenwahl-konfiguration.json');
}
