// O tutorial em português na tela: as trilhas no picker (sem remover o guia
// original), o cartão flutuante que avança na ação real, pular/fechar/continuar
// com progresso salvo, e o lançamento das trilhas de beat e de voz.
import { fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockBackend } from '../api/mock';
import { syncEngine } from '../test/engine';
import { nextTask, settle } from '../test/settle';

vi.mock('../ui/Confirm', () => ({ confirmUnsaved: async () => 'discard', confirmRecover: async () => 'later' }));

let mock: MockBackend;
let store: typeof import('../state/store');
let edit: typeof import('../state/edit');
let A: typeof import('../state/actions');
let ui: typeof import('../state/ui');
let guide: typeof import('../state/guide');
let tutorial: typeof import('../state/tutorial');
let GuidePicker: typeof import('./Guide').GuidePicker;
let TutorialOverlay: typeof import('./Guide').TutorialOverlay;

beforeEach(async () => {
  localStorage.clear();
  const backend = await import('../api/backend');
  mock = (await backend.getBackend()) as MockBackend;
  store = await import('../state/store');
  edit = await import('../state/edit');
  A = await import('../state/actions');
  ui = await import('../state/ui');
  guide = await import('../state/guide');
  tutorial = await import('../state/tutorial');
  ({ GuidePicker, TutorialOverlay } = await import('./Guide'));
  await syncEngine(mock, store, edit);
  tutorial.closeTutorial();
  tutorial.loadTutorialProgress();
  guide.openGuide();
  render(() => <><GuidePicker /><TutorialOverlay /></>);
  settle();
}, 60000); // o primeiro import do app inteiro pode demorar numa máquina ocupada
afterEach(() => { tutorial.closeTutorial(); settle(); });

const breathe = async (n = 6) => { for (let i = 0; i < n; i++) { await nextTask(); settle(); } };
const untilCard = async (texto: string) => {
  for (let i = 0; i < 80; i++) {
    await new Promise(r => setTimeout(r, 10));
    settle();
    if (screen.queryByTestId('tutorial-card')?.textContent?.includes(texto)) return;
  }
  throw new Error(`cartão do tutorial não chegou em "${texto}": ${screen.queryByTestId('tutorial-card')?.textContent ?? '(sem cartão)'}`);
};
const card = () => screen.getByTestId('tutorial-card');

describe('tutorial em português', () => {
  it('o picker mostra as quatro trilhas e mantém o guia original', () => {
    for (const id of ['primeiros', 'beat', 'voz', 'colar']) {
      expect(screen.getByTestId(`tutorial-${id}`)).toBeTruthy();
    }
    expect(document.body.textContent).toContain('Tutorial em português');
    expect(document.body.textContent).toContain('Primeiros passos');
    expect(document.body.textContent).toContain('Colar a voz com plugins GD');
    // o guia original continua: card da voz, gêneros, demo e estúdio completo
    expect(screen.getByTestId('guide-vocal-beat')).toBeTruthy();
    expect(screen.getByTestId('guide-genre-trap')).toBeTruthy();
    expect(screen.getByTestId('guide-genre-lofi')).toBeTruthy();
  });

  it('primeiros passos: continuar, pular, fechar e retomar onde parou', async () => {
    fireEvent.click(screen.getByTestId('tutorial-primeiros'));
    await breathe();
    expect(card().textContent).toContain('Passo 1 de 7');
    expect(card().textContent).toContain('Bem-vindo ao GD Studio');
    fireEvent.click(screen.getByTestId('tutorial-next'));
    settle();
    expect(card().textContent).toContain('Aperte o Play');
    fireEvent.click(screen.getByTestId('tutorial-skip')); // pulou o Play
    settle();
    expect(card().textContent).toContain('Passo 3 de 7');
    fireEvent.click(screen.getByLabelText(/Fechar o tutorial/));
    settle();
    expect(screen.queryByTestId('tutorial-card')).toBeNull();
    expect(tutorial.T.resume).toEqual({ track: 'primeiros', step: 2 });
    // o picker oferece continuar exatamente dali
    expect(screen.getByTestId('tutorial-resume-primeiros')).toBeTruthy();
    fireEvent.click(screen.getByTestId('tutorial-resume-primeiros'));
    await breathe();
    expect(card().textContent).toContain('Passo 3 de 7');
  });

  it('colar a voz: abre o Mixer pelo atalho e chega nos plugins GD', async () => {
    fireEvent.click(screen.getByTestId('tutorial-colar'));
    await breathe();
    expect(card().textContent).toContain('Abra o Mixer na track Voz');
    fireEvent.click(screen.getByTestId('tutorial-action'));
    await breathe();
    expect(ui.U.mixMin).toBe(false); // o Mixer abriu de verdade
    fireEvent.click(screen.getByTestId('tutorial-skip'));
    settle();
    fireEvent.click(screen.getByTestId('tutorial-skip'));
    settle();
    expect(card().textContent).toContain('Adicione o GD Tune');
    expect(card().textContent).toContain('GD Tune');
  });

  it('primeiro beat: usa o guia original e avança quando toca', async () => {
    fireEvent.click(screen.getByTestId('tutorial-beat'));
    await untilCard('Ouça a base');
    expect(guide.G.open).toBe(true);
    expect(guide.G.stage).toBe('drums'); // o guia original, na etapa da bateria
    expect(guide.G.genre).toBe('trap');
    ui.setU('playing', true); // apertou o Play (qualquer caminho conta)
    await breathe();
    expect(card().textContent).toContain('Monte a bateria');
    ui.setU('playing', false);
    await breathe();
  });

  it('gravar voz: beat pronto, Voz armada, R avança o passo', async () => {
    fireEvent.click(screen.getByTestId('tutorial-voz'));
    await untilCard('Confira a track Voz');
    const voz = store.S.project.tracks.find(x => x.name === 'Voz');
    expect(voz?.arm).toBe(true);
    expect(card().textContent).toContain('já está feito'); // não pula a leitura
    fireEvent.click(screen.getByTestId('tutorial-next'));
    settle();
    expect(card().textContent).toContain('Contagem e retorno ligados');
    fireEvent.click(screen.getByTestId('tutorial-next'));
    settle();
    expect(card().textContent).toContain('Aperte R');
    await A.toggleRec(); // a tecla R / o botão vermelho
    await syncEngine(mock, store, edit);
    await breathe();
    expect(card().textContent).toContain('Espaço, contagem');
    ui.setU('playing', true); // Espaço: gravando
    await breathe();
    expect(card().textContent).toContain('Pare e veja sua voz');
    ui.setU('playing', false);
    await A.toggleRec();
    await syncEngine(mock, store, edit);
  });
});
