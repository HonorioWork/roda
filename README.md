# DISCÓRDIA Beta

DISCÓRDIA é um app de comunidade com mensagens, canais, voz, vídeo e compartilhamento de tela.


[Abrir DISCÓRDIA](https://honoriowork.github.io/roda/) · [Instalação, teste e publicação do Beta](docs/DISCORDIA_BETA.md)

## Estrutura

- `index.html` — aplicação web principal.
- `assets/styles/` — temas e tokens visuais.
- `icons/` — logotipos, favicon e ícones da interface/PWA.
- `supabase/migrations/` — migrations SQL em ordem cronológica.
- `aplicativo-windows/` — código e artefatos do aplicativo para Windows.
- `installer-windows/` — definição do instalador MSI.
- `downloads/` — página de download.
- `downloads/anteriores/` — instaladores antigos preservados para referência.
- `updates/` — metadados da versão anterior.
- `ferramentas/` — scripts de manutenção e assinatura.
- `docs/` — arquitetura, implantação, conformidade e relatórios.

O Beta Windows abre uma demonstração local ou a origem HTTPS isolada configurada pelo proprietário. Atualizações do Beta usam um novo MSI.

Consulte [`docs/ESTRUTURA_DE_ARQUIVOS.md`](docs/ESTRUTURA_DE_ARQUIVOS.md) antes de adicionar arquivos novos.
