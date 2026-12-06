import { createRoot } from 'react-dom/client';
import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Avatar } from './Avatar.tsx';
import { Dialog, Setup } from './Setup.tsx';
import { emptyGame, gameTitle, personName, randomIndex, type Assignment, type Config, type Game } from './model.ts';
import { exportResults } from './results.ts';
import { background, effect, enableAudio } from './sound.ts';
import { defaults, load, save, type State } from './storage.ts';
import type { solve } from './solver.ts';
import './style.css';

const Dice = lazy(() => import('./Dice.tsx').then(module => ({ default: module.Dice })));

type Stage = 'opening' | 'check' | 'roll' | 'reveal' | null;
type Turn = Game['turns'][number];
type IconName = 'dice' | 'settings' | 'expand' | 'sound' | 'mute' | 'people' | 'trophy' | 'play' | 'check';
const paths: Record<IconName, string> = {
  dice: 'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm1.5 4.5h.01m9 0h.01m-4.5 4.5h.01m-4.5 4.5h.01m9 0h.01',
  settings: 'M10 3h4l.6 2.4 2 .9 2.2-1.1 2 3.5-1.8 1.7v2.5l1.8 1.8-2 3.5-2.2-1.1-2 .9-.6 2.5h-4l-.6-2.5-2-.9-2.2 1.1-2-3.5L5 12.9v-2.5L3.2 8.7l2-3.5 2.2 1.1 2-.9L10 3Zm2 6a3 3 0 1 0 0 6 3 3 0 1 0 0-6Z',
  expand: 'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6',
  sound: 'M4 10v4h4l5 4V6l-5 4H4m12-1a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10',
  mute: 'M4 10v4h4l5 4V6l-5 4H4m12 0 5 5m0-5-5 5',
  people: 'M8 11a3 3 0 1 0 0-6 3 3 0 1 0 0 6Zm8-5a3 3 0 0 1 0 6M2 19v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m3-6a4 4 0 0 1 4 4v2',
  trophy: 'M8 4h8v6a4 4 0 0 1-8 0V4Zm0 2H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 2v5m-4 1h8',
  play: 'm8 5 11 7-11 7V5Z',
  check: 'm5 12 4 4L19 6',
};

function Icon({ name }: { name: IconName }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

const particles = Array.from({ length: 62 }, (_, i) => ({
  x: Math.cos(i * 2.39996) * (80 + (i * 43) % 530),
  y: Math.sin(i * 2.39996) * (60 + (i * 83) % 360),
  turn: (i * 123) % 640,
  color: ['#ffcf6a', '#f874aa', '#73eaff', '#a88eff', '#8ee6a9'][i % 5],
}));

function Confetti({ finale }: { finale?: boolean }) {
  return <div className={'confetti ' + (finale ? 'fireworks' : '')} aria-hidden="true">{particles.map((particle, i) =>
    <motion.i key={i} style={{ backgroundColor: particle.color }} initial={{ opacity: 1, scale: .3 }}
      animate={{ opacity: [1, 1, 0], x: particle.x, y: particle.y, scale: [0.3, 1.3, .7], rotate: particle.turn }}
      transition={{ duration: finale ? 2.5 : 1.2, delay: finale ? (i % 4) * .17 : 0 }} />)}</div>;
}

function App() {
  const [state, setState] = useState<State>(defaults);
  const [loaded, setLoaded] = useState(false);
  const [storageError, setStorageError] = useState('');
  const [notice, setNotice] = useState('');
  const [setup, setSetup] = useState(false);
  const [confirm, setConfirm] = useState<'restart' | 'setup'>();
  const [stage, setStage] = useState<Stage>(null);
  const [paused, setPaused] = useState(false);
  const [pending, setPending] = useState<Turn>();
  const [faceCount, setFaceCount] = useState(1);
  const [flash, setFlash] = useState<string>();
  const [busyExport, setBusyExport] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const worker = useRef<Worker | undefined>(undefined);
  const reduced = useReducedMotion();
  const { config, game, settings } = state;
  const { people, teams } = config;
  const title = gameTitle(config);
  const words = title.split(/\s+/);
  const titleAccent = words.pop();
  const assigned: Assignment = Object.fromEntries(game.turns.map(turn => [turn.person, turn.team]));
  const current = people.find(p => p.id === game.current);
  const last = game.turns.at(-1);
  const lastPerson = people.find(p => p.id === last?.person);
  const lastTeam = teams.find(t => t.id === last?.team);
  const remaining = people.filter(p => !Object.hasOwn(assigned, p.id));
  const finished = game.started && game.turns.length > 0 && !remaining.length;
  const skip = settings.skip || reduced;
  const rollTime = skip ? 0 : 1400;
  
  const progress = people.length ? Math.round(game.turns.length / people.length * 100) : 0;

  useEffect(() => {
    let alive = true;
    load().then(saved => { if (alive && saved) { setState(saved); setPaused(saved.game.started && !saved.game.ended); } })
      .catch(() => { if (alive) setStorageError('Der lokale Speicher ist derzeit nicht verfügbar.'); })
      .finally(() => { if (alive) setLoaded(true); });
    return () => { alive = false; worker.current?.terminate(); };
  }, []);
  useEffect(() => { document.title = title + ' · Gruppenwahl'; }, [title]);
  useEffect(() => {
    if (!loaded) return;
    let active = true;
    save(state).then(() => { if (active) setStorageError(''); })
      .catch(() => { if (active) setStorageError('Der aktuelle Spielstand konnte nicht gespeichert werden.'); });
    return () => { active = false; };
  }, [state, loaded]);
  useEffect(() => {
    if (settings.music && game.started && !paused && !finished) return background(settings.volume);
  }, [settings.music, settings.volume, game.started, paused, finished]);

  function updateGame(update: (game: Game) => Game) {
    setState(old => ({ ...old, game: update(old.game) }));
  }
  function changeConfig(value: Config) {
    setState(old => ({ ...old, config: value, game: emptyGame() }));
    setNotice('');
    setFlash(undefined);
    setCelebrate(false);
  }
  function rename(title: string) {
    setState(old => ({ ...old, config: { ...old.config, title } }));
  }
  function setOption<K extends keyof State['settings']>(key: K, value: State['settings'][K]) {
    enableAudio();
    setState(old => ({ ...old, settings: { ...old.settings, [key]: value } }));
  }
  function check(next: string | undefined, callback: (result: ReturnType<typeof solve>) => void) {
    setNotice('');
    setStage('check');
    const task = new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' });
    worker.current = task;
    const done = (result: ReturnType<typeof solve>) => {
      task.terminate();
      if (worker.current !== task) return;
      worker.current = undefined;
      setStage(null);
      callback(result);
    };
    task.onmessage = event => done(event.data);
    task.onerror = () => done({ kind: 'limit', message: 'Die Regelprüfung konnte nicht gestartet werden.' });
    task.postMessage({ config, committed: assigned, next });
  }
  function start() {
    enableAudio();
    void import('./Dice.tsx');
    setPaused(false);
    check(undefined, result => {
      if (result.kind !== 'ok') { setNotice(result.message); return; }
      updateGame(() => ({ started: true, turns: [], current: people[randomIndex(people.length)].id }));
      setStage('opening');
    });
  }
  function next() {
    if (!remaining.length) return;
    setNotice('');
    setFlash(undefined);
    updateGame(old => ({ ...old, current: remaining[randomIndex(remaining.length)].id }));
  }
  function roll() {
    if (!current || paused || stage) return;
    enableAudio();
    check(current.id, result => {
      if (result.kind !== 'ok') { setNotice(result.message); setPaused(true); return; }
      const index = randomIndex(result.options.length);
      setPending({ person: current.id, team: result.options[index], face: index + 1 });
      setFaceCount(result.options.length);
      if (settings.sound) effect('roll', settings.volume);
      setStage('roll');
    });
  }
  function undo() {
    if (!last || stage) return;
    setFlash(undefined); setCelebrate(false); setPaused(true); setNotice('');
    updateGame(old => ({ ...old, ended: false, turns: old.turns.slice(0, -1), current: last.person }));
  }
  function reset() {
    updateGame(emptyGame);
    setPaused(false); setPending(undefined); setFlash(undefined); setCelebrate(false); setNotice('');
  }
  function openSetup() {
    if (game.started || stage) {
      worker.current?.terminate();
      worker.current = undefined;
      setStage(null);
      setPending(undefined);
      if (game.started) setPaused(true);
      setConfirm('setup');
    } else setSetup(true);
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { setNotice('Vollbild ist in diesem Browserfenster nicht verfügbar.'); }
  }
  async function results(format: 'pdf' | 'png') {
    setBusyExport(true); setNotice('');
    try { await exportResults(config, game, format); }
    catch { setNotice('Der Ergebnisexport ist fehlgeschlagen.'); }
    finally { setBusyExport(false); }
  }
  useEffect(() => {
    if (paused) return;
    if (stage === 'opening') {
      const timer = setTimeout(() => setStage(null), skip ? 0 : 950);
      return () => clearTimeout(timer);
    }
    if (stage === 'roll' && pending) {
      const timer = setTimeout(() => {
        const end = game.turns.length + 1 === people.length;
        updateGame(old => ({ ...old, turns: [...old.turns, pending], current: undefined, ended: end }));
        setFlash(pending.team);
        setStage('reveal');
        if (end) setCelebrate(true);
        if (settings.sound) effect(end ? 'final' : 'reveal', settings.volume);
      }, skip ? 0 : rollTime + 470);
      return () => clearTimeout(timer);
    }
    if (stage === 'reveal') {
      const timer = setTimeout(() => { setStage(null); setPending(undefined); }, skip ? 0 : 960);
      return () => clearTimeout(timer);
    }
  }, [stage, pending, paused, skip, rollTime, game.turns.length, people.length, settings.sound, settings.volume]);

  useEffect(() => {
    if (!loaded || !settings.auto || paused || stage || !game.started || finished || setup || confirm) return;
    const timer = setTimeout(() => current ? roll() : next(), skip ? 125 : 1050);
    return () => clearTimeout(timer);
  });
  useEffect(() => {
    if (!celebrate) return;
    const timer = setTimeout(() => setCelebrate(false), 3500);
    return () => clearTimeout(timer);
  }, [celebrate]);

  const status = !game.started ? 'Bereit zum Start' : finished ? 'Finale' : paused ? 'Pausiert' : 'Auslosung läuft';
  const displayName = current ? personName(current) : lastPerson ? personName(lastPerson) : '';
  return <div className="shell">
    <header className="topbar"><div className="top-inner">
      <div className="brand"><span className="brand-icon"><Icon name="dice" /></span><span>Gruppen<b>wahl</b></span></div>
      <div className="top-actions">
        <button className="button secondary setup-button" disabled={!loaded} onClick={openSetup}><Icon name="settings" /><span>Spiel vorbereiten</span></button>
        <button className="mini" aria-label="Ton umschalten" title="Ton umschalten" aria-pressed={settings.sound || settings.music} onClick={() => {
          enableAudio(); setState(old => {
            const muted = old.settings.music || old.settings.sound;
            return { ...old, settings: { ...old.settings, music: false, sound: !muted } };
          });
        }}><Icon name={settings.sound || settings.music ? 'sound' : 'mute'} /></button>
        <button className="mini" title="Vollbild" aria-label="Vollbild umschalten" onClick={fullscreen}><Icon name="expand" /></button>
      </div>
    </div></header>
    <main>
      <div className="heading"><div><p className="eyebrow"><span aria-hidden="true">✦</span> Teamauslosung</p><h1>{words.length > 0 && words.join(' ') + ' '}<em>{titleAccent}</em></h1></div>
        <div className="summary"><span><Icon name="people" /> <b>{people.length}</b> Teilnehmende</span><span><Icon name="trophy" /> <b>{teams.length}</b> Teams</span></div></div>
      {(notice || storageError) && <div className="notices">{notice && <p role="alert" className="error">{notice}</p>}{storageError && <p role="alert" className="error">{storageError}</p>}</div>}
      <div className="game-grid">
        <section className={'board ' + (finished ? 'board-finale' : '')} aria-label="Spielbrett">
          <div className="board-top"><span className="status" role="status"><i className={game.started && !paused ? 'live' : ''} />{status}</span>
            <span className="ticket" aria-label={game.turns.length + ' von ' + people.length + ' zugeteilt'}>{game.turns.length} / {people.length}</span></div>
          <div className="board-content" aria-live="polite">
              <motion.div key={finished ? 'final' : !game.started ? 'start' : stage === 'opening' ? 'opening' : stage === 'roll' ? 'roll' : current?.id ?? String(game.turns.length)}
                className="stage" initial={skip ? false : { opacity: 0, scale: .94, y: 8 }} animate={skip ? undefined : { opacity: 1, scale: 1, y: 0 }} transition={{ duration: skip ? 0 : .18 }}>
                {finished ? <>
                  <div className="welcome-icon" aria-hidden="true">🏆</div><h2>Die Teams stehen!</h2><p>{game.turns.length} Teilnehmende wurden auf {teams.length} Teams verteilt.</p>
                  <div className="actions board-actions"><button className="button primary" disabled={busyExport} onClick={() => results('pdf')}>PDF speichern</button><button className="button secondary" disabled={busyExport} onClick={() => results('png')}>PNG speichern</button></div>
                </> : !game.started ? <>
                  <div className="welcome-icon" aria-hidden="true">🎲</div><h2>Wer landet wo?</h2><p>Ein Würfelwurf bringt dich ins Team.</p>
                  <button className="button primary start" disabled={!loaded || !!stage} onClick={start}><Icon name={stage === 'check' ? 'check' : 'play'} />{stage === 'check' ? 'Regeln werden geprüft…' : 'Spiel starten'}</button>
                </> : stage === 'opening' ? <>
                  <div className="welcome-icon" aria-hidden="true">✦</div><h2>Willkommen!</h2><p>Die Auslosung beginnt.</p><ul className="opening-roster" aria-label="Teilnehmende auf dem Spielbrett">{people.map(p => <li key={p.id} title={personName(p)}><Avatar person={p} /></li>)}</ul>
                </> : stage === 'roll' && pending ? <>
                  {paused ? <span className="welcome-icon" aria-hidden="true">⏸</span> : <Suspense fallback={<div className="dice"><span className="fallback-rolling">⚄</span></div>}><Dice faces={faceCount} result={pending.face} duration={rollTime} /></Suspense>}<h2>{displayName}</h2><p>{paused ? 'Der Wurf pausiert.' : faceCount + (faceCount === 1 ? ' mögliches Team' : ' mögliche Teams')}</p>
                </> : current ? <>
                  <Avatar person={current} className="hero-avatar" /><p className="stage-label">Am Zug</p><h2>{displayName}</h2>
                  <button className="button primary start" onClick={roll} disabled={paused || !!stage}><Icon name="dice" />{stage === 'check' ? 'Teams werden geprüft…' : 'Würfeln'}</button>
                </> : lastTeam && lastPerson ? <>
                  <Avatar person={lastPerson} className="hero-avatar" /><p className="stage-label">Wurf {last?.face} · {displayName}</p><h2 style={{ color: lastTeam.color }}>{lastTeam.symbol} {lastTeam.name}</h2>
                  <button className="button primary start" onClick={next} disabled={paused || !!stage}><Icon name="people" />Nächste Person</button>
                </> : null}
              </motion.div>
          </div>
          {!skip && (stage === 'reveal' || celebrate) && <Confetti key={last?.person} finale={finished} />}
          <div className="board-bottom"><div className="track" role="progressbar" aria-label="Auslosungsfortschritt" aria-valuenow={progress}><span style={{ width: progress + '%' }} /></div><span>{progress} %</span></div>
        </section>
        <section className={'panel teams-panel' + (finished ? ' results-panel' : '')} aria-labelledby="team-heading">
          <div className="panel-head"><span className="panel-icon"><Icon name="trophy" /></span><div><h2 id="team-heading">Die Teams</h2><p>{finished ? 'Ergebnis der Auslosung' : 'Stand der Auslosung'}</p></div></div>
          <ul className="team-list">{teams.map(team => {
            const members = game.turns.filter(turn => turn.team === team.id).map(turn => people.find(p => p.id === turn.person)!);
            return <li key={team.id} className={flash === team.id ? 'team-card glowing' : 'team-card'} style={{ '--team-color': team.color } as CSSProperties}>
              <div className="team-line"><span className="team-icon" aria-hidden="true">{team.symbol}</span><strong>{team.name || 'Team ohne Namen'}</strong><span className="capacity" aria-label={members.length + ' Mitglieder'}>{members.length}{team.max !== null && ' / ' + team.max}</span></div>
              {members.length > 0 && <ul className="members">{members.map(p => <motion.li layout={!skip} initial={skip ? false : { x: -72, opacity: 0, scale: .6 }} animate={{ x: 0, opacity: 1, scale: 1 }} key={p.id}><Avatar person={p} /><span>{personName(p)}</span></motion.li>)}</ul>}
            </li>;
          })}</ul>
        </section>
      </div>
      <div className="lower-grid">
        <section className="panel queue" aria-labelledby="queue-heading"><div className="panel-head"><span className="panel-icon"><Icon name="people" /></span><div><h2 id="queue-heading">Auf dem Spielbrett</h2><p>{remaining.length} noch ohne Team</p></div></div>
          <motion.ul className="queue-list" layout={!skip}>{remaining.map((p, i) => <motion.li key={p.id} layout={!skip} className={current?.id === p.id ? 'active' : ''} initial={skip ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: game.started || skip ? 0 : Math.min(i * .025, .32) }}><Avatar person={p} /><span>{personName(p)}</span></motion.li>)}
          {!remaining.length && <li className="queue-empty">Alle Teilnehmenden haben ein Team.</li>}</motion.ul>
        </section>
        <section className="panel host" aria-labelledby="host-heading"><div className="panel-head"><span className="panel-icon"><Icon name="settings" /></span><div><h2 id="host-heading">Spielleitung</h2><p>Spiel und Ton steuern</p></div></div>
          <div className="host-body">
            <div className="actions"><button className="button secondary" disabled={!game.started || finished || stage === 'check'} onClick={() => { enableAudio(); setPaused(v => !v); }}>{paused ? 'Fortsetzen' : 'Pause'}</button>
              <button className="button secondary" disabled={!last || !!stage} onClick={undo}>Zug zurück</button>
              <button className="button secondary" disabled={!game.started || !!stage} onClick={() => setConfirm('restart')}>Neustart</button></div>
            <div className="toggles"><label><input type="checkbox" checked={settings.auto} onChange={e => setOption('auto', e.target.checked)} />Automatik</label>
              <label><input type="checkbox" checked={settings.skip} onChange={e => setOption('skip', e.target.checked)} />Animationen überspringen</label>
              <label><input type="checkbox" checked={settings.music} onChange={e => setOption('music', e.target.checked)} />Musik</label>
              <label><input type="checkbox" checked={settings.sound} onChange={e => setOption('sound', e.target.checked)} />Soundeffekte</label>
            </div>
            <label className="volume"><span>Lautstärke</span><input type="range" min="0" max="1" step=".05" value={settings.volume} onChange={e => setOption('volume', +e.target.value)} /><span>{Math.round(settings.volume * 100)} %</span></label>
          </div>
        </section>
      </div>
      <footer className="page-foot">Gruppenwahl</footer>
    </main>
    {setup && <Setup config={config} change={changeConfig} rename={rename} close={() => setSetup(false)} />}
    {confirm && <Dialog title={confirm === 'setup' ? 'Vorbereitung öffnen?' : 'Auslosung neu starten?'} close={() => setConfirm(undefined)}>
      <div className="dialog-body"><p>{confirm === 'setup' ? 'Änderungen an Personen, Teams oder Regeln beginnen eine neue Runde und verwerfen die aktuelle Auslosung.' : 'Die bisherigen Züge werden gelöscht. Personen, Teams und Regeln bleiben erhalten.'}</p></div>
      <footer className="dialog-foot"><button className="button secondary" onClick={() => setConfirm(undefined)}>Abbrechen</button><button className="button primary" onClick={() => {
        if (confirm === 'setup') setSetup(true);
        else reset();
        setConfirm(undefined);
      }}>{confirm === 'setup' ? 'Vorbereitung öffnen' : 'Auslosung zurücksetzen'}</button></footer>
    </Dialog>}
  </div>;
}

createRoot(document.getElementById('root')!).render(<App />);
