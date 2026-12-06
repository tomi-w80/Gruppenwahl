import { useState, type FormEvent, type ReactNode } from 'react';
import { Avatar, AvatarPicker } from './Avatar.tsx';
import { ages, makePerson, makeTeam, personName, symbols, type Config, type Mode, type Pair, type Person } from './model.ts';
import { exportConfig, readConfig } from './storage.ts';

type Page = 'people' | 'teams' | 'rules';
const pages = { people: 'Teilnehmende', teams: 'Teams', rules: 'Regeln' };
const modeNames: Record<Mode, string> = { off: 'Aus', prefer: 'Bevorzugt', required: 'Zwingend' };

export function Dialog({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  return <dialog ref={node => { if (node && !node.open) node.showModal(); }}
    onCancel={event => { event.preventDefault(); close(); }} aria-labelledby="modal-title">
    <header className="dialog-head"><h2 id="modal-title">{title}</h2><button className="mini close" aria-label="Schließen" onClick={close}>×</button></header>
    {children}
  </dialog>;
}

export function Setup({ config, change, close }: { config: Config; change: (value: Config) => void; close: () => void }) {
  const [page, setPage] = useState<Page>('people');
  const [draft, setDraft] = useState<Person>();
  const [message, setMessage] = useState('');
  const [remove, setRemove] = useState<string>();
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [team, setTeam] = useState('');
  const [kind, setKind] = useState<Pair['kind']>('together');
  const [mode, setMode] = useState<Pair['mode']>('required');
  const { people, teams, rules } = config;
  const personOptions = people.map(person => <option key={person.id} value={person.id}>{personName(person)}</option>);
  const personLabel = (id: string) => people.find(p => p.id === id) ? personName(people.find(p => p.id === id)!) : '';

  function savePerson(event: FormEvent) {
    event.preventDefault();
    if (!draft?.first.trim()) return;
    const person = { ...draft, first: draft.first.trim(), last: draft.last.trim(), family: draft.family.trim() };
    change({ ...config, people: people.some(p => p.id === draft.id) ? people.map(p => p.id === draft.id ? person : p) : [...people, person] });
    setDraft(undefined);
  }
  function deletePerson(id: string) {
    change({ ...config, people: people.filter(p => p.id !== id), rules: {
      ...rules, pairs: rules.pairs.filter(p => p.a !== id && p.b !== id), pins: rules.pins.filter(p => p.person !== id),
    } });
    setRemove(undefined);
  }
  function setCount(next: number) {
    if (!Number.isSafeInteger(next) || next < 1) return;
    const updated = teams.slice(0, next);
    for (let i = updated.length; i < next; i++) updated.push(makeTeam(i));
    change({ ...config, teams: updated, rules: { ...rules, pins: rules.pins.filter(p => updated.some(t => t.id === p.team)) } });
  }
  function addRule(event: FormEvent) {
    event.preventDefault();
    setMessage('');
    if (!people.some(p => p.id === a)) { setMessage('Wähle die erste Person.'); return; }
    if (team) {
      if (!teams.some(t => t.id === team)) { setMessage('Wähle ein verfügbares Team.'); return; }
      if (rules.pins.some(p => p.person === a && p.team === team && p.mode === mode)) { setMessage('Diese Regel ist bereits vorhanden.'); return; }
      change({ ...config, rules: { ...rules, pins: [...rules.pins, { person: a, team, mode }] } });
    } else {
      if (a === b || !people.some(p => p.id === b)) { setMessage('Wähle zwei verschiedene Personen.'); return; }
      if (rules.pairs.some(p => p.kind === kind && p.mode === mode && ((p.a === a && p.b === b) || (p.a === b && p.b === a)))) {
        setMessage('Diese Regel ist bereits vorhanden.');
        return;
      }
      change({ ...config, rules: { ...rules, pairs: [...rules.pairs, { a, b, kind, mode }] } });
    }
  }

  return <Dialog title="Spiel vorbereiten" close={close}>
    <nav className="tabs" aria-label="Vorbereitung">{(Object.keys(pages) as Page[]).map(key =>
      <button key={key} aria-pressed={page === key} onClick={() => { setPage(key); setMessage(''); setDraft(undefined); }}>{pages[key]}</button>)}</nav>
    <div className="dialog-body">
      {page === 'people' && (draft ? <form onSubmit={savePerson} className="field-stack">
        <h3>{people.some(p => p.id === draft.id) ? 'Person bearbeiten' : 'Person hinzufügen'}</h3>
        <AvatarPicker key={draft.id} person={draft} change={setDraft} />
        <div className="fields"><label>Vorname<input required value={draft.first} onChange={e => setDraft({ ...draft, first: e.target.value })} /></label>
          <label>Nachname<input value={draft.last} onChange={e => setDraft({ ...draft, last: e.target.value })} /></label>
          <label>Alterskategorie<select value={draft.age} onChange={e => setDraft({ ...draft, age: e.target.value as Person['age'] })}><option value="">Offen</option>{ages.map(age => <option key={age}>{age}</option>)}</select></label>
          <label>Familienzugehörigkeit<input value={draft.family} onChange={e => setDraft({ ...draft, family: e.target.value })} /></label></div>
        <label>Bemerkungen<textarea rows={2} value={draft.notes} onChange={e => setDraft({ ...draft, notes: e.target.value })} /></label>
        <div className="actions"><button className="button primary">Speichern</button><button type="button" className="button secondary" onClick={() => setDraft(undefined)}>Abbrechen</button></div>
      </form> : <>
        <div className="setup-bar"><h3>{people.length} Teilnehmende</h3><button className="button primary" onClick={() => setDraft(makePerson(people.length))}>+ Person</button></div>
        <ul className="setup-list">{people.map(p => <li key={p.id}><Avatar person={p} /><div className="grow">
          <strong>{personName(p)}</strong><small>{[p.age || 'Alter offen', p.family].filter(Boolean).join(' · ')}</small>
        </div>{remove === p.id ? <><button className="button danger" onClick={() => deletePerson(p.id)}>Entfernen</button><button className="mini" aria-label="Entfernen abbrechen" onClick={() => setRemove(undefined)}>×</button></> :
          <><button className="button secondary" onClick={() => setDraft(p)}>Bearbeiten</button><button className="mini" aria-label={personName(p) + ' entfernen'} onClick={() => setRemove(p.id)}>×</button></>}</li>)}</ul>
      </>)}
      {page === 'teams' && <>
        <div className="setup-bar"><h3>{teams.length} Teams</h3><div className="actions"><button className="button secondary" onClick={() => change({ ...config, teams: teams.map((t, i) => ({ ...makeTeam(i), id: t.id, max: t.max })) })}>Designs generieren</button>
          <button className="button primary" onClick={() => setCount(teams.length + 1)}>+ Team</button></div></div>
        <ul className="setup-list">{teams.map((t, i) => {
          const update = (patch: Partial<typeof t>) => change({ ...config, teams: teams.map(g => g.id === t.id ? { ...g, ...patch } : g) });
          return <li className="team-fields" key={t.id}>
            <label>Name<input value={t.name} onChange={e => update({ name: e.target.value })} /></label>
            <label>Farbe<input type="color" value={t.color} onChange={e => update({ color: e.target.value })} /></label>
            <label>Symbol<select value={t.symbol} onChange={e => update({ symbol: e.target.value })}>{symbols.map(s => <option key={s}>{s}</option>)}</select></label>
            <label>Maximum<input type="number" min="1" step="1" placeholder="Offen" value={t.max ?? ''} onChange={e => {
              const value = e.target.valueAsNumber;
              if (!e.target.value || (Number.isSafeInteger(value) && value >= 1)) update({ max: e.target.value ? value : null });
            }} /></label>
            {remove === t.id ? <><button className="button danger" onClick={() => {
              change({ ...config, teams: teams.filter(g => g.id !== t.id), rules: { ...rules, pins: rules.pins.filter(p => p.team !== t.id) } }); setRemove(undefined);
            }}>Entfernen</button><button className="mini" aria-label="Entfernen abbrechen" onClick={() => setRemove(undefined)}>×</button></> :
              <button className="mini" disabled={teams.length <= 1} aria-label={'Team ' + (i + 1) + ' entfernen'} onClick={() => setRemove(t.id)}>×</button>}
          </li>;
        })}</ul>
      </>}
      {page === 'rules' && <div className="field-stack">
        <div className="fields">{([
          ['size', 'Gleich große Teams'], ['age', 'Ausgewogene Altersgruppen'],
          ['adult', 'Ein Erwachsener pro Team, sofern möglich'], ['family', 'Familien aufteilen'],
        ] as const).map(([key, label]) => <label key={key}>{label}<select value={rules[key]} onChange={e => change({ ...config, rules: { ...rules, [key]: e.target.value as Mode } })}>{Object.entries(modeNames).map(([value, name]) => <option value={value} key={value}>{name}</option>)}</select></label>)}</div>
        <form className="field-stack rule-form" onSubmit={addRule}>
          <h3>Individuelle Regel hinzufügen</h3>
          <div className="fields"><label>Person<select required value={a} onChange={e => setA(e.target.value)}><option value="">Auswählen</option>{personOptions}</select></label>
            <label>Regeltyp<select value={team ? 'pin' : kind} onChange={e => {
              if (e.target.value === 'pin') setTeam(teams[0]?.id ?? '');
              else { setTeam(''); setKind(e.target.value as Pair['kind']); }
            }}><option value="together">Zusammenbleiben</option><option value="apart">Getrennt bleiben</option><option value="pin" disabled={!teams.length}>Festes Team</option></select></label>
            {team ? <label>Team<select required value={team} onChange={e => setTeam(e.target.value)}>{teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label> :
              <label>Zweite Person<select required value={b} onChange={e => setB(e.target.value)}><option value="">Auswählen</option>{personOptions}</select></label>}
            <label>Priorität<select value={mode} onChange={e => setMode(e.target.value as Pair['mode'])}><option value="required">Zwingend</option><option value="prefer">Bevorzugt</option></select></label></div>
          <button className="button primary self-start">Regel hinzufügen</button>
        </form>
        <ul className="setup-list">{rules.pairs.map((p, i) => <li key={'pair-' + i}><span className="grow">{personLabel(p.a)} und {personLabel(p.b)} · {p.kind === 'together' ? 'zusammen' : 'getrennt'} · {modeNames[p.mode]}</span><button aria-label="Paarregel entfernen" className="mini" onClick={() => change({ ...config, rules: { ...rules, pairs: rules.pairs.filter((_, n) => n !== i) } })}>×</button></li>)}
          {rules.pins.map((p, i) => <li key={'pin-' + i}><span className="grow">{personLabel(p.person)} → {teams.find(t => t.id === p.team)?.name} · {modeNames[p.mode]}</span><button aria-label="Teamregel entfernen" className="mini" onClick={() => change({ ...config, rules: { ...rules, pins: rules.pins.filter((_, n) => n !== i) } })}>×</button></li>)}</ul>
      </div>}
      {message && <p className="error" role="alert">{message}</p>}
    </div>
    <footer className="dialog-foot"><div className="actions">
      <label className="button secondary upload">JSON importieren<input type="file" accept=".json,application/json" onChange={async event => {
        const file = event.target.files?.[0]; event.target.value = '';
        if (!file) return;
        try { change(await readConfig(file)); setDraft(undefined); setA(''); setB(''); setTeam(''); setMessage('Konfiguration importiert.'); }
        catch (error) { setMessage(error instanceof Error ? error.message : 'Import fehlgeschlagen.'); }
      }} /></label>
      <button className="button secondary" onClick={() => exportConfig(config)}>JSON exportieren</button></div>
      <button className="button primary" onClick={close}>Zurück zum Spielbrett</button>
    </footer>
  </Dialog>;
}
