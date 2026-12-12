# DISCÓRDIA

- Evolua o DISCÓRDIA como plataforma independente de comunidades, mensagens e chamadas. Priorize áudio, webcam e compartilhamento de tela. Use o Discord como referência funcional e de acabamento, preservando a identidade própria e respeitando as licenças.
- Use a identidade DISCÓRDIA Beta em `assets/brand.js`, `assets/styles/discordia.css` e `icons/discordia-symbol.svg`. Preserve os temas claro, escuro, AMOLED e automático, o movimento reduzido, o foco por teclado e as áreas seguras no celular. Consulte a [entrega Beta](docs/DISCORDIA_BETA.md).
- A reconstrução da comunidade em `assets/styles/community.css` está em revisão visual. Use a reconstrução como base e preserve componentes e comportamento existentes.
- Valide mudanças de interface com capturas do navegador e dados fictícios. Preserve o ciclo de vida dos elementos de mídia. Exiba indicadores de transmissão apenas quando houver estado correspondente da faixa ou do navegador.
- Preserve a aplicação web estática, Supabase Auth/Postgres/RLS/Realtime, LiveKit Cloud com a função `lk-token` e Windows via WebView2. Consulte [Arquitetura](docs/ARQUITETURA.md) e [Permissões](docs/PERMISSOES.md).
- Leia o [progresso e a matriz](docs/RODA_PROGRESS.md) antes de repetir investigações. Consulte o prompt mestre no histórico da tarefa para requisitos detalhados e o [roteiro](docs/ROTEIRO_CHAMADAS.md) para o Beta e a validação de mídia.
- Antes de editar, confira Git, alterações locais, comportamento existente, causa, autorização, desempenho, compatibilidade e reversão. Trabalhe em lotes pequenos, reutilize componentes, revise os diffs e rode testes pertinentes antes de registrar resultados e commits.
- Preserve o funcionamento de chamadas durante navegação e minimização conforme a plataforma. Saída voluntária deve liberar os dispositivos e impedir restauração indevida. Identifique testes automatizados, simulados e reais separadamente. Validação real requer duas contas e dois aparelhos.
- Valide autorização no backend, incluindo RLS, Storage e tokens de voz. Use apenas dados fictícios e ambiente isolado para testes de banco e chamadas Beta. Mantenha credenciais privadas fora de logs, arquivos versionados e conversas.
- Preserve dados, histórico Git e produção. Meta de custo adicional de R$ 0. Publicação, serviços externos, infraestrutura, mudanças em produção e contratação exigem autorização. O servidor reserva é experimental e opcional.

- Preserve a referência Windows 2.0.2 e use perfil separado no [Tauri experimental](docs/DISCORDIA_MASTER.md). Integre [o monitor](docs/INFRAESTRUTURA.md) separadamente após autorização.
