export type TrackDataType = 'signal' | 'narrow_peaks' | 'gapped_peaks';

/**
 * The TrackVisibility data type refers to the visibility of individual assay tracks
 * (such as open chromatin, ctcf, or various histones)
 * within a larger combined epigenome track
 */
export type TrackVisibility = Record<string, Partial<Record<TrackDataType, boolean>>>;

export type TrackLegendItem = {
  data_type: TrackDataType;
  label: string;
  fill_color: string;
  stroke_color?: string;
  legend_index: number;
};

export type ActivityTrackMetadata = {
  label: string;
  default_view_mode: 'expanded' | 'squished';
  render_style: 'signal_with_peak_outlines' | 'solid_peaks' | 'gapped_peaks';
  track_index: number;
  legend_items: TrackLegendItem[]; /* example where one track will have multiple legend items: open chromatin has peaks and signals */
};

export type TrackMetadata = Record<string, ActivityTrackMetadata>;

export type ActivityTrack = {
  track_type: string;
  data: {
    source_epigenome_ids: string[];
    signal?: SignalInterval[];
    narrow_peaks?: NarrowPeak[];
    gapped_peaks?: GappedPeak[];
  };
};


/**
 * Data for a single group of epigenomes (what we often call a "combined epigenome").
 * It is displayed in a single visual track labelled with this "combined epigenome"'s label
 * The `epigenome_ids` field contains ids of the base epigenomes that were combined.
 * These base epigenomes were used by the backend api to collect the data.
 * The `tracks` field contains the data for assay tracks drawn within a larger combined epigenome track.
 * A combined epigenome track would normally consist of several such primitive assay tracks
 * drawn under one another (e.g. open chromatin track, or various histone tracks).
 */
export type TrackData = {
  epigenome_ids: string[];
  tracks: ActivityTrack[];
};

export type RegionActivityResponse = {
  groups: TrackData[];
  track_metadata: TrackMetadata;
};

type SignalInterval = {
  start: number; // start (Ensembl genomic coordinate)
  end: number; // end (Ensembl genomic coordinate)
  value: number; // value (an integer between 1 and 9)
};

type NarrowPeak = {
  start: number; // start (Ensembl genomic coordinate)
  end: number; // end (Ensembl genomic coordinate)
};

/**
 * The purpose of 'block starts' and 'block sizes' is the same as in a .bed file.
 * They describe data to draw rectangles whose left x coordinate corresponds to a block start,
 * and whose width corresponds to a block end.
 */
type GappedPeak = {
  start: number;
  end: number;
  block_count: number; // this is kinda superfluous; it is the same as the length of 'block_starts' or 'block_sizes'
  block_starts: number[];
  block_sizes: number[];
};


export type SelectedLocation = {
  start: number;
  end: number;
};


/* EVENTS */

export type TrackPositionPayload = {
  id: string[]; // list of ids of epigenomes whose data is rendered in the track
  y: number; // vertical offset from the top edge of the component
  height: number; // height of the track
};

export type TrackPositionsPayload = TrackPositionPayload[];


export type TrackPositionsChangeEvent = CustomEvent<TrackPositionsPayload>;