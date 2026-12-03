import type { GeneInRegionOverview } from '../types/regionOverview';

export const getGeneStableId = ({ id, version }: Pick<GeneInRegionOverview, 'id' | 'version'>) =>
  version == null ? id : `${id}.${version}`;
