import type {
  GeneClickPayload,
  RegulatoryFeatureClickPayload
} from './featureClickEvent';

export type GeneHoverPayload = {
  featureType: 'gene';
  data: GeneClickPayload['data'];
};

export type RegulatoryFeatureHoverPayload = {
  featureType: 'regulatory-feature';
  data: RegulatoryFeatureClickPayload['data'];
};

export type FeatureHoverPayload =
  | GeneHoverPayload
  | RegulatoryFeatureHoverPayload;

export type FeatureLink = {
  geneId: string;
  regulatoryFeatureId: string;
  /** 1-based genomic coordinate (e.g. TSS) used as gene anchor and off-viewport fallback. */
  genePosition?: number;
  /** 1-based genomic coordinate (e.g. enhancer midpoint) used as off-viewport fallback. */
  regulatoryPosition?: number;
  /** Normalized strength in [0, 1] used to scale stroke width and opacity. */
  score?: number;
  color?: string;
};
