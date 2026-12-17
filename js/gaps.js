// Cerca, nelle righe di accordi già trovate, segni che l'OCR di pagina non ha letto.

function chordRows(items) {
  const rows = [];
  for (const item of items.filter(i => i.kind === 'chord').toSorted((a, b) => a.baseline - b.baseline)) {
    const cap = item.baseline - item.capTop;
    const row = rows.at(-1);
    if (row && item.baseline - row.baseline < cap * 0.3) row.items.push(item);
    else rows.push({ capTop: item.capTop, baseline: item.baseline, items: [item] });
  }
  return rows;
}

/** @returns {{x0:number,y0:number,x1:number,y1:number}[]} riquadri da rileggere */
export function findGaps({ gray, width, height }, items) {
  const result = [];
  for (const row of chordRows(items)) {
    const cap = row.baseline - row.capTop;
    const top = Math.max(0, Math.round(row.capTop - cap * 0.5));
    const bottom = Math.min(height, Math.round(row.baseline + cap * 0.5));
    const band = gray.slice(top * width, bottom * width).sort();
    const paper = band[band.length >> 1];
    const threshold = (paper + band[0]) / 2;
    if (paper - band[0] < 40) continue;

    const clusters = [];
    for (let x = 0; x < width; x++) {
      let y0 = -1, y1 = -1;
      for (let y = top; y < bottom; y++) {
        if (gray[y * width + x] < threshold) { if (y0 < 0) y0 = y; y1 = y + 1; }
      }
      if (y0 < 0) continue;
      const last = clusters.at(-1);
      if (last && x - last.x1 < cap * 0.5) {
        last.x1 = x + 1;
        last.y0 = Math.min(last.y0, y0);
        last.y1 = Math.max(last.y1, y1);
      } else clusters.push({ x0: x, y0, x1: x + 1, y1 });
    }

    for (const c of clusters) {
      const w = c.x1 - c.x0;
      const aligned = Math.abs(c.y0 - row.capTop) <= cap * 0.25
        && c.y1 - row.baseline >= -cap * 0.15 && c.y1 - row.baseline <= cap * 0.4;
      const known = items.some(i => i.box.x0 < c.x1 && i.box.x1 > c.x0
        && i.box.y0 < c.y1 && i.box.y1 > c.y0);
      if (aligned && !known && w > cap * 0.3 && w < cap * 8) result.push(c);
    }
  }
  return result;
}

/** Stringe un riquadro disegnato a mano attorno all'inchiostro. Null se è vuoto. */
export function fitToInk({ gray, width }, box) {
  let min = 255, max = 0;
  for (let y = box.y0; y < box.y1; y++) for (let x = box.x0; x < box.x1; x++) {
    const v = gray[y * width + x];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (max - min < 40) return null;
  const threshold = (min + max) / 2;
  const fit = { x0: Infinity, y0: Infinity, x1: 0, y1: 0 };
  const letter = { y0: Infinity, y1: 0, done: false }; // la prima lettera dà l'altezza
  for (let x = box.x0; x < box.x1; x++) {
    let inked = false;
    for (let y = box.y0; y < box.y1; y++) {
      if (gray[y * width + x] >= threshold) continue;
      inked = true;
      fit.x0 = Math.min(fit.x0, x); fit.x1 = x + 1;
      fit.y0 = Math.min(fit.y0, y); fit.y1 = Math.max(fit.y1, y + 1);
      if (!letter.done) { letter.y0 = Math.min(letter.y0, y); letter.y1 = Math.max(letter.y1, y + 1); }
    }
    if (!inked && letter.y1) letter.done = true;
  }
  return { box: fit, capTop: letter.y0, baseline: letter.y1 };
}
