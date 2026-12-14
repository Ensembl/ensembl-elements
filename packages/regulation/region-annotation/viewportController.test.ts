import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { scaleLinear } from 'd3';

import type { RegionOverview } from './index';
import type { ViewportChangeEventPayload } from '../types/viewportChangeEvent';
import ViewportController from './viewportController';

function setup(t: TestContext, start = 100, end = 199) {
  const frames = new Map<number, FrameRequestCallback>();
  let nextFrame = 0;
  globalThis.window = {
    requestAnimationFrame(callback: FrameRequestCallback) {
      const frame = ++nextFrame;
      frames.set(frame, callback);
      return frame;
    },
    cancelAnimationFrame(frame: number) {
      frames.delete(frame);
    }
  } as Window & typeof globalThis;
  t.after(() => {
    Reflect.deleteProperty(globalThis, 'window');
  });

  const host = Object.assign(new EventTarget(), {
    start,
    end,
    regionLength: 1000,
    ensemblScale: scaleLinear().domain([start, end + 1]).range([0, 100]),
    shadowRoot: { querySelector: () => null },
    dataset: {},
    addController() {},
    setPointerCapture() {},
    releasePointerCapture() {}
  });
  const controller = new ViewportController(host as unknown as RegionOverview);
  controller.hostConnected();

  const events: Array<[type: string, start: number, end: number]> = [];
  for (const type of ['viewport-change', 'viewport-change-end']) {
    host.addEventListener(type, (event) => {
      const { start, end } = (event as CustomEvent<ViewportChangeEventPayload>).detail;
      events.push([type, start, end]);
    });
  }

  return {
    events,
    pointer(type: string, clientX: number) {
      host.dispatchEvent(Object.assign(new Event(type), { clientX, pointerId: 1 }));
    },
    frame() {
      for (const [id, callback] of [...frames]) {
        frames.delete(id);
        callback(0);
      }
    }
  };
}

test('previews the latest move in a frame and restores the initial range before release', (t) => {
  const { pointer, frame, events } = setup(t);
  pointer('pointerdown', 50);
  pointer('pointermove', 60);
  pointer('pointermove', 70);
  frame();
  assert.deepEqual(events, [['viewport-change', 80, 179]]);

  pointer('pointermove', 50);
  frame();
  assert.deepEqual(events.at(-1), ['viewport-change', 100, 199]);
  pointer('pointerup', 50);
  frame();
  assert.deepEqual(events, [
    ['viewport-change', 80, 179],
    ['viewport-change', 100, 199],
    ['viewport-change-end', 100, 199]
  ]);
});

test('publishes the release position before the end event and cancels the pending frame', (t) => {
  const { pointer, frame, events } = setup(t);
  pointer('pointerdown', 50);
  pointer('pointermove', 60);
  pointer('pointermove', 70);
  pointer('pointerup', 80);
  const expected = [
    ['viewport-change', 70, 169],
    ['viewport-change-end', 70, 169]
  ];
  assert.deepEqual(events, expected);
  frame();
  assert.deepEqual(events, expected);
});

test('restores an already published preview when released at the origin before the next frame', (t) => {
  const { pointer, frame, events } = setup(t);
  pointer('pointerdown', 50);
  pointer('pointermove', 60);
  frame();
  pointer('pointermove', 50);
  pointer('pointerup', 50);
  const expected = [
    ['viewport-change', 90, 189],
    ['viewport-change', 100, 199],
    ['viewport-change-end', 100, 199]
  ];
  assert.deepEqual(events, expected);
  frame();
  assert.deepEqual(events, expected);
});

test('discards an unpublished excursion when the drag ends at the origin', (t) => {
  const { pointer, frame, events } = setup(t);
  pointer('pointerdown', 50);
  pointer('pointermove', 60);
  pointer('pointermove', 50);
  pointer('pointerup', 50);
  frame();
  assert.deepEqual(events, [['viewport-change-end', 100, 199]]);
});

test('ends a leftward drag after the pointer leaves the drag target', (t) => {
  const { pointer, frame, events } = setup(t);
  pointer('pointerdown', 50);
  pointer('pointermove', 40);
  frame();
  pointer('pointerleave', 30);
  pointer('pointerup', 30);
  assert.deepEqual(events, [
    ['viewport-change', 110, 209],
    ['viewport-change', 120, 219],
    ['viewport-change-end', 120, 219]
  ]);
});

test('preserves the viewport span when panning past the lower boundary', (t) => {
  const { pointer, frame, events } = setup(t, 16, 115);
  pointer('pointerdown', 50);
  pointer('pointermove', 80);
  frame();
  pointer('pointerup', 90);
  assert.deepEqual(events, [
    ['viewport-change', 1, 100],
    ['viewport-change-end', 1, 100]
  ]);
});

test('preserves the viewport span when panning past the upper boundary', (t) => {
  const { pointer, frame, events } = setup(t, 886, 985);
  pointer('pointerdown', 50);
  pointer('pointermove', 20);
  frame();
  pointer('pointerup', 10);
  assert.deepEqual(events, [
    ['viewport-change', 901, 1000],
    ['viewport-change-end', 901, 1000]
  ]);
});

test('emits no viewport events when panning past a boundary already reached', (t) => {
  const { pointer, frame, events } = setup(t, 1, 100);
  pointer('pointerdown', 50);
  pointer('pointermove', 60);
  frame();
  pointer('pointerup', 60);
  assert.deepEqual(events, []);
});

test('emits no viewport events for a click or a move that leaves the range unchanged', (t) => {
  const { pointer, frame, events } = setup(t);
  pointer('pointerdown', 50);
  pointer('pointerup', 50);
  pointer('pointerdown', 50);
  pointer('pointermove', 50);
  frame();
  pointer('pointerup', 50);
  assert.deepEqual(events, []);
});
