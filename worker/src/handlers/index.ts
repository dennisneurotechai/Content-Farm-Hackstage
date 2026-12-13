// Registrul handlerelor: tipul de job → funcția care îl rulează.
// Cheile de aici sunt SINGURA listă de tipuri pe care workerul le cere din coadă,
// deci workerul nu ia niciodată joburile lui pipeline/ sau engine/ (Dennis).
// Publicarea (publish.post, metrics.collect) intră doar cu cheia Blotato: fără ea, joburile așteaptă în coadă.
// Editările prin text (edit.apply) intră cu store-ul lor; Claude e opțional (fără cheie merg doar regulile).
// Trendurile (trends.scan) intră mereu: doar metadate publice TikTok, fără cheie, cost zero.
// Clipping-ul din emisiuni (clip.extract, K1) intră doar cu cheia Anthropic (Claude alege momentele).
// Regizorul brief-ului (brief.direct) intră doar cu cheia Anthropic: fără ea, brief-urile noi rămân fără JSON de regie.
// Efectele sonore (sfx.generate) intră doar cu cheia ElevenLabs; montajul le folosește oricum pe cele existente.
import type { Handler } from '../types.js';
import type { MontageStore } from '../montage-store.js';
import { noop } from './noop.js';
import { montageRender, type RenderOptions } from './montage-render.js';
import { sfxGenerate } from './sfx-generate.js';
import { montageExportXml } from './montage-export.js';
import { editApply } from './edit-apply.js';
import type { EditStore } from '../edit-store.js';
import type { EditInterpreter } from '../edit-claude.js';
import { clipExtract } from './clip-extract.js';
import { trendsScan } from './trends-scan.js';
import type { TrendScanDeps } from './trends-scan.js';
import type { ClipStore } from '../clip-store.js';
import type { MomentPicker } from '../clip-claude.js';
import { metricsCollect, publishPost, type PublishDeps } from './publish.js';
import { briefDirect, type DirectDeps } from './brief-direct.js';

export interface HandlerDeps { montage: MontageStore; tmpDir: string; publish?: PublishDeps; edits?: EditStore; claude?: EditInterpreter; render?: RenderOptions;
  clipping?: { clips: ClipStore; pick: MomentPicker }; trends?: TrendScanDeps; direct?: DirectDeps }

export function createHandlers(deps: HandlerDeps): Record<string, Handler> {
  return {
    noop,
    'montage.render': montageRender(deps.montage, deps.tmpDir, deps.render),
    'montage.export_xml': montageExportXml(deps.montage, deps.tmpDir),
    ...(deps.edits && { 'edit.apply': editApply({ edits: deps.edits, montage: deps.montage, tmpDir: deps.tmpDir, claude: deps.claude, render: deps.render }) }),
    ...(deps.render?.sfx && { 'sfx.generate': sfxGenerate(deps.montage, deps.render.sfx, deps.tmpDir) }),
    ...(deps.trends && { 'trends.scan': trendsScan(deps.trends) }),
    ...(deps.clipping && { 'clip.extract': clipExtract({ ...deps.clipping, montage: deps.montage, tmpDir: deps.tmpDir }) }),
    ...(deps.direct && { 'brief.direct': briefDirect(deps.direct) }),
    ...(deps.publish && { 'publish.post': publishPost(deps.publish), 'metrics.collect': metricsCollect(deps.publish) }),
  };
}
