// O gerador de beat tem botão visível e rotulado na barra superior (antes só existia
// escondido no Guia, e o Gojeon não achou): clicar abre o diálogo "Gerar um beat".
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@solidjs/testing-library';
import type { MockBackend } from '../api/mock';
import { syncEngine } from '../test/engine';
import { settle } from '../test/settle';

vi.mock('../ui/Confirm', () => ({ confirmUnsaved: async () => 'discard', confirmRecover: async () => 'later' }));

beforeEach(async () => {
  const backend = await import('../api/backend');
  const mock = (await backend.getBackend()) as MockBackend;
  await syncEngine(mock, await import('../state/store'), await import('../state/edit'));
}, 30000);

describe('Toolbar beat generator button', () => {
  it('is visible with its name and opens the beat generator dialog', async () => {
    const { Toolbar } = await import('./Toolbar');
    const { BeatGen, closeBeatGen } = await import('./BeatGen');
    closeBeatGen();
    const { unmount } = render(() => (<><Toolbar /><BeatGen /></>));
    await settle();
    const btn = document.querySelector<HTMLElement>('[data-testid="toolbar-beatgen"]');
    expect(btn).toBeTruthy();
    expect(btn!.textContent).toContain('Gerar um beat');
    expect(document.querySelector('.beatdlg')).toBeFalsy();
    fireEvent.click(btn!);
    await settle();
    const dlg = document.querySelector('.beatdlg');
    expect(dlg).toBeTruthy();
    expect(dlg!.querySelector('[data-testid="beatgen-generate"]')).toBeTruthy();
    closeBeatGen();
    unmount();
  }, 30000);
});
