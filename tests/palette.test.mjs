import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrast, hexToRgb, rgbToHex, fitPalette, pickDominant } from '../scripts/lib/palette.mjs';

test('black on white has the maximum contrast of 21', () => {
  assert.equal(Math.round(contrast('#000000', '#ffffff')), 21);
});

test('a colour against itself has a contrast of 1', () => {
  assert.equal(contrast('#6a4be6', '#6a4be6'), 1);
});

test('hex and rgb convert both ways', () => {
  assert.deepEqual(hexToRgb('#1f8f8d'), [31, 143, 141]);
  assert.equal(rgbToHex([31, 143, 141]), '#1f8f8d');
});

test('every background gets body text of at least 4.5:1 contrast', () => {
  for (let r = 0; r <= 255; r += 51) {
    for (let g = 0; g <= 255; g += 51) {
      for (let b = 0; b <= 255; b += 51) {
        const p = fitPalette([r, g, b]);
        assert.ok(contrast(p.fg, p.bg) >= 4.5, `fg ${p.fg} on ${p.bg} from rgb(${r},${g},${b})`);
      }
    }
  }
});

test('every background gets an accent colour of at least 4.5:1 contrast', () => {
  for (let r = 0; r <= 255; r += 51) {
    for (let g = 0; g <= 255; g += 51) {
      for (let b = 0; b <= 255; b += 51) {
        const p = fitPalette([r, g, b]);
        assert.ok(contrast(p.accent, p.bg) >= 4.5, `accent ${p.accent} on ${p.bg}`);
      }
    }
  }
});

test('a strong mid-tone colour is kept as the background, not replaced', () => {
  const p = fitPalette([46, 71, 173]); // the royal blue used in the design
  assert.equal(p.bg, '#2e47ad');
  assert.equal(p.fg, '#ffffff');
});

test('the dot colour is the colour that was found, before any adjustment for text', () => {
  const p = fitPalette([238, 82, 38]);
  assert.equal(p.dot, '#ee5226');
});

test('a mostly orange image with a little grey yields orange as its dominant colour', () => {
  const px = [];
  for (let i = 0; i < 80; i++) px.push(238, 82, 38);
  for (let i = 0; i < 20; i++) px.push(128, 128, 128);
  const [r, g, b] = pickDominant(Uint8Array.from(px), 3);
  assert.ok(r > 200 && g < 120 && b < 80, `got ${r},${g},${b}`);
});

test('a vivid colour wins over a larger area of near-white background', () => {
  const px = [];
  for (let i = 0; i < 70; i++) px.push(250, 250, 248);
  for (let i = 0; i < 30; i++) px.push(214, 0, 111);
  const [r, g, b] = pickDominant(Uint8Array.from(px), 3);
  assert.ok(r > 180 && g < 60, `got ${r},${g},${b}`);
});

test('an image with no colour at all still yields a usable dark neutral', () => {
  const px = [];
  for (let i = 0; i < 100; i++) px.push(240, 240, 240);
  const p = fitPalette(pickDominant(Uint8Array.from(px), 3));
  assert.ok(contrast(p.fg, p.bg) >= 4.5);
});
