import { RawMandiRow } from '../types.js';

export interface SourceAdapter {
  name: string;
  fetch(dateStr?: string): Promise<RawMandiRow[]>;
}
