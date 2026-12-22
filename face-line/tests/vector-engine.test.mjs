import assert from 'node:assert/strict';
import test from 'node:test';
import { vectorizeMask } from '../public/js/engines/vector-engine.mjs';

test('traces a single ink pixel as a closed vector contour', () => {
    const path = vectorizeMask(Uint8Array.of(1), 1, 1);
    assert.match(path, /^M0 0L1 0L1 1L0 1Z$/);
});

test('keeps disconnected ink regions as separate paths', () => {
    const path = vectorizeMask(Uint8Array.of(1, 0, 1), 3, 1);
    assert.equal((path.match(/M/g) || []).length, 2);
    assert.equal((path.match(/Z/g) || []).length, 2);
});

test('keeps diagonally touching pixels as separate contours', () => {
    const path = vectorizeMask(Uint8Array.of(
        1, 0,
        0, 1
    ), 2, 2);
    assert.equal((path.match(/M/g) || []).length, 2);
    assert.equal((path.match(/Z/g) || []).length, 2);
});

test('preserves holes as nested contours for even-odd filling', () => {
    const mask = Uint8Array.of(
        1, 1, 1,
        1, 0, 1,
        1, 1, 1
    );
    const path = vectorizeMask(mask, 3, 3);
    assert.equal((path.match(/M/g) || []).length, 2);
    assert.equal((path.match(/Z/g) || []).length, 2);
});

test('fits contours into a square viewBox without distorting their aspect ratio', () => {
    const path = vectorizeMask(Uint8Array.of(1, 1, 1, 1), 4, 1, {
        viewBoxWidth: 400,
        viewBoxHeight: 400,
        fitContent: true,
        margin: 8
    });
    const points = [...path.matchAll(/[ML](\d+(?:\.\d+)?) (\d+(?:\.\d+)?)/g)]
        .map((match) => [Number(match[1]), Number(match[2])]);
    const xSpan = Math.max(...points.map(([x]) => x)) - Math.min(...points.map(([x]) => x));
    const ySpan = Math.max(...points.map(([, y]) => y)) - Math.min(...points.map(([, y]) => y));
    assert.ok(xSpan > 300);
    assert.ok(ySpan < 100);
});

test('emits closed M/L contours accepted by the Hangul Play vector format', () => {
    const path = vectorizeMask(Uint8Array.of(
        1, 1, 1,
        1, 0, 1,
        1, 1, 1
    ), 3, 3, { viewBoxWidth: 400, viewBoxHeight: 400, fitContent: true, margin: 12 });
    const number = '\\d+(?:\\.\\d+)?';
    const point = `${number} ${number}`;
    const contour = `M${point}(?:L${point}){2,}Z`;
    assert.match(path, new RegExp(`^(?:${contour})+$`));
});
