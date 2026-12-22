const width = 960, left = 50, right = width - left;
const ink = '#fffaf0', muted = '#ccc4b6', accent = '#ffc34d';

export function drawRecap(canvas, card, { sprite, atlas, favoriteCivSlot, sceneImage }) {
  const ctx = canvas.getContext('2d');
  const text = (value, x, y, size, color = ink, bold = false, align = 'left', limit = right - left) => {
    ctx.fillStyle = color;
    ctx.font = (bold ? '700 ' : '') + size + 'px Futura, Arial, sans-serif';
    ctx.textAlign = align;
    ctx.fillText(String(value), x, y, limit);
  };
  function emblem(name, y, size) {
    const slot = sprite && name && favoriteCivSlot(name);
    if (!slot) {
      if (!name || !card.colors) return 0;
      ctx.fillStyle = card.colors.primary;
      ctx.beginPath();
      ctx.arc(left + size / 2, y, size / 2, 0, 2 * Math.PI);
      ctx.fill();
      text(name.slice(0, 1), left + size / 2, y + size / 6, size / 2, card.colors.secondary, true, 'center');
      return size + 18;
    }
    const [row, column] = slot;
    const w = sprite.naturalWidth / atlas.columns, h = sprite.naturalHeight / atlas.rows;
    ctx.save();
    ctx.beginPath();
    ctx.arc(left + size / 2, y, size / 2, 0, 2 * Math.PI);
    ctx.clip();
    ctx.drawImage(sprite, (column - 1) * w, (row - 1) * h, w, h, left, y - size / 2, size, size);
    ctx.restore();
    return size + 18;
  }
  function rule(y) {
    ctx.fillStyle = '#494642';
    ctx.fillRect(left, y, right - left, 2);
  }

  // Measure with the same row heights as the final draw so optional sections leave no gaps.
  function render() {
    text('CIV BATTLE ROYALE', left, 68, 30, accent, true);
    text(card.edition, right, 68, 30, muted, false, 'right');
    let y = 104;
    if (card.name) {
      rule(y);
      const x = left + emblem(card.favorite, y + 74, 90);
      text(card.name, x, y + (card.favorite ? 65 : 90), 46, ink, true, 'left', right - x);
      if (card.favorite) text('Team ' + card.favorite, x, y + 109, 32, muted);
      y += 146;
    }
    if (card.flair) {
      ctx.font = '32px Futura, Arial, sans-serif';
      let line = '';
      for (const char of card.flair) {
        if (ctx.measureText(line + char).width > right - left) {
          const split = line.lastIndexOf(' ') > 0 ? line.lastIndexOf(' ') : line.length;
          text(line.slice(0, split), left, y + 32, 32);
          line = line.slice(split).trimStart();
          y += 43;
        }
        line += char;
      }
      text(line, left, y + 32, 32);
      y += 65;
    }
    if (card.stats.length) {
      rule(y);
      const col = (right - left) / card.stats.length;
      card.stats.forEach(([label, value], i) => {
        const x = left + col * (i + .5);
        text(value, x, y + 83, 60, accent, true, 'center');
        text(label, x, y + 131, 31, ink, false, 'center', col - 10);
      });
      y += 172;
    }
    if (card.team.length) {
      rule(y);
      const column = i => right - 142 * (card.episodes.length - i);
      text('Fantasy team', left, y + 55, 32, muted);
      card.episodes.forEach((n, i) => text('Ep. ' + n, column(i), y + 55, 30, muted, false, 'right'));
      text('Total', right, y + 55, 30, muted, false, 'right');
      y += 78;
      for (const row of card.team) {
        const x = left + emblem(row.name, y + 38, 54);
        text(row.name, x, y + 50, 35, ink, true, 'left', column(0) - x - 126);
        card.episodes.forEach((n, i) => {
          const result = row.weeks[n], captain = result?.captain;
          text((captain ? 'C  ' : '') + (result?.points ?? '—'), column(i), y + 50, 34, captain ? accent : ink, false, 'right');
        });
        text(row.total, right, y + 50, 36, ink, true, 'right');
        y += 76;
      }
      if (card.team.some(row => Object.values(row.weeks).some(w => w.captain))) {
        text('C marks a captain whose points count twice', left, y + 40, 28, muted);
        y += 54;
      }
      y += 24;
    }
    if (card.highlights.length) {
      rule(y);
      y += 22;
      for (const highlight of card.highlights) {
        const x = left + emblem(highlight.civ, y + 39, 54);
        text(highlight.text, x, y + 50, 32, ink, false, 'left', right - x - 135);
        text('Ep. ' + highlight.number, right, y + 50, 30, muted, false, 'right');
        y += 78;
      }
    }
    if (card.predictionNote) {
      text(card.predictionNote, left, y + 36, 27, muted);
      y += 62;
    }
    if (card.scene) {
      rule(y);
      let x = left;
      if (sceneImage) {
        const w = 220, h = 124;
        const scale = Math.max(w / sceneImage.naturalWidth, h / sceneImage.naturalHeight);
        const cropWidth = w / scale, cropHeight = h / scale;
        ctx.drawImage(sceneImage, (sceneImage.naturalWidth - cropWidth) / 2, (sceneImage.naturalHeight - cropHeight) / 2,
          cropWidth, cropHeight, left, y + 24, w, h);
        x += w + 26;
      }
      text('Favourite scene', x, y + 52, 27, accent, true);
      text(card.scene.title, x, y + 96, 34, ink, true, 'left', right - x);
      text(card.scene.source, x, y + 136, 27, muted, false, 'left', right - x);
      y += 162;
    }
    return y + 32;
  }

  canvas.width = width;
  canvas.height = render();
  ctx.fillStyle = '#1d1c1b';
  ctx.fillRect(0, 0, width, canvas.height);
  if (card.colors) {
    ctx.fillStyle = card.colors.primary;
    ctx.fillRect(0, 0, width, 14);
    ctx.fillStyle = card.colors.secondary;
    ctx.fillRect(0, 14, width, 5);
  }
  render();
}

export async function downloadRecapPng(canvas, filename, current = () => true) {
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!current()) return false;
  if (!blob) throw new Error('PNG unavailable.');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  link.click();
  return true;
}
