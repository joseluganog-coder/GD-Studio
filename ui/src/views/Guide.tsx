// The guided start's screens (state/guide.ts): the genre picker, then one editor at a time
// — the real Channel Rack, Piano roll and Playlist — under a bar of the four steps, with a
// card that says what to do next and ticks it off as the project changes.
import { For, Show, createMemo } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { be, isWebDemo } from '../api/backend';
import { t } from '../lib/i18n';
import { NOTE_NAMES } from '../lib/pitch';
import { keyName, songKey } from '../state/songKey';
import { notify } from '../state/notice';
import { Icon } from '../ui/icons';
import { play, projectLoadCount, projectNew, vocalBeat } from '../state/actions';
import { setU, U } from '../state/ui';
import { S } from '../state/store';
import { G, GUIDE_STAGES, backingNames, closeGuide, melodyLimits, guideHeard, goStage, guideBackToPicker, guideClear, guideFill, guidePlay, guideStart, reopenGuide, stageDone, tasks, type GuideStage } from '../state/guide';
import { T, TUTORIAL_TRACKS, closeTutorial, emptySnapshot, goTutorialStep, nextTutorialStep, observeTutorial, prevTutorialStep, setTutorialMinimized, startTutorial, stepDone, tutorialTrack, type TutorialSnapshot, type TutorialTrackId } from '../state/tutorial';
import { showInsert, showMixer } from '../state/mixView';
import type { Id } from '../api/types';
import { STYLES, starterStyle, type StarterId } from '../state/starter';
import { askChatGPT } from './Ask';
import { openBeatGen } from './BeatGen';
import { PaneBody } from './PatDock';
import { Playlist } from './Playlist';
import { APP_GLYPH } from '../ui/menuIcons';
import factory from '../api/factory.json';
import { watch, createSignal, effect, onCleanup, onMount } from '../lib/reactive';

const openSource = () => void be().openSourceCode().catch(e => notify(t('a.about.sourceFailed', { error: String(e) })));
const discord = () => void be().openDiscord().catch(e => notify(t('a.mn.discordFailed', { error: String(e) })));

/** O canal do Mixer por onde a voz toca: o insert da track "Voz" (ou, sem ela,
 *  o do primeiro clip de áudio). Null quando ainda não há voz no projeto. */
function vozInsertId(): Id | null {
  const p = S.project;
  const voz = p.tracks.findIndex(x => x.name === 'Voz');
  if (voz >= 0) return p.tracks[voz].insert;
  const clip = p.clips.find(c => c.kind === 'audio' || c.kind === 'comp');
  return clip ? clip.insert ?? p.tracks[clip.track]?.insert ?? null : null;
}

/** O retrato que os checks do tutorial conferem, montado dos stores reais:
 *  transporte, track/clip da voz, Mixer, picker de efeitos, os tipos de efeito
 *  no canal da voz e no Master, e as tarefas do guia original. */
function tutorialSnapshot(): TutorialSnapshot {
  const p = S.project;
  const voz = p.tracks.findIndex(x => x.name === 'Voz');
  const vozClips = p.clips.filter(c => (c.kind === 'audio' || c.kind === 'comp') && (voz < 0 || c.track === voz));
  const vozIns = vozInsertId();
  const vozInserts = new Set<Id>([
    ...(vozIns != null ? [vozIns] : []),
    ...vozClips.flatMap(c => (c.insert != null ? [c.insert] : [])),
  ]);
  const fxOf = (ids: Set<Id>) => p.inserts.filter(i => ids.has(i.id)).flatMap(i => i.fx.map(f => String(f.type)));
  const guideReady = !!(G.genre && G.pat);
  const mixerOpen = U.mixView || !U.mixMin;
  return {
    ...emptySnapshot(),
    playing: U.playing || S.transport.playing,
    rec: S.transport.rec,
    monitor: S.transport.monitor,
    countIn: S.transport.countIn,
    vozArmada: voz >= 0 && p.tracks[voz].arm,
    vozClip: vozClips.length > 0,
    mixerVoz: mixerOpen && (vozIns == null || U.mixSel === vozIns),
    fxPicker: !!U.fxPicker,
    vozFx: fxOf(vozInserts),
    masterFx: fxOf(new Set<Id>([0])),
    guideDrums: guideReady && stageDone('drums'),
    guideMelody: guideReady && stageDone('melody'),
    guideArrange: guideReady && stageDone('arrange'),
    exported: !!G.exported,
  };
}

/** Começa (ou continua) uma trilha do tutorial, preparando a tela dela com o
 *  que já existe: o guia original pro beat, o "Gravar voz no beat" pra voz, o
 *  estúdio completo pras outras. Continuar reaproveita o projeto quando ele
 *  ainda está aberto; senão prepara um novo e pula pra etapa do passo. */
async function launchTutorial(id: TutorialTrackId, step = 0): Promise<boolean> {
  if (id === 'beat') {
    if (step > 0 && reopenGuide()) { startTutorial(id, step); return true; }
    if (!(await guideStart('trap'))) return false;
    const stage: GuideStage[] = ['drums', 'drums', 'melody', 'arrange', 'export', 'export'];
    if (step >= 2) goStage(stage[Math.min(step, stage.length - 1)]);
    startTutorial(id, step);
    return true;
  }
  if (id === 'voz') {
    const temVoz = S.project.tracks.some(x => x.name === 'Voz');
    if (!(step > 0 && temVoz) && !(await vocalBeat())) return false;
    closeGuide();
    startTutorial(id, step);
    return true;
  }
  closeGuide();
  startTutorial(id, step);
  return true;
}

/** A miniature of the actual bundled arrangement, measured in beats. */
function DemoArrangement() {
  const song = factory.demo;
  const end = Math.max(...song.clips.map(c => c.start + c.len));
  const rows = song.tracks.slice(0, 10);
  return (
    <svg class="gdemoarr" viewBox={`0 0 ${end} 40`} preserveAspectRatio="none" aria-hidden="true">
      <For each={song.clips.filter(c => c.track < rows.length)}>{c =>
        <rect x={c.start} y={c.track * 4} width={Math.max(.5, c.len - .5)} height="3" rx=".45" fill={rows[c.track].color} />
      }</For>
    </svg>
  );
}

function BeatStrip(props: { id: StarterId }) {
  const voices = starterStyle(props.id).drums;
  return (
    <div class="gstrip" aria-hidden="true">
      <For each={['Kick', 'Snare', 'Hat']}>{kit => {
        const hits = voices.find(v => v.kit === kit)!.steps;
        return <For each={Array.from({ length: 16 }, (_, i) => i)}>{i => <i class={hits.includes(i) ? kit : ''} />}</For>;
      }}</For>
    </div>
  );
}

export function GuidePicker() {
  const [opening, setOpening] = createSignal(false);
  const busy = () => opening() || G.busy;
  const demo = async (listen: boolean) => {
    if (busy()) return;
    setOpening(true);
    try {
      if (!await projectNew(true)) return;
      closeGuide();
      if (listen) await play(0);
    } finally { setOpening(false); }
  };
  /** The browser demo starts on the demo song (the phone view, which has no picker, opens on
   *  it): "Full studio" from the picker means a clean page there, as on the desktop. A project
   *  the visitor already changed or opened stays. */
  const studio = async () => {
    if (busy()) return;
    if (!isWebDemo() || S.path || S.dirty || projectLoadCount() > 0) { closeGuide(); return; }
    setOpening(true);
    try { if (await projectNew(false)) closeGuide(); } finally { setOpening(false); }
  };
  const start = async (id: StarterId) => {
    if (await guideStart(id) && G.open && G.stage === 'drums') await play(0);
  };
  const tutorial = async (id: TutorialTrackId, step = 0) => {
    if (busy()) return;
    setOpening(true);
    try { await launchTutorial(id, step); } finally { setOpening(false); }
  };
  return (
    <div class="guide gpick" role="dialog" aria-label={t('g.pick.title')}>
      <main class="gpickbody">
        <section class="gstart">
          <div class="gbrand"><img alt="" src="/favicon.png" width="30" height="30" />GD Studio</div>
          <h1>{t('g.pick.title')}</h1>
          <p class="gsub">{t('g.pick.sub')}</p>
          <h2 class="galt gtut-h">Tutorial em português</h2>
          <p class="gsub">Quatro trilhas curtas, um passo de cada vez, com o controle certo destacado na tela. Pode pular, fechar e continuar depois — o progresso fica salvo.</p>
          <div class="gchoices gtut">
            <For each={TUTORIAL_TRACKS}>{(track, k) => {
              const done = () => T.done.includes(track.id);
              const resume = () => (T.resume?.track === track.id ? T.resume : null);
              return (
                <div class="gtutrow">
                  <span class={['glisten', 'gtutnum', { done: done() }]} aria-hidden="true">{done() ? '✓' : k() + 1}</span>
                  <span class="gname">{track.title}
                    <small>{track.desc}</small>
                    <small class="gtutprog">{done() ? '✓ Trilha concluída' : resume() ? `Você parou no passo ${resume()!.step + 1} de ${track.steps.length}` : `${track.steps.length} passos`}</small>
                  </span>
                  <Show when={resume()}>
                    <button class="smallbtn primary gtutbtn" data-testid={`tutorial-resume-${track.id}`} disabled={busy()} onClick={() => void tutorial(track.id, resume()!.step)}>Continuar</button>
                  </Show>
                  <button class="smallbtn gtutbtn" data-testid={`tutorial-${track.id}`} disabled={busy()} onClick={() => void tutorial(track.id)}>
                    {done() || resume() ? 'Repetir' : 'Começar'}
                  </button>
                </div>
              );
            }}</For>
          </div>
          <h2 class="galt">Guia original</h2>
          <div class="gchoices">
            <button class="glesson" data-testid="guide-vocal-beat" disabled={busy()} onClick={() => void (async () => { setOpening(true); try { if (await vocalBeat()) closeGuide(); } finally { setOpening(false); } })()}>
              <span class="glisten"><Icon d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z M5 11a7 7 0 0 0 14 0 M12 18v3" size={17} /></span>
              <span class="gname">Gravar voz no beat<small>Beat pronto, track Voz armada, contagem ligada — aperte R, depois Espaço, e cante</small></span>
              <span class="gopen">Começar <Icon d="M5 12h14m-6-6 6 6-6 6" size={15} /></span>
            </button>
            <button class="glesson" data-testid="guide-beatgen" disabled={busy()} onClick={() => { closeGuide(); openBeatGen(); }}>
              <span class="glisten"><Icon d="M4 18V8m5 10V5m5 13v-8m5 8V7" size={17} /></span>
              <span class="gname">Gerar um beat<small>Trap, funk, boom bap ou lo-fi no seu BPM e tom — beat completo e editável, pronto pra gravar a voz</small></span>
              <span class="gopen">Gerar <Icon d="M5 12h14m-6-6 6 6-6 6" size={15} /></span>
            </button>
            <For each={STYLES}>{s => (
              <button class="glesson" data-testid={`guide-genre-${s.id}`} disabled={busy()} onClick={() => void start(s.id)}>
                <span class="glisten"><Icon d="M6 4l13 8-13 8z" size={17} /></span>
                <span class="gname">{t(`d.starter.${s.id}`)}<small>{s.bpm} BPM · {NOTE_NAMES[s.key]} {t(s.scale === 2 ? 'g.minor' : 'g.major')}</small></span>
                <BeatStrip id={s.id} />
                <span class="gopen">{t('g.pick.start')} <Icon d="M5 12h14m-6-6 6 6-6 6" size={15} /></span>
              </button>
            )}</For>
          </div>
          <h2 class="galt">{t('g.pick.experienced')}</h2>
          <div class="gchoices">
            <div class="gdemorow">
              <button class="glisten" title={t('g.demoPlay')} aria-label={t('g.demoPlay')} disabled={busy()} onClick={() => void demo(true)}>
                <Icon d="M6 4l13 8-13 8z" size={17} />
              </button>
              <button class="groute" aria-label={t('g.pick.demo')} disabled={busy()} onClick={() => void demo(false)}>
                <span class="gname">{t('g.pick.demo')}<small>{factory.demo.meta.title} · {factory.demo.bpm} BPM</small></span>
                <DemoArrangement />
                <Icon d="M5 12h14m-6-6 6 6-6 6" size={16} />
              </button>
            </div>
            <button class="gstudio" disabled={busy()} onClick={() => void studio()}>
              <span class="glisten"><Icon d="M3 4h18v16H3z M8 4v16m0-6h13" size={17} /></span>
              {t('g.full')} <Icon d="M5 12h14m-6-6 6 6-6 6" size={16} />
            </button>
          </div>
          <div class="ghelp">
            <Show when={busy()}><span role="status">{t('g.pick.loading')}</span></Show>
            <span class="gspacer" />
            <HelpButtons />
            <button class="smallbtn" title={t('a.about.sourceTip')} onClick={openSource}>GitHub</button>
          </div>
        </section>
      </main>
    </div>
  );
}

function HelpButtons() {
  const ask = () => {
    const st = G.stage, cur = st ? tasks(st).find(x => !x.done) : undefined;
    void askChatGPT(st && G.genre
      ? t('g.ask.step', { genre: t(`d.starter.${G.genre}`), step: t(`g.st.${st}`), task: cur?.label ?? t('g.done') })
      : t('d.ask.starter'));
  };
  return (
    <>
      <button class="askbtn" title={t('d.ask.tip')} onClick={ask}>
        <svg width="13" height="13" viewBox={APP_GLYPH.ask.vb} aria-hidden="true"><path d={APP_GLYPH.ask.d} fill="currentColor" /></svg>
        <span>{t('g.askBtn')}</span>
      </button>
      <button class="smallbtn" title={t('d.news.discord.tip')} onClick={discord}>{t('d.news.discord')}</button>
    </>
  );
}

/** The step's editor: the real one, docked into the guide's frame. */
function StageBody(props: { stage: GuideStage }): JSX.Element {
  return (
    <div class={['gwork', props.stage]}>
      <Show when={props.stage === 'drums'}><PaneBody id="rack" /></Show>
      <Show when={props.stage === 'melody'}><PaneBody id="roll" /></Show>
      <Show when={props.stage === 'arrange' || props.stage === 'export'}><Playlist /></Show>
    </div>
  );
}

const FILL = { drums: 'g.fill.drums', arrange: 'g.fill.arrange' } as const;
const NEXT = { melody: 'g.next.melody', arrange: 'g.next.arrange', export: 'g.next.export' } as const;

function Coach(props: { stage: GuideStage }) {
  let heading!: HTMLHeadingElement;
  onMount(() => heading.focus({ preventScroll: true }));
  const list = createMemo(() => tasks(props.stage));
  const current = () => list().find(x => !x.done);
  const done = () => !current();
  const i = () => GUIDE_STAGES.indexOf(props.stage);
  const next = () => GUIDE_STAGES[i() + 1];
  // the melody is the user's own: no fill for it
  const fillable = () => props.stage === 'drums' || props.stage === 'arrange';
  const clearable = () => props.stage === 'drums' || props.stage === 'melody';
  const completed = () => list().filter(x => x.done).length;
  return (
    <aside class="gcoach">
      <div class="gcoachbody">
        <div class="ghead"><h2 ref={heading} tabindex={-1}>{t(`g.st.${props.stage}`)}</h2><span>{completed()} / {list().length}</span></div>
        <progress value={completed()} max={Math.max(1, list().length)} aria-label={t(`g.st.${props.stage}`)} />
        <div class="gprompt" aria-live="polite" aria-atomic="true">
          <Show when={current()}>{task => (
            <p class="gcurrent">{task().label}</p>
          )}</Show>
          <Show when={done()}><p class="gwin">✓ {props.stage === 'export' ? t('g.exported') : t('g.complete')}</p></Show>
          <Show when={!done() && current()?.id !== 'listen'}>
            <p class="ghow">{t(current()?.id === 'breathe' ? 'g.breakTip' : `g.how.${props.stage}`)}</p>
          </Show>
        </div>
        <div class="gtools">
          <Show when={fillable() && !done() && current()?.id !== 'listen' && current()?.id !== '808'}>
            <button class="smallbtn" onClick={() => void guideFill(props.stage)}>{t(FILL[props.stage as 'drums' | 'arrange'])}</button>
          </Show>
        </div>
      </div>
      <details class="gdetails">
        <summary>{t('g.stepsLabel')}</summary>
        <Show when={props.stage === 'melody' && backingNames().length}>
          <p class="gadded">{t('g.added', { names: backingNames().join(', ') })}</p>
        </Show>
        <Show when={props.stage === 'melody' && melodyLimits()}>
          {lim => <p class="glimit">{t('g.limits', { key: keyName(songKey()), bars: lim().bars })}</p>}
        </Show>
        <p class="gwhy">{t(`g.why.${props.stage}`)}</p>
        <ol class="gtasks">
          <For each={list()}>{(x, k) => (
            <li class={['ggoal', { done: x.done, cur: x.id === current()?.id }]}>
              <span>{x.done ? '✓' : k() + 1}</span>{x.label}
            </li>
          )}</For>
        </ol>
        <Show when={clearable()}><button class="smallbtn gclear" onClick={() => void guideClear(props.stage)}>{t('g.clear')}</button></Show>
      </details>
      <div class="gacts">
        <Show when={i() > 0}><button class="smallbtn" onClick={() => goStage(GUIDE_STAGES[i() - 1])}>{t('g.previous')}</button></Show>
        <Show when={next()} fallback={
          <button class="smallbtn primary" onClick={() => G.exported ? closeGuide() : setU('exportOpen', true)}>{G.exported ? t('g.finish') : t('g.exportOpen')}</button>
        }>
          {n => <button class={['smallbtn', { primary: done(), gskip: !done() }]} data-testid="guide-next" onClick={() => goStage(n())}>{done() ? t(NEXT[n() as Exclude<GuideStage, 'drums'>]) : t('g.skip')}</button>}
        </Show>
      </div>
    </aside>
  );
}

export function GuideShell() {
  const stage = () => G.stage!;
  // any way of playing counts for a listening task (Space, the button, the transport)
  watch(() => (U.playing ? S.revision : -1), r => { if (r >= 0) guideHeard(); });
  return (
    <div class="guide gshell">
      <header class="gbar">
        <button class="smallbtn" title={t('g.backTip')} onClick={guideBackToPicker}>‹ {G.genre ? t(`d.starter.${G.genre}`) : ''}</button>
        <nav class="gsteps" aria-label={t('g.stepsLabel')}>
          <For each={GUIDE_STAGES}>{(st, k) => (
            <button class={['gstep', { on: st === stage(), ok: stageDone(st) }]} aria-current={st === stage() ? 'step' : undefined} onClick={() => goStage(st)}>
              {k() + 1}. {t(`g.st.${st}`)}
            </button>
          )}</For>
        </nav>
        <span class="gspacer" />
        <button class={['smallbtn', 'gplay', { primary: !U.playing }]} data-testid="guide-play" title={U.playing ? t('g.stop') : t('g.playTip')} onClick={guidePlay}>
          <Icon d={U.playing ? 'M6 6h12v12H6z' : 'M6 4l13 8-13 8z'} size={15} />
          {U.playing ? t('g.stop') : t('g.play')}
        </button>
        <span class="gbpm" title={t('g.bpmTip')}>{Math.round(S.project.bpm)} BPM</span>
        <span class="gspacer" />
        <HelpButtons />
        <button class="smallbtn" title={t('g.fullTip')} onClick={closeGuide}>{t('g.full')}</button>
      </header>
      <div class="gmain">
        <Show when={stage()} keyed>{st => <Coach stage={st} />}</Show>
        <StageBody stage={stage()} />
      </div>
    </div>
  );
}

/** O cartão do tutorial em português: flutua sobre o guia e sobre o estúdio
 *  completo, destaca o controle real do passo com um anel e avança sozinho
 *  quando a ação de verdade acontece (observeTutorial). Pular, voltar,
 *  minimizar, fechar e repetir ficam sempre à mão; fechar guarda o progresso. */
export function TutorialOverlay() {
  const [snap, setSnap] = createSignal<TutorialSnapshot>(emptySnapshot());
  const [busy, setBusy] = createSignal(false);
  const [ring, setRing] = createSignal<{ x: number; y: number; w: number; h: number } | null>(null);
  const track = () => (T.track ? tutorialTrack(T.track) : null);
  const step = () => track()?.steps[T.step] ?? null;
  const jaFeito = () => { const s = step(); return !!s?.check && stepDone(s, snap()); };

  // a cada mudança do projeto/transporte, confere se o passo acabou de ser feito
  effect(() => {
    if (!T.open) return; // fechado, não custa nada ao estúdio
    const s = tutorialSnapshot();
    setSnap(s);
    observeTutorial(s);
  });
  // o anel sobre o controle real do passo, acompanhando a tela (o Mixer abre,
  // o picker aparece, a janela muda de tamanho)
  effect(() => {
    const s = step();
    if (!T.open || T.finished || T.minimized || !s?.target) { setRing(null); return; }
    const sel = s.target;
    let first = true;
    const update = () => {
      const el = document.querySelector(sel);
      const r = el?.getBoundingClientRect();
      if (!el || !r || r.width === 0 || r.height === 0) { setRing(null); return; }
      if (first) {
        first = false;
        if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) {
          el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
      }
      const rr = el.getBoundingClientRect();
      setRing({ x: rr.left - 4, y: rr.top - 4, w: rr.width + 8, h: rr.height + 8 });
    };
    update();
    const iv = setInterval(update, 250);
    window.addEventListener('resize', update);
    onCleanup(() => { clearInterval(iv); window.removeEventListener('resize', update); });
  });

  const act = () => {
    const a = step()?.action;
    if (a === 'mixerVoz') { const id = vozInsertId(); if (id != null) showInsert(id); else showMixer(); }
    if (a === 'mixerMaster') showInsert(0);
  };
  const launch = async (id: TutorialTrackId) => {
    if (busy()) return;
    setBusy(true);
    try { await launchTutorial(id); } finally { setBusy(false); }
  };

  return (
    <Show when={T.open && track()}>
      {tr => (
        <>
          <Show when={ring()}>
            {r => <div class="gtutring" aria-hidden="true" style={{ left: r().x + 'px', top: r().y + 'px', width: r().w + 'px', height: r().h + 'px' }} />}
          </Show>
          <aside class={['gtutcard', { min: T.minimized }]} role="dialog" aria-label={`Tutorial: ${tr().title}`} data-testid="tutorial-card">
            <div class="gtuthead">
              <span class="gtutkicker">Tutorial · {tr().title}</span>
              <span class="gtutcount">{T.finished ? 'Concluída ✓' : `Passo ${T.step + 1} de ${tr().steps.length}`}</span>
              <button class="gtuticon" aria-label={T.minimized ? 'Mostrar o tutorial' : 'Minimizar o tutorial'} title={T.minimized ? 'Mostrar' : 'Minimizar'} onClick={() => setTutorialMinimized(!T.minimized)}>{T.minimized ? '▴' : '▾'}</button>
              <button class="gtuticon" aria-label="Fechar o tutorial (o progresso fica salvo)" title="Fechar — o progresso fica salvo" onClick={closeTutorial}>×</button>
            </div>
            <Show when={!T.minimized}>
              <progress value={T.finished ? tr().steps.length : T.step} max={tr().steps.length} aria-label={tr().title} />
              <Show when={T.finished} fallback={
                <Show when={step()}>
                  {s => (
                    <>
                      <div class="gtutbody" aria-live="polite">
                        <h3>{s().title}</h3>
                        <p>{s().body}</p>
                        <Show when={s().tip}><p class="gtuttip">{s().tip}</p></Show>
                        <Show when={jaFeito()}><p class="gtutdone">✓ Isso já está feito. Leia com calma e aperte Continuar.</p></Show>
                        <Show when={s().action}>
                          <button class="smallbtn gtutact" data-testid="tutorial-action" onClick={act}>{s().actionLabel}</button>
                        </Show>
                      </div>
                      <details class="gtutsteps">
                        <summary>Todos os passos desta trilha</summary>
                        <ol>
                          <For each={tr().steps}>{(x, k) => (
                            <li>
                              <button class={{ cur: k() === T.step }} aria-current={k() === T.step ? 'step' : undefined} onClick={() => goTutorialStep(k())}>
                                {k() + 1}. {x.title}
                              </button>
                            </li>
                          )}</For>
                        </ol>
                      </details>
                      <div class="gtutacts">
                        <button class="smallbtn" disabled={T.step === 0} onClick={prevTutorialStep}>Voltar</button>
                        <button class="smallbtn gtutskip" data-testid="tutorial-skip" onClick={nextTutorialStep}>Pular passo</button>
                        <span class="gspacer" />
                        <button class="smallbtn primary" data-testid="tutorial-next" onClick={nextTutorialStep}>
                          {T.step >= tr().steps.length - 1 ? 'Concluir' : 'Continuar'}
                        </button>
                      </div>
                    </>
                  )}
                </Show>
              }>
                <div class="gtutbody" aria-live="polite">
                  <h3>✓ Trilha concluída!</h3>
                  <p>Você terminou "{tr().title}". O progresso ficou salvo — dá pra repetir esta trilha quando quiser, pelo guia.</p>
                </div>
                <div class="gtutacts">
                  <button class="smallbtn" disabled={busy()} onClick={() => void launch(tr().id)}>Repetir esta trilha</button>
                  <span class="gspacer" />
                  <Show when={tr().next} fallback={
                    <button class="smallbtn primary" data-testid="tutorial-finish-close" onClick={closeTutorial}>Fechar</button>
                  }>
                    {next => (
                      <button class="smallbtn primary" data-testid="tutorial-next-track" disabled={busy()} onClick={() => void launch(next())}>
                        Próxima: {tutorialTrack(next()).title}
                      </button>
                    )}
                  </Show>
                </div>
              </Show>
            </Show>
          </aside>
        </>
      )}
    </Show>
  );
}
