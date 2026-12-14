import type { ReactiveController } from 'lit';
import type { ScaleLinear } from 'd3';

import type { RegionOverview } from './index';
import type { ViewportChangeEventPayload } from '../types/viewportChangeEvent';

const DRAG_THRESHOLD = 5; // pixels that the pointer has to move before event capturing is set

const isSameRange = (first: ViewportChangeEventPayload, second: ViewportChangeEventPayload) =>
  first.start === second.start && first.end === second.end;

class ViewportController implements ReactiveController {

  host: RegionOverview;

  isPointerDown = false;
  isDragging = false;

  pointerDownX: number | null = null;

  #regionLength: number| null = null;
  #scale: ScaleLinear<number, number> | null = null;
  #isEventCaptureSet = false;
  #initialRange!: ViewportChangeEventPayload;
  #latestRange!: ViewportChangeEventPayload;
  #publishedRange!: ViewportChangeEventPayload;
  #hasViewportChanged = false;
  #previewFrame: number | undefined;

  constructor(host: RegionOverview) {
    this.host = host;
    host.addController(this);
  }

  hostConnected() {
    this.#addListeners();
  }

  hostDisconnected() {
    this.#removeListeners();
    this.#cancelPreview();
  }

  #addListeners = () => {
    (this.host as unknown as HTMLElement).addEventListener('pointerdown', this.#onPointerDown);
  }

  #removeListeners = () => {
    (this.host as unknown as HTMLElement).removeEventListener('pointerdown', this.#onPointerDown);
  }

  #syncFromHost = () => {
    const host = this.host;
    this.#scale = host.ensemblScale;
    this.#regionLength = host.regionLength;
    this.#initialRange = { start: host.start, end: host.end };
    this.#latestRange = this.#initialRange;
    this.#publishedRange = this.#initialRange;
    this.#hasViewportChanged = false;
  }

  #isSelectionTrigger = (event: MouseEvent) => {
    const clickedElement = event.composedPath()[0] as HTMLElement;
    return Boolean(clickedElement.dataset.selectorTrigger);
  }

  #isClickOnTooltip = (event: PointerEvent) => {
    const tooltipSlot = (this.host as RegionOverview).shadowRoot!.querySelector('slot[name="tooltip"]');
    const isTooltipSlotInComposedPath = Boolean(event.composedPath().find(node => node === tooltipSlot));
    return isTooltipSlotInComposedPath;
  }

  #onPointerDown = (event: PointerEvent) => {
    if (this.#isClickOnTooltip(event) || this.#isSelectionTrigger(event)) {
      // ignore
      return;
    }

    this.isPointerDown = true;
    const { clientX: x } = event;
    this.pointerDownX = x;

    this.#syncFromHost();

    const eventTarget = event.target as HTMLElement;
    eventTarget.addEventListener('pointermove', this.#onPointerMove);
    eventTarget.addEventListener('pointerup', this.#onPointerUp);
    eventTarget.addEventListener('pointerleave', this.#onPointerLeave);
  }

  #onPointerMove = (event: PointerEvent) => {
    this.isDragging = true;
    const pointerDownX = this.pointerDownX as number;

    const { clientX: x } = event;

    const deltaX = x - pointerDownX;

    if (Math.abs(deltaX) > DRAG_THRESHOLD && !this.#isEventCaptureSet) {
      // Set the element (the svg itself) to be the capture target for the events
      // after the pointer has moved over a slight distance,
      // because capturing pointer events immediately would prevent
      // click events on genes or regulatory features from registering.
      const eventTarget = event.target as HTMLElement;
      eventTarget.setPointerCapture(event.pointerId);
      this.#isEventCaptureSet = true;
    }

    this.#updateRange(deltaX);
    this.#previewFrame ??= window.requestAnimationFrame(() => {
      this.#previewFrame = undefined;
      this.#publishPreview(this.#latestRange);
    });
  }

  #updateRange = (deltaX: number) => {
    const directionCoefficient = deltaX >= 0 ? 1 : -1;
    const scale = this.#scale;
    const { start, end } = this.#initialRange;
    const regionLength = this.#regionLength as number;

    const requestedOffset = (start - Math.round(scale!.invert(Math.abs(deltaX)))) * directionCoefficient;
    const panOffset = Math.min(Math.max(requestedOffset, 1 - start), regionLength - end);
    this.#latestRange = {
      start: start + panOffset,
      end: end + panOffset
    };
    this.#hasViewportChanged ||= !isSameRange(this.#initialRange, this.#latestRange);
  }

  #publishPreview = (range: ViewportChangeEventPayload) => {
    if (isSameRange(range, this.#publishedRange)) {
      return;
    }
    this.#publishedRange = range;
    this.host.dispatchEvent(new CustomEvent<ViewportChangeEventPayload>('viewport-change', {
      detail: { ...range }
    }));
  }

  #cancelPreview = () => {
    if (this.#previewFrame !== undefined) {
      window.cancelAnimationFrame(this.#previewFrame);
      this.#previewFrame = undefined;
    }
  }

  #onPointerUp = (event: PointerEvent) => {
    if (this.isDragging) {
      this.#updateRange(event.clientX - (this.pointerDownX as number));
    }
    this.#cleanup(event);

    if (this.#hasViewportChanged) {
      const finalRange = this.#latestRange;
      this.#publishPreview(finalRange);
      this.host.dispatchEvent(new CustomEvent<ViewportChangeEventPayload>('viewport-change-end', {
        detail: { ...finalRange }
      }));
    }
  }

  #onPointerLeave = (event: PointerEvent) => {
    if (!this.#isEventCaptureSet) {
      this.#cleanup(event);
    }
  };

  #cleanup = (event: PointerEvent) => {
    this.#cancelPreview();
    this.isDragging = false;
    this.isPointerDown = false;
    this.pointerDownX = null;
    this.#isEventCaptureSet = false;

    const element = event.target as HTMLElement;

    element.releasePointerCapture(event.pointerId); // technically, this shouldn't be necessary
    element.removeEventListener('pointermove', this.#onPointerMove);
    element.removeEventListener('pointerup', this.#onPointerUp);
    element.removeEventListener('pointerleave', this.#onPointerLeave);
  }
}

export default ViewportController;
