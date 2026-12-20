# Ensembl Regulation package

This package contains reusable components for visualisation of Ensembl regulation data.

## General installation instructions

Currently, packages within the `@ensembl` organisation are hosted at a dedicated package registry. To enable installation from that registry, add an `.npmrc` file at the same level as your `package.json` file, and add the following into `.npmrc`:

```
; Set a registry for Ensembl
@ensembl:registry=https://gitlab.ebi.ac.uk/api/v4/projects/3500/packages/npm/
```


## Region Overview

The purpose of this component is to show genes, transcription start sites, and regulatory features along a top-level region (typically, a chromosome), as well as to enable navigation along the top-level region, and selection of slices of interest.

_(NOTE: The name 'region overview' is carryover from the main Ensembl site. It may be worth renaming this component to region annotation)_

### Installation

`npm install -E @ensembl/ensembl-regulation d3 lit`

Note that the package depends on `lit` and `d3` to work.

### Using the component
The component is created with the following markup:

`<ens-reg-region-annotation></ens-reg-region-annotation>`

The component expects the following properties in order to work:

- `start` - start of the slice (the part of the region that is visible in the component), in genomic coordinates, 1-based
- `end` - end of the slice, in genomic coordinates, 1-based
- `regionName` - name of the region, string
- `regionLength` - total length of the region, in base pairs
- `data` - an object containing the data for visualisation (see the exported `RegionOverviewData` type for details)

It also accepts the following optional properties:
- `colors` - a configuration object that is a map of configurable colours. To see which colours of the regulatory annotation panel are configurable, inspect the `Colors` type exported from the package.
- `focusGeneId` - id of the gene that is "in focus" (it is coloured differently from the others)
- `focusRegulatoryFeatureIds` - ids of regulatory features that are "in focus" (they display an outline)
- `showGenes`, `showRegulatoryFeatures`, `showTss` - boolean visibility properties, all defaulting to `true`.

Set visibility through JavaScript properties, for example:

```ts
annotation.showGenes = true;
annotation.showRegulatoryFeatures = true;
annotation.showTss = false;
```

Hidden sections do not reserve space. With genes enabled, at least two lanes per strand are reserved even when gene data is missing or empty. Enabling TSS reserves space on both strands even if the current slice contains no TSS; only supplied arrows are drawn. Hiding genes also hides their labels, divider, and TSS space.

Regulatory rows follow the supplied feature-type metadata, including rows without features in the current slice. Removing all metadata entries for a row removes its space. Without metadata, no regulatory rows are reserved.

Input collections and each gene's `tss` field are optional and treated as empty when omitted. Their presence does not control section visibility. Changing visibility properties preserves the supplied data and does not recalculate feature tracks.

The component also emits the following events:

- `viewport-change` - a custom event containing the new desired start and end genomic coordinates on the region (emitted when user drags the content of the component, or makes a selection within it)
- `viewport-change-end` - a custom event that is similar to `viewport-change`, but is only emitted when the gesture that caused the viewport to change is completed: e.g. user has released the mouse button after dragging the viewport; or has finished selecting part of the viewport with a brush
- `ens-reg-feature-click` - a custom event with information about the feature that the user clicked
- `ens-reg-track-positions` - a custom event that carries information about the positions of the tracks, in a `CalculatedTrackPositions` shape

The component as a DOM element also provides the following methods:
- `.exportAsSvg` — can export the annotation component as either an SVG DOM element (for further DOM manipulation by the caller) or as an string that can be downloaded as an image. The choice between whether the export should be a string or a DOM element is made through an `exportTo` option, which is a string that can be either `"string"` or `"element"` 
- `.exportAsPng` -  exports the annotation component as a PNG

### Exported types
The package exports several useful types:

```ts
import type {
  RegionOverview,
  RegionOverviewData,
  OverviewRegion,
  GeneInRegionOverview,
  RegulatoryFeature,
  RegulatoryFeatureMetadata,
  Colors,
  CalculatedTrackPositions,
  FeatureClickPayload,
  ViewportChangeEventPayload
} from '@ensembl/ensembl-regulation/region-overview';
```

- `RegionOverview` is the type of the component itself
- `OverviewRegion` (confusingly) is the shape of response from the annotation api
- `RegionOverviewData` is the shape of the data that the component expects in its data property
- `GeneInRegionOverview` is the shape of a gene in that data
- `RegulatoryFeature` is the shape of a regulatory feature in that data
- `RegulatoryFeatureMetadata` is the shape of metadata about regulatory features
- `Colors` is the shape of the object of configurable colours
- `CalculatedTrackPositions` are coordinates of the tracks included in a custom event that is dispatched every time track positions change (including first render)
- `FeatureClickPayload` is the data included in a custom event when user clicks on a feature 
- `ViewportChangeEventPayload` is the start and end coordinates of the new genomic location

## Epigenome Activity

This component displays epigenome activity data.

### Component name
`ens-reg-epigenome-activity`

### How to use
Run a side-effectful import:

`import '@ensembl/ensembl-regulation/epigenome-activity'`

This will register the `ens-reg-epigenome-activity` element with the browser's custom elements registry.

### Input properties
- `start` - start coordinate on a region
- `end` - end coordinate on a region
- `tracks` - an array of `TrackData` objects (see exported types)
- `trackMetadata` - a `TrackMetadata` object (see exported types)
- `selectedLocations` - an array of `SelectedLocation` objects, which have a `start` and an `end` field; intended to mark the locations of selected features
- `dataTrackVisibility` - an optional object, in which the keys are strings identifying the data (same as keys in `trackMetadata`), and the value is an object where the key is track type (`signal`, `narrow_peaks`, `gapped_peaks`), and the value is a boolean flag that indicates the visibility. By default, all data is visible.
- `minimumRowHeight` - minimum epigenome row height in pixels (default 32). Disabled assays do not reserve slots; all rows share the same calculated height, including empty groups.
- `colors` - a configuration object that is a map of configurable colours. To see which colours of the epigenomes activity panel are configurable, inspect the `Colors` type exported from the package.

The exported `getActivityLayout(metadata, visibility, minimumRowHeight)` helper returns `rowHeight` and assay offsets for the same layout used by the component. Signal and peak outlines share a slot; hiding both removes it.

### Events
- `track-positions-change` - emitted when row IDs, offsets, or heights change; see exported `TrackPositionsChangeEvent` type

### Exported types
The package exports the following types for the epigenomes activity panel:

```ts
import type {
  TrackData,
  TrackMetadata,
  TrackPositionsChangeEvent,
  TrackPositionsPayload,
  SelectedLocation,
  Colors
} from '@ensembl/ensembl-regulation/epigenome-activity';
```
