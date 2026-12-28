// Updates and "What's new" for the views: a signal over the UpdateController (state/updateCtl.ts).
import { createSignal } from '../lib/reactive';
import { be } from '../api/backend';
import { t } from '../lib/i18n';
import { parseChangelog, type Release } from '../lib/changelog';
import { guardUnsaved } from './actions';
import { EMPTY_UPD, UpdateController, type UpdState } from './updateCtl';

const [upd, setUpd] = createSignal<UpdState>(EMPTY_UPD);
export { upd };

let ctl: UpdateController | null = null;
// The bundled CHANGELOG (~215 KB of release notes) is a lazy chunk: it is only read for
// "What's new" and the About date, so it stays out of the startup bundle and is parsed
// after the first screen, inside initUpdates. releaseDateOf answers null until it lands
// (the signal makes an already-open About dialog fill the date in when it does).
const [releases, setReleases] = createSignal<Release[] | null>(null);
let loading: Promise<Release[]> | null = null;
const loadLog = (): Promise<Release[]> => loading ??= import('../../../CHANGELOG.md?raw')
  .then(m => { const log = parseChangelog(m.default); setReleases(log); return log; })
  .catch(() => { loading = null; return []; });

/** The date (`YYYY-MM-DD`) the bundled CHANGELOG gives this exact version; null for a build it does not list (a dev build). */
export const releaseDateOf = (version: string) => {
  if (!releases()) void loadLog(); // About can open before initUpdates: start the lazy chunk, the signal fills the date in
  return releases()?.find(r => r.version === version)?.date ?? null;
};

/** First look for a new version a few seconds after start (the app is busy loading), then every 6 hours while it stays open. */
const FIRST_CHECK_MS = 8_000;
const EVERY_MS = 6 * 3_600_000;

export async function initUpdates(): Promise<void> {
  if (ctl) return;
  ctl = new UpdateController(be(), await loadLog(), { confirmRestart: () => guardUnsaved(t('d.upd.guard')) }, setUpd);
  await ctl.init();
  const auto = () => { if (ctl?.state.autoUpdate) void ctl.check(false); };
  setTimeout(auto, FIRST_CHECK_MS);
  setInterval(auto, EVERY_MS);
}

export const checkUpdates = (manual = true) => ctl?.check(manual);
export const startUpdate = () => ctl?.start();
export const installUpdate = () => ctl?.install();
export const openUpdateDialog = () => ctl?.openDialog();
export const closeUpdateDialog = () => ctl?.closeDialog();
export const setAutoUpdate = (on: boolean) => ctl?.setAuto(on);
export const showWhatsNew = () => ctl?.showNotes();
export const closeWhatsNew = () => ctl?.closeNews();
export const offerWelcome = (untouched: boolean) => ctl?.offerWelcome(untouched);
export const closeWelcome = () => ctl?.closeWelcome();
export const openReleasePage = (version?: string | null) => ctl?.openReleasePage(version);
