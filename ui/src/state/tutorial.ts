// Tutorial interativo em português, por cima do guia existente (state/guide.ts):
// quatro trilhas curtas, um passo de cada vez, em linguagem simples. Nada aqui
// substitui o guia original — a trilha "Primeiro beat" usa as etapas dele
// (bateria → melodia → montar → exportar) e as outras acompanham a pessoa no
// estúdio completo (gravar a voz, colar com os plugins GD).
//
// Cada passo pode apontar um controle real (`target`, um seletor CSS que a
// vista desenha com um anel) e pode avançar sozinho quando a ação de verdade
// acontece (`check`, conferido contra um retrato do projeto/transporte — nunca
// contra cliques). Passo sem `check` é manual: a pessoa lê, faz e aperta
// Continuar. Todo passo pode ser pulado, toda trilha pode ser repetida, e o
// progresso fica salvo neste computador (localStorage), para continuar depois.
import { createStore } from '../lib/reactive';

export type TutorialTrackId = 'primeiros' | 'beat' | 'voz' | 'colar';

/** A ação real que conclui um passo, conferida no retrato abaixo. */
export type TutorialCheck =
  | 'playing' | 'stopped'
  | 'guideDrums' | 'guideMelody' | 'guideArrange' | 'exported'
  | 'vozArmada' | 'contagemMonitor' | 'recArmado' | 'gravando' | 'vozClip'
  | 'mixerVoz' | 'fxPicker' | 'gdTune' | 'gdVocal' | 'gdSpace' | 'gdGlue' | 'gdMaster';

/** Um retrato simples do que o tutorial precisa saber do projeto e do
 *  transporte. Quem monta é a vista (views/Guide.tsx), a partir dos stores
 *  reais; aqui ele é só dados, para os checks serem testáveis sem o motor.
 *  `vozFx`/`masterFx` são os tipos de efeito (como texto) no canal da voz e
 *  no Master — os plugins GD entram como gdTune/gdVocal/gdSpace/gdGlue/gdMaster. */
export interface TutorialSnapshot {
  playing: boolean;
  rec: boolean;
  monitor: boolean;
  countIn: boolean;
  vozArmada: boolean;
  vozClip: boolean;
  mixerVoz: boolean;
  fxPicker: boolean;
  vozFx: string[];
  masterFx: string[];
  guideDrums: boolean;
  guideMelody: boolean;
  guideArrange: boolean;
  exported: boolean;
}

export const emptySnapshot = (): TutorialSnapshot => ({
  playing: false, rec: false, monitor: false, countIn: false,
  vozArmada: false, vozClip: false, mixerVoz: false, fxPicker: false,
  vozFx: [], masterFx: [],
  guideDrums: false, guideMelody: false, guideArrange: false, exported: false,
});

export interface TutorialStep {
  id: string;
  title: string;
  body: string;
  tip?: string;
  /** Seletor do controle real que o passo destaca com um anel. */
  target?: string;
  /** Sem check = passo manual (Continuar). Com check = avança na ação real. */
  check?: TutorialCheck;
  /** Atalho opcional que a vista oferece no cartão ("abrir pra mim"). */
  action?: 'mixerVoz' | 'mixerMaster';
  actionLabel?: string;
}

export interface TutorialTrack {
  id: TutorialTrackId;
  title: string;
  desc: string;
  steps: TutorialStep[];
  next?: TutorialTrackId;
}

export const TUTORIAL_TRACKS: TutorialTrack[] = [
  {
    id: 'primeiros',
    title: 'Primeiros passos',
    desc: 'Conheça a tela sem medo: tocar, parar e achar os painéis. Uns 2 minutos.',
    next: 'beat',
    steps: [
      {
        id: 'bem-vindo', title: 'Bem-vindo ao GD Studio',
        body: 'Você não precisa saber tudo de uma vez. Faça só o passo que está na tela — o tutorial avança quando você faz a ação de verdade.',
        tip: 'Pode fechar e voltar depois: seu progresso fica salvo. Pode pular qualquer passo.',
      },
      {
        id: 'play', title: 'Aperte o Play',
        body: 'Clique no botão de Play destacado, no topo da tela. A música começa a tocar.',
        tip: 'A tecla Espaço faz a mesma coisa.',
        target: '[data-act="play"]', check: 'playing',
      },
      {
        id: 'pare', title: 'Agora pare',
        body: 'Aperte Espaço de novo (ou o botão quadrado, ao lado do Play). A música para.',
        tip: 'Play e Espaço são o que você mais vai usar. Sem medo de apertar.',
        target: '[data-act="play"]', check: 'stopped',
      },
      {
        id: 'pat-song', title: 'PAT e SONG',
        body: 'PAT toca só o pattern (o pedacinho) que você está editando, em loop. SONG toca a música inteira, do jeito que está montada na playlist.',
        tip: 'Regra simples: fazendo o beat, PAT. Ouvindo a música pronta, SONG.',
        target: '.seg.patsong',
      },
      {
        id: 'bpm', title: 'BPM é a velocidade',
        body: 'O número destacado é o BPM: a velocidade da música. Arraste ele pra cima ou pra baixo, ou dê dois cliques e digite outro número.',
        tip: 'Não precisa mudar agora. Só saiba onde ele fica.',
        target: '.bpm',
      },
      {
        id: 'paineis', title: 'Os painéis principais',
        body: 'Estes botões abrem e fecham as janelas do estúdio: Playlist (a música montada), Piano Roll (as notas), Channel Rack (os sons do beat) e Mixer (os volumes e efeitos).',
        tip: 'Atalhos: F6 Channel Rack · F7 Piano Roll · F9 Mixer.',
        target: '.panelstrip',
      },
      {
        id: 'salvar', title: 'Salvar e desfazer',
        body: 'Ctrl+S salva o projeto. Errou alguma coisa? Ctrl+Z desfaz, quantas vezes precisar. Quase nada aqui é definitivo.',
        tip: 'Pronto: você já sabe se virar na tela. A próxima trilha faz seu primeiro beat.',
        target: '.tbmenus',
      },
    ],
  },
  {
    id: 'beat',
    title: 'Primeiro beat',
    desc: 'Faça um beat de trap do zero, com o guia: bateria, melodia, música e MP3.',
    next: 'voz',
    steps: [
      {
        id: 'ouvir-base', title: 'Ouça a base',
        body: 'O beat já vem com os sons prontos e uma base tocando. Aperte o Play do guia, no topo, e ouça o loop.',
        tip: 'O cartão do guia, à esquerda, mostra a tarefa da vez e marca ✓ quando você acerta.',
        target: '[data-testid="guide-play"]', check: 'playing',
      },
      {
        id: 'bateria', title: 'Monte a bateria',
        body: 'Clique nos quadradinhos que piscam na linha destacada. Cada quadradinho aceso é uma batida. Depois aperte Play e ouça seu ritmo.',
        tip: 'Errou um quadradinho? Clique nele de novo pra apagar. Travou? O botão "Preencher pra mim" do cartão ajuda.',
        target: '.rack', check: 'guideDrums',
      },
      {
        id: 'melodia', title: 'Desenhe a melodia',
        body: 'Aperte o botão de próximo no cartão do guia. Aí clique na grade do Piano Roll pra desenhar pelo menos 4 notas, e aperte Play pra ouvir.',
        tip: 'Não tem nota errada aqui: o guia mantém suas notas no tom da música.',
        target: '.roll', check: 'guideMelody',
      },
      {
        id: 'montar', title: 'Monte a música',
        body: 'Avance no cartão do guia. Na playlist, arraste os blocos pra música ficar mais longa e deixe um trecho sem bateria — é o respiro da música.',
        tip: 'Travou? "Preencher pra mim" monta uma versão pronta, e você ajusta depois.',
        target: '.plwrap', check: 'guideArrange',
      },
      {
        id: 'exportar', title: 'Exporte o MP3',
        body: 'Avance pra última etapa do guia e exporte sua música em MP3. É o arquivo que você manda pra qualquer pessoa ouvir.',
        target: '[data-testid="guide-next"]', check: 'exported',
      },
      {
        id: 'beat-pronto', title: 'Seu primeiro beat está pronto',
        body: 'Salve com Ctrl+S. Quando sair do guia pro estúdio completo, seu projeto vai junto — nada se perde.',
        tip: 'Quer cantar por cima desse beat? A próxima trilha mostra como gravar sua voz.',
      },
    ],
  },
  {
    id: 'voz',
    title: 'Gravar voz no beat',
    desc: 'Beat pronto, track Voz armada e contagem ligada. Aperte R, Espaço e cante.',
    next: 'colar',
    steps: [
      {
        id: 'voz-armada', title: 'Confira a track Voz',
        body: 'Use fones de ouvido, pra voz não vazar no microfone. Na playlist, a track "Voz" já está armada pra gravar: é o botãozinho vermelho aceso nela.',
        tip: 'Se o botão vermelho estiver apagado, clique com o botão direito na track Voz e escolha gravar nela.',
        target: '.lane .mini.r.on', check: 'vozArmada',
      },
      {
        id: 'contagem', title: 'Contagem e retorno ligados',
        body: 'O botão "1 BAR" dá um compasso de contagem antes de gravar, pra você entrar no tempo. O botão de fone (monitor) deixa você se ouvir enquanto canta.',
        tip: 'Os dois já vêm ligados nesta trilha. Se algum estiver apagado, clique nele.',
        target: '.tsw.count', check: 'contagemMonitor',
      },
      {
        id: 'apertar-r', title: 'Aperte R',
        body: 'Aperte a tecla R (ou clique no botão vermelho destacado, no topo). Isso arma a gravação: o GD Studio fica pronto pra captar sua voz.',
        target: '.tport .rec', check: 'recArmado',
      },
      {
        id: 'cantar', title: 'Espaço, contagem… e cante',
        body: 'Aperte Espaço. Ouça a contagem de um compasso e cante por cima do beat, sem parar no meio se errar uma palavra.',
        tip: 'Errou feio? Sem problema: pare, volte e grave de novo. Dá pra gravar quantas vezes quiser.',
        target: '[data-act="play"]', check: 'gravando',
      },
      {
        id: 'parar-clip', title: 'Pare e veja sua voz',
        body: 'Aperte Espaço pra parar. Sua voz aparece como um bloco (clip) na track Voz, na playlist.',
        tip: 'O clip não apareceu? Confira se o microfone certo está escolhido nas configurações de áudio e tente de novo.',
        target: '.plwrap', check: 'vozClip',
      },
      {
        id: 'ouvir-voz', title: 'Ouça de volta',
        body: 'Aperte Espaço e ouça sua voz junto com o beat. É assim que ela vai soar pra todo mundo — antes dos efeitos.',
        target: '[data-act="play"]', check: 'playing',
      },
      {
        id: 'voz-pronta', title: 'Voz gravada',
        body: 'Salve com Ctrl+S. Não gostou do take? Grave outro por cima: o GD Studio guarda as tentativas.',
        tip: 'Agora a parte boa: colar essa voz no beat com os plugins GD, na próxima trilha.',
      },
    ],
  },
  {
    id: 'colar',
    title: 'Colar a voz com plugins GD',
    desc: 'GD Tune, Vocal e Space na voz; GD Glue e Master no final. Um de cada vez.',
    steps: [
      {
        id: 'abrir-mixer', title: 'Abra o Mixer na track Voz',
        body: 'O Mixer é onde ficam o volume e os efeitos de cada som. Abra ele já no canal da sua voz, com o botão abaixo — ou aperte F9 e clique no canal da Voz.',
        tip: 'Ainda não gravou a voz? Faça a trilha anterior primeiro. Pode seguir mesmo assim pra conhecer o caminho.',
        action: 'mixerVoz', actionLabel: 'Abrir o Mixer na Voz pra mim', check: 'mixerVoz',
      },
      {
        id: 'slot-vazio', title: 'Clique num slot vazio de efeito',
        body: 'Ao lado dos canais fica a lista de efeitos do canal selecionado. Clique no slot vazio destacado ("+ Adicionar efeito") pra abrir a lista de efeitos.',
        target: '.fxchain .slot.addslot', check: 'fxPicker',
      },
      {
        id: 'gd-tune', title: 'Adicione o GD Tune',
        body: 'Na lista de efeitos, busque "GD Tune" e clique nele. Ele afina sua voz com suavidade, sem deixar robótico.',
        tip: 'Se ele não aparecer na lista, pule este passo e siga — dá pra voltar depois.',
        target: '.fxp-search', check: 'gdTune',
      },
      {
        id: 'gd-vocal', title: 'Adicione o GD Vocal',
        body: 'Clique de novo num slot vazio, busque "GD Vocal" e adicione. Ele limpa e encorpa a voz, pra ela ficar na frente do beat.',
        tip: 'A ordem importa: Tune primeiro, Vocal depois. É assim que a voz cola.',
        target: '.fxchain .slot.addslot', check: 'gdVocal',
      },
      {
        id: 'gd-space', title: 'Adicione o GD Space',
        body: 'Mais um slot vazio: busque "GD Space". Ele coloca a voz no mesmo "ambiente" do beat, com um eco/reverb na medida.',
        tip: 'Pouco é melhor: espaço demais afasta a voz. Comece discreto.',
        target: '.fxchain .slot.addslot', check: 'gdSpace',
      },
      {
        id: 'gd-glue', title: 'GD Glue no Master',
        body: 'Agora selecione o canal Master (o primeiro do Mixer) — ou use o botão abaixo. Num slot vazio dele, busque "GD Glue": ele cola voz e beat como uma coisa só.',
        target: '.fxchain .slot.addslot', check: 'gdGlue',
        action: 'mixerMaster', actionLabel: 'Mostrar o Master pra mim',
      },
      {
        id: 'gd-master', title: 'GD Master por último',
        body: 'Ainda no Master, adicione o "GD Master" num slot vazio. Ele dá o brilho e o volume final da música, sem estourar.',
        tip: 'Ele é sempre o último efeito da lista. Se não aparecer, pule e volte depois.',
        target: '.fxchain .slot.addslot', check: 'gdMaster',
      },
      {
        id: 'ouvir-colado', title: 'Ouça o resultado',
        body: 'Aperte Espaço e ouça: voz afinada, encorpada e colada no beat. Ajuste o volume do canal da Voz no Mixer até ela sentar bem na música.',
        tip: 'Salve com Ctrl+S. Você fez o caminho inteiro: beat, voz e cola. Repita as trilhas quando quiser.',
        target: '[data-act="play"]', check: 'playing',
      },
    ],
  },
];

export const tutorialTrack = (id: TutorialTrackId): TutorialTrack =>
  TUTORIAL_TRACKS.find(t => t.id === id)!;

/** O passo está concluído no retrato? Passo manual nunca conclui sozinho. */
export function stepDone(step: TutorialStep, snap: TutorialSnapshot): boolean {
  switch (step.check) {
    case undefined: return false;
    case 'playing': return snap.playing;
    case 'stopped': return !snap.playing;
    case 'guideDrums': return snap.guideDrums;
    case 'guideMelody': return snap.guideMelody;
    case 'guideArrange': return snap.guideArrange;
    case 'exported': return snap.exported;
    case 'vozArmada': return snap.vozArmada;
    case 'contagemMonitor': return snap.countIn && snap.monitor;
    case 'recArmado': return snap.rec;
    case 'gravando': return snap.rec && snap.playing;
    case 'vozClip': return snap.vozClip;
    case 'mixerVoz': return snap.mixerVoz;
    case 'fxPicker': return snap.fxPicker;
    case 'gdTune': return snap.vozFx.includes('gdTune');
    case 'gdVocal': return snap.vozFx.includes('gdVocal');
    case 'gdSpace': return snap.vozFx.includes('gdSpace');
    case 'gdGlue': return snap.masterFx.includes('gdGlue');
    case 'gdMaster': return snap.masterFx.includes('gdMaster');
  }
}

// ---- progresso salvo (neste computador, como o filtro de gravação) ----

export const TUTORIAL_KEY = 'gd.tutorial.v1';

export interface TutorialProgress {
  done: TutorialTrackId[];
  resume: { track: TutorialTrackId; step: number } | null;
}

const isTrackId = (v: unknown): v is TutorialTrackId =>
  TUTORIAL_TRACKS.some(t => t.id === v);

/** Lê o progresso salvo, descartando o que não fizer mais sentido (trilha
 *  desconhecida, passo fora da trilha, duplicado). */
export function parseProgress(raw: string | null): TutorialProgress {
  let v: { done?: unknown; resume?: { track?: unknown; step?: unknown } | null } | null = null;
  try { v = JSON.parse(raw ?? 'null'); } catch { /* ilegível: começa do zero */ }
  const done = Array.isArray(v?.done) ? [...new Set(v.done.filter(isTrackId))] : [];
  const r = v?.resume;
  const resume = r && isTrackId(r.track) && typeof r.step === 'number' && Number.isFinite(r.step)
    ? { track: r.track, step: Math.min(Math.max(0, Math.floor(r.step)), tutorialTrack(r.track).steps.length - 1) }
    : null;
  return { done, resume };
}

// ---- estado do tutorial aberto ----

interface TutorialState {
  open: boolean;
  track: TutorialTrackId | null;
  step: number;
  finished: boolean;
  minimized: boolean;
  done: TutorialTrackId[];
  resume: { track: TutorialTrackId; step: number } | null;
}

const [T, setT] = createStore<TutorialState>({
  open: false, track: null, step: 0, finished: false, minimized: false, done: [], resume: null,
});
export { T };

function save() {
  try {
    localStorage.setItem(TUTORIAL_KEY, JSON.stringify({ done: T.done, resume: T.resume } satisfies TutorialProgress));
  } catch { /* janela privada: o progresso dura só esta sessão */ }
}

/** Relê o progresso salvo (na abertura do app e nos testes). */
export function loadTutorialProgress() {
  let raw: string | null = null;
  try { raw = localStorage.getItem(TUTORIAL_KEY); } catch { /* sem storage */ }
  const p = parseProgress(raw);
  setT({ done: p.done, resume: p.resume });
}
loadTutorialProgress();

/** O que o passo atual já tinha quando a pessoa chegou nele: só avança
 *  sozinho na mudança de "não feito" pra "feito". Se já estava feito (a
 *  track Voz já armada, o plugin já no canal), o cartão mostra "já está
 *  feito" e a pessoa continua quando quiser — ninguém é pulado sem ler. */
let seen: { track: TutorialTrackId; step: number; done: boolean } | null = null;

export function startTutorial(track: TutorialTrackId, step = 0) {
  const at = Math.min(Math.max(0, step), tutorialTrack(track).steps.length - 1);
  seen = null;
  setT({ open: true, track, step: at, finished: false, minimized: false, resume: { track, step: at } });
  save();
}

/** Fecha o cartão guardando onde a pessoa parou (dá pra continuar depois). */
export function closeTutorial() {
  seen = null;
  setT({ open: false, minimized: false });
}

export function setTutorialMinimized(minimized: boolean) { setT('minimized', minimized); }

function finishTrack() {
  const track = T.track!;
  seen = null;
  setT({
    finished: true,
    done: T.done.includes(track) ? T.done : [...T.done, track],
    resume: T.resume?.track === track ? null : T.resume,
  });
  save();
}

/** Continuar / pular: avança um passo; no último, conclui a trilha. */
export function nextTutorialStep() {
  if (!T.open || !T.track || T.finished) return;
  if (T.step >= tutorialTrack(T.track).steps.length - 1) { finishTrack(); return; }
  seen = null;
  const step = T.step + 1;
  setT({ step, resume: { track: T.track, step } });
  save();
}

export function prevTutorialStep() {
  if (!T.open || !T.track || T.step <= 0) return;
  seen = null;
  const step = T.step - 1;
  setT({ step, finished: false, resume: { track: T.track, step } });
  save();
}

/** Pula direto pra um passo da lista (repetir um passo, ou adiantar). */
export function goTutorialStep(step: number) {
  if (!T.open || !T.track) return;
  seen = null;
  const at = Math.min(Math.max(0, step), tutorialTrack(T.track).steps.length - 1);
  setT({ step: at, finished: false, resume: { track: T.track, step: at } });
  save();
}

/** A vista chama a cada mudança do projeto/transporte: se o passo atual
 *  acabou de ser feito de verdade, avança sozinho. */
export function observeTutorial(snap: TutorialSnapshot) {
  if (!T.open || !T.track || T.finished) return;
  const step = tutorialTrack(T.track).steps[T.step];
  if (!step.check) return;
  const done = stepDone(step, snap);
  if (!seen || seen.track !== T.track || seen.step !== T.step) {
    seen = { track: T.track, step: T.step, done };
    return;
  }
  const was = seen.done;
  seen.done = done;
  if (!was && done) nextTutorialStep();
}
