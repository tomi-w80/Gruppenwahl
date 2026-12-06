import test from 'node:test';
import assert from 'node:assert/strict';
import { ages, defaultConfig, gameTitle, makePerson, makeTeam, validateConfig, type Assignment, type Config } from '../src/model.ts';
import { solve } from '../src/solver.ts';

function fixture(n: number, k: number): Config {
  const config = defaultConfig();
  config.people = Array.from({ length: n }, (_, i) => ({ ...makePerson(i), id: 'p' + i, first: 'Person ' + i }));
  config.teams = Array.from({ length: k }, (_, i) => ({ ...makeTeam(i), id: 't' + i }));
  return config;
}
function draw(config: Config) {
  const assigned: Assignment = {};
  for (const [i, person] of config.people.entries()) {
    const result = solve(config, assigned, person.id);
    assert.equal(result.kind, 'ok', JSON.stringify(result));
    assert.ok(result.options.length);
    assigned[person.id] = result.options[i % result.options.length];
  }
  assert.equal(Object.keys(assigned).length, config.people.length);
  assert.equal(solve(config, assigned).kind, 'ok');
  return assigned;
}
function loads(config: Config, assigned: Assignment) {
  return config.teams.map(t => config.people.filter(p => assigned[p.id] === t.id).length).sort((a, b) => a - b);
}

test('Beispielrunde endet mit fünf Viererteams und vollständiger Zuordnung', () => {
  const config = defaultConfig();
  assert.ok(config.people.every(p => p.age === ''));
  assert.deepEqual(loads(config, draw(config)), [4, 4, 4, 4, 4]);
});
for (const [people, groups, expected] of [[37, 5, [7, 7, 7, 8, 8]], [7, 3, [2, 2, 3]], [2, 6, [0, 0, 0, 0, 1, 1]], [1, 1, [1]]] as const) {
  test('Ausgewogene Verteilung für ' + people + ' Personen und ' + groups + ' Teams', () => {
    const config = fixture(people, groups);
    assert.deepEqual(loads(config, draw(config)), expected);
  });
}
test('Zwingende Paarregeln sind transitiv und berücksichtigen feste Teams', () => {
  const config = fixture(9, 3);
  config.rules.pairs = [
    { a: 'p0', b: 'p1', kind: 'together', mode: 'required' },
    { a: 'p1', b: 'p2', kind: 'together', mode: 'required' },
    { a: 'p2', b: 'p3', kind: 'apart', mode: 'required' },
  ];
  config.rules.pins = [{ person: 'p1', team: 't1', mode: 'required' }];
  const assigned = draw(config);
  for (const id of ['p0', 'p1', 'p2']) assert.equal(assigned[id], 't1');
  assert.notEqual(assigned.p3, 't1');
  config.rules.pairs.push({ a: 'p0', b: 'p2', kind: 'apart', mode: 'required' });
  assert.equal(solve(config).kind, 'impossible');
});
test('Zwingende Alters- und Erwachsenenregeln sowie normalisierte Familiennamen', () => {
  const config = fixture(12, 4);
  config.rules.age = config.rules.adult = config.rules.family = 'required';
  assert.equal(solve(config).kind, 'impossible');
  config.people.forEach((p, i) => { p.age = ages[i % 3]; });
  config.people[0].family = 'Müller';
  config.people[4].family = ' müLLer ';
  const assigned = draw(config);
  assert.notEqual(assigned.p0, assigned.p4);
  for (const team of config.teams) {
    for (const age of ages) assert.equal(config.people.filter(p => assigned[p.id] === team.id && p.age === age).length, 1);
  }
  config.rules.pairs.push({ a: 'p0', b: 'p4', kind: 'together', mode: 'required' });
  assert.equal(solve(config).kind, 'impossible');
});
test('Bei zu wenigen Erwachsenen verteilt die Erwachsenenregel möglichst viele auf unterschiedliche Teams', () => {
  const config = fixture(9, 3);
  config.rules.adult = 'required';
  config.people.forEach((p, i) => { p.age = i < 2 ? 'Erwachsener' : 'Kind'; });
  const assigned = draw(config);
  assert.notEqual(assigned.p0, assigned.p1);
});
test('Zu wenige Plätze, widersprüchliche Fixierungen und doppelte IDs werden erkannt', () => {
  const config = fixture(9, 3);
  config.teams.forEach(t => { t.max = 2; });
  assert.equal(solve(config).kind, 'impossible');
  config.teams.forEach(t => { t.max = 3; });
  config.rules.pins = [{ person: 'p0', team: 't0', mode: 'required' }, { person: 'p0', team: 't1', mode: 'required' }];
  assert.equal(solve(config).kind, 'impossible');
  config.rules.pins = [];
  config.people[1].id = config.people[0].id;
  assert.equal(solve(config).kind, 'impossible');
});
test('Ein Wurf lässt eine vollständige Lösung zu, auch bei indirektem Kapazitätskonflikt', () => {
  const config = fixture(5, 2);
  config.teams[0].max = 2;
  config.teams[1].max = 3;
  config.rules.pairs = [{ a: 'p1', b: 'p2', kind: 'together', mode: 'required' }];
  config.rules.pins = [{ person: 'p2', team: 't0', mode: 'required' }];
  const result = solve(config, {}, 'p0');
  assert.equal(result.kind, 'ok');
  assert.deepEqual(result.options, ['t1']);
  assert.equal(solve(config, { p0: 't0' }).kind, 'impossible');
});
test('Unter gleichwertigen Teams sind alle Würfelergebnisse verfügbar', () => {
  const config = fixture(4, 2);
  const tie = solve(config, {}, 'p0');
  assert.equal(tie.kind, 'ok');
  assert.deepEqual(tie.options, ['t0', 't1']);
  config.rules.pins.push({ person: 'p0', team: 't1', mode: 'prefer' });
  const preference = solve(config, {}, 'p0');
  assert.equal(preference.kind, 'ok');
  assert.deepEqual(preference.options, ['t1']);
});
test('Suchlimit wird von einem Regelwiderspruch unterschieden', () => {
  assert.equal(solve(fixture(7, 3), {}, undefined, 1).kind, 'limit');
});

test('Optimale Optionen entsprechen für kleine Konfigurationen vollständiger Enumeration', () => {
  let seed = 127;
  const pick = (max: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed >>> 12) % max;
  };
  for (let trial = 0; trial < 65; trial++) {
    const n = 4 + pick(4);
    const k = 2 + pick(2);
    const config = fixture(n, k);
    config.people.forEach(p => { p.age = ages[pick(3)]; });
    config.teams.forEach(t => { t.max = 1 + pick(n); });
    config.rules.size = pick(2) ? 'prefer' : 'required';
    config.rules.adult = pick(2) ? 'prefer' : 'required';
    const { people, teams, rules } = config;
    rules.pairs.push({ a: 'p0', b: 'p1', kind: 'apart', mode: pick(2) ? 'prefer' : 'required' });
    rules.pairs.push({ a: 'p4', b: 'p2', kind: 'together', mode: pick(2) ? 'prefer' : 'required' });
    if (n === 4) rules.pairs.pop();
    rules.pins.push({ person: 'p3', team: 't' + pick(k), mode: pick(2) ? 'prefer' : 'required' });
    const target = pick(n);
    const options = new Set<string>();
    let best = Infinity;
    const adults = people.filter(p => p.age === ages[2]).length;
    for (let mask = 0; mask < k ** n; mask++) {
      const t = people.map((_, i) => Math.floor(mask / k ** i) % k);
      const groups = teams.map((_, g) => people.filter((_, i) => t[i] === g));
      if (groups.some((group, i) => group.length > teams[i].max!)) continue;
      if (rules.size === 'required' && groups.some(g => g.length < Math.floor(n / k) || g.length > Math.ceil(n / k))) continue;
      const noAdults = groups.filter(g => g.every(p => p.age !== ages[2])).length;
      if (rules.adult === 'required' && adults >= k && noAdults) continue;
      let cost = rules.adult === 'required' && adults >= k ? 0 : noAdults * 4;
      for (const group of groups) {
        if (rules.size === 'prefer') cost += (2 * n + 1) * group.length ** 2;
        for (const age of ages) cost += group.filter(p => p.age === age).length ** 2;
      }
      for (const rule of rules.pairs) {
        if ((t[Number(rule.a.slice(1))] === t[Number(rule.b.slice(1))]) !== (rule.kind === 'together')) cost += rule.mode === 'required' ? Infinity : 1;
      }
      for (const pin of rules.pins) {
        if (t[Number(pin.person.slice(1))] !== Number(pin.team.slice(1))) cost += pin.mode === 'required' ? Infinity : 1;
      }
      if (!Number.isFinite(cost) || cost > best) continue;
      if (cost < best) { best = cost; options.clear(); }
      options.add(teams[t[target]].id);
    }
    const result = solve(config, {}, people[target].id);
    if (!options.size) assert.equal(result.kind, 'impossible');
    else {
      assert.equal(result.kind, 'ok');
      assert.deepEqual(new Set(result.options), options);
      assert.equal(result.score, best);
    }
  }
});

test('Die Beispieldaten sind direkt auf mehr als 20 Teilnehmende erweiterbar', () => {
  const config = defaultConfig();
  config.people.push({ ...makePerson(20), first: 'Neue Person' });
  assert.ok(config.teams.every(team => team.max === null));
  assert.deepEqual(loads(config, draw(config)), [4, 4, 4, 4, 5]);
});

test('25 Teilnehmende in sechs Teams mit Altersbalance und zwingender Trennung', () => {
  const config = defaultConfig();
  while (config.people.length < 25) config.people.push({ ...makePerson(config.people.length), first: 'Gast ' + config.people.length });
  config.teams.push(makeTeam(5));
  config.people.forEach((person, i) => { person.age = ages[i % ages.length]; });
  config.rules.age = config.rules.adult = 'required';
  const thomas = config.people.find(p => p.first === 'Thomas')!;
  const stephan = config.people.find(p => p.first === 'Stephan')!;
  config.rules.pairs.push({ a: thomas.id, b: stephan.id, kind: 'apart', mode: 'required' });
  const result = draw(config);
  assert.deepEqual(loads(config, result), [4, 4, 4, 4, 4, 5]);
  assert.notEqual(result[thomas.id], result[stephan.id]);
  for (const age of ages) {
    const distribution = config.teams.map(t => config.people.filter(p => p.age === age && result[p.id] === t.id).length);
    assert.ok(distribution.every(n => n >= 1 && n <= 2));
  }
});

test('Offene Paarregeln ohne zweite Person bleiben bei der Auslosung inaktiv', () => {
  const config = fixture(4, 2);
  const unrestricted = solve(config, {}, 'p0');
  config.rules.pairs = [
    { a: 'p0', b: '', kind: 'apart', mode: 'required' },
    { a: 'p0', b: '', kind: 'together', mode: 'required' },
    { a: 'p0', b: '', kind: 'apart', mode: 'prefer' },
  ];
  assert.deepEqual(solve(config, {}, 'p0'), unrestricted);
  const assigned = { p0: 't0' };
  const stillOpen = solve(config, assigned, 'p1');
  assert.equal(stillOpen.kind, 'ok');
  assert.deepEqual(stillOpen.options, ['t0', 't1']);
  config.rules.pairs[0].b = 'p1';
  const completed = solve(config, assigned, 'p1');
  assert.equal(completed.kind, 'ok');
  assert.deepEqual(completed.options, ['t1']);
});

test('Ein eigener Spieltitel bleibt mit älteren Konfigurationen kompatibel', () => {
  const config = defaultConfig();
  delete config.title;
  assert.equal(validateConfig(config), undefined);
  assert.equal(gameTitle(config), 'Team Challenge');
  config.title = 'Vereinscup';
  assert.equal(validateConfig(config), undefined);
  assert.equal(gameTitle(config), 'Vereinscup');
  config.title = '   ';
  assert.match(validateConfig(config) ?? '', /Spieltitel/);
});
