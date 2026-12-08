# RODA Black & Yellow 2.0

As imagens entregues pelo proprietário são referências de composição do RODA. Elas ficam nesta pasta para orientar novas mudanças. Os nomes, imagens de pessoas, mensagens, contagens, conquistas e demais dados dos exemplos são ilustrativos.

| Referência | Aplicação |
| --- | --- |
| [Comunidade](01-comunidade.png) | Barra de marca, trilho de servidores, navegação compacta, cabeçalho da comunidade, chat, composição e membros por cargo. |
| [Chamadas](02-chamadas.png) | Grade, destaque para compartilhamento e fala, controles persistentes, lista de participantes e qualidade. |
| [Perfil e configurações](03-perfis-configuracoes.png) | Capa e avatar, ações de perfil, configuração lateral e amostras de tema utilizáveis. |
| [Mobile](04-mobile.png) | Painéis recolhíveis, navegação inferior, controles ao toque e compartilhamento em destaque. |

O amarelo `#FFD000` marca seleção e ações principais. A interface escura usa `#09090B` no trilho de servidores, `#111113` nos canais, `#18181B` nas mensagens, `#202024` nos painéis e `#2A2A2E` nos controles elevados. Texto principal em `#F5F5F5` e secundário em `#A1A1AA`. As variantes claro e AMOLED compartilham a estrutura. A identidade usa a logo oficial e a tipografia do sistema.

O cabeçalho da comunidade usa o ícone disponível e uma superfície gráfica discreta. Capas fotográficas dependem de dados próprios e da funcionalidade de banner do servidor. O compartilhamento mostra dimensões efetivamente exibidas. Os FPS na barra de controles são os solicitados para a próxima captura. XP, reações persistentes, grupos privados e demais recursos pendentes permanecem no [backlog](../../RODA_PROGRESS.md).

Gere as capturas com `node ferramentas/test-workspace-ui.cjs --capture` e `RODA_CAPTURE_LABEL=by2`. Para as versões anteriores, use `--baseline --capture` com `RODA_BASE_REF=9eca926` e `RODA_CAPTURE_LABEL=anterior`, e depois com `RODA_BASE_REF=f63ea08` e `RODA_CAPTURE_LABEL=by1`. A geração do pacote com `node ferramentas/empacotar-roda-visual.cjs --galeria` incorpora as três séries e as referências. O modo de captura usa dados fictícios e faixas sintéticas. O [roteiro real](../../ROTEIRO_CHAMADAS.md) continua necessário.
