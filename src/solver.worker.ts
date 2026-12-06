import { solve } from './solver.ts';
import type { Assignment, Config } from './model.ts';

self.onmessage = (event: MessageEvent<{ config: Config; committed?: Assignment; next?: string }>) => {
  const { config, committed, next } = event.data;
  try {
    self.postMessage(solve(config, committed, next));
  } catch {
    self.postMessage({ kind: 'limit', message: 'Die Konfiguration konnte nicht vollständig geprüft werden.' });
  }
};
