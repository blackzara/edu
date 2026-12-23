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

test('simplifies oversized outlines progressively before pruning small contours', () => {
    const width = 300, height = 5000;
    const mask = new Uint8Array(width * height);
    for (let y = 20; y < height - 20; y++) {
        const edge = 195 + (y % 2);
        for (let x = 20; x < edge; x++) mask[y * width + x] = 1;
    }

    const path = vectorizeMask(mask, width, height, { tolerance: 0.75 });
    assert.ok(path.length <= 32000);
    assert.ok(path.length < 100);
    assert.match(path, /^M.*Z$/);
});

test('keeps the largest contours when many small regions exceed the path limit', () => {
    const width = 300, height = 300;
    const mask = new Uint8Array(width * height);
    for (let y = 0; y < 150; y += 2) {
        for (let x = 0; x < 150; x += 2) mask[y * width + x] = 1;
    }
    for (let y = 180; y < 280; y++) {
        for (let x = 180; x < 280; x++) mask[y * width + x] = 1;
    }

    const path = vectorizeMask(mask, width, height);
    assert.ok(path.length <= 32000);
    assert.match(path.slice(0, path.indexOf('Z') + 1), /280/);
    assert.equal((path.match(/M/g) || []).length, 1);
    assert.match(path, /^M.*Z$/);
});
