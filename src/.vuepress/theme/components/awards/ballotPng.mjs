// Resolve only saved choices, in ballot order, against the published roster.
export function ballotRows(awards, mine, catalog) {
  return awards.filter(a => mine[a.key]?.length).map(({ key, group, title, type }) => ({
    group, title, type,
    picks: mine[key].map(id => {
      const nominee = catalog.nominees[type][id];
      if (!nominee?.name) throw new Error('Missing ballot nominee');
      const icons = nominee.participants?.map(c => c.icon) || [nominee.icon];
      return { name:nominee.name, detail:nominee.leader || '', icons:icons.filter(Boolean) };
    }),
  }));
}

const gold = '#ffd475', white = '#f6f6f6';
const medals = [gold, '#d1d9e5', '#eda978'];
const column = 768, gap = 40, inset = 36;
const font = 'Futura, Arial, sans-serif';
const nameFont = 'bold 25px ' + font, detailFont = '22px ' + font;
const symbols = {
  voice:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6',
  episode:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
};

function wrap(ctx, text, style, width) {
  ctx.font = style;
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? line + ' ' + word : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function emblem(ctx, sprite, atlas, type, icons, x, y) {
  if (symbols[type]) {
    ctx.save();
    ctx.translate(x + 5, y - 17);
    ctx.scale(34 / 24, 34 / 24);
    ctx.strokeStyle = gold;
    ctx.lineWidth = 1.8;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.stroke(new Path2D(symbols[type]));
    ctx.restore();
  } else if (sprite) {
    const w = sprite.naturalWidth / atlas.columns, h = sprite.naturalHeight / atlas.rows;
    icons.forEach(([row, slot], i) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x + i * 34 + 22, y, 22, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(sprite, (slot - 1) * w, (row - 1) * h, w, h, x + i * 34, y - 22, 44, 44);
      ctx.restore();
    });
  }
}

export function renderBallot(rows, sprite, atlas, title = 'Season 5 Community Awards') {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const groups = [...new Set(rows.map(row => row.group))];
  const columns = rows.length > 5 && groups.length % 2 === 0 ? 2 : 1;
  const width = inset * 2 + columns * column + (columns - 1) * gap;

  // Measure each card before allocating the canvas. Paired section headings
  // start together even when one side has longer episode titles or stories.
  const cards = [], headings = [];
  let bottom = 84;
  groups.forEach((group, i) => {
    const x = inset + (i % columns) * (column + gap);
    let y = i % columns ? headings[i - 1].y : bottom + 49;
    headings.push({ group, x, y });
    y += 22;
    for (const row of rows.filter(r => r.group === group)) {
      const start = y;
      y += 59;
      const picks = row.picks.map(pick => {
        const offset = sprite || symbols[row.type] ? 86 + Math.max(0, pick.icons.length - 1) * 34 : 24;
        const space = column - offset - 78;
        const name = wrap(ctx, pick.name, nameFont, space);
        const detail = wrap(ctx, pick.detail, detailFont, space);
        const textHeight = name.length * 31 + detail.length * 27;
        const height = Math.max(48, textHeight) + 16;
        const center = y + height / 2;
        y += height;
        return { ...pick, name, detail, center, textY:center - textHeight / 2, offset, space };
      });
      y += 14;
      cards.push({ x, y:start, height:y - start, row, picks });
      y += 20;
    }
    bottom = Math.max(bottom, y);
  });
  canvas.width = width;
  canvas.height = bottom + inset - 20;
  ctx.fillStyle = '#141414';
  ctx.fillRect(0, 0, width, canvas.height);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.font = 'bold 43px ' + font;
  ctx.fillStyle = white;
  ctx.fillText(title, width / 2, 56, width - 2 * inset);
  ctx.textAlign = 'left';
  ctx.font = 'bold 23px ' + font;
  ctx.fillStyle = gold;
  ctx.letterSpacing = '1.6px';
  for (const { group, x, y } of headings) ctx.fillText(group.toUpperCase(), x, y - 5, column);
  ctx.letterSpacing = '0px';

  for (const { x, y, height, row, picks } of cards) {
    ctx.beginPath();
    ctx.roundRect(x, y, column, height, 19);
    ctx.fillStyle = '#1b1b1b';
    ctx.fill();
    ctx.strokeStyle = '#393939';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = white;
    ctx.font = 'bold 27px ' + font;
    ctx.fillText(row.title, x + 24, y + 35, column - (row.status ? 265 : 48));
    if (row.status) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#c7c7c7';
      ctx.font = detailFont;
      ctx.fillText(row.status, x + column - 24, y + 35);
      ctx.textAlign = 'left';
    }
    picks.forEach(({ name, detail, icons, center, textY, offset, space }, rank) => {
      emblem(ctx, sprite, atlas, row.type, icons, x + 24, center);
      ctx.fillStyle = white;
      ctx.font = nameFont;
      for (const line of name) {
        ctx.fillText(line, x + offset, textY + 15, space);
        textY += 31;
      }
      ctx.fillStyle = '#c7c7c7';
      ctx.font = detailFont;
      for (const line of detail) {
        ctx.fillText(line, x + offset, textY + 14, space);
        textY += 27;
      }
      ctx.fillStyle = medals[rank] ?? '#abc5c3';
      ctx.beginPath();
      ctx.arc(x + column - 41, center, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#211c18';
      ctx.font = 'bold 21px ' + font;
      ctx.textAlign = 'center';
      ctx.fillText(String(rank + 1), x + column - 41, center);
      ctx.textAlign = 'left';
    });
  }
  return canvas;
}
