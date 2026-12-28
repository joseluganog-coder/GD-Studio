# GD Studio — plano de etapas do fork

**GD Studio — criado por Gojeon.**
Baseado no Synkopa, de Michał Skibiński (miskibin), sob AGPL-3.0.
O código-fonte continua aberto sob a mesma licença; avisos e créditos do
projeto original são preservados.

Direção do Gojeon: dar a cara do GD Studio ao Synkopa, otimizar o que der
e **manter tudo que já tem nele** — nenhuma função removida ou quebrada.
Layout estilo FL Studio, quadrado e denso, sem cara de IA genérica.
Facilidade extrema: até uma porta fazer música.

## Baseline (antes do rebrand, commit 9c16591, Synkopa 0.9.69)

- UI (`pnpm --dir ui test`): 3.931 testes passaram, 8 falharam em 5
  arquivos (timeouts em testes de painel/Nebula/canal/MIDI sob carga
  paralela de compilação). Falhas pré-existentes, registradas sem máscara.
- Rust (`cargo test --workspace`): 1.582 testes passaram e 1 falhou
  antes da parada do Cargo — `dsp::filter::tests::the_filter_runs_far_faster_than_real_time`
  (teste de performance: 15× tempo real na CPU compartilhada lenta do
  ambiente, abaixo do limiar; falha ambiental pré-existente). Crates
  restantes executados em seguida para completar o baseline.

## Etapa 1 — Fork + identidade (fechada)

- [x] Rebrand: nome GD Studio, título, instalador, ícone quadrado,
      identifier próprio, updater nunca apontando para o Synkopa original.
- [x] Cores oficiais (#101014, #202029, #8657F5/#AC8BFF, #45D69A,
      #FF5368) e visual quadrado na UI e no canvas.
- [x] Português (pt-BR) como idioma padrão da interface (superfícies
      principais traduzidas; restante com fallback em inglês, a completar).
- [x] Tela Sobre com créditos: Gojeon como criador do GD Studio e
      Michał Skibiński (miskibin) pela base Synkopa, AGPL-3.0.
- [x] Fluxo "Gravar voz no beat" em destaque.
- [~] Tutorial interativo: guia existente mantido e card "Gravar voz no
      beat" em português; tradução completa das lições na Etapa 2.
- [x] CI do fork gerando instalador Windows (ASIO) documentada.
- [x] Testes depois do rebrand comparados ao baseline: UI 3.935
      passaram/6 falharam na suíte completa sob carga (baseline:
      3.931/8); as 6 foram reexecutadas isoladas e passaram (3 eram
      expectativas de nome Synkopa→GD Studio, corrigidas; resto flaky
      de timeout). Rust direcionado do app: 25/25.

## Etapa 2 — Diferenciais GD (fechada em 2026-12-27)

Commits `3fbaf76`–`a529c0a`. Verificação independente pós-commit:
testes Rust dos plugins GD 10/10, fixture do catálogo de efeitos 1/1,
`tsc --noEmit` limpo e build da UI (vite) aprovado em 8,55 s
(bundle inicial 3,72 MB/1,17 MB gzip, aviso apenas de chunk > 500 kB).
O teste real no Windows segue na Etapa 3, como já estava previsto.

- [x] Plugins nativos GD em Rust sobre o mixer existente, categoria
      "GD Studio — do Gojeon" no seletor de efeitos, presets em português:
      GD Glue (compressor de bus, mix paralela, filtro no detector),
      GD Vocal (corte de grave, gate, EQ 3 bandas, de-esser, compressor,
      saturação, ar), GD Space (reverb + delay no BPM + ducking),
      GD Master (limiter com teto) e GD Tune (autotune: tom, escala,
      velocidade, quantidade, nota detectada/corrigida nos medidores).
      DSP sem alocação no callback; testes determinísticos em
      `crates/engine/src/dsp/gd.rs`.
- [x] Tradução pt-BR completa: 5.066 de 5.443 chaves diferentes do
      inglês (93,1%; o restante é nome próprio/unidade/empréstimo
      consagrado) e 346/346 nomes de presets. Fallback em inglês, nunca
      em branco.
- [x] Tutorial interativo em português (4 trilhas, 28 passos: primeiros
      passos, primeiro beat, gravar voz no beat, colar a voz com plugins
      GD), sobre o guia original mantido, com destaque no controle real,
      avanço por ação real e progresso salvo.
- [x] Otimizações medidas: dicionário pt-BR e tutorial fora do caminho
      crítico de abertura (pt é chunk preguiçoso de ~303 KB, fora do
      bundle inicial de 3,72 MB/1,15 MB gzip medido); DSP GD sem alocação
      no callback. Nenhuma função do Synkopa removida.
- Testes da Etapa 2: UI completa 3.960 testes (3.959 na rodada cheia +
      1 expectativa de rótulo pt corrigida e verde isolada) contra
      baseline 3.931/8 falhas; Rust GD 11/11 direcionados; `tsc --noEmit`
      limpo; build da UI (vite) OK. Instalador Windows segue no CI da
      Etapa 1, ainda sem build Windows executado aqui.
- [ ] Teste real no Windows do Gojeon (Etapa 3): ouvir os plugins GD na
      voz dele, ASIO4ALL e VST3.

## Etapa 3 — Lançamento (atual)

- [~] Repositório público do fork e releases próprias. Gojeon liberou
      o GitHub em 2026-12-27 ("liberei") para gerar o instalador Windows
      no CI e criou o fork `joseluganog-coder/GD-Studio` a partir de
      `miskibin/synkopa` (head `9c16591`); todos os links do app, do
      updater e da release apontam para ele. O diff do GD sobe
      por snapshot de arquivos de texto; os ícones binários são
      regenerados no CI por `scripts/make-gd-icons.py`. Versão `0.9.69`
      mantida provisoriamente nesta primeira entrega.
      Bloqueio em 2026-12-27 20:41 -03: snapshot de 70 arquivos de
      texto (4,12 MiB) pronto e links corrigidos para GD-Studio
      (testes direcionados 8/8), mas a escrita foi recusada com
      `403 Resource not accessible by integration` ao criar a tree —
      o repositório GD-Studio ainda não está incluído na instalação
      do app Muse no GitHub (a leitura funciona por ele ser público).
      Falta o Gojeon incluir o GD-Studio na seleção de repositórios
      do app (ou "All repositories"); feito isso, o push e o CI
      seguem sem mudança de plano. Nada foi publicado.
      Nova tentativa em 2026-12-27 20:55 -03, após o Gojeon dizer
      "foi": mesmo 403 ao criar a tree, head remoto segue 9c16591,
      nada subiu. A inclusão ainda não valeu para a escrita — conferir
      na instalação do app se GD-Studio está selecionado e salvo, e
      se a permissão de escrita (Contents) está concedida.
      Terceira tentativa em 2026-12-27 20:57 -03, após o Gojeon
      conferir seleção, permissão de escrita e controle no Muse:
      mesmo `403 Resource not accessible by integration` ao criar a
      tree (POST /repos/joseluganog-coder/GD-Studio/git/trees), com a
      aprovação de escrita concedida e o conector conectado. Head
      remoto segue 9c16591; nada subiu, nenhum CI rodou. A escrita
      neste repositório continua fora do alcance da integração —
      próximo passo é o Gojeon confirmar na instalação do app
      (conta joseluganog-coder, "All repositories" ou GD-Studio
      selecionado e salvo, Contents read/write aceito) ou usar a
      rota manual de subir o snapshot pelo site do GitHub.
- [ ] Updater do GD Studio com chave própria. O endpoint já aponta
      para as releases do GD Studio, mas a `pubkey` em
      `app/tauri.conf.json` ainda é a herdada do Synkopa (conferido
      contra o commit `9c16591`): uma release do GD assinada com chave
      nova falharia na verificação dos clientes. Gerar o par de chaves
      do GD, guardar a privada como segredo do CI
      (`TAURI_SIGNING_PRIVATE_KEY`) e trocar a pública é decisão/ação
      do Gojeon — a chave privada não é gerada nem guardada aqui.
- [ ] Versão de lançamento: o app ainda carrega `0.9.69`, herdada do
      Synkopa; o número da primeira release do GD é decisão do Gojeon.
- [ ] Teste real no Windows do Gojeon: ASIO4ALL, VST3 dele, gravar voz
      e ouvir os plugins GD na voz dele.
- [x] README: link de issues apontando para o repositório do GD Studio
      (antes mandava o usuário para o repositório original); créditos
      AGPL ao Synkopa preservados.
