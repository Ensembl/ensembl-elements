import { html, css, LitElement, nothing, unsafeCSS } from 'lit';
import { customElement, state, property } from 'lit/decorators.js';

// not using the RegionOverview class directly,
// but importing it so that the component gets initialized
import '@ensembl/ensembl-regulation/region-overview';
import '@ensembl/ensembl-elements-common/components/popup/popup.js';
import '@ensembl/ensembl-elements-common/components/text-button/text-button.ts';
import './zoomButtons';

import { pickData } from './services/filterData';
import { downloadSvgString, downloadPng } from '../../../region-annotation//utils/export';

import type { OverviewRegion, RegionOverview } from '@ensembl/ensembl-regulation/region-overview';
import type { FeatureClickPayload, GeneClickPayload, RegulatoryFeatureClickPayload } from '../../../types/featureClickEvent';
import type { FeatureHoverPayload, FeatureLink } from '../../../types/featureLinks';

import '@ensembl/ensembl-elements-common/styles/fonts.css';

const CHROMOSOME_DATA_URL = 'https://regulation.ensembl.org/api/annotation/v0.16/release/2026-08/assembly/GCA_000001405.29?location=1:1-248956422';

// length of chromosome 1
const CHROMOSOME_LENGTH = 248956422;

// A five-megabase viewport into chromosome 1
// const INITIAL_START = 60_000_000;
// const INITIAL_END = 65_000_000;
const INITIAL_START = 1_272_000;
const INITIAL_END = 1_287_500;

// The 2026-08 v0.15 and v0.16 responses share these unversioned gene IDs, TSSs, and enhancer IDs.
// The links and scores are synthetic. ENSR1_B8WN starts outside the initial viewport.
const DEMO_LINKS: FeatureLink[] = [
  { geneId: 'ENSG00000162572', genePosition: 1_280_436, regulatoryFeatureId: 'ENSR1_9HQ3', regulatoryPosition: 1_282_338, score: 0.85 },
  { geneId: 'ENSG00000162572', genePosition: 1_280_436, regulatoryFeatureId: 'ENSR1_9HQ9', regulatoryPosition: 1_283_127, score: 0.45 },
  { geneId: 'ENSG00000162572', genePosition: 1_280_436, regulatoryFeatureId: 'ENSR1_B8TZ', regulatoryPosition: 1_285_441, score: 0.25 },
  { geneId: 'ENSG00000162572', genePosition: 1_280_588, regulatoryFeatureId: 'ENSR1_9HN7', regulatoryPosition: 1_276_020, score: 0.65 },
  { geneId: 'ENSG00000162572', genePosition: 1_281_224, regulatoryFeatureId: 'ENSR1_B8W6', regulatoryPosition: 1_286_762, score: 0.55 },
  { geneId: 'ENSG00000162572', genePosition: 1_282_109, regulatoryFeatureId: 'ENSR1_B8WN', regulatoryPosition: 1_290_356, score: 0.35 },
  { geneId: 'ENSG00000160087', genePosition: 1_273_820, regulatoryFeatureId: 'ENSR1_C5F4', regulatoryPosition: 1_272_893, score: 0.75 },
  { geneId: 'ENSG00000160087', genePosition: 1_274_477, regulatoryFeatureId: 'ENSR1_9HN7', regulatoryPosition: 1_276_020, score: 0.40 }
];

// A location on chromosome 1 that has two features (promoter and enhancer) next to one another
// Useful to make sure:
// - There is no empty space between the features when they are rendered
// - The extended start / extended end is taken into account when feature is rendered into view
// const INITIAL_START = 609382;
// const INITIAL_END = 609403;

const darkModeColors = {
  backgroundColor: '#374148',
  rulerTick: '#d4d9df',
  rulerLabel: '#d4d9df',
  transcriptionStartSite: '#d4d9df',
  geneFocused: '#d4d9df',
  geneLabel: '#d4d9df'
};


@customElement('regulation-playground')
export class RegulationPlayground extends LitElement {
  static styles = css`
    .grid {
      display: grid;
      grid-template-columns: [left] 150px [middle] 1fr [right] 150px;
      column-gap: 1rem;
      margin-top: 2em;
    }

    ens-reg-region-annotation {
      grid-column: middle;
    }

    ens-reg-region-annotation[dark-mode] {
      background-color: ${unsafeCSS(darkModeColors.backgroundColor)}
    }

    ens-reg-zoom-buttons {
      align-self: start;
    }
  `;

  @state()
  data: OverviewRegion | null = null;

  @state()
  start = INITIAL_START;

  @state()
  end = INITIAL_END;

  @state()
  focusRegulatoryFeatureIds: string[] = [];

  @state()
  clickedFeatureData: FeatureClickPayload | null = null;

  @state()
  featureLinks: FeatureLink[] = [];

  @state()
  isDarkMode = false;

  connectedCallback(): void {
    super.connectedCallback();
    this.#fetchData();
  }

  #fetchData() {
    fetch(CHROMOSOME_DATA_URL)
      .then(response => response.json())
      .then((data) => this.data = data);
  }

  #onViewportChange = (event: CustomEvent) => {
    const { start, end } = event.detail;
    this.start = start;
    this.end = end;
  }

  #onTrackPositionsChange = (event: CustomEvent) => {
    console.log('track positions:', event.detail);
  }

  #onFeatureClick = (event: Event) => {
    const payload = (event as CustomEvent<FeatureClickPayload>).detail;
    this.clickedFeatureData = payload;
  }

  #onFeatureHover = (event: CustomEvent<FeatureHoverPayload | null>) => {
    const feature = event.detail;
    this.featureLinks = feature ? DEMO_LINKS.filter(link =>
      feature.featureType === 'gene'
        ? link.geneId === feature.data.unversionedStableId || link.geneId === feature.data.stableId
        : link.regulatoryFeatureId === feature.data.id
    ) : [];
  }

  #onFeatureFocus(event: CustomEvent<FeatureClickPayload>) {
    const payload = event.detail;
    if (payload.featureType === 'regulatory-feature') {
      const featureIdsSet = new Set(this.focusRegulatoryFeatureIds);
      const featureId = payload.data.id;
      if (featureIdsSet.has(featureId)) {
        featureIdsSet.delete(featureId);
        this.focusRegulatoryFeatureIds = [...featureIdsSet];
      } else {
        this.focusRegulatoryFeatureIds = [...featureIdsSet, featureId];
      }
    }
    this.clickedFeatureData = null;
  }

  #renderTooltip = (payload: FeatureClickPayload) => {
    const { x: clientX, y: clientY } = payload;

    // TODO: there should be a helper function for creating a virtual element from mouse click coords
    const virtualEl = {
      getBoundingClientRect() {
        return {
          width: 0,
          height: 0,
          x: clientX,
          y: clientY,
          top: clientY,
          left: clientX,
          right: clientX,
          bottom: clientY
        };
      },
    };

    return html`
      <ens-popup
        @ens-popup-click-outside=${() => this.clickedFeatureData = null}
        .anchor=${virtualEl}
      >
        <ens-reg-region-overview-popup-content
          @feature-focus=${this.#onFeatureFocus}
          .data=${payload}
        ></ens-reg-region-overview-popup-content>
      </ens-popup>
    `;
  }

  async downloadImage(type: 'svg' | 'png') {
    const annotationPanel = this.shadowRoot?.querySelector('ens-reg-region-annotation') as RegionOverview;
    if (type === 'svg') {
      const svgString = await annotationPanel.exportAsSvg({ exportTo: 'string' });
      downloadSvgString({ svgString: svgString as string });      
    } else if (type === 'png') {
      const canvas = await annotationPanel.exportAsPng();
      downloadPng({ canvas: canvas as HTMLCanvasElement });
    }
  }

  render() {
    if (!this.data) {
      return;
    }

    const data = pickData({
      data: this.data,
      start: this.start,
      end: this.end
    });
    const tooltipData = this.clickedFeatureData;


    return html`
      <h1>This should test region overview rendering using svg</h1>
      <p>Hover SCNN1D, UBE2J2, or a nearby enhancer to see synthetic links for component testing.</p>
      <div class="grid">
        <div>
          ${this.start}-${this.end}
        </div>
        <div>
          <ens-reg-region-annotation
            @viewport-change=${this.#onViewportChange}
            @viewport-change-end=${this.#onViewportChange}
            @ens-reg-track-positions=${this.#onTrackPositionsChange}
            @ens-reg-feature-click=${this.#onFeatureClick}
            @ens-reg-feature-hover=${this.#onFeatureHover}
            .start=${this.start}
            .end=${this.end}
            .regionName=${"1"}
            .focusRegulatoryFeatureIds=${this.focusRegulatoryFeatureIds}
            .featureLinks=${this.featureLinks}
            .regionLength=${CHROMOSOME_LENGTH}
            .data=${data}
            .colors=${this.isDarkMode ? darkModeColors : null}
            dark-mode=${this.isDarkMode ? true : nothing}
          >
          </ens-reg-region-annotation>
          ${ tooltipData && this.#renderTooltip(tooltipData) }
        </div>
        <div>
          <ens-reg-zoom-buttons
            .start=${this.start}
            .end=${this.end}
            .regionLength=${CHROMOSOME_LENGTH}
            @viewport-change=${this.#onViewportChange}
          ></ens-reg-zoom-buttons>
          <button @click=${() => this.isDarkMode = !this.isDarkMode}>
            Toggle dark mode
          </button>
          <button @click=${() => this.downloadImage('svg')}>
            Download svg
          </button>
          <button @click=${() => this.downloadImage('png')}>
            Download png
          </button>
        </div>
      </div>
    `;
  }
}


@customElement('ens-reg-region-overview-popup-content')
export class RegionOverviewPopupContent extends LitElement {

  static styles = css`
    .light {
      font-weight: var(--font-weight-light);
    }

    .row span + span {
      margin-left: 1ch;
    }

    .row .extra-margin-left {
      margin-left: 2.5ch;
    }
  `

  @property({ type: Object })
  data: FeatureClickPayload | null = null

  #onFeatureFocusClick() {
    const event = new CustomEvent<FeatureClickPayload>('feature-focus', { detail: this.data as FeatureClickPayload });
    this.dispatchEvent(event);
  }

  render() {
    if (!this.data) {
      return null;
    }

    return this.#prepareTooltipContent();
  }

  #renderNoInfo() {
    return html`
      <p>No information about this feature</p>
    `;
  }

  #prepareTooltipContent = () => {
    if (this.data?.featureType === 'gene') {
      return this.#prepareGeneContent(this.data.data);
    } else if (this.data?.featureType === 'regulatory-feature') {
      return this.#prepareRegFeatureContent(this.data.data);
    }

    return this.#renderNoInfo();
  }

  #prepareGeneContent = (gene: GeneClickPayload['data']) => {
    const geneSymbolAndId = gene.symbol ? html`
      <span>${gene.symbol}</span>
      <span>${gene.stableId}</span>
    ` :
    html`
      <span>${gene.stableId}</span>
    `;

    return html`
      <div class="row">
        <span class="light">Gene </span>
        <span>${geneSymbolAndId}</span>
      </div>
      <div class="row">
        <span class="light">Biotype </span>
        <span>${gene.biotype}</span>
      </div>
      <div class="row">
        <span>${gene.strand} strand</span>
        <span class="extra-margin-left">${gene.regionName}:${gene.start}-${gene.end}</span>
      </div>
    `;
  }

  #prepareRegFeatureContent = (feature: RegulatoryFeatureClickPayload['data']) => {
    const featureType = feature.feature_type;

    return html`
      <div class="row">
        <span>${featureType}</span>
        <span>${feature.id}</span>
      </div>
      <ens-text-button @click=${this.#onFeatureFocusClick}>
        Toggle focus
      </ens-text-button>
    `;
  }
}
