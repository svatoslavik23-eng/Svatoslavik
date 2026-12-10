import type { Region, Operator } from './regions';

export type RegionsResponse = {
  national: Operator;
  regions: Region[];
};
