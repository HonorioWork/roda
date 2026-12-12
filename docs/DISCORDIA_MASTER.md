# DISCÓRDIA Master — candidata experimental

O checkpoint `checkpoint/master-2.0.2` está em `caa483e`, com servidores e voz LiveKit Cloud recuperados. O backup em `bin/checkpoint-master-2.0.2` contém o bundle Git verificado, o MSI original e o manifesto. SHA-256 do MSI `D15A37EAC373C606C80E9787C3BDF2159B89CBFFF255D494EF639323A3087852`. Sessões e segredos permanecem nos ambientes originais.

A branch `experimental/master-update` usa o frontend existente e um perfil Tauri separado. Para gerar o MSI, execute `npx --yes @tauri-apps/cli@2.13.0 build --bundles msi` em `desktop-tauri` com Node, Rust 1.92 ou posterior, Microsoft C++ Build Tools, SDK Windows e WebView2. O CI empacota a demonstração offline com dados fictícios. Use `RODA_TEST_SUPABASE_URL` e `RODA_TEST_SUPABASE_KEY` apenas para compilar com um projeto de teste separado. A candidata usa Tauri 2.13.0, barra neutra e instalador independente, sem assinatura digital. [Versões Tauri](https://v2.tauri.app/release/) · [Pré-requisitos](https://v2.tauri.app/start/prerequisites/)

- **Bandeja**. Opções de fechar e minimizar, restaurar, encerrar e abrir minimizado no login do Windows. A WebView continua ativa enquanto oculta.
- **Aperte para falar**. Escolha Ctrl+Alt+V ou Ctrl+Alt+B na bandeja a cada execução e ative o modo na chamada. A soltura silencia a faixa. Há limite de 30 segundos se a soltura se perder. Ctrl+Shift+F9 restaura a janela se o sistema aceitar o registro do atalho. Teste físico em jogos pendente.
- **Lite**. Opção reversível em Aparência que reduz efeitos e animações. Histórico compacto, qualidade de chamada e temas preservam seus próprios controles.
- **Promoção**. O instalador experimental é manual. Exija instalação, atualização e desinstalação em máquina de teste, notificações nativas, assinatura verificável, mídia com duas contas e dois dispositivos e aprovação antes de trocar a versão estável. Se a candidata falhar, desative a inicialização automática da própria candidata, encerre pela bandeja, desinstale somente **DISCÓRDIA Experimental** e volte à versão 2.0.2.

Medição pontual do 2.0.2 com a [ferramenta desktop](../ferramentas/medir-desktop.ps1). Janela em execução, sem interação durante 13,29 s, oito processos, 79,4 MiB de memória residente privada e CPU média de 0,71% de um núcleo. Páginas compartilhadas ficam fora dessa métrica. Compare ambas as arquiteturas com os mesmos dados, estado da janela e tempo. Comparação de RAM total, CPU de mídia e ganhos do Lite ainda pendente.

[Monitor e recuperação](INFRAESTRUTURA.md) · [Roteiro de chamadas](ROTEIRO_CHAMADAS.md) · [Progresso e matriz](RODA_PROGRESS.md)
