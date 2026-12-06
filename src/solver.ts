import { ages, personName, validateConfig, type Assignment, type Config } from './model.ts';

type Outcome =
  | { kind: 'ok'; options: string[]; score: number }
  | { kind: 'impossible' | 'limit'; message: string };

export function solve(config: Config, committed: Assignment = {}, next?: string, budget = 1_000_000): Outcome {
  const invalid = validateConfig(config);
  const impossible = (message: string): Outcome => ({ kind: 'impossible', message });
  if (invalid) return impossible(invalid);
  const { people, teams, rules } = config;
  const n = people.length;
  const k = teams.length;
  if (!n || !k) return impossible('Lege mindestens eine Person und ein Team an.');
  if (rules.age === 'required' && people.some(p => !p.age)) return impossible('Für zwingende Altersbalance brauchen alle Personen eine Alterskategorie.');
  const adultCount = people.filter(p => p.age === 'Erwachsener').length;
  if (rules.adult === 'required' && adultCount < k && people.some(p => !p.age)) {
    return impossible('Trage zuerst alle Alterskategorien ein, damit die Erwachsenenregel geprüft werden kann.');
  }

  const teamIndex = new Map(teams.map((t, i) => [t.id, i]));
  const personIndex = new Map(people.map((p, i) => [p.id, i]));
  if (next !== undefined && !personIndex.has(next)) return impossible('Die ausgewählte Person ist unbekannt.');
  const min = rules.size === 'required' ? Math.floor(n / k) : 0;
  const caps = teams.map(t => Math.min(t.max ?? n, rules.size === 'required' ? Math.ceil(n / k) : n));
  if (caps.reduce((a, b) => a + b, 0) < n || caps.some(cap => cap < min)) return impossible('Die Teamkapazitäten reichen für diese Gruppengrößen nicht aus.');

  const parent = people.map((_, i) => i);
  function root(i: number): number {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  }
  for (const rule of rules.pairs) {
    if (rule.b && rule.mode === 'required' && rule.kind === 'together') parent[root(personIndex.get(rule.a)!)] = root(personIndex.get(rule.b)!);
  }
  const components: number[][] = [];
  const componentMap = new Map<number, number>();
  const belongs = parent.map((_, i) => {
    const key = root(i);
    if (!componentMap.has(key)) {
      componentMap.set(key, components.length);
      components.push([]);
    }
    const group = componentMap.get(key)!;
    components[group].push(i);
    return group;
  });
  const forPerson = (id: string) => belongs[personIndex.get(id)!];
  const apart = components.map(() => new Set<number>());
  const preference = components.map(() => new Map<number, { together: number; apart: number }>());
  const pins = components.map(() => new Set<number>());
  const preferredPins = components.map(() => new Map<number, number>());
  for (const [id, team] of Object.entries(committed)) {
    if (!personIndex.has(id) || !teamIndex.has(team)) return impossible('Der Spielstand enthält eine unbekannte Person oder ein unbekanntes Team.');
    pins[forPerson(id)].add(teamIndex.get(team)!);
  }
  for (const pin of rules.pins) {
    const c = forPerson(pin.person);
    const t = teamIndex.get(pin.team)!;
    if (pin.mode === 'required') pins[c].add(t);
    else preferredPins[c].set(t, (preferredPins[c].get(t) ?? 0) + 1);
  }
  if (pins.some(set => set.size > 1)) return impossible('Personen, die zusammenbleiben müssen, haben widersprüchliche feste Teams.');
  let constant = 0;
  function pair(a: number, b: number, kind: 'together' | 'apart', required: boolean) {
    if (required) {
      apart[a].add(b);
      apart[b].add(a);
    } else if (a !== b) {
      const entry = preference[a].get(b) ?? { together: 0, apart: 0 };
      entry[kind]++;
      preference[a].set(b, entry);
      preference[b].set(a, entry);
    } else if (kind === 'apart') constant++;
  }
  for (const rule of rules.pairs) {
    if (!rule.b || (rule.mode === 'required' && rule.kind === 'together')) continue;
    pair(forPerson(rule.a), forPerson(rule.b), rule.kind, rule.mode === 'required');
  }
  if (rules.family !== 'off') {
    const families = new Map<string, number[]>();
    people.forEach((p, i) => {
      const name = p.family.trim().normalize('NFC').toLocaleLowerCase('de');
      if (!name) return;
      const family = families.get(name) ?? [];
      for (const member of family) pair(belongs[i], belongs[member], 'apart', rules.family === 'required');
      family.push(i);
      families.set(name, family);
    });
  }
  const conflict = apart.findIndex((list, i) => list.has(i));
  if (conflict >= 0) return impossible('Eine Zusammen- und Trennregel widersprechen sich bei ' + personName(people[components[conflict][0]]) + '.');

  const counts = components.map(members => ages.map(age => members.filter(i => people[i].age === age).length));
  const totals = ages.map((_, a) => counts.reduce((sum, row) => sum + row[a], 0));
  const ageMax = totals.map(total => rules.age === 'required' ? Math.ceil(total / k) : n);
  const ageMin = totals.map(total => rules.age === 'required' ? Math.floor(total / k) : 0);
  const adultRequired = rules.adult === 'required' && adultCount >= k;
  if (adultRequired) ageMin[2] = Math.max(1, ageMin[2]);
  const selected = next === undefined ? -1 : forPerson(next);
  const order = components.map((_, c) => c).sort((a, b) =>
    pins[b].size - pins[a].size || apart[b].size - apart[a].size ||
    components[b].length - components[a].length || counts[b][2] - counts[a][2]);
  const leftSize = [0];
  const leftAges = [[0, 0, 0]];
  for (const c of [...order].reverse()) {
    leftSize.unshift(leftSize[0] + components[c].length);
    leftAges.unshift(leftAges[0].map((v, a) => v + counts[c][a]));
  }

  const loads = teams.map(() => 0);
  const ageLoads = ages.map(() => teams.map(() => 0));
  const assigned = components.map(() => -1);
  const pinTotals = preferredPins.map(entries => [...entries.values()].reduce((sum, count) => sum + count, 0));
  const sizeWeight = n * 2 + 1;
  let visited = 0;
  let limited = false;

  // Relax indivisible blocks and all edges to get a lower bound for branch-and-bound.
  function squareBound(loads: number[], remaining: number, maximum: number[]) {
    const result = loads.slice();
    while (remaining-- > 0) {
      let best = -1;
      for (let t = 0; t < k; t++) {
        if (result[t] < maximum[t] && (best < 0 || result[t] < result[best])) best = t;
      }
      if (best < 0) return Infinity;
      result[best]++;
    }
    return result.reduce((sum, x) => sum + x * x, 0);
  }

  function search(forced: number, cutoff = Infinity) {
    let best = Infinity;
    const visit = (depth: number, cost: number) => {
      if (++visited > budget) { limited = true; return; }
      if (loads.reduce((deficit, load) => deficit + Math.max(0, min - load), 0) > leftSize[depth]) return;
      for (let a = 0; a < ages.length; a++) {
        if (ageLoads[a].reduce((deficit, load) => deficit + Math.max(0, ageMin[a] - load), 0) > leftAges[depth][a]) return;
      }
      let lower = cost;
      if (rules.size === 'prefer') lower += sizeWeight * squareBound(loads, leftSize[depth], caps);
      if (rules.age === 'prefer') {
        for (let a = 0; a < ages.length; a++) lower += squareBound(ageLoads[a], leftAges[depth][a], caps);
      }
      if (rules.adult !== 'off' && !adultRequired) lower += Math.max(0, ageLoads[2].filter(load => load === 0).length - leftAges[depth][2]) * 4;
      if (lower >= best || lower > cutoff) return;
      if (depth === order.length) { best = lower; return; }
      const c = order[depth];
      const pin = [...pins[c]][0];
      if (c === selected && pin !== undefined && pin !== forced) return;
      const eligible = c === selected ? [forced] : pin !== undefined ? [pin] :
        loads.map((_, t) => t).sort((a, b) => loads[a] - loads[b]);
      const equivalent = new Set<number>();
      for (const t of eligible) {
        if (loads[t] + components[c].length > caps[t] ||
            counts[c].some((count, a) => ageLoads[a][t] + count > ageMax[a]) ||
            [...apart[c]].some(other => assigned[other] === t)) continue;
        // Only interchange empty teams that cannot be distinguished by any named rule.
        const symmetric = c !== selected && pin === undefined && loads[t] === 0 && t !== forced &&
          !pins.some(set => set.has(t)) && !preferredPins.some(map => map.has(t));
        if (symmetric && equivalent.has(caps[t])) continue;
        if (symmetric) equivalent.add(caps[t]);
        let penalty = pinTotals[c] - (preferredPins[c].get(t) ?? 0);
        for (const [other, edge] of preference[c]) {
          if (assigned[other] >= 0) penalty += assigned[other] === t ? edge.apart : edge.together;
        }
        assigned[c] = t;
        loads[t] += components[c].length;
        counts[c].forEach((count, a) => { ageLoads[a][t] += count; });
        visit(depth + 1, cost + penalty);
        counts[c].forEach((count, a) => { ageLoads[a][t] -= count; });
        loads[t] -= components[c].length;
        assigned[c] = -1;
        if (limited || best === lower) break;
      }
    };
    visit(0, constant);
    return best;
  }

  let optimum = Infinity;
  let options: string[] = [];
  const candidates = selected < 0 ? [-1] : teams.map((_, t) => t);
  for (const t of candidates) {
    const score = search(t, optimum);
    if (limited) return { kind: 'limit', message: 'Das Suchlimit wurde erreicht. Für diese Kombination konnte die Auslosung nicht vollständig geprüft werden. Vereinfache die Regeln und prüfe erneut.' };
    if (!Number.isFinite(score)) continue;
    if (score < optimum) { optimum = score; options = []; }
    if (t >= 0) options.push(teams[t].id);
  }
  return Number.isFinite(optimum) ? { kind: 'ok', options, score: optimum } :
    impossible('Keine gültige Verteilung gefunden. Prüfe feste Teams, Trennregeln, Altersvorgaben und Teamkapazitäten.');
}
