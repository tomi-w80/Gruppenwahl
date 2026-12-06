import { gameTitle, personName, type Config, type Game, type Person } from './model.ts';
import { download } from './storage.ts';

function photoOf(person: Person): Promise<HTMLImageElement | undefined> {
  if (!person.photo) return Promise.resolve(undefined);
  return new Promise(resolve => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(undefined);
    image.src = person.photo!;
  });
}

export async function exportResults(config: Config, game: Game, format: 'pdf' | 'png') {
  const members = new Map(config.teams.map(team => [team.id, [] as Person[]]));
  const people = new Map(config.people.map(person => [person.id, person]));
  for (const turn of game.turns) members.get(turn.team)!.push(people.get(turn.person)!);
  const items = config.teams.flatMap(team => {
    const list = members.get(team.id)!;
    const blocks: Person[][] = [];
    for (let i = 0; i < Math.max(1, list.length); i += 13) blocks.push(list.slice(i, i + 13));
    return blocks.map((block, i) => ({ team, block, continuation: i > 0 }));
  });
  const canvases: HTMLCanvasElement[] = [];

  async function renderPage(rows: typeof items, page: number) {
    const canvas = document.createElement('canvas');
    canvas.width = 1240;
    canvas.height = format === 'pdf' ? 1754 : 420 + rows.reduce((height, row) => height + 86 + 68 * row.block.length, 0);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#141634'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffc866'; ctx.font = 'bold 26px system-ui'; ctx.fillText('AUSLOSUNGSERGEBNIS', 76, 100);
    ctx.fillStyle = 'white'; ctx.font = '900 64px system-ui'; ctx.fillText(gameTitle(config), 76, 181, 1088);
    ctx.fillStyle = '#c9c7e1'; ctx.font = '30px system-ui'; ctx.fillText(game.turns.length + ' Teilnehmende · ' + config.teams.length + ' Teams', 76, 238);
    let y = 316;
    for (const { team, block, continuation } of rows) {
      ctx.fillStyle = '#27274e'; ctx.beginPath(); ctx.roundRect(76, y - 28, 1088, 84 + 68 * block.length, 22); ctx.fill();
      ctx.fillStyle = team.color; ctx.font = '800 34px system-ui';
      ctx.fillText(team.symbol + '  ' + team.name + (continuation ? ' · Fortsetzung' : ''), 108, y + 22, 1000);
      y += 54;
      for (const person of block) {
        const image = await photoOf(person);
        if (image) {
          ctx.save(); ctx.beginPath(); ctx.arc(132, y + 21, 22, 0, Math.PI * 2); ctx.clip();
          ctx.drawImage(image, 110, y - 1, 44, 44); ctx.restore();
        } else {
          ctx.font = '34px system-ui'; ctx.fillText(person.avatar, 110, y + 32);
        }
        ctx.fillStyle = '#ffffff'; ctx.font = '28px system-ui'; ctx.fillText(personName(person), 172, y + 31, 940);
        y += 68;
      }
      y += 32;
    }
    ctx.fillStyle = '#c9c7e1'; ctx.font = '24px system-ui'; ctx.fillText(format === 'pdf' || items.length !== rows.length ? 'Gruppenwahl · Seite ' + page : 'Gruppenwahl', 76, canvas.height - 69);
    return canvas;
  }

  const contentLimit = format === 'pdf' ? 1290 : 7000;
  let rows: typeof items = [];
  let height = 0;
  for (const item of items) {
    const next = 86 + item.block.length * 68;
    if (rows.length && height + next > contentLimit) {
      canvases.push(await renderPage(rows, canvases.length + 1));
      rows = [];
      height = 0;
    }
    rows.push(item);
    height += next;
  }
  if (rows.length) canvases.push(await renderPage(rows, canvases.length + 1));
  if (format === 'pdf') {
    const { jsPDF } = await import('jspdf');
    const pdf = new jsPDF();
    canvases.forEach((canvas, i) => {
      if (i) pdf.addPage();
      pdf.addImage(canvas.toDataURL('image/jpeg', .88), 'JPEG', 0, 0, 210, 297);
    });
    pdf.save('gruppenwahl-teams.pdf');
  } else {
    for (const [i, canvas] of canvases.entries()) {
      const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!png) throw Error('Das Ergebnisbild konnte nicht erstellt werden.');
      download(png, canvases.length === 1 ? 'gruppenwahl-teams.png' : 'gruppenwahl-teams-' + (i + 1) + '.png');
    }
  }
}
