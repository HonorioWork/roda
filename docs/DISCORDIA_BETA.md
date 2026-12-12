# DISCÓRDIA Beta 2.0.2

Protótipo funcional local de comunidades, chat, amigos, DMs, perfil, ajustes e chamadas, com dados fictícios e mídia sintética. O Beta hospedado usa os mesmos fluxos com Supabase e LiveKit isolados. O nome DISCÓRDIA é provisório.

## Abrir e instalar

- Windows x64 com [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). Execute `Discordia-Beta-Setup-2.0.2.msi` e abra **DISCÓRDIA Beta** pelo menu Iniciar ou pela área de trabalho. O instalador é por usuário e sem assinatura digital. O ZIP inclui também a pasta `windows` para execução portátil. Mantenha os arquivos da pasta junto de `Discordia.exe`.
- Versão web local. Extraia o ZIP, execute `node abrir.cjs` e abra [a prévia local](http://127.0.0.1:41739/). A rota `/?login` abre a tela de entrada. As capturas no ZIP têm dados fictícios e foram feitas no Edge.
- O Beta Windows tem instalação e perfil separados da versão anterior. Instale o MSI 2.0.1 uma vez para ativar as atualizações automáticas. A edição online instalada verifica versões novas na abertura, antes de conectar chamadas. Para desinstalar, use **Configurações → Aplicativos instalados**. O perfil Beta em `%LOCALAPPDATA%\DiscordiaBeta` pode ser guardado para reinstalação. Para preservar sua conta e dados do RODA, mantenha a instalação e o perfil antigos. A sessão depende da origem e do projeto de autenticação.
- Após ativar a origem HTTPS isolada, grave apenas essa origem em `%LOCALAPPDATA%\DiscordiaBeta\beta-origin.txt` com o aplicativo fechado. Remova esse arquivo para voltar à demonstração. No Android, iPhone e desktop, abra a mesma origem pelo navegador. A instalação pela tela inicial é uma PWA. Captura de tela com áudio, segundo plano e PiP dependem do navegador e do sistema.

## Versão online

O [DISCÓRDIA](https://honoriowork.github.io/roda/) usa o endereço existente para preservar os links, o armazenamento do navegador e a identidade do PWA. O instalador da [página de download](https://honoriowork.github.io/roda/downloads/) abre esse site. O pacote local continua disponível para testes isolados. Para reproduzir o instalador online, use a opção `-Online` no script de compilação.

## Ativação do ambiente de teste isolado

A lista única de ações do proprietário está no [roteiro de chamadas](ROTEIRO_CHAMADAS.md). O gerador produz o site web/PWA e os arquivos de configuração isolados. Hospede apenas a pasta `web`. Mantenha os segredos LiveKit nas funções do Supabase e use apenas a chave pública no navegador. Confirme a conectividade em duas redes, incluindo o fallback TURN quando a rede limitar UDP. Para cópias regulares, exporte o banco e faça backup dos objetos de Storage separadamente. [Guia de backups do Supabase](https://supabase.com/docs/guides/platform/backups) · [Conectividade LiveKit](https://docs.livekit.io/deploy/admin/firewall/)

A preparação local teve custo adicional de **R$ 0**. A capacidade gratuita de Supabase, LiveKit e Pages está no roteiro. Reconfirme as cotas antes de ativar o Beta. [Supabase](https://supabase.com/pricing) · [LiveKit](https://docs.livekit.io/deploy/admin/quotas-and-limits/) · [Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/)

Antes da publicação definitiva, pesquise `DISCÓRDIA`, `DISCORDIA` e `DISCORD` por similaridade e titular, com atenção a software e comunicação, e verifique os domínios e identificadores pretendidos. A semelhança com Discord exige análise específica. Disponibilidade e risco de conflito seguem pendentes. [INPI](https://www.gov.br/inpi/pt-br/servicos/marcas) · [Registro.br](https://registro.br/)

## Compilação

Use Node.js, WiX 3.14 e as DLLs x64 do WebView2 já usadas pelo RODA (ou informe `-WebView2Dist`). Na raiz do checkout, execute `ferramentas/compilar-discordia-beta.ps1 -WixBin CAMINHO_DO_WIX`. O pacote local fica em `bin/discordia-beta-local`. O símbolo, a versão horizontal clara e escura, os PNGs e o ICO estão em `icons/`. Alterações futuras de marca ficam concentradas em `assets/brand.js`, nos ícones e nos metadados dos pacotes.

O MSI teve verificação por extração administrativa, e a interface passou pelos testes em Edge. O ciclo completo de instalação, atualização e desinstalação em máquina limpa e a validação de autenticação e mídia com duas contas e dois dispositivos físicos permanecem pendentes.

## Recuperação do carregamento de servidores

O Windows 2.0.1 usava uma página em cache que solicitava as colunas `channels.category_id` e `channels.position`. O banco recuperado respondeu HTTP 400 / `42703` para essa consulta e HTTP 200 para membros. A versão 2.0.2 usa a consulta por nome adotada antes da introdução de categorias no cliente, aproveita a posição se presente e solicita a página atual ao abrir.

A compatibilidade restaura os canais sem exigir alterações no banco. Para ativar as funcionalidades dependentes do esquema em produção, inventarie tabelas, colunas, políticas e histórico de migrações. Compare com `supabase/migrations` e confirme quais alterações ainda faltam. Faça backup verificável do banco e do Storage, restaure uma cópia isolada e ensaie somente o delta, na ordem das dependências. Valide contagens, vínculos, RLS, canais privados, anexos e revogação com contas isoladas. Com autorização explícita, aplique o delta revisado em janela de manutenção e repita a verificação. O SQL de instalação do Beta é restrito a projetos vazios.

### Voz pelo servidor residencial

O teste no Windows recebeu HTTP 200 de `lk-token` e abriu o WebSocket de sinalização. O WebRTC ficou em `checking/connecting`, e a conexão encerrou sem estabelecer a mídia. O endereço ativo usa Tailscale Funnel. A configuração de reserva no workspace prevê ICE TCP 7881 e UDP 7882. O Funnel HTTPS que atende a sinalização não encaminha essas portas de mídia por si só.

Em 12/12/2026, o projeto LiveKit Cloud existente voltou a atender a voz. A nova configuração foi salva nos segredos da função lk-token. O DISCÓRDIA Windows 2.0.2 entrou em uma sala individual, manteve a conexão com qualidade Excelente e saiu normalmente. Áudio bidirecional entre dois dispositivos permanece pendente.

O procedimento de recuperação é validar o projeto LiveKit Cloud existente e configurar o trio `LK_URL`, `LK_KEY` e `LK_SECRET` da mesma instância no Supabase. No servidor residencial, o caminho alternativo é disponibilizar um endpoint TURN/TLS autenticado e anunciado pelo LiveKit, ou expor o transporte WebRTC com um endereço público alcançável. Valide a conexão primeiro em uma sala individual e depois entre dois dispositivos em redes distintas. Mantenha as credenciais no painel e preserve os valores anteriores para reversão.
