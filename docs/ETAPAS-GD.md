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
      Quarta tentativa em 2026-12-27 20:58 -03, a pedido do Gojeon
      ("tenta subir de novo"): snapshot de 70 arquivos/4.326.142
      bytes validado, aprovação de escrita concedida e o mesmo
      `403 Resource not accessible by integration` ao criar a tree.
      Head remoto confirmado em 9c16591 depois da tentativa; nada
      subiu, nenhum CI rodou. A rota manual (upload pelo site com
      o pacote gd-studio-snapshot.zip) segue como caminho certo.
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

### CI do fork — rodadas de 2026-12-27 (noite)

- Upload manual do Gojeon confirmado; CI #1 falhou (fmt + URLs antigas),
  correção local `98f4ba9` subida por ele em 6 commits (head `4c42c54`,
  22:23–22:25 -03). CI #2–#6/Browser demo #2–#5 cancelados ou falhos nos
  commits intermediários (upload parcial); Release #3–#8 ignorados.
- CI #7 (head): fmt, UI unit, workspace Linux/Windows e build UI verdes;
  falhou em clippy (3 erros no `gd.rs`: doc overindent + closures
  redundantes), e2e esperando textos "Synkopa" (keymap, crash dialog ×2)
  e smoke do instalador Windows (ProgId trocado p/ `GDStudio.Project`
  no rebrand, hook NSIS e script de teste ainda em `WAVE.Project`).
  Browser demo falhou no deploy SSH para o servidor do Synkopa original:
  o `web-demo.yml` local (só manual) ainda não subiu, idem pages,
  release-stats, linux-smoke e macos.
- Correção preparada localmente: clippy limpo no workspace inteiro,
  `cargo fmt --check` OK, testes GD 10/10, e2e alinhado aos textos
  "GD Studio", hook NSIS + script no ProgId novo (com `.gd` coberto).
  Pacote `gd-studio-ci-fix2.zip` (5 arquivos corrigidos + 5 workflows)
  para upload manual do Gojeon; e2e e smoke Windows só o CI confirma.
- Upload do fix2 confirmado (head remoto `0fbc392`, 23:09 -03).
  CI #11 em execução às 23:38 -03 sem nenhum job falhado: e2e
  Playwright verde (137 + 138 testes, antes falhava nos textos
  "Synkopa"), clippy/fmt/UI unit/workspace Linux+Windows verdes;
  restavam o smoke do instalador Windows (rodando desde 23:21) e o
  build ASIO + instalador. Release #12 ignorado (skipped).
- Browser demo #9 falhou no passo Deploy (SSH `Permission denied`
  para o servidor do Synkopa original — nada foi publicado lá).
  Causa confirmada lendo os arquivos remotos: `pages.yml`,
  `release-stats.yml` e `web-demo.yml` no GitHub ainda são as
  versões do upstream (disparo em push/cron), ou seja, esses 3
  workflows do pacote fix2 não entraram no upload. `linux-smoke.yml`
  e `macos.yml` remotos já conferem com o local. Risco se ficarem:
  demo tentando deploy a cada push, site publicando no Pages e o
  cron diário do release-stats (retenção que apaga releases antigas).
  Pacote `gd-studio-ci-fix3.zip` (só esses 3 workflows, idênticos ao
  HEAD local) preparado para upload manual do Gojeon.
- CI #11 (head remoto `0fbc392`, disparado 23:09 -03) **concluído com
  sucesso** em 33m38s (verificado em 2026-12-28 00:05 -03): todos os
  jobs verdes, incluindo o smoke do instalador Windows em VM limpa
  (21m22s) e o build ASIO + instalador. É a primeira compilação
  completa verde do fork no CI. Release #12 segue ignorado (skipped)
  porque o commit não trazia `[release]` na mensagem — comportamento
  esperado do `release.yml`; nenhuma release publicada ainda.
  Próximo passo do Gojeon: subir o pacote `gd-studio-ci-fix3.zip`
  (pages/release-stats/web-demo) e, quando quiser o instalador,
  disparar a Release (commit final com `[release]` na mensagem ou
  "Run workflow" manual em Actions → Release; o verify exige o CI
  verde do mesmo commit, condição já satisfeita no `0fbc392`).
  Decisões dele que seguem abertas: número da primeira release
  (hoje `0.9.69` provisório), chave própria do updater e teste no
  Windows (ASIO4ALL, VST3, gravar voz no beat, plugins GD, tutorial).
- Auditoria de prontidão da release (2026-12-28 00:34 -03): head remoto
  segue `0fbc392`, sem upload novo. Achado: disparar a Release agora
  publicaria as notas do Synkopa 0.9.69 (seção do `CHANGELOG.md` ainda
  era a do upstream), sem mencionar o GD Studio. Corrigido localmente:
  seção 0.9.69 abre com os diferenciais GD (plugins GD, pt-BR padrão,
  tutorial, gravar voz no beat, `.gd`) e mantém as notas da base
  Synkopa atribuídas abaixo; script `changelog-section.mjs` conferido
  e teste `changelog.test.ts` 15/15. Pacote único
  `gd-studio-ci-fix4.zip` (3 workflows do fix3 + `CHANGELOG.md`) para
  um só upload manual do Gojeon; depois do CI verde no novo head, a
  Release pode ser disparada (verify exige CI verde do mesmo commit).
  O verify do disparo manual (`workflow_dispatch` na main) aceita o CI
  de push do mesmo SHA, então o caminho de um clique está correto.
- Release #13 disparada manualmente pelo Gojeon em 2026-12-28 00:07 -03
  (`workflow_dispatch`, main, `0fbc392`): verify verde em 3s e, às
  00:39 -03, matrix de build ainda em fila (0/3: Windows ASIO/NSIS,
  Linux, macOS), nenhuma release publicada. Como o commit é anterior à
  correção do `CHANGELOG.md`, as notas dessa release ainda são as da
  base Synkopa 0.9.69; a seção GD corrigida entra no pacote fix4 para
  a próxima. Browser demo e Release statistics constam Disabled no
  Actions e o Pages não tem execuções.
- Release #13 (verificado em 2026-12-28 01:09 -03): build Windows
  ASIO/NSIS concluído com sucesso (38m25s) e a release **v0.9.69 foi
  publicada** às 00:45 -03 com o instalador
  `GD.Studio_0.9.69_x64-setup.exe` (186 MB) — primeiro instalador
  Windows do GD Studio. Na leitura, o build Linux ainda rodava
  (desde 00:46), o macOS estava em fila e o job `updater-assets`
  pendente; nenhum job falhado. Head remoto segue `0fbc392` (fix4
  ainda não subiu), então as notas dessa release são as da base
  Synkopa 0.9.69; a seção GD corrigida entra na próxima. Próximo
  passo do Gojeon: baixar o instalador da release v0.9.69 e testar
  no Windows (ASIO4ALL, VST3, gravar voz no beat, plugins GD,
  tutorial); depois subir o pacote fix4 quando quiser. Decisões
  abertas dele: número da primeira release própria, chave do
  updater.
- Release #13 (verificado em 2026-12-28 01:35 -03): build Linux
  concluído com sucesso (24m16s) e pacotes publicados na release
  v0.9.69 às 01:09–01:10 -03 (`GD.Studio_0.9.69_amd64.deb` 208 MB,
  `GD.Studio-0.9.69-1.x86_64.rpm` 208 MB,
  `GD.Studio_0.9.69_amd64.AppImage` 278 MB), junto do instalador
  Windows (186 MB, 1 download). Build macOS ainda em execução
  (25m43s decorridos na leitura) e `updater-assets` aguardando;
  nenhum job falhado (só 2 avisos de depreciação do Node.js 20).
  Nenhuma execução nova posterior à Release #13 e head remoto segue
  `0fbc392` (fix4 ainda não subiu). Próxima verificação pega o
  resultado final de macOS/updater-assets.
- Release #13 **concluída com sucesso** (1h30m45s, verificada em
  2026-12-28 02:04 -03): verify 3s, Windows ASIO/NSIS 38m25s, Linux
  24m16s, macOS 27m36s, todos verdes; `updater-assets` skipped (sem
  chave de assinatura própria ainda, esperado — nenhum
  `latest.json`/`.sig` na release). Release v0.9.69 publicada com 8
  assets: instalador Windows 186 MB, deb/rpm 208 MB, AppImage 278 MB,
  dmg aarch64 205 MB, app.tar.gz 204 MB + source zip/tar.gz.
  Compilação completa da Etapa 3 aprovada; restam os bloqueios do
  Gojeon: teste no Windows, número da primeira release própria, chave
  do updater e upload do pacote de correção.
- Auditoria de links (2026-12-28 02:34 -03, sem compilação nova no CI
  e head remoto segue `0fbc392`): backend web e mock de updates ainda
  abriam issues/releases no repositório do Synkopa original; corrigidos
  para o `REPO_URL` do GD Studio (`ui/src/api/webBackend.ts`,
  `ui/src/api/mockUpdates.ts`), `tsc --noEmit` limpo e testes
  direcionados 23/23. Links sem equivalente GD (docs, Discord,
  DeepWiki, web_reports) seguem como estão, aguardando decisão do
  Gojeon. Pacote `gd-studio-ci-fix5.zip` (fix4 + esses 2 arquivos)
  substitui o fix4 para o próximo upload manual.

- Auditoria do caminho assinado (2026-12-28 03:04 -03, sem compilação
  nova no CI — execução mais recente segue a Release #13 verde e head
  remoto segue `0fbc392`): a action `windows-signed-build` e as
  configurações `.signpath/` ainda procuravam o instalador
  `Synkopa_<versão>_x64-setup.exe` e `product-name="Synkopa"`, o que
  quebraria o build assinado se ele fosse ativado; corrigidos para
  `GD Studio_<versão>_x64-setup.exe` / "GD Studio", junto de nomes e
  URL do updater em `docs/releasing.md`. Ressalva registrada em
  `docs/code-signing.md`: organization ID e `project-slug: synkopa`
  ainda são da organização SignPath do Synkopa original — não ativar
  a assinatura nem o teste até o GD Studio ter organização/projeto
  próprios no SignPath Foundation (decisão/cadastro do Gojeon).
  Pacote `gd-studio-ci-fix6.zip` substitui o fix5 para o próximo
  upload manual.

- Auditoria da Community Store (2026-12-28 03:34 -03, sem compilação
  nova no CI — execução mais recente segue a Release #13 verde e head
  remoto segue `0fbc392`): a loja online está desligada porque
  `app/resources/community/catalog.pub` ainda é a chave piloto do
  Synkopa, e nesse estado nada é buscado. Armadilha registrada em
  comentário em `app/src/community_store.rs`: `COMMUNITY_INDEX_URL`
  ainda aponta para o índice do Synkopa original
  (`miskibin.github.io/synkopa/...`); ao trocar a chave por uma do GD
  Studio, a URL precisa trocar junto para um índice publicado pelo GD,
  senão a loja buscaria o catálogo do projeto original. O catálogo
  `awesome-free-vst` da Plugin Store é de terceiros e segue como está.
  `cargo fmt --check` limpo e `cargo check -p wave-app --lib` verde
  (2m11s). Pacote `gd-studio-ci-fix7.zip` substitui o fix6 para o
  próximo upload manual.

- Auditoria de identidade apresentada a terceiros (2026-12-28 04:04 -03,
  sem compilação nova no CI — execução mais recente segue a Release #13
  verde e head remoto segue `0fbc392`): o app ainda se apresentava como
  "Synkopa" para plugins CLAP (nome/vendor/URL `synkopa.org`) e VST3
  (`HOST_NAME`), para o sistema MIDI (cliente/porta de saída), no título
  da janela principal (sobrescrevia o "GD Studio" do `tauri.conf.json`),
  nos diálogos de abrir/salvar projeto ("Synkopa project"), no título
  padrão do MIDI exportado, nas mensagens "not a Synkopa project", no
  HELP da CLI (que ainda linkava a doc do repositório original) e no
  título/instruções do servidor MCP. Tudo corrigido para GD Studio,
  mantendo compatibilidade: extensão `.synkopa`, alias de CLI `synkopa`,
  nomes de ferramentas MCP `synkopa_*` e os instrumentos Synkopa
  Instruments/Amber (conteúdo da base, com crédito) não mudaram.
  `cargo fmt --check` limpo, teste do nome do host VST3 1/1,
  `project_zip` 7/7 e `cargo check` de clap/midi-in/midi-out/cli/app
  verde. Pacote `gd-studio-ci-fix8.zip` substitui o fix7 para o próximo
  upload manual.

- Auditoria de mensagens ao usuário (2026-12-28 04:34 -03, sem
  compilação nova no CI — head remoto segue `0fbc392`): pontas do
  Patcher, erros de preset/cadeia FX, slot community, relatório de
  crash, biblioteca padrão e avisos de plugin ainda diziam "Synkopa";
  corrigidos para GD Studio mantendo nomes de kits/instrumentos da
  base (crédito). Pacote `gd-studio-ci-fix9.zip` substitui o fix8.
- Auditoria de destinos externos (2026-12-28 05:04 -03, sem
  compilação nova no CI — head remoto segue `0fbc392`): achado
  crítico — o "Reportar bug" do app desktop ainda enviava texto e
  captura de tela para o servidor da demo do Synkopa original
  (`synkopa.vps3.simafri.cloud/report`), que abriria issue no
  repositório original. Como o GD Studio não tem servidor de
  relatórios próprio, `REPORT_URL` ficou vazio e o botão de enviar
  passou a abrir o formulário de issue do repositório GD Studio
  (rota que já existia, com captura/texto pela área de
  transferência); o servidor de relatórios (`web_reports.rs`) passou
  a apontar para `joseluganog-coder/GD-Studio`. O workflow
  `web-demo.yml` foi desabilitado (`if: false`) e perdeu o ID de
  analytics Umami do Synkopa — todos os alvos dele (servidor, IDs,
  segredos) ainda são do projeto original; só reativar com servidor
  e contas próprios do GD. Página de privacidade da demo alinhada
  ao GD Studio. Na mesma rodada, mensagens visíveis restantes
  (prompt do Ask AI, título de janela destacada, erros de
  plugin/MIDI/loja, mensagens da demo web, título padrão da
  partitura e nomes de exportação, incluindo tirar `.gd` do nome)
  passaram a dizer GD Studio; guia/Discord/DeepWiki seguem os do
  Synkopa por não haver equivalente GD (decisão do Gojeon), com o
  prompt do Ask AI explicando que o GD é fork. Testes: `tsc`
  limpo, vitest direcionado 32/32, `cargo fmt --check` limpo e
  `cargo check -p wave-app --lib` verde; e2e de reporte reescrito
  para o fluxo GD (sem POST a servidor algum), confirmação no CI
  após upload. Pacote `gd-studio-ci-fix10.zip` substitui o fix9.
- Auditoria de superfícies de distribuição (2026-12-28 05:34 -03, sem
  compilação nova no CI — execução mais recente segue a Release #13
  verde e head remoto segue `0fbc392`): a política pública de
  assinatura (`CODE_SIGNING_POLICY.md`) ainda descrevia o Synkopa
  (instalador `Synkopa_...`, releases/issues e aprovador do projeto
  original) — agora descreve o GD Studio, com crédito a Gojeon e à
  base Synkopa/AGPL, e diz com verdade que a assinatura só começa com
  organização/projeto SignPath próprios do GD (até lá, Windows sai sem
  assinatura). O plugin de agente (marketplace, `plugin.json`, skills
  e `docs/cli.md`) mandava instalar de `miskibin/synkopa` e se
  apresentava como Synkopa — agora aponta para
  `joseluganog-coder/GD-Studio` e se apresenta como GD Studio,
  mantendo os identificadores de compatibilidade (`synkopa`,
  `synkopa_*`, alias de CLI). `glama.json` trocou o mantenedor para a
  conta do repositório GD. E o servidor de relatórios tinha como URL
  pública padrão a do servidor do Synkopa original para o link da
  captura — padrão removido: sem `SYNKOPA_REPORTS_URL` configurada, a
  issue sai sem link de captura, nunca apontando para o servidor
  original. Instrumentos da base (Synkopa Amber/Instruments, vendor e
  URL originais) seguem como crédito ao conteúdo herdado. JSONs
  validados, `cargo fmt --check` limpo e
  `cargo check -p wave-app --lib` verde. Pacote
  `gd-studio-ci-fix11.zip` substitui o fix10 para o próximo upload
  manual.
- Auditoria das ferramentas de release (2026-12-28 06:04 -03, sem
  compilação nova no CI — head remoto segue `0fbc392`, fix11 ainda não
  subiu): `scripts/release-admin.mjs` tinha como repositório padrão
  (sem `GITHUB_REPOSITORY`) o `miskibin/synkopa` original — rodar a
  retenção/estatísticas na mão apontaria para o projeto errado; agora
  o padrão é `joseluganog-coder/GD-Studio` e o README de estatísticas
  diz GD Studio. `release-thanks.mjs` excluía só o `miskibin` dos
  agradecimentos (o Gojeon seria agradecido na própria release);
  agora exclui `joseluganog-coder` e mantém o autor da base. O
  `.coderabbit.yaml` ignorava PRs do mantenedor original em vez dos
  do Gojeon — corrigido. Template de notas de release apontava o raw
  para o repositório original — corrigido. Dependência registrada em
  comentário nos três crates de modelo (`stems`, `structure`,
  `cleanup`): os modelos de IA ainda baixam das releases do Synkopa
  original; espelhar nas releases do GD (mesmos bytes/sha256) é
  decisão/upload do Gojeon — até lá a URL fica, senão o download
  quebra. `node --check` nos dois scripts, `people()` conferido
  (mantenedores/bots fora) e `cargo fmt --check` limpo. Pacote
  `gd-studio-ci-fix12.zip` substitui o fix11 para o próximo upload
  manual.
- Auditoria de site/documentação pública (2026-12-28 06:34 -03, sem
  compilação nova no CI — head remoto segue `0fbc392`, fix12 ainda não
  subiu): achado de risco — `site/` continua sendo o site do Synkopa
  original (marca, canonical/OG para `miskibin.github.io/synkopa`,
  números de performance medidos no Synkopa, Discord e links do
  projeto original em 34 arquivos). O workflow `pages.yml` local já é
  só manual (`workflow_dispatch`), mas dispará-lo publicaria a página
  do projeto errado sob o repositório do GD; aviso explícito no topo
  do workflow: não disparar antes de rebrandear `site/` (decisão do
  Gojeon — os números/claims do site são do Synkopa e não podem ser
  reatribuídos ao GD sem nova medição). Na mesma rodada,
  `FEATURES.md` passou a se apresentar como GD Studio (crédito a
  Gojeon + base Synkopa/AGPL, plugins GD, pt-BR padrão e tutorial na
  introdução; linha de idiomas agora inclui pt-BR) e o README deixou
  de chamar o site do Synkopa de "website" do GD (agora atribuído ao
  projeto base, com a verdade de que o GD ainda não tem site próprio);
  FAQ de venda de música agora fala do GD Studio. Pacote
  `gd-studio-ci-fix13.zip` substitui o fix12 para o próximo upload
  manual.
- Auditoria de documentos de contribuição (2026-12-28 07:04 -03, sem
  compilação nova no CI — head remoto segue `0fbc392`, fix13 ainda não
  subiu): `CONTRIBUTING.md` ainda se intitulava "Contributing to
  Synkopa" e atribuía a licença ao Synkopa; `AGENTS.md` apresentava o
  produto como Synkopa; `THIRD_PARTY_NOTICES.md` dizia que o Synkopa é
  o licenciado, o que relinka o LAME, o que embarca a biblioteca padrão,
  baixa os instrumentos sob demanda e embute o musetric. Corrigidos
  para GD Studio com crédito a Gojeon e à base Synkopa/AGPL; edições
  históricas de samples e nomes de instrumentos da base mantidos como
  crédito. Templates/workflows do GitHub conferidos: restantes são
  compatibilidade (`synkopa` CLI/env), instrumentos da base ou a demo
  desabilitada. Pacote `gd-studio-ci-fix14.zip` substitui o fix13 para
  o próximo upload manual.
- Auditoria de atribuição do guia e scripts do site (2026-12-28 07:34
  -03, sem compilação nova no CI — head remoto segue `0fbc392`, fix14
  ainda não subiu): a dica do botão "Guia do usuário" no Sobre dizia
  que abria o guia do GD Studio, mas abre o guia do Synkopa
  (`DOCS_URL`); corrigida nos 5 idiomas afetados (en/pt/de/es/ru; o
  polonês já dizia Synkopa) para atribuir ao projeto base e dizer que
  o GD ainda não tem site de guia. No README, "Synkopa installs a
  synkopa command" virou GD Studio instalando `gd-studio` (alias
  `synkopa` mantido), e os links do guia e do trap beat passaram a ser
  atribuídos ao projeto base. Os scripts `generate_sitemaps.py` e
  `update-doc-navigation.py` gerariam sitemap/navegação para o site do
  Synkopa sem aviso — aviso explícito de não rodar antes do rebrand de
  `site/` (decisão do Gojeon), igual ao `pages.yml`. Dependência
  registrada em `scripts/keys-kits.mjs`: os samples da celesta ainda
  baixam das releases do Synkopa original, como os modelos de IA;
  espelhar nas releases do GD é decisão/upload do Gojeon. `tsc
  --noEmit` limpo, vitest About/askLink 16/16, sintaxe dos scripts
  conferida. Pacote `gd-studio-ci-fix15.zip` substitui o fix14 para o
  próximo upload manual.
- Auditoria da demo web e medições (2026-12-28 08:04 -03, sem compilação
  nova no CI — head remoto segue `0fbc392`, fix15 ainda não subiu):
  a demo no navegador apresentava o site do Synkopa como "Site do GD
  Studio" e creditava "Hospedagem patrocinada por Simafri" (patrocínio
  da demo do projeto original) no aviso inicial, nas Configurações e na
  tela pequena, que ainda compartilhava com título "Synkopa" e tinha
  botão para o site original. Como o GD Studio não tem site nem
  patrocinador, a linha foi removida (chaves i18n removidas nos 6
  idiomas) e o título de compartilhamento virou GD Studio. O deploy da
  demo (`deploy/web-demo/`) tinha como domínio padrão o servidor do
  Synkopa original — agora `DEMO_DOMAIN` é obrigatório e sem ele a
  validação falha, com aviso de não rodar o `setup.sh` antes de o GD
  ter servidor próprio (decisão do Gojeon). Medições futuras não saem
  mais rotuladas como Synkopa (`perf/metrics.mjs`, `perf/realworld/
  table.py`); o baseline e as rodadas datadas seguem atribuídos ao
  Synkopa, sem reatribuir números. `BUILDING.md` corrigido (CLI
  `gd-studio`, `site/` ainda do projeto base e não publicado). `tsc
  --noEmit` limpo, vitest SmallScreen/i18n 42/42, sintaxe de
  metrics/table/setup conferida. Pacote `gd-studio-ci-fix16.zip`
  substitui o fix15 para o próximo upload manual.
- Auditoria de comunidade/patrocínio (2026-12-28 08:34 -03, sem
  compilação nova no CI — head remoto segue `0fbc392`, fix16 ainda não
  subiu): a dica do botão Discord (Guia e Atualizações) dizia
  "comunidade do GD Studio", mas o link é o Discord do Synkopa
  original — corrigida nos 5 idiomas afetados (en/pt/de/es/ru; o
  polonês já dizia Synkopa) para atribuir ao projeto base e dizer que
  o GD ainda não tem Discord próprio (criar um é decisão do Gojeon).
  No README, o patrocínio de hospedagem da Simafri e o badge do Glama
  apareciam como se fossem do GD Studio — agora atribuídos ao projeto
  base, com a verdade de que o GD ainda não tem hospedagem patrocinada,
  demo pública nem listagem no Glama próprios. O instrumento Synkopa
  Amber (vendor/URL do projeto base) segue como crédito ao conteúdo
  herdado. `tsc --noEmit` limpo, vitest i18n/Guide/Updates 45/45.
  Pacote `gd-studio-ci-fix17.zip` substitui o fix16 para o próximo
  upload manual.
- Auditoria do selo dos internos e expectativas de teste (2026-12-28
  09:04 -03, sem compilação nova no CI — head remoto segue `0fbc392`,
  fix17 ainda não subiu): instrumentos e efeitos internos ainda
  apareciam com o selo "Synkopa" no seletor de instrumentos e na aba
  Plugins do Browser — agora "GD Studio" (o nome Synkopa Instruments,
  conteúdo da base, segue como crédito). Na mesma rodada, achado que
  quebraria o CI após o upload: o teste unitário de isolamento e os
  e2e de mixer/isolamento ainda esperavam as frases antigas
  ("Synkopa kept running", "crashed in Synkopa's safety check",
  "Synkopa plays the slot dry"), enquanto o app e o mock já dizem
  GD Studio desde o fix9 — o unitário já falhava localmente.
  Expectativas alinhadas. `tsc --noEmit` limpo, vitest
  isolation/unsafe 9/9; e2e confirma no CI após upload. Pacote
  `gd-studio-ci-fix18.zip` substitui o fix17 para o próximo upload
  manual.
- Auditoria de mensagens Rust/CLI e expectativas de teste (2026-12-28
  09:34 -03, sem compilação nova no CI — head remoto segue `0fbc392`,
  fix18 ainda não subiu): achado que quebraria o CI após o upload —
  os testes Rust de `plugin_probe` e `hosted_plugins` ainda esperavam
  as frases antigas ("crashed Synkopa when it was loaded anyway",
  "crashed in Synkopa's safety check"), enquanto o app já diz GD
  Studio desde o fix9. Expectativas alinhadas. Na mesma rodada,
  mensagens voltadas ao usuário no Rust ainda diziam Synkopa: ajuda e
  erros da CLI/MCP/watch ("GD Studio is not running", sessões,
  FILE_OPEN), aviso de build sem ASIO, erros LV2/voz/RMVPE/plugin-check,
  cabeçalho da blocklist e logs do plugin_probe. O caminho de plugins
  embutidos da CLI no Linux só procurava `/usr/lib/Synkopa` — agora
  procura também `/usr/lib/GD Studio` (pacotes atuais). A pasta
  `Synkopa Store` no VST3 do usuário foi mantida com aviso no código:
  renomear orfanaria plugins instalados pelas releases GD anteriores.
  `cargo fmt --check` limpo, `cargo check` de wave-app e dos crates
  alterados verde; o teste direcionado do plugin_probe não terminou
  de compilar/linkar neste ambiente (timeout), confirmação no CI após
  upload. Pacote `gd-studio-ci-fix19.zip` substitui o fix18 para o
  próximo upload manual.
- Auditoria de nomes de download e rótulos restantes (2026-12-28 10:04
  -03, sem compilação nova no CI — head remoto segue `0fbc392`, fix19
  ainda não subiu): achado de bug — o título da janela já é
  "projeto • — GD Studio", mas `downloadStem` (demo web) só removia o
  sufixo "— Synkopa", então todo download da demo sairia nomeado
  "projeto • — GD Studio.zip". Agora remove os dois sufixos e também a
  extensão `.gd` do nome. Na mesma rodada, o fim fixo do Patcher ainda
  dizia "Synkopa · MIDI" cravado no código — agora usa o rótulo i18n
  (`c.patch.fromB`, GD Studio; o polonês mantém a forma da base) — e o
  worker de scan VST3 se apresentava como "Synkopa's VST3 scan worker"
  ao rodar na mão, agora GD Studio. `tsc --noEmit` limpo, vitest
  webBackend 16/16 (2 casos GD novos), `cargo fmt --check` e
  `cargo check` do worker verdes. Pacote `gd-studio-ci-fix20.zip`
  substitui o fix19 para o próximo upload manual.
- Auditoria da extensão de projeto `.gd` (2026-12-28 10:34 -03, sem
  compilação nova no CI — head remoto segue `0fbc392`, fix20 ainda não
  subiu): achado de bug — o instalador Windows já associa `.gd` ao
  GD Studio, mas o app não o reconhecia: duplo clique num `.gd` não
  abria o projeto (`project_launch` só aceitava `.synkopa`/`.wave`),
  os diálogos Abrir/Salvar não listavam `.gd`, salvar sem extensão
  gerava `.synkopa`, arrastar-e-soltar ignorava `.gd`, a demo web não
  abria nem baixava `.gd`, e o ZIP compartilhado levava o projeto
  dentro como `.synkopa` (um `.gd` zipado à mão nem era encontrado).
  Agora `.gd` é a extensão principal em tudo isso (diálogos, padrão
  `Song.gd`, CLI `new` sem extensão, ZIP interno, demo, mock, ajuda da
  CLI/MCP e README), mantendo `.synkopa`/`.wave` abrindo normalmente
  em todos os caminhos de leitura — nenhum projeto antigo quebra.
  `cargo fmt --check` limpo, `cargo check` wave-engine/wave-app/
  wave-cli verdes, `tsc --noEmit` limpo, vitest paths/webBackend
  21/21 (casos `.gd` novos); o teste Rust direcionado não linkou
  neste ambiente (falta `libdbus-1` no linker, ambiental), CI
  confirma após upload. Pacote `gd-studio-ci-fix21.zip` substitui o
  fix20 para o próximo upload manual.
- Auditoria de associação de projeto fora do Windows (2026-12-28 11:04
  -03, sem compilação nova no CI — head remoto segue `0fbc392`, fix21
  ainda não subiu): achado — `fileAssociations` estava só no
  `tauri.windows.conf.json`, que só entra no build Windows; os pacotes
  Linux (deb/rpm/AppImage) e o dmg macOS saíam sem associação nenhuma
  para `.gd`/`.synkopa`/`.wave`, e no macOS o app nem tratava o
  `RunEvent::Opened` (o Finder entrega o arquivo ao app rodando, não
  como argumento), então duplo clique lá nunca abriria o projeto. No
  Linux, abrir um projeto com o app já rodando subia uma segunda
  instância da DAW (single-instance só existia no Windows). Agora a
  associação mora no `tauri.conf.json` principal (mesmo ProgId
  `GDStudio.Project` no Windows, com MIME próprio e tipo exportado
  `studio.gd.project` para o macOS), o macOS trata o `Opened`
  empurrando o projeto para a mesma fila do duplo clique do Windows,
  e o single-instance vale também no Linux. O teste de associação do
  instalador Windows agora confere `.gd` e `.synkopa` além de `.wave`.
  `cargo fmt --check` limpo, JSONs válidos e `cargo check -p wave-app
  --lib` verde no Linux (inclui o plugin single-instance/zbus);
  associação gerada em cada instalador e o `Opened` do macOS só o CI
  confirma após upload. Pacote `gd-studio-ci-fix22.zip` substitui o
  fix21 para o próximo upload manual.
- Auditoria do nome do comando CLI (2026-12-28 11:34 -03, sem
  compilação nova no CI — head remoto segue `0fbc392`, fix22 ainda não
  subiu): achados — o launcher principal já era `gd-studio`, mas a
  ajuda, os erros, o guia `docs/cli.md`, o README e as notas de release
  ainda mandavam usar `synkopa`; uma linha de script começando com
  `gd-studio` não era reconhecida (só `synkopa`/`wave` eram removidos
  da frente), e o MCP idem; e o alias `wave` prometido na documentação
  não era escrito no Linux/macOS nem como `wave.cmd` no Windows (só o
  script sem extensão do Git Bash). Agora `gd-studio` é o nome em toda
  a superfície (ajuda, erros, guia, binário standalone novo ao lado dos
  aliases), script e MCP aceitam os três nomes na frente, e os três
  launchers são escritos em todas as plataformas. Compatibilidade
  mantida: `synkopa`/`wave` seguem funcionando e as ferramentas MCP
  continuam `synkopa_*` (renomear quebraria hosts já configurados).
  `cargo fmt --check` limpo e `cargo check -p wave-app --lib -p
  wave-cli --bins` verde; o teste unitário da CLI não terminou de
  linkar neste ambiente (timeout, ambiental como nas rodadas
  anteriores), CI confirma após upload. Pacote
  `gd-studio-ci-fix23.zip` substitui o fix22 para o próximo upload
  manual.
- Auditoria das mensagens compartilhadas (2026-12-28 12:04 -03, sem
  compilação nova no CI — head remoto segue `0fbc392`, fix23 ainda não
  subiu): o fix23 renomeou a superfície da CLI, mas os erros e ajudas
  compartilhados (app/MCP/CLI) ainda mandavam usar `synkopa ...`
  (`actions.rs`, erro de stems, erros de acorde no engine), a skill do
  agente ensinava comandos `synkopa` e o template de efeito community
  chamava o binário `synkopa`. Agora tudo indica `gd-studio`;
  compatibilidade mantida: alias `synkopa`/`wave`, ferramentas MCP
  `synkopa_*` e nome da skill não mudaram. `cargo fmt --check` limpo,
  `cargo check -p wave-engine` e `-p wave-app --lib` verdes,
  `node --check` do template OK; testes que esperavam as frases
  antigas alinhados, CI confirma após upload. Pacote
  `gd-studio-ci-fix24.zip` substitui o fix23 para o próximo upload
  manual.
- Auditoria da extensão `.gd` nos nomes sugeridos (2026-12-28 12:34
  -03, sem compilação nova no CI — head remoto do fork segue
  `0fbc392`, fix24 ainda não subiu): achado — o fix21 tornou `.gd` a
  extensão principal, mas Exportar, Exportar vídeo, tela de crash de
  plugin, barra de ferramentas e o mock ainda só removiam
  `.synkopa`/`.wave` do nome, gerando sugestões como `Song.gd.wav`;
  a demo web também não reconhecia `.gd` arrastado. Agora todos
  removem/reconhecem `.gd` mantendo as extensões antigas. Na mesma
  passada, os textos da Community Store em todos os idiomas e no mock
  ainda mandavam usar `synkopa community install-local`; agora indicam
  `gd-studio community install-local`, igual ao app real.
  `tsc --noEmit` limpo e vitest paths/webBackend 21/21; CI confirma
  após upload. Pacote `gd-studio-ci-fix25.zip` substitui o fix24 para
  o próximo upload manual.
- Auditoria das cópias internas do projeto (2026-12-28 13:04 -03, sem
  compilação nova no CI — head remoto do fork segue `0fbc392`, fix25
  ainda não subiu): achado — templates do usuário, drafts de projetos
  sem nome e o snapshot de recuperação de crash ainda eram gravados
  como `.synkopa`, e a listagem de templates/drafts só enxergava essa
  extensão. Agora os três gravam `.gd` e continuam lendo
  `.synkopa`/`.wave` deixados por versões anteriores: template antigo
  lista, abre e é substituído no mesmo arquivo ao salvar com o mesmo
  nome (nunca duplica), draft/recuperação antigos são encontrados e
  removidos em qualquer extensão. O mock da UI foi alinhado (projeto
  dentro do ZIP compartilhado e recents em `.gd`, mantendo um recent
  `.synkopa` como projeto antigo) e uma expectativa de teste que ainda
  esperava salvar como `.synkopa` foi corrigida para `.gd`.
  `cargo fmt --check` limpo, `cargo check -p wave-app --lib` verde,
  `tsc --noEmit` limpo e vitest projectFile 31/31; o teste Rust
  direcionado (templates/drafts/recovery) não terminou de compilar
  neste ambiente (timeout, ambiental como nas rodadas anteriores),
  CI confirma após upload. Pacote `gd-studio-ci-fix26.zip` substitui
  o fix25 para o próximo upload manual.
- Etapa de otimização + gerador de beat (2026-12-28 13:20 -03, pedido
  direto do Gojeon: "otimize tudo, pra ficar tão leve quanto o
  reaper; o instalador pode deixar do jeito que esta" e "faz ele
  junto da otimização" — o gerador de beat por gênero na mesma
  entrega; sem compilação nova no CI, head remoto segue `0fbc392`).
  Honestidade sobre a meta: o Reaper é C++ nativo minúsculo e o GD é
  Tauri+webview; a meta executada foi o máximo de leveza mensurável
  nesta arquitetura, sem prometer paridade literal e sem remover
  função alguma. Tamanho do instalador fora do objetivo (decisão dele).
  Otimização medida (bundle inicial da UI, `vite build`): **3.716,59
  → 3.195,89 kB (−14%), gzip 1.165,93 → 979,40 kB (−16%)**. O
  CHANGELOG (214,94 kB) saiu do bundle inicial e virou chunk
  preguiçoso lido depois da primeira tela (só serve ao "What's new"
  e à data do Sobre); o dicionário polonês (304,35 kB) idem, como
  de/ru/es/pt já eram — os `part-*.ts` foram divididos em metade
  en/pl para o split ser real, e só o inglês (fallback de todos)
  fica residente. Thread `wave-midi-out` sem sink (nenhum aparelho
  MIDI out escolhido): 500 → 20 wakeups/s; com sink, a coleta de
  2 ms fica. Auditado e já bom, sem mexida: callback de áudio sem
  alocação/lock (plugins GD idem), frameLoop da UI descansa ocioso,
  scan de plugins/biblioteca fora da abertura, perfil de release já
  `lto="thin"`+`codegen-units=1` (`lto="fat"` = ganho incerto contra
  custo alto de CI; `panic="abort"` inviável, quebraria o isolamento
  de plugin via `catch_unwind`; `strip` só mexeria no instalador).
  Ficou de fora, registrado: lazy-load dos modelos de IA (só pesa
  quem instalou; muda semântica de status/primeira análise, precisa
  de desenho próprio), cadência adaptativa do housekeeping de 60 Hz
  (drena gravação/telemetria; exige medição de CPU ociosa no Windows
  antes) e streaming de áudio do disco (diferença arquitetural pro
  Reaper, é reescrita, não otimização).
  Gerador de beat ("Gerar um beat", card na tela inicial ao lado de
  "Gravar voz no beat" e gêneros também no diálogo de projeto novo):
  trap, **funk** (tamborzão, caixa+clap, hats em semicolcheia,
  agogô, 808 na tônica, stab, kalimba) e **boom bap** (kit de rock
  com swing, EP com sétimas, piano esparso, baixo quente) novos,
  mais o lo-fi existente — todos sobre o motor starter que já havia,
  sem duplicar geração. Escolhas mínimas em português: gênero, BPM
  (60–180), tom, menor/maior e energia (velocidade da bateria e
  respiros da melodia); "Outra ideia" regenera com outra semente sem
  perguntar de novo só enquanto o projeto é exatamente o beat recém-
  gerado e intocado — qualquer edição traz a confirmação de volta.
  Resultado 100% editável (patterns/clips normais, arranjo de 4
  compassos ×2 na playlist, um passo de desfazer), 808 transposto
  para a tônica escolhida e notas dentro da escala. Custo no bundle
  inicial: +6,77 kB (3.202,66 kB final, ainda −13,8% vs. antes).
  Testes: suíte completa da UI 3.956 passaram/11 falharam em 7 arquivos
  (timeouts sob carga, padrão flaky já conhecido do baseline; os arquivos
  ligados a esta entrega — starter, i18n, Updates, Guide, NewProjectDialog,
  tutorial e panelBoundaries — verdes isolados), starter 14/14 (5 novos: todo gênero gera arranjo completo,
  BPM/tom/escala pousam e notas ficam na escala, 808 na fundamental,
  determinismo por semente, energia, funk/boom bap pelo mock com
  desfazer), i18n+Updates 40/40, `tsc --noEmit` limpo, `cargo fmt
  --check` e `cargo check -p wave-engine` verdes. Não testado aqui:
  ouvir os beats gerados e a CPU/abertura reais no Windows do
  Gojeon (ASIO/VST3 idem). Pacote `gd-studio-ci-fix27.zip` substitui
  o fix26 para o próximo upload manual.

- Uploads fix28–fix31 e CI verde (2026-12-28, tarde): o Gojeon ordenou
  subir o pacote cumulativo ("suba la oxe") e a sessão principal subiu
  o fix27 e, na sequência, os 4 arquivos que faltavam (fix28: head
  remoto `7056140`). O CI do head final reprovou três rodadas seguidas
  por expectativas de teste desalinhadas às mudanças da Etapa 3
  (extensão `.gd`, CLI `gd-studio`, changelog preguiçoso, fixture de
  operações) e um bug real (templates do usuário ainda gravados como
  `.synkopa`); cada rodada foi corrigida e subida no mesmo dia
  (fix29 head `93ef4a9`, fix30 head `a0c4590`, fix31 head `7bf0b19`).
  O **CI #79 (fix31) concluiu com sucesso em 9m26s** — primeira
  compilação completa verde do ciclo: UI unit/build, Playwright,
  engine Linux/Windows + ASIO recovery, app+plugin Linux, workspace
  Windows, smoke do instalador e glibc, só avisos de Node.js 20
  depreciado. Release automática ignorada (sem `[release]`, esperado).
- Release #82 (disparada manualmente em 2026-12-28 19:15 -03, commit
  `7bf0b19`, verificada às 20:37 -03): **concluída com falha geral
  por infraestrutura, não por código** — verify verde (7s), build
  Windows ASIO/NSIS verde (34m25s) com instalador novo
  `GD.Studio_0.9.69_x64-setup.exe` (186 MB) publicado na release
  v0.9.69 às 19:49 -03, build Linux verde (18m50s) com
  deb/rpm/AppImage novos publicados às 20:08–20:09 -03, mas o build
  macOS foi **cancelado após 1h08** porque o runner hospedado nunca
  foi adquirido ("The job was not acquired by Runner of type hosted
  even after multiple attempts", com "Release Internal server error"
  nas anotações); `updater-assets` pulado (sem chave própria,
  esperado). Duração total 1h08m56s. Consequência: instalador Windows
  e pacotes Linux da release já são do código fix31, mas o dmg/app
  macOS continuam os da madrugada (Release #13). Reexecutar só o job
  macOS (ou redisparar a Release) é decisão do Gojeon/sessão
  principal — nada foi republicado nesta verificação. Restam os
  bloqueios já registrados da Etapa 3: teste real no Windows do
  Gojeon (agora com o instalador novo), número da primeira release
  própria e chave própria do updater.
- Botão visível do gerador de beat (2026-12-29 03:34 -03, sem compilação
  nova no CI — Release #82 segue a mais recente e head remoto segue
  `7bf0b19`): o Gojeon não achou o card "Gerar um beat" escondido no
  Guia, então o gerador ganhou botão rotulado roxo na barra superior
  (ao lado da busca, some o rótulo só em janela estreita) e item no
  menu Arquivo (que também entra na paleta de comandos), abrindo o
  mesmo diálogo do Guia. Teste novo `beatGenButton.test.tsx` 1/1
  (clica no botão e o diálogo abre; em paralelo com o teste da barra
  os dois estouram o timeout de 5 s, flaky conhecido), `tsc --noEmit`
  limpo e build da UI (vite) aprovado em 6,77 s (bundle inicial
  3.203,22 kB/981,67 kB gzip). Pacote `gd-studio-ci-fix32.zip` para o
  próximo upload; o instalador atual ainda não tem o botão. Restam os
  bloqueios já registrados: teste no Windows, número da primeira
  release própria e chave própria do updater.
- Correção do CI do fix32 (2026-12-29 04:04 -03): o upload do fix32
  (head remoto `f33241c`) disparou o **CI #82, que reprovou em
  9m36s** — 4 testes e2e de largura da barra (toolbarDrag: nomes dos
  painéis e MIDI até 960 px; updateStatus: update na barra mais
  estreita, dark/light), porque o botão rotulado "Gerar um beat"
  tomava ~110 px sem participar dos níveis de ajuste da barra. O
  outro job vermelho era só o agregador. Correção (fix33, só CSS): o
  botão cede espaço como os outros nomes quietos — rótulo some no
  empréstimo r1 e do nível f1 em diante (ícone roxo continua visível
  e clicável), e o botão sai na barra mais estreita (f13), onde o
  gerador segue no menu Arquivo/paleta. Verificado localmente:
  e2e toolbarDrag+updateStatus **11/11** (Chromium do Playwright
  instalado neste ambiente), unitários beatGenButton+toolbarFit
  13/13, `tsc --noEmit` limpo e build da UI aprovado. Pacote
  `gd-studio-ci-fix33.zip` para o próximo upload; instalador atual
  segue sem o botão até um CI verde + Release. Bloqueios
  inalterados: teste no Windows, número da primeira release própria
  e chave própria do updater.
