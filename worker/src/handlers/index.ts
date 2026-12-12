// Registrul handlerelor: tipul de job → funcția care îl rulează.
// Cheile de aici sunt SINGURA listă de tipuri pe care workerul le cere din coadă,
// deci workerul nu ia niciodată joburile lui pipeline/ sau engine/ (Dennis).
// M3 adaugă 'publish.instagram', 'publish.tiktok', 'metrics.collect'.
import type { Handler } from '../types.js';
import type { MontageStore } from '../montage-store.js';
import { noop } from './noop.js';
import { montageRender } from './montage-render.js';

export interface HandlerDeps { montage: MontageStore; tmpDir: string }

export function createHandlers(deps: HandlerDeps): Record<string, Handler> {
  return {
    noop,
    'montage.render': montageRender(deps.montage, deps.tmpDir),
  };
}
