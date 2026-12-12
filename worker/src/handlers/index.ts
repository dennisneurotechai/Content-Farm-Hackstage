// Registrul handlerelor: tipul de job → funcția care îl rulează.
// Cheile de aici sunt SINGURA listă de tipuri pe care workerul le cere din coadă,
// deci workerul nu ia niciodată joburile lui pipeline/ sau engine/ (Dennis).
// M2 adaugă 'montage.render' și 'montage.export_xml'; M3 'publish.instagram', 'publish.tiktok', 'metrics.collect'.
import type { Handler } from '../types.js';
import { noop } from './noop.js';

export const handlers: Record<string, Handler> = {
  noop,
};
