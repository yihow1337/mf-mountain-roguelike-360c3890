// draw.js -- the only file that touches the canvas.
//
// Everything on screen is text on a dark field: glyphs on a cell grid for the map, lines of type
// in framed panels for the rest. No image, no sprite sheet, no font file -- the whole look is this
// file plus the sixteen colours of src/palette.js. Two choices are made for the thumbnail: map
// glyphs are large, bold and centred in their cells, so the rock and the @ survive being shrunk;
// and panels carry a gold heading over a ruled frame, so the eye finds each one without reading.

import { C } from './palette.js';

export const FONT = '"DejaVu Sans Mono", "Liberation Mono", "Courier New", monospace';

/** Wrap a canvas in the small drawing vocabulary the screens use. */
export function painter(canvas) {
  const ctx = canvas.getContext('2d');
  const face = (size, bold) => `${bold === true ? 'bold ' : ''}${size}px ${FONT}`;

  const api = {
    ctx,
    width: canvas.width,
    height: canvas.height,

    /** Wipe the frame to the night colour. */
    clear(colour = C.bg) {
      ctx.fillStyle = colour;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    },

    /** A filled rectangle. */
    fill(x, y, w, h, colour) {
      ctx.fillStyle = colour;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    },

    /** A one-pixel outline. */
    stroke(x, y, w, h, colour) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w) - 1, Math.round(h) - 1);
    },

    /**
     * A line of type. `align` is 'left', 'center' or 'right'; the return value is the advance
     * width, so callers can lay a row of coloured words out by hand.
     */
    text(x, y, string, { size = 15, colour = C.text, bold = false, align = 'left', alpha = 1 } = {}) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = face(size, bold);
      ctx.textAlign = align;
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = colour;
      ctx.fillText(string, Math.round(x), Math.round(y));
      const width = ctx.measureText(string).width;
      ctx.restore();
      return width;
    },

    /** The width a line of type would take, for laying out coloured runs. */
    widthOf(string, size = 15, bold = false) {
      ctx.save();
      ctx.font = face(size, bold);
      const width = ctx.measureText(string).width;
      ctx.restore();
      return width;
    },

    /** One map glyph, centred in its cell, optionally over a wash of colour. */
    glyph(px, py, cw, ch, char, colour, { bold = true, size = 0, bg = null, alpha = 1 } = {}) {
      if (bg !== null) {
        ctx.fillStyle = bg;
        ctx.fillRect(Math.round(px), Math.round(py), Math.ceil(cw), Math.ceil(ch));
      }
      if (char === ' ' || char === undefined) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = face(size === 0 ? Math.round(ch * 0.82) : size, bold);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = colour;
      ctx.fillText(char, Math.round(px + cw / 2), Math.round(py + ch / 2 + 1));
      ctx.restore();
    },

    /**
     * A framed panel with a heading set into its top rule. Returns the inner box, so a panel's
     * contents never have to know about its border.
     */
    panel(x, y, w, h, { title = '', edge = C.panelEdge, fillColour = C.panel, titleColour = C.heading, size = 13, note = '', noteColour = C.dim } = {}) {
      api.fill(x, y, w, h, fillColour);
      api.stroke(x, y, w, h, edge);
      if (title !== '') {
        const pad = 10;
        const width = api.widthOf(title, size, true);
        api.fill(x + pad - 4, y - 1, width + 8, 2, fillColour);
        api.text(x + pad, y + 5, title, { size, colour: titleColour, bold: true });
        if (note !== '') api.text(x + w - pad, y + 5, note, { size: size - 1, colour: noteColour, align: 'right' });
      }
      return { x: x + 10, y: y + (title === '' ? 10 : 18), w: w - 20, h: h - (title === '' ? 20 : 28) };
    },

    /** A meter: label, a run of bar, and the numbers. */
    bar(x, y, w, label, value, max, colour, { size = 12 } = {}) {
      const labelWidth = 52;
      api.text(x, y + 10, label, { size, colour: C.dim, bold: true });
      const trackX = x + labelWidth;
      const trackW = w - labelWidth - 46;
      api.fill(trackX, y + 1, trackW, 11, '#241a30');
      const share = max === 0 ? 0 : Math.max(0, Math.min(1, value / max));
      api.fill(trackX, y + 1, Math.round(trackW * share), 11, colour);
      api.stroke(trackX, y + 1, trackW, 11, C.slate);
      api.text(x + w, y + 10, `${value}/${max}`, { size, colour: C.text, align: 'right' });
    },

    /** One line, shortened with an ellipsis to fit a width, so no panel is ever overrun. */
    clip(string, w, size = 13, bold = false) {
      const text = String(string);
      if (api.widthOf(text, size, bold) <= w) return text;
      let cut = text;
      while (cut.length > 4 && api.widthOf(`${cut}…`, size, bold) > w) cut = cut.slice(0, -1);
      return `${cut}…`;
    },

    /** Wrap a paragraph to a width, returning the lines. */
    wrap(string, w, size = 14) {
      const words = String(string).split(/\s+/);
      const lines = [];
      let line = '';
      for (const word of words) {
        const candidate = line === '' ? word : `${line} ${word}`;
        if (api.widthOf(candidate, size) > w && line !== '') {
          lines.push(line);
          line = word;
        } else line = candidate;
      }
      if (line !== '') lines.push(line);
      return lines;
    },

    /** A wrapped paragraph; returns the y below the last line. */
    paragraph(x, y, w, string, { size = 14, colour = C.text, leading = 17, bold = false, max = 99 } = {}) {
      const lines = api.wrap(string, w, size).slice(0, max);
      lines.forEach((line, i) => api.text(x, y + i * leading, line, { size, colour, bold }));
      return y + lines.length * leading;
    },

    /** A rule across a panel, the way a terminal would draw one. */
    rule(x, y, w, colour = C.slate) {
      api.fill(x, y, w, 1, colour);
    },
  };
  return api;
}
