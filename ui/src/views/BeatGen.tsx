// GD Studio — "Gerar um beat": escolhe o gênero, o BPM, o tom e a energia, e o GD
// monta um beat completo e editável (bateria, 808/baixo, acordes, melodia e arranjo
// na playlist) a partir das receitas de gênero (state/starter.ts). "Outra ideia"
// gera de novo com outra semente. Nada de áudio fechado: são patterns e clips normais,
// um passo de desfazer, prontos pra gravar a voz por cima.
import { For, Show } from 'solid-js';
import { t } from '../lib/i18n';
import { NOTE_NAMES } from '../lib/pitch';
import { createSignal } from '../lib/reactive';
import { beatGenerate } from '../state/actions';
import { STYLES, starterStyle, type StarterId } from '../state/starter';
import { DialogBoundary } from '../ui/PanelBoundary';
import { modal } from '../ui/modal';

const [beatGenOpen, setBeatGenOpen] = createSignal(false);
export const openBeatGen = () => setBeatGenOpen(true);
export const closeBeatGen = () => setBeatGenOpen(false);

const GENRE_LABEL: Record<StarterId, string> = { trap: 'Trap', funk: 'Funk', boombap: 'Boom bap', lofi: 'Lo-Fi' };
const newSeed = () => Math.floor(Math.random() * 100000);

export function BeatGen() {
  return (
    <Show when={beatGenOpen()}>
      <DialogBoundary name="Gerar um beat" close={closeBeatGen}>
        <BeatGenDialog />
      </DialogBoundary>
    </Show>
  );
}

function BeatGenDialog() {
  const [genre, setGenre] = createSignal<StarterId>('funk');
  const [bpm, setBpm] = createSignal(starterStyle('funk').bpm);
  const [key, setKey] = createSignal(starterStyle('funk').key);
  const [minor, setMinor] = createSignal(true);
  const [energy, setEnergy] = createSignal(70);
  const [busy, setBusy] = createSignal(false);
  const [made, setMade] = createSignal(false);
  const pickGenre = (id: StarterId) => {
    setGenre(id);
    const s = starterStyle(id);
    setBpm(s.bpm);
    setKey(s.key);
    setMinor(s.scale === 2);
  };
  const generate = async (again: boolean) => {
    if (busy()) return;
    setBusy(true);
    try {
      const ok = await beatGenerate(genre(), {
        bpm: bpm(), key: key(), scale: minor() ? 2 : 1, energy: energy() / 100,
      }, newSeed(), again);
      if (ok) setMade(true);
    } finally { setBusy(false); }
  };
  return (
    <div class="overlay" onPointerDown={closeBeatGen}>
      <div class="dialog upddlg beatdlg" role="dialog" aria-label="Gerar um beat" ref={el => modal(el, { close: closeBeatGen })} onPointerDown={e => e.stopPropagation()}>
        <div class="hd"><span>Gerar um beat</span><button aria-label={t('d.upd.btn.close')} onClick={closeBeatGen}>×</button></div>
        <p class="dlgtext">Escolha o gênero e aperte gerar: bateria, 808, acordes, melodia e arranjo prontos e editáveis, pra gravar sua voz por cima.</p>
        <div class="beatgen-genres" role="group" aria-label="Gênero">
          <For each={STYLES}>{s => (
            <button class={'smallbtn sk-gen' + (genre() === s.id ? ' primary' : '')} aria-pressed={genre() === s.id ? 'true' : 'false'}
              data-testid={`beatgen-genre-${s.id}`} disabled={busy()} onClick={() => pickGenre(s.id)}>
              <b>{GENRE_LABEL[s.id]}</b>
              <span class="sk-desc">{s.bpm} BPM · {NOTE_NAMES[s.key]} {s.scale === 2 ? 'menor' : 'maior'}</span>
            </button>
          )}</For>
        </div>
        <label class="beatgen-row">
          <span>BPM <b>{bpm()}</b></span>
          <input type="range" min="60" max="180" step="1" value={bpm()} disabled={busy()}
            onInput={e => setBpm(Number(e.currentTarget.value))} />
        </label>
        <div class="beatgen-row">
          <span>Tom</span>
          <select value={key()} disabled={busy()} onChange={e => setKey(Number(e.currentTarget.value))} aria-label="Tom">
            <For each={NOTE_NAMES}>{(n, i) => <option value={i()}>{n}</option>}</For>
          </select>
          <select value={minor() ? 'menor' : 'maior'} disabled={busy()} onChange={e => setMinor(e.currentTarget.value === 'menor')} aria-label="Escala">
            <option value="menor">menor</option>
            <option value="maior">maior</option>
          </select>
        </div>
        <label class="beatgen-row">
          <span>Energia <b>{energy()}%</b></span>
          <input type="range" min="0" max="100" step="5" value={energy()} disabled={busy()}
            onInput={e => setEnergy(Number(e.currentTarget.value))} />
        </label>
        <Show when={made()}>
          <p class="dlgtext" role="status">Beat pronto na playlist — aperte Espaço pra ouvir. Não curtiu? "Outra ideia" gera um novo na hora.</p>
        </Show>
        <div class="dlgfoot">
          <button class="smallbtn" data-testid="beatgen-again" disabled={busy() || !made()} onClick={() => void generate(true)}>Outra ideia</button>
          <button class="smallbtn primary" data-testid="beatgen-generate" data-autofocus disabled={busy()} onClick={() => void generate(false)}>
            {busy() ? 'Gerando…' : 'Gerar beat'}
          </button>
        </div>
      </div>
    </div>
  );
}
