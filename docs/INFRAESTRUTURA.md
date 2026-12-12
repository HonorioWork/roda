# Disponibilidade e recuperação

O workflow `.github/workflows/health-check.yml` agenda três verificações por dia, às 00:17, 08:17 e 16:17 UTC, e tem execução manual. A agenda fica ativa quando este commit de monitoramento chega à branch padrão com os segredos configurados. Ele contém somente o workflow, as sondagens e este guia.

Configure em **Settings → Secrets and variables → Actions**:

| Campo | Tipo | Conteúdo |
| --- | --- | --- |
| `DISCORDIA_WEB_URL` | Variable | Endereço HTTPS do site |
| `DISCORDIA_SUPABASE_URL` | Secret | Origem HTTPS do projeto |
| `DISCORDIA_SUPABASE_PUBLISHABLE_KEY` | Secret | Chave pública publishable ou anon |
| `DISCORDIA_LIVEKIT_URL` | Secret | Origem WSS do LiveKit |
| `DISCORDIA_STUN` | Variable opcional | Host e porta de um serviço autorizado de STUN |

O relatório tem latência e códigos HTTP. A execução falha quando um serviço não responde como esperado. O job publica uma anotação por serviço indisponível. Para receber alertas fora do painel, habilite notificações de falha do Actions na conta do administrador. Após integrar, execute o workflow manualmente e confira a primeira execução agendada. O agendamento pode atrasar e o GitHub pode desativá-lo após 60 dias sem atividade em repositório público. [Agendamento no GitHub Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)

A rotina verifica hospedagem HTTPS, Data API, SELECT de zero registros, configuração pública do Auth e LiveKit HTTPS/WSS. WSS 401 sem autorização comprova alcance da sinalização. STUN faz apenas Binding opcional. Emissão de token, TURN, quotas e backups precisam dos painéis ou do roteiro autenticado. Nenhuma sala artificial permanente é aberta. A central administrativa dentro do app depende de autorização própria no backend. Use os painéis dos provedores e o histórico do Actions.

O Supabase Free pode pausar após cerca de uma semana sem atividade de usuários suficiente. O monitor detecta indisponibilidade e não garante evitar pausas. Free inclui banco de 500 MB, armazenamento de 1 GB e 5 GB de egress regular. O LiveKit Build tem franquia rígida de 5.000 minutos-participante WebRTC e 50 GB downstream. Confirme o plano do projeto. [Pausas](https://supabase.com/docs/guides/platform/free-project-pausing) · [Supabase](https://supabase.com/pricing) · [LiveKit](https://docs.livekit.io/deploy/admin/quotas-and-limits/)

- **Supabase pausado ou sessão vencida**. Verifique o painel, restaure por lá, rode o monitor e confirme Auth com uma conta válida. Preserve os rascunhos antes de sair da sessão.
- **Voz**. Confira o status LiveKit e os logs de lk-token. Tente nova entrada uma vez após a correção. Teste em duas redes para distinguir sinalização, TURN, mídia e revogação. [Conectividade LiveKit](https://docs.livekit.io/deploy/admin/firewall/)
- **Backups e migrações**. Exporte banco e Storage separadamente para local privado, confirme a restauração isolada e só aplique o delta depois de autorização. Monitor HTTP não atesta a existência de backup. [Backups Supabase](https://supabase.com/docs/guides/platform/backups)
- **Atualização**. O checkpoint de referência para o Windows 2.0.2 é `caa483e`. O workflow pode ser desativado separadamente no GitHub Actions.
