import { useEffect, useRef, useState } from 'react';
import { figures, type Person } from './model.ts';

export function Avatar({ person, className = '' }: { person: Person; className?: string }) {
  return <span className={'avatar ' + className} aria-hidden="true">{person.photo ? <img src={person.photo} alt="" /> : person.avatar}</span>;
}

export function AvatarPicker({ person, change }: { person: Person; change: (person: Person) => void }) {
  const [image, setImage] = useState<HTMLImageElement>();
  const [zoom, setZoom] = useState(1);
  const [x, setX] = useState(0);
  const [y, setY] = useState(0);
  const [error, setError] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!image || !canvas.current) return;
    const ctx = canvas.current.getContext('2d')!;
    const size = canvas.current.width;
    const scale = size * zoom / Math.min(image.naturalWidth, image.naturalHeight);
    const w = image.naturalWidth * scale;
    const h = image.naturalHeight * scale;
    ctx.fillStyle = '#24254d';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(image, (size - w) * (1 + x) / 2, (size - h) * (1 + y) / 2, w, h);
  }, [image, zoom, x, y]);

  function select(file?: File) {
    if (!file) return;
    setError('');
    const url = URL.createObjectURL(file);
    const picture = new Image();
    picture.onload = () => {
      URL.revokeObjectURL(url);
      setImage(picture);
      setZoom(1); setX(0); setY(0);
    };
    picture.onerror = () => { URL.revokeObjectURL(url); setError('Dieses Bild konnte nicht geöffnet werden.'); };
    picture.src = url;
  }

  return <div className="crop">
    <div className="crop-row"><Avatar person={person} /><label className="button secondary upload">Foto wählen<input type="file" accept="image/*" onChange={event => { select(event.target.files?.[0]); event.target.value = ''; }} /></label></div>
    <div className="figures" aria-label="Spielfigur auswählen">{figures.map(avatar => <button key={avatar} type="button" className="mini" aria-pressed={!person.photo && person.avatar === avatar} aria-label={'Spielfigur ' + avatar} onClick={() => { setImage(undefined); change({ ...person, avatar, photo: undefined }); }}>{avatar}</button>)}</div>
    {error && <p role="alert" className="error">{error}</p>}
    {image && <div className="crop-edit">
      <canvas ref={canvas} width="256" height="256" aria-label="Runde Zuschnittvorschau" />
      <div className="field-stack">
        <label>Zoom<input type="range" min="1" max="4" step=".01" value={zoom} onChange={e => setZoom(+e.target.value)} /></label>
        <label>Horizontal<input type="range" min="-1" max="1" step=".01" value={x} onChange={e => setX(+e.target.value)} /></label>
        <label>Vertikal<input type="range" min="-1" max="1" step=".01" value={y} onChange={e => setY(+e.target.value)} /></label>
      </div>
      <div className="actions"><button type="button" className="button primary" onClick={() => { change({ ...person, photo: canvas.current!.toDataURL('image/jpeg', 0.88) }); setImage(undefined); }}>Ausschnitt übernehmen</button><button type="button" className="button secondary" onClick={() => setImage(undefined)}>Abbrechen</button></div>
    </div>}
  </div>;
}
