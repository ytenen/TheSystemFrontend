import test from "node:test";
import assert from "node:assert/strict";
import { startRainMotion } from "../src/components/mentor/tojiRain.ts";

test("Toji rain pauses for reduced motion and hidden tabs, caps canvas and cleans up", () => {
    const old = Object.fromEntries(["window", "document", "ResizeObserver", "requestAnimationFrame", "cancelAnimationFrame"].map(key => [key, globalThis[key]]));
    const frames = new Map();
    const media = new EventTarget();
    media.matches = true;
    const document = new EventTarget();
    document.hidden = false;
    let sequence = 0, disconnected = false, strokes = 0;
    const noop = () => {};
    const ctx = {
        setTransform: noop, clearRect: noop, beginPath: noop, moveTo: noop, lineTo: noop,
        stroke: () => { strokes++; }, ellipse: noop, arc: noop, fill: noop,
        createLinearGradient: () => ({ addColorStop: noop }),
    };
    const canvas = { width: 0, height: 0, getContext: () => ctx, getBoundingClientRect: () => ({ width: 3840, height: 2160 }) };
    try {
        globalThis.window = { matchMedia: () => media, devicePixelRatio: 2 };
        globalThis.document = document;
        globalThis.ResizeObserver = class { observe() {} disconnect() { disconnected = true; } };
        globalThis.requestAnimationFrame = fn => { frames.set(++sequence, fn); return sequence; };
        globalThis.cancelAnimationFrame = id => frames.delete(id);
        const stop = startRainMotion(canvas);
        assert.equal(frames.size, 0);
        media.matches = false;
        media.dispatchEvent(new Event("change"));
        assert.equal(frames.size, 1);
        assert.equal(canvas.width, 2560);
        assert.equal(canvas.height, 1440);
        const tick = time => {
            const [id, fn] = frames.entries().next().value;
            frames.delete(id);
            fn(time);
        };
        tick(100);
        assert.ok(strokes >= 205);
        const first = strokes;
        tick(116);
        assert.equal(strokes, first);
        tick(134);
        assert.ok(strokes > first);
        document.hidden = true;
        document.dispatchEvent(new Event("visibilitychange"));
        assert.equal(frames.size, 0);
        document.hidden = false;
        document.dispatchEvent(new Event("visibilitychange"));
        assert.equal(frames.size, 1);
        stop();
        assert.equal(frames.size, 0);
        assert.equal(disconnected, true);
        media.dispatchEvent(new Event("change"));
        document.dispatchEvent(new Event("visibilitychange"));
        assert.equal(frames.size, 0);
    } finally {
        for (const [key, value] of Object.entries(old)) {
            if (value === undefined) delete globalThis[key];
            else globalThis[key] = value;
        }
    }
});
