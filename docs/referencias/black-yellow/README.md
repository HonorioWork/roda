# RODA Black & Yellow

As imagens entregues pelo proprietário são referências de composição do RODA. Elas ficam nesta pasta para orientar novas mudanças. Os nomes, imagens de pessoas, mensagens, contagens, conquistas e demais dados dos exemplos são ilustrativos.

| Referência | Aplicação |
| --- | --- |
| [Comunidade](01-comunidade.png) | Barra de marca, trilho de servidores, navegação compacta, cabeçalho da comunidade, chat, composição e membros por cargo. |
| [Chamadas](02-chamadas.png) | Grade, destaque para compartilhamento e fala, controles persistentes, lista de participantes e qualidade. |
| [Perfil e configurações](03-perfis-configuracoes.png) | Capa e avatar, ações de perfil, configuração lateral e amostras de tema utilizáveis. |
| [Mobile](04-mobile.png) | Painéis recolhíveis, navegação inferior, controles ao toque e compartilhamento em destaque. |

O amarelo `#FFD000` marca seleção e ações principais. A interface escura usa `#09090B`, `#111113`, `#18181B` e `#232326`, com texto principal `#F5F5F5`. As variantes claro e AMOLED compartilham a estrutura. A identidade usa a logo oficial do repositório e a tipografia do sistema.

O cabeçalho da comunidade usa o ícone disponível e uma superfície gráfica discreta. Capas fotográficas dependem de dados próprios e da funcionalidade de banner do servidor. O compartilhamento mostra dimensões efetivamente exibidas. Os FPS na barra de controles são os solicitados para a próxima captura. XP, reações persistentes, grupos privados e demais recursos pendentes permanecem no [backlog](../../RODA_PROGRESS.md).

Para comparar a implementação, rode `node ferramentas/test-workspace-ui.cjs --capture`. A base recuperável é `9eca926`. Use `RODA_BASE_REF=9eca926` com `--baseline --capture` para registrar a interface anterior. O modo de captura usa um ambiente local e faixas de mídia sintéticas. O [roteiro real](../../ROTEIRO_CHAMADAS.md) continua necessário.
