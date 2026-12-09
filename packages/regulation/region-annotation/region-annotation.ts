import { html, css, LitElement, nothing, render as litRender, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { scaleLinear, type ScaleLinear } from 'd3';
import { yieldToMain } from '@ensembl/ensembl-elements-helpers';

import { prepareFeatureTracks, type FeatureTracks } from './prepareFeatureTracks';
import { getImageHeightAndTopOffsets } from './getImageHeight';
import { renderGeneTracks } from './geneTracks';
import { renderRegulatoryFeatureTracks } from './regulatoryFeatureTracks';
import { renderFeatureLinks } from './featureLinks';
import { renderRuler } from './ruler';
import { areaSelection } from './selection/area-selection-directive';
import { unselectedBackgroundFilter } from './selection/unselected-background-directive';
import { toZeroBased } from '../helpers/toZeroBased';
import { COLORS, type Colors } from './constants';
import { exportAsSvg, exportAsBitmap, type SVGExportTo } from './utils/export';

import ViewportController from './viewportController';
import AreaSelectionController from './selection/area-selection-controller';

import type { InputData } from '../types/inputData';
import type { FeatureHoverPayload, FeatureLink } from '../types/featureLinks';

export type RegionOverviewData = InputData;

type CalculatedTrackPositions = {
  genesForwardStrand: number[];
  genesReverseStrand: number[];
  genesStrandDivider: number;
  regulatoryFeatures: number[];
};

@customElement('ens-reg-region-annotation')
export class RegionOverview extends LitElement {
  static styles = css`
    :host {
      display: block;
      border: 1px dotted black;
    }

    svg {
      display: block;
      width: 100%;
      touch-action: none;
    }

    /* Change cursor shape to a pointer:
        - When the cursor is over a clickable element
        - BUT ONLY if an area selection isn't ongoing
    */
    svg:not(:has([data-type="area-selector"])) .interactive-area {
      cursor: pointer;
    }

    /* Change cursor shape to crosshair:
        - When the cursor is over the element that can trigger area selection (i.e. the ruler)
        - When area selection is ongoing, and the cursor is anywhere within the svg
    */
    [data-selector-trigger], svg:has([data-type="area-selector"]) {
      cursor: crosshair;
    }
  `;

  @property({ type: String })
  regionName: string = '';

  // genomic start
  @property({ type: Number })
  start = 0;

  // genomic end
  @property({ type: Number })
  end = 0;

  @property({ type: Number })
  regionLength = 0;

  @property({ type: Object })
  data: InputData | null = null;

  @property({ type: Boolean })
  showGenes = true;

  @property({ type: Boolean })
  showRegulatoryFeatures = true;

  @property({ type: Boolean })
  showTss = true;

  @property({ type: Object })
  colors: Partial<Colors> | null = null;

  @property({ type: String })
  focusGeneId: string | null = null;

  @property({ type: Array })
  focusRegulatoryFeatureIds: string[] = [];

  @state()
  featureTracks: FeatureTracks | null = null;

  @state()
  imageWidth = 0;

  @state()
  isSelectingArea = false;

  bedScale: ScaleLinear<number, number> | null = null;

  ensemblScale: ScaleLinear<number, number> | null = null;

  areaSelection: AreaSelectionController;

  #viewportController: ViewportController;

  #calculatedTrackPositions: CalculatedTrackPositions | null = null;

  #lastHeightsAndOffsets: ReturnType<typeof getImageHeightAndTopOffsets> | null = null;

  #featureLinks: FeatureLink[] = [];

  #hoveredFeatureKey: string | null = null;

  get featureLinks(): FeatureLink[] {
    return this.#featureLinks;
  }

  set featureLinks(links: FeatureLink[] | null | undefined) {
    this.#featureLinks = links ?? [];
    this.#renderFeatureLinksLayer();
  }

  constructor() {
    super();
    this.#viewportController = new ViewportController(this);
    this.areaSelection = new AreaSelectionController(this);
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.observeHostSize();
    this.#subscribeToAreaSelection();
  }

  willUpdate(changedProperties: PropertyValues) {
    if (
      changedProperties.has('data') ||
      changedProperties.has('start') ||
      changedProperties.has('end')
    ) {
      if (!this.data || !this.start || !this.end) {
        return;
      }

      this.featureTracks = prepareFeatureTracks({
        data: this.data,
        start: this.start,
        end: this.end
      });

      this.#resetScale();
    }

    if (changedProperties.has('imageWidth')) {
      this.#resetScale();
    }
  }

  async scheduleUpdate(): Promise<void> {
    await yieldToMain();
    super.scheduleUpdate();
  }

  exportAsSvg({
    exportTo
  }: {
    exportTo?: SVGExportTo;
  }) {
    const svgElement = this.shadowRoot?.querySelector('svg');

    if (!svgElement) {
      // this should never happen
      return;
    }

    return exportAsSvg({
      svgSource: svgElement,
      exportTo
    });
  }

  exportAsPng() {
    const svgElement = this.shadowRoot?.querySelector('svg');

    if (!svgElement) {
      // this should never happen
      return;
    }

    return exportAsBitmap(svgElement);
  }

  observeHostSize = () => {
    const resizeObserver = new ResizeObserver((entries) => {
      const [hostElementEntry] = entries;
      const { width: hostWidth } = hostElementEntry.contentRect;
      this.imageWidth = hostWidth;
    });

    resizeObserver.observe(this);
  }

  #subscribeToAreaSelection = () => {
    this.areaSelection.subscribe((payload) => {
      if (payload && !this.isSelectingArea) {
        this.isSelectingArea = true;
        this.#clearHover();
      } else if (!payload) {
        this.isSelectingArea = false;
      }
    });
  }

  #clearHover = () => {
    if (this.#hoveredFeatureKey === null) {
      return;
    }
    this.#hoveredFeatureKey = null;
    this.dispatchEvent(new CustomEvent<FeatureHoverPayload | null>('ens-reg-feature-hover', {
      detail: null,
      bubbles: true,
      composed: true
    }));
  }

  handlePointerOver = (e: PointerEvent) => {
    if (this.isSelectingArea || this.#viewportController.isDragging) {
      this.#clearHover();
      return;
    }

    const target = e.target as HTMLElement | null;
    if (target?.dataset.feature && target.dataset.featureType) {
      const feature = {
        featureType: target.dataset.featureType,
        data: JSON.parse(target.dataset.feature)
      } as FeatureHoverPayload;
      const id = feature.featureType === 'gene' ? feature.data.stableId : feature.data.id;
      const key = `${feature.featureType}:${id}`;

      if (key === this.#hoveredFeatureKey) {
        return;
      }

      this.#hoveredFeatureKey = key;
      this.dispatchEvent(new CustomEvent<FeatureHoverPayload | null>('ens-reg-feature-hover', {
        detail: feature,
        bubbles: true,
        composed: true
      }));
      return;
    }

    this.#clearHover();
  }

  handlePointerLeave = () => {
    this.#clearHover();
  }

  updated() {
    this.#renderFeatureLinksLayer();
  }

  #renderFeatureLinksLayer() {
    const layer = this.shadowRoot?.querySelector<SVGGElement>('g[data-layer="feature-links"]');
    if (!layer) {
      return;
    }

    if (
      !this.showGenes ||
      !this.showRegulatoryFeatures ||
      !this.imageWidth ||
      !this.bedScale ||
      !this.featureTracks ||
      !this.#lastHeightsAndOffsets
    ) {
      litRender(nothing, layer);
      return;
    }

    const {
      forwardStrandGeneTrackOffsets,
      reverseStrandGeneTrackOffsets,
      strandDividerTopOffset,
      regulatoryFeatureTracksTopOffset
    } = this.#lastHeightsAndOffsets;

    litRender(
      renderFeatureLinks({
        links: this.#featureLinks,
        tracks: this.featureTracks,
        scale: this.bedScale,
        width: this.imageWidth,
        forwardStrandTopOffsets: forwardStrandGeneTrackOffsets,
        reverseStrandTopOffsets: reverseStrandGeneTrackOffsets,
        strandDividerTopOffset,
        regulatoryFeatureTracksTopOffset,
        colors: this.#getColors()
      }),
      layer
    );
  }

  handleClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.dataset.feature) {
      e.stopPropagation();

      const payload = {
        x: e.clientX,
        y: e.clientY,
        featureType: target.dataset.featureType as string,
        data: JSON.parse(target.dataset.feature)
      };
      const event = new CustomEvent('ens-reg-feature-click', {
        detail: payload,
        bubbles: true,
        composed: true
      });

      this.dispatchEvent(event);
    }
  }

  #onTrackPositionsCalculated(positions: ReturnType<typeof getImageHeightAndTopOffsets>) {
    const newPositions = {
      genesForwardStrand: positions.forwardStrandGeneTrackOffsets,
      genesReverseStrand: positions.reverseStrandGeneTrackOffsets,
      genesStrandDivider: positions.strandDividerTopOffset,
      regulatoryFeatures: positions.regulatoryFeatureTrackOffsets
    }
    if (!this.#calculatedTrackPositions) {
      this.#calculatedTrackPositions = newPositions;
      this.#reportCalculatedTrackPositions();
    } else if (JSON.stringify(newPositions) !== JSON.stringify(this.#calculatedTrackPositions)) {
      this.#calculatedTrackPositions = newPositions;
      this.#reportCalculatedTrackPositions();
    }
  }

  #reportCalculatedTrackPositions() {
    const event = new CustomEvent('ens-reg-track-positions', {
      detail: this.#calculatedTrackPositions as CalculatedTrackPositions,
      bubbles: true,
      composed: true
    });
    this.dispatchEvent(event);
  }

  #getColors() {
    return {
      ...COLORS,
      ...this.colors
    };
  }

  #resetScale() {
    this.bedScale = scaleLinear().domain([
      toZeroBased(this.start),
      this.end
    ]).range([
      0,
      this.imageWidth
    ]);
    this.ensemblScale = scaleLinear().domain([
      this.start,
      this.end + 1
    ]).rangeRound([
      0,
      this.imageWidth
    ]);
  }

  render() {
    if (
      !this.imageWidth ||
      !this.bedScale ||
      !this.ensemblScale ||
      !this.featureTracks
    ) {
      return;
    }

    const calculatedHeightsAndOffsets = getImageHeightAndTopOffsets({
      tracks: this.featureTracks,
      showGenes: this.showGenes,
      showRegulatoryFeatures: this.showRegulatoryFeatures,
      showTss: this.showTss
    });
    this.#lastHeightsAndOffsets = calculatedHeightsAndOffsets;
    const {
      imageHeight,
      forwardStrandGeneTrackOffsets,
      reverseStrandGeneTrackOffsets,
      bottomRulerTopOffset,
      regulatoryFeatureTracksTopOffset,
      strandDividerTopOffset
    } = calculatedHeightsAndOffsets;
    this.#onTrackPositionsCalculated(calculatedHeightsAndOffsets); // as a side effect, report calculated track positions
    const colors = this.#getColors();

    return html`
      <svg
        viewBox="0 0 ${this.imageWidth} ${imageHeight}"
        style="width: 100%; height: ${imageHeight}px;"
        @click=${this.handleClick}
        @pointerover=${this.handlePointerOver}
        @pointerleave=${this.handlePointerLeave}
      >
        <defs>
          <clipPath id="clip-viewport-size">
            <rect
              width="${this.imageWidth}"
              height="${imageHeight}"
            ></rect>
          </clipPath>
        </defs>
        ${unselectedBackgroundFilter()}
        <g clip-path="url(#clip-viewport-size)">
          <g filter="${this.isSelectingArea ? 'url(#unselected-background)' : nothing}">
            ${renderRuler({
              scale: this.ensemblScale,
              offsetTop: 0,
              colors,
              rootElement: this
            })}
            ${this.renderGeneTracks({
              forwardStrandTopOffsets: forwardStrandGeneTrackOffsets,
              reverseStrandTopOffsets: reverseStrandGeneTrackOffsets,
              strandDividerTopOffset,
              colors
            })}
            ${this.renderRegulatoryFeatureTracks({
              offsetTop: regulatoryFeatureTracksTopOffset,
              colors
            })}
            ${renderRuler({
              scale: this.ensemblScale,
              offsetTop: bottomRulerTopOffset,
              colors,
              rootElement: this
            })}
            <g data-layer="feature-links" style="pointer-events: none;"></g>
            ${areaSelection()}
          </g>
        </g>
      </svg>
      <slot name="tooltip"></slot>
    `;
  }

  renderGeneTracks({
    forwardStrandTopOffsets,
    reverseStrandTopOffsets,
    strandDividerTopOffset,
    colors
  }: {
    forwardStrandTopOffsets: number[];
    reverseStrandTopOffsets: number[];
    strandDividerTopOffset: number;
    colors: Colors;
  }) {
    if (!this.showGenes || !this.featureTracks || !this.bedScale) {
      return;
    }

    const { geneTracks } = this.featureTracks;

    return renderGeneTracks({
      forwardStrandTopOffsets,
      reverseStrandTopOffsets,
      scale: this.bedScale,
      tracks: geneTracks,
      showTss: this.showTss,
      start: this.start,
      regionName: this.regionName,
      end: this.end,
      focusGeneId: this.focusGeneId,
      strandDividerTopOffset,
      width: this.imageWidth,
      colors
    })
  }

  renderRegulatoryFeatureTracks({
    offsetTop,
    colors
  }: {
    offsetTop: number;
    colors: Colors;
  }) {
    if (!this.showRegulatoryFeatures || !this.featureTracks || !this.data || !this.bedScale) {
      return;
    }

    const { regulatoryFeatureTracks } = this.featureTracks;

    return renderRegulatoryFeatureTracks({
      tracks: regulatoryFeatureTracks,
      featureTypes: this.data.regulatory_feature_types ?? {},
      scale: this.bedScale,
      regionName: this.regionName,
      focusRegulatoryFeatureIds: this.focusRegulatoryFeatureIds,
      offsetTop,
      colors
    });
  }

}


declare global {
  interface HTMLElementTagNameMap {
    'ens-reg-region-annotation': RegionOverview;
  }
}
