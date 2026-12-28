import { beforeEach, expect, it, vi } from 'vitest';
import {
  T, TUTORIAL_KEY, TUTORIAL_TRACKS, closeTutorial, emptySnapshot, goTutorialStep,
  loadTutorialProgress, nextTutorialStep, observeTutorial, parseProgress,
  prevTutorialStep, startTutorial, stepDone, tutorialTrack,
  type TutorialSnapshot,
} from './tutorial';

// O tutorial em português: as quatro trilhas, os checks contra ações reais,
// pular/repetir e o progresso salvo.
const saved: Record<string, string> = {};
beforeEach(() => {
  for (const k of Object.keys(saved)) delete saved[k];
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => saved[k] ?? null,
    setItem: (k: string, v: string) => { saved[k] = v; },
    removeItem: (k: string) => { delete saved[k]; },
  });
  closeTutorial();
  loadTutorialProgress();
});

const snap = (patch: Partial<TutorialSnapshot>): TutorialSnapshot => ({ ...emptySnapshot(), ...patch });

it('tem as quatro trilhas em português, na ordem de aprendizado', () => {
  expect(TUTORIAL_TRACKS.map(t => t.title)).toEqual([
    'Primeiros passos', 'Primeiro beat', 'Gravar voz no beat', 'Colar a voz com plugins GD',
  ]);
  for (const track of TUTORIAL_TRACKS) {
    expect(track.steps.length).toBeGreaterThanOrEqual(6);
    expect(new Set(track.steps.map(s => s.id)).size).toBe(track.steps.length);
    for (const step of track.steps) {
      expect(step.title.length).toBeGreaterThan(3);
      expect(step.body.length).toBeGreaterThan(20);
    }
  }
  // a trilha seguinte sugerida existe de verdade
  for (const track of TUTORIAL_TRACKS) if (track.next) expect(tutorialTrack(track.next)).toBeTruthy();
});

it('a trilha de colar referencia os cinco plugins GD como efeitos do picker', () => {
  const colar = tutorialTrack('colar');
  const texto = colar.steps.map(s => s.title + ' ' + s.body).join(' ');
  for (const nome of ['GD Tune', 'GD Vocal', 'GD Space', 'GD Glue', 'GD Master']) {
    expect(texto).toContain(nome);
  }
  const checks = colar.steps.map(s => s.check);
  expect(checks).toContain('gdTune');
  expect(checks).toContain('gdVocal');
  expect(checks).toContain('gdSpace');
  expect(checks).toContain('gdGlue');
  expect(checks).toContain('gdMaster');
});

it('passos apontam controles reais e a maioria avança por ação real', () => {
  const steps = TUTORIAL_TRACKS.flatMap(t => t.steps);
  const comAlvo = steps.filter(s => s.target);
  expect(comAlvo.length).toBeGreaterThan(steps.length / 2);
  for (const s of comAlvo) expect(s.target).toMatch(/^[.#[]/);
  expect(steps.filter(s => s.check).length).toBeGreaterThan(steps.length / 2);
});

it('stepDone confere o retrato, nunca cliques; passo manual não conclui sozinho', () => {
  const voz = tutorialTrack('voz').steps;
  const byId = (id: string) => voz.find(s => s.id === id)!;
  expect(stepDone(byId('voz-armada'), snap({ vozArmada: true }))).toBe(true);
  expect(stepDone(byId('contagem'), snap({ countIn: true }))).toBe(false); // falta o monitor
  expect(stepDone(byId('contagem'), snap({ countIn: true, monitor: true }))).toBe(true);
  expect(stepDone(byId('cantar'), snap({ rec: true }))).toBe(false); // armado, mas não gravando
  expect(stepDone(byId('cantar'), snap({ rec: true, playing: true }))).toBe(true);
  expect(stepDone(byId('parar-clip'), snap({ vozClip: true }))).toBe(true);
  const manual = tutorialTrack('primeiros').steps[0];
  expect(manual.check).toBeUndefined();
  expect(stepDone(manual, snap({ playing: true, vozClip: true }))).toBe(false);
  // plugins GD: Tune/Vocal/Space no canal da voz, Glue/Master no Master
  const colar = tutorialTrack('colar').steps;
  const cById = (id: string) => colar.find(s => s.id === id)!;
  expect(stepDone(cById('gd-tune'), snap({ vozFx: ['gdTune'] }))).toBe(true);
  expect(stepDone(cById('gd-glue'), snap({ vozFx: ['gdGlue'] }))).toBe(false); // no lugar errado
  expect(stepDone(cById('gd-glue'), snap({ masterFx: ['gdGlue'] }))).toBe(true);
  expect(stepDone(cById('gd-master'), snap({ masterFx: ['gdMaster'] }))).toBe(true);
});

it('avança sozinho só na mudança pra feito; já feito não pula a leitura', () => {
  startTutorial('voz');
  // passo 1 (voz armada) já feito ao chegar: não avança sozinho
  observeTutorial(snap({ vozArmada: true }));
  observeTutorial(snap({ vozArmada: true }));
  expect(T.step).toBe(0);
  nextTutorialStep(); // a pessoa leu e continuou
  expect(T.step).toBe(1);
  // passo 2: chega sem contagem/monitor, liga os dois -> avança sozinho
  observeTutorial(snap({ vozArmada: true }));
  expect(T.step).toBe(1);
  observeTutorial(snap({ vozArmada: true, countIn: true, monitor: true }));
  expect(T.step).toBe(2);
});

it('pular, voltar e ir direto a um passo funcionam em qualquer trilha', () => {
  startTutorial('colar');
  nextTutorialStep(); // pulou abrir o mixer
  nextTutorialStep(); // pulou o slot vazio
  expect(T.step).toBe(2);
  prevTutorialStep();
  expect(T.step).toBe(1);
  goTutorialStep(99); // clamp no último
  expect(T.step).toBe(tutorialTrack('colar').steps.length - 1);
  goTutorialStep(-3);
  expect(T.step).toBe(0);
  prevTutorialStep(); // já no primeiro: fica
  expect(T.step).toBe(0);
});

it('concluir marca a trilha, limpa o continuar e salva o progresso', () => {
  startTutorial('primeiros');
  const total = tutorialTrack('primeiros').steps.length;
  for (let i = 0; i < total; i++) nextTutorialStep();
  expect(T.finished).toBe(true);
  expect(T.done).toContain('primeiros');
  expect(T.resume).toBeNull();
  expect(parseProgress(saved[TUTORIAL_KEY])).toEqual({ done: ['primeiros'], resume: null });
  // fechar e reabrir (nova sessão): a conclusão continua lá, e repetir funciona
  closeTutorial();
  loadTutorialProgress();
  expect(T.done).toContain('primeiros');
  startTutorial('primeiros');
  expect(T.step).toBe(0);
  expect(T.finished).toBe(false);
});

it('fechar no meio guarda onde parou, pra continuar depois', () => {
  startTutorial('beat');
  nextTutorialStep();
  nextTutorialStep();
  closeTutorial();
  expect(T.open).toBe(false);
  loadTutorialProgress(); // como numa nova abertura do app
  expect(T.resume).toEqual({ track: 'beat', step: 2 });
  startTutorial(T.resume!.track, T.resume!.step);
  expect(T.open).toBe(true);
  expect(T.step).toBe(2);
});

it('parseProgress descarta lixo e passo fora da trilha', () => {
  expect(parseProgress(null)).toEqual({ done: [], resume: null });
  expect(parseProgress('não é json')).toEqual({ done: [], resume: null });
  expect(parseProgress(JSON.stringify({ done: ['voz', 'voz', 'inexistente'], resume: { track: 'nada', step: 1 } })))
    .toEqual({ done: ['voz'], resume: null });
  const p = parseProgress(JSON.stringify({ done: [], resume: { track: 'voz', step: 999 } }));
  expect(p.resume).toEqual({ track: 'voz', step: tutorialTrack('voz').steps.length - 1 });
});
