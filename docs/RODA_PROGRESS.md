# Continuidade RODA — 2026-12-04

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

## Validação e pendências
- Estado: implementado, aguardando teste real. git diff --check passou. Compilação bloqueada: compilador Roslyn anteriormente usado na pasta temporária roda-build-144 não existe mais; localizar ferramenta instalada antes de baixar qualquer dependência.
- Não publicar antes de validar Windows: abrir sem foco, ativar, minimizar/restaurar, webcam e transmissão remotas.
- Critérios reais ainda pendentes: duas contas independentes, mensagens, microfones bidirecionais, webcam, tela+áudio, mídia simultânea, parar/reiniciar, reconexão, trocar sala, volume, dispositivos liberados, permissões, duplicatas, console, persistência, cloud sem PC. Três a cinco participantes e Safari/mobile também pendentes.
- Próxima ação: compilar correção; testar ciclo de janela; revisar setNativeBackgroundMemory (assinaturas novas/saída de sala), draw e captura. Verificar configuração cloud por consulta protegida, sem imprimir segredos. Depois expandir qualidade e demais P0 incrementalmente.
- P1/P2 e auditoria RLS/E2EE: pendentes; nenhuma garantia de E2EE ou disponibilidade externa da reserva.
- Produção e instalador permanecem 1.5.1. Nenhum custo ou mudança externa realizado.
