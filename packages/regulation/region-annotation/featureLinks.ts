import { svg, nothing } from 'lit';
import type { ScaleLinear } from 'd3';

import {
  GENE_HEIGHT,
  REGULATORY_FEATURE_TRACK_HEIGHT,
  type Colors
} from './constants';
import { toZeroBased } from '../helpers/toZeroBased';

import type { FeatureTracks } from './prepareFeatureTracks';
import type { FeatureLink } from '../types/featureLinks';

type AnchorPoint = {
  x: number;
  y: number;
  inViewport: boolean;
};

type ResolvedLink = {
  gene: AnchorPoint;
  regulatory: AnchorPoint;
  score: number;
  color: string;
};

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

export const renderFeatureLinks = ({
  links,
  tracks,
  scale,
  width,
  forwardStrandTopOffsets,
  reverseStrandTopOffsets,
  strandDividerTopOffset,
  regulatoryFeatureTracksTopOffset,
  colors
}: {
  links: readonly FeatureLink[];
  tracks: FeatureTracks;
  scale: ScaleLinear<number, number>;
  width: number;
  forwardStrandTopOffsets: number[];
  reverseStrandTopOffsets: number[];
  strandDividerTopOffset: number;
  regulatoryFeatureTracksTopOffset: number;
  colors: Colors;
}) => {
  if (!links.length) {
    return nothing;
  }

  // Build quick lookup maps for visible genes and regulatory features.
  const forwardYs = forwardStrandTopOffsets.toReversed();
  const reverseYs = reverseStrandTopOffsets;

  const geneLookup = new Map<string, { start: number; end: number; trackY: number }>();
  const indexGeneTracks = (
    geneTracks: FeatureTracks['geneTracks']['forwardStrandTracks'],
    trackYs: number[]
  ) => {
    geneTracks.forEach((track, trackIndex) => {
      const trackY = trackYs[trackIndex];
      if (trackY === undefined) return;
      for (const gene of track) {
        const entry = {
          start: gene.data.start,
          end: gene.data.end,
          trackY
        };
        geneLookup.set(gene.data.unversioned_stable_id, entry);
        geneLookup.set(gene.data.stable_id, entry);
      }
    });
  };
  indexGeneTracks(tracks.geneTracks.forwardStrandTracks, forwardYs);
  indexGeneTracks(tracks.geneTracks.reverseStrandTracks, reverseYs);

  const regLookup = new Map<string, { start: number; end: number; trackY: number }>();
  tracks.regulatoryFeatureTracks.forEach((track, trackIndex) => {
    const trackY = regulatoryFeatureTracksTopOffset + trackIndex * REGULATORY_FEATURE_TRACK_HEIGHT;
    for (const feature of track) {
      regLookup.set(feature.id, {
        start: feature.start,
        end: feature.end,
        trackY
      });
    }
  });

  const resolved: ResolvedLink[] = [];

  for (const link of links) {
    const geneMatch = geneLookup.get(link.geneId);
    let geneAnchor: AnchorPoint | null = null;
    if (geneMatch) {
      const x = link.genePosition !== undefined
        ? scale(toZeroBased(link.genePosition))
        : scale((toZeroBased(geneMatch.start) + geneMatch.end) / 2);
      geneAnchor = {
        x,
        y: geneMatch.trackY + GENE_HEIGHT,
        inViewport: x >= 0 && x <= width
      };
    } else if (link.genePosition !== undefined) {
      const x = scale(toZeroBased(link.genePosition));
      geneAnchor = {
        x,
        y: strandDividerTopOffset,
        inViewport: x >= 0 && x <= width
      };
    }

    const regMatch = regLookup.get(link.regulatoryFeatureId);
    let regAnchor: AnchorPoint | null = null;
    if (regMatch) {
      const x = scale((toZeroBased(regMatch.start) + regMatch.end) / 2);
      regAnchor = {
        x,
        y: regMatch.trackY,
        inViewport: x >= 0 && x <= width
      };
    } else if (link.regulatoryPosition !== undefined) {
      const x = scale(toZeroBased(link.regulatoryPosition));
      regAnchor = {
        x,
        y: regulatoryFeatureTracksTopOffset,
        inViewport: x >= 0 && x <= width
      };
    }

    if (!geneAnchor || !regAnchor) {
      continue;
    }

    // Skip links where both endpoints are completely off the same side of the viewport.
    if (
      (geneAnchor.x < 0 && regAnchor.x < 0) ||
      (geneAnchor.x > width && regAnchor.x > width)
    ) {
      continue;
    }

    resolved.push({
      gene: geneAnchor,
      regulatory: regAnchor,
      score: clamp01(link.score ?? 0.5),
      color: link.color ?? colors.featureLink
    });
  }

  if (!resolved.length) {
    return nothing;
  }

  // Render weaker links first so higher-scoring links sit cleanly on top.
  resolved.sort((a, b) => a.score - b.score);

  return svg`
    ${resolved.map((item) => {
      const { gene, regulatory, score, color } = item;
      const dy = regulatory.y - gene.y;
      const controlOffset = dy * 0.55;
      const pathD = `M ${gene.x} ${gene.y} C ${gene.x} ${gene.y + controlOffset}, ${regulatory.x} ${regulatory.y - controlOffset}, ${regulatory.x} ${regulatory.y}`;
      const strokeWidth = 1 + score * 2;
      const strokeOpacity = 0.25 + score * 0.65;
      const dotOpacity = Math.min(1, strokeOpacity + 0.15);

      return svg`
        <g data-feature-link>
          <path
            d=${pathD}
            fill="none"
            stroke=${color}
            stroke-width=${strokeWidth}
            stroke-opacity=${strokeOpacity}
            stroke-linecap="round"
          />
          ${gene.inViewport ? svg`
            <circle
              cx=${gene.x}
              cy=${gene.y}
              r="2.2"
              fill=${color}
              fill-opacity=${dotOpacity}
            />
          ` : nothing}
          ${regulatory.inViewport ? svg`
            <circle
              cx=${regulatory.x}
              cy=${regulatory.y}
              r="2.2"
              fill=${color}
              fill-opacity=${dotOpacity}
            />
          ` : nothing}
        </g>
      `;
    })}
  `;
};
