// Registrul handlerelor: tipul de job → funcția care îl rulează.
// Cheile de aici sunt SINGURA listă de tipuri pe care workerul le cere din coadă,
// deci workerul nu ia niciodată joburile lui pipeline/ sau engine/ (Dennis).
// Publicarea (publish.post, metrics.collect) intră doar cu cheia Blotato: fără ea, joburile așteaptă în coadă.
// Editările prin text (edit.apply) intră cu store-ul lor; Claude e opțional (fără cheie merg doar regulile).
import type { Handler } from '../types.js';
import type { MontageStore } from '../montage-store.js';
import { noop } from './noop.js';
import { montageRender } from './montage-render.js';
import { montageExportXml } from './montage-export.js';
import { editApply } from './edit-apply.js';
import type { EditStore } from '../edit-store.js';
import type { EditInterpreter } from '../edit-claude.js';
import { metricsCollect, publishPost, type PublishDeps } from './publish.js';

export interface HandlerDeps { montage: MontageStore; tmpDir: string; publish?: PublishDeps; edits?: EditStore; claude?: EditInterpreter }

export function createHandlers(deps: HandlerDeps): Record<string, Handler> {
  return {
    noop,
    'montage.render': montageRender(deps.montage, deps.tmpDir),
    'montage.export_xml': montageExportXml(deps.montage, deps.tmpDir),
    ...(deps.edits && { 'edit.apply': editApply({ edits: deps.edits, montage: deps.montage, tmpDir: deps.tmpDir, claude: deps.claude }) }),
    ...(deps.publish && { 'publish.post': publishPost(deps.publish), 'metrics.collect': metricsCollect(deps.publish) }),
  };
}
