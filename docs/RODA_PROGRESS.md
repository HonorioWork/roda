# Continuidade RODA — 2026-12-06

## Escopo e restrições
Executar o pedido ATUALIZAÇÃO GERAL por etapas: P0 mídia, segurança, P1 comunicação/comunidades/perfis/UI, desempenho, P2 apps/recursos avançados. R$0; preservar dados e arquitetura cloud; notebook apenas reserva. Sem mudanças externas de infraestrutura ou deploy instável. Não afirmar testes reais com mídia simulada.

## Auditoria inicial
- Checkout: publicacao-bg-call, remoto HonorioWork/roda. Base limpa fdf8289 (1.5.1); branch fix/p0-media-recovery-20261204.
- Stack: HTML/JS nativo, Supabase JS 2.45.4, LiveKit client 2.23.0, PWA/GitHub Pages, Windows C#/WebView2.
- Histórico relevante: a1a4ceb captura com áudio; 19038bd controles; 5b0e928 recuperação móvel/ganho; fdf8289 economia RAM e cancelamento de assinaturas de vídeo.
- Candidatas anteriores: 19038bd e 5b0e928. Nenhuma confirmada nesta auditoria por chamada real.
- Existentes por inspeção, aguardando validação real: canais, DM, chamadas, webcam/tela, dispositivos, ganho individual, filtros, temas e notificações.

## P0 — primeira correção
Regressão em fdf8289: NavigationCompleted tratava falta de foco como janela oculta; cliente cancela assinaturas de vídeo ao receber BACKGROUND. Activated restaurava apenas alvo de memória, deixando vídeos sem assinatura até outro evento de janela.
Correção localizada em aplicativo-windows/Program.cs: Activated envia FOREGROUND; NavigationCompleted usa visibilidade/minimização para mídia e mantém economia por falta de foco separadamente.
Impacto: restaura assinaturas ao ativar janela. Sem alteração de captura, qualidade, tokens, banco ou infraestrutura. Reversão: reverter o commit desta etapa; base fdf8289 preservada no Git.

## P0 — assinaturas de vídeo
- Removido de index.html o cancelamento manual de assinaturas ao minimizar e a coleção de publicações antigas. Evita vídeos parados ao restaurar e tentativas de reassinar uma sala encerrada. Adaptive Stream/Dynacast e economia do WebView2 continuam existentes.
- Impacto: vídeo ativo em segundo plano pode consumir mais recursos do que o cancelamento forçado. Prioridade: estabilidade. Reversão pelo commit desta etapa, sem banco ou infraestrutura.
- Teste ferramentas/test-background-media.cjs executa o handler real com objetos de teste: não cancela vídeo, não reassina sala antiga, restaura imagens e permite ciclos repetidos. Não é teste real de chamada.

## Validação e pendências
- Modernização após `97f8de9`. Superfícies e estados compartilhados entre navegação, membros, amigos, chat, DMs, configurações, acesso e modais. Identidade amarela e três temas preservados. Menu de mensagens acessível por toque, além do mouse e teclado. Referência de organização: nove capturas anexadas e [guia de chamadas do Discord](https://support.discord.com/hc/en-us/articles/360041721052-Video-Calls).
- Chamadas: grade mais densa a partir de cinco cartões e filtro visual “Só vídeos”. O filtro não desmonta elementos de mídia. As atualizações usam mapas de elementos por chave em vez de buscas repetidas. O modal de compartilhamento ganhou foco nativo e cancelamento por Esc. Se a captura terminar após a saída, a publicação da sala antiga é encerrada. A fonte e a disponibilidade de som dependem do seletor da plataforma. Nenhuma mudança de infraestrutura ou servidor de mídia.
- Testes Edge com dados fictícios: menu por toque, retorno de foco, grade de seis participantes, identidade do vídeo após ocultar avatares, navegação durante chamada simulada, cancelamento e saída durante abertura de captura. Paginação de canal, busca local, interface em seis larguras e regressões de segundo plano, câmera, reconexão e PiP passaram. Capturas locais comparativas em `bin/roda-{login,call,chat,mobile}-{before,after}.png`.
- Medições exploratórias de três pares no Edge headless, antes/depois. Medianas de carregamento 158/186 ms, CPU acumulada no roteiro de configurações 55,6/48,7 ms e heap JS 4,73/4,61 MiB. O carregamento local ficou mais lento nessa amostra. A amostra não estabelece o desempenho geral. RAM total, CPU de mídia, FPS e sessões prolongadas seguem pendentes.
- Reversão pelo commit do lote. Nenhum custo, alteração de dados, dependência adicional ou publicação. Próxima prioridade: teste de mídia em ambiente isolado com duas sessões reais. Paginação de DMs, busca completa e virtualização seguem na matriz.
- Lote após `d7b0219`. Histórico de canais por páginas de 60, com cursor por horário e UUID. A busca permite saltar para mensagens carregadas e filtrar fixadas. AMOLED disponível em Aparência. No celular, controles da chamada na parte inferior do layout liberam o campo de mensagem. Reversão pelo commit do lote.
- Teste isolado Edge com perfil fictício e respostas interceptadas. A base mostra 60 de 64 mensagens e não oferece página anterior. A execução final solicitou as quatro restantes em 135 ms e manteve a posição de leitura com deslocamento inferior a 2 px. Cobertos horários iguais, filtro de fixadas, foco no resultado e ausência de sobreposição do painel no celular. Regressões automatizadas de mídia e leitura passaram. Capturas locais revisadas em `bin/workspace-amoled-history.png` e `bin/workspace-amoled-mobile.png`.
- Amostra exploratória equivalente no Edge (base/versão final) antes dos testes de histórico. Carregamento local 160/167 ms, CPU acumulada do roteiro de configurações 54,6/53,6 ms, heap JS 4,73/4,74 MiB. Uma execução por versão, sem evidência de ganho geral. RAM total, FPS, desempenho com chamadas e consultas reais pendentes.

### Matriz compacta — RODA em relação ao Discord

| Capacidade | Estado no RODA | Limite ou trabalho restante |
| --- | --- | --- |
| Histórico, edição, exclusão, respostas, rascunhos | Parcial | Páginas de canal implementadas. DM continua com janela recente. Respostas de canal existentes. Virtualização pendente. |
| Pesquisa e mensagens fixadas | Parcial | Busca e filtro de fixadas nas páginas carregadas. Fixação de canal existente. Busca em todo o servidor pendente. |
| Reações, menções e digitação | Ausente | Seletor de emojis é para composição. Reações persistentes, menções estruturadas e digitação não identificadas. |
| Não lidas | Parcial | Marcadores de canais existentes. Cobertura e sincronização de DMs pendentes. |
| Uploads e prévias | Parcial | Anexos e prévias de imagens existentes. Prévia de links e auditoria de Storage pendentes. |
| Amizades, perfis e status | Existente | Solicitações, DMs individuais, avatar, bio e presença. Grupos privados ausentes. |
| Servidores, categorias e organização | Parcial | Servidores e canais, reordenação, favoritos e seção recolhível existentes. Categorias personalizáveis e permissões por canal pendentes. |
| Cargos, convites e moderação | Parcial | Cargos, convites, denúncias e ações administrativas existentes. Paridade de permissões, auditoria de RLS e validação das políticas pendentes. |
| Aparência e navegação | Implementado e testado localmente | Claro, escuro e AMOLED, Ctrl+K, painéis ajustáveis, menu contextual por toque e superfícies compartilhadas. Revisão específica de perfis e notificações pendente. |
| Voz, webcam, transmissão, PiP | Implementado em parte, aguardando teste real | Grade densa, filtro visual, modal de captura, proteção de saída, seleção de dispositivo, volumes individuais, qualidade 720p/1080p e PiP. Validação real bloqueada sem duas sessões com mídia. Push-to-talk pendente. |
| Notificações, Windows e PWA | Parcial | Central e alertas existentes. Push e validação de segundo plano nos dispositivos pendentes. |
| Segurança, infraestrutura e recursos avançados | Pendente | E2EE, contingência externa e itens P2 do prompt mestre pendentes. Produção fora do ambiente de teste. |

### Registro anterior
- Lote continuidade após 3e3bfdf: navegação rápida Ctrl+K/⌘K e botão no cabeçalho, pesquisa sem acentos, setas/Enter/Esc e destinos já carregados (servidores, canais, amigos e configurações). Reutiliza navegação existente, não inicia chamadas automaticamente.
- Leitura: posições de canais/DM preservadas em memória por conta, máximo 50 conversas, sem cache de conteúdo. Segue o final se o usuário estava no final. Mensagens privadas agora detectam mudanças no conteúdo pelo snapshot recebido, não apenas IDs. Persistência entre reinícios e paginação/virtualização real continuam pendentes.
- Menu contextual de mensagens: botão direito e Shift+F10, setas/Home/End/Esc, restauração de foco, ações reutilizadas da própria mensagem (sem ampliar permissões). Seleção de texto, links e DMs sem ações mantêm menu nativo. Corrigido fechamento prematuro por rolagem automática de foco, encontrado pelo teste.
- Testes: test-conversation-scroll.cjs passou (posição, final, isolamento e limite); fixture de interface passou (busca sem acentos, nenhum resultado, abrir configurações, menu/resposta sem ação Excluir para terceiro não admin). Regressões mobile/câmera/PiP/background passaram. Backend não acessado, chamadas e autenticação reais não testadas.
- Medição exploratória após ampliar roteiro: mediana configurações 2,0ms, pior de 20 4,3ms, TaskDuration 46,5ms, heap JS 4,71MiB e carregamento 171ms. Heap coletado após mais interações que a base, sem GC controlado; não comparar como ganho/perda de RAM total. Sem alegação de 60 FPS ou equivalência ao Discord.
- Arquivos: assets/quick-navigation.js, assets/conversation-scroll.js, assets/message-menu.js, CSS do tema, index.html, sw.js, testes e registro. Sem dependências/custos/deploy. Próximo lote: validar conversas com backend de teste autorizado, paginação sem perda da âncora de leitura, auditoria de permissões e validação real de mídia. Não repetir auditoria inicial.
- Continuação P0 após 9d9ee3a: corrigida assinatura de renderCallPeople para incluir câmera, compartilhamento e ensurdecimento; o teste reproduziu ícones desatualizados antes da correção e passou depois. Mantida atualização incremental.
- Picture-in-picture implementado com detecção da API e vídeo carregado, tratamento de bloqueio e fechamento ao sair sem atrasar a invalidação da chamada. Estado: implementado, aguardando transmissão real. Não prometido em navegadores sem suporte.
- Testes adicionados: test-camera-recovery.cjs cobre restauração normal e saída durante recuperação/ativação; test-picture-in-picture.cjs cobre disponibilidade, entrar/sair, vídeo sem metadados e recusa da API. Testes simulados, não mídia real.
- test-workspace-ui.cjs ampliado: verifica ícones ao ligar/desligar câmera/tela. Interface e testes de background/reconexão passaram. Arquivos: index.html, CSS do tema, testes e este registro. Sem publicação, custo, alterações de dados ou infraestrutura.
- Etapa UX/UI: preservados 17efccb e 8999a0a. Ambiente local isolado com perfil/servidor/participantes fictícios, sem sessão real e com tráfego externo bloqueado exceto SDKs CDN. Interface interna inspecionada por capturas; não equivale a autenticação ou mídia real.
- Referência funcional consultada: https://support.discord.com/hc/en-us/articles/360041721052-Video-Calls (grade/foco e controles persistentes). Sem copiar ativos/código.
- Implementado: painéis de canais/membros ajustáveis por arraste ou teclado em >=1400px, limites de largura e preferência local; membros recolhíveis no desktop; drawers existentes mantidos abaixo desse tamanho. Nenhum remount de mídia.
- Chamadas: grade com transmissões proporcionais, um destaque por vez e botão de retorno; câmera/ativação de áudio no dock durante navegação; elementos de vídeo preservados ao alternar foco e estacionar/restaurar a chamada. Fullscreen preservado por regras específicas. Testes com mídia fictícia.
- Configurações mobile: seletor de categorias funcional substitui faixa horizontal cortada; conteúdo rola na altura disponível. Capturas revistas em 390px e 1440px.
- Métricas antes/depois (Edge headless, fixture local, 20 abrir/fechar configurações; amostras exploratórias): mediana 1,9/2,0ms; pior das 20 8,7/9,9ms; TaskDuration acumulado 51,9/53,1ms; heap JS 2,82/2,92MiB; carregamento 164/162ms. Variação pequena, sem ganho de desempenho comprovado. Heap não é RAM total; TaskDuration não é percentual de CPU; FPS/mídia/carga real ainda não medidos.
- Testes: test-workspace-ui.cjs passou em 390/768/1280/1440px, configurações, arraste/teclado/persistência, membros, foco/grade e identidade do elemento de vídeo; test-mobile-recovery.cjs e test-background-media.cjs passaram. git diff --check limpo. Sem erros JS no teste interno.
- Arquivos UX: assets/workspace-layout.js, assets/styles/theme-roda-yellow.css, index.html, sw.js (cache do módulo novo), ferramentas/test-workspace-ui.cjs. Sem dependências novas, banco, autenticação, infraestrutura ou publicação. Reversão por commit localizado.
- Nova diretriz EXPERIENCE & PERFORMANCE: preservar 17efccb; priorizar chamadas e UX estrutural, depois sistema visual, desempenho medido, Windows/mobile. Não há medição nova de RAM/CPU/FPS nem equivalência comprovada ao Discord.
- Recuperação móvel: teste reproduziu microfone reativado após saída durante pedido de token. Corrigido com identidade da sala/canal/tentativa, verificações após esperas e posse do bloqueio de recuperação. Câmera ao voltar também verifica sala/tentativa antes de restaurar e encerra conexão antiga se sair durante ativação.
- Teste novo ferramentas/test-mobile-recovery.cjs passou: recuperação normal; saída aguardando token; saída durante connect; bloqueio de nova recuperação preservado. São objetos simulados, não chamadas reais.
- UX localizada: tema das configurações usa variáveis existentes; controles desabilitados não animam clique e têm cursor coerente; rolagem respeita movimento reduzido. Smoke Edge passou novamente em seis larguras; configurações autenticadas ainda exigem inspeção visual.
- Arquivos desta etapa: index.html, assets/styles/theme-roda-yellow.css, ferramentas/test-mobile-recovery.cjs e este registro. Reversão por commit localizado; nenhuma migração, custo ou deploy.
- Implementado e testado localmente: handler de segundo plano, git diff --check; smoke de login/scripts/temas em seis larguras passou no Edge. Edge precisou executar fora do ambiente restrito para iniciar.
- Compilação Windows passou com Roslyn 4.8.0 obtido do NuGet em pasta temporária, referências WebView2 existentes. Saída de validação ignorada pelo Git em bin/Roda-validation.exe; não instalada ou publicada.
- Commit anterior: 79d91a6 (eventos da janela Windows). Alteração atual: index.html, ferramentas/test-background-media.cjs, este registro.
- Não publicar antes de validar Windows: abrir sem foco, ativar, minimizar/restaurar, webcam e transmissão remotas.
- Critérios reais ainda pendentes: duas contas independentes, mensagens, microfones bidirecionais, webcam, tela+áudio, mídia simultânea, parar/reiniciar, reconexão, trocar sala, volume, dispositivos liberados, permissões, duplicatas, console, persistência, cloud sem PC. Três a cinco participantes e Safari/mobile também pendentes.
- Próxima ação: ampliar teste de câmera interrompida; inspecionar configurações autenticadas nos temas e medir navegação antes de otimizar. Testar executável corrigido com duas sessões e mídia real (o binário abre produção, portanto requer ambiente de teste para combinar com HTML local). Verificar configuração cloud por consulta protegida, sem imprimir segredos. Depois expandir qualidade e demais P0 incrementalmente.
- P1/P2 e auditoria RLS/E2EE: pendentes; nenhuma garantia de E2EE ou disponibilidade externa da reserva.
- Produção e instalador permanecem 1.5.1. Nenhum custo ou mudança externa realizado.
