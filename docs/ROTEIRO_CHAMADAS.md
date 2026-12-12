# Teste de chamadas do DISCÓRDIA Beta com duas contas

## Ativar o Beta em ambiente isolado

**Estado:** prévia web testada no Edge e conteúdo do MSI verificado por extração. Faltam projeto Supabase vazio, projeto LiveKit, origem HTTPS e duas contas fictícias. Os cinco passos abaixo são a lista única de ações do proprietário.

1. **Supabase Free.** No [painel oficial](https://supabase.com/dashboard), crie um projeto separado e vazio, se houver vaga. Copie a **Project URL** e a chave **Publishable** em **Settings → API Keys**. O Free oferece dois projetos ativos, banco de 500 MB e 1 GB de arquivos. Projetos inativos podem pausar após uma semana. [Limites do Supabase](https://supabase.com/pricing)
2. **LiveKit Cloud Build.** No [painel oficial](https://cloud.livekit.io/), separe um projeto para o Beta. Guarde **WebSocket URL**, **API Key** e **API Secret** para o passo 4. A franquia Build é de 5.000 minutos-participante WebRTC e 50 GB de transferência downstream. Uma chamada de uma hora com duas pessoas usa 120 minutos-participante. [Cotas do LiveKit](https://docs.livekit.io/deploy/admin/quotas-and-limits/)
3. **Endereço e pacote.** No [Cloudflare Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages), escolha **Pages → Direct Upload** e reserve um nome exclusivo. Use o endereço HTTPS `pages.dev` mostrado pelo painel como `RODA_BETA_WEB_URL`. Execute PowerShell na raiz do repositório. Faça upload apenas da pasta `web` gerada. O Direct Upload aceita até 1.000 arquivos por envio pelo painel e 25 MiB por arquivo. [Instruções do Cloudflare Pages](https://developers.cloudflare.com/pages/get-started/direct-upload/)
4. **Banco e função.** No projeto Supabase Beta, execute `configuracao/instalar-beta-vazio.sql` no **SQL Editor**. A instalação é transacional e recusa um banco que já contenha as tabelas do RODA. Em **Edge Functions → Deploy a new function → Via Editor**, crie `lk-token` com o conteúdo de `configuracao/lk-token.ts` e `invite-signup` com o conteúdo de `configuracao/invite-signup.ts`. Para o cadastro por convite, use a validação do convite da função e configure `RODA_WEB_ORIGIN` para a origem HTTPS do Beta. Em **Edge Function Secrets**, configure `LK_URL`, `LK_KEY` e `LK_SECRET` com os valores do LiveKit Beta. Se o LiveKit Cloud usar domínio próprio, configure também `LK_CLOUD=true`. [Editor de funções](https://supabase.com/docs/guides/functions/quickstart-dashboard) · [Segredos de funções](https://supabase.com/docs/guides/functions/secrets)
5. **Contas e primeiro acesso.** Em **Authentication → URL Configuration**, use o endereço do Beta em **Site URL**. Desative novos cadastros públicos no Beta e crie duas contas fictícias confirmadas em **Authentication → Users**. No Windows, execute `Abrir-Discordia-Beta.cmd` e entre com A. Abra o endereço HTTPS no celular e entre com B. Crie servidor, convite, salas e amizade usando as duas contas. O atalho usa um perfil dedicado do Edge. Para validar também o aplicativo Windows, use o MSI e o arquivo de origem descritos no [guia Beta](DISCORDIA_BETA.md).

```powershell
$env:RODA_TEST_SUPABASE_URL = 'https://SEU-PROJETO-DE-TESTE.supabase.co'
$env:RODA_TEST_SUPABASE_KEY = 'SUA_CHAVE_PUBLICA_DO_PROJETO_DE_TESTE'
$env:RODA_BETA_WEB_URL = 'https://SEU-ENDERECO-BETA.pages.dev'
$pacote = node ferramentas/preparar-roda-teste.cjs

# Execute depois de publicar apenas a pasta web.
node ferramentas/verificar-roda-beta.cjs (Join-Path $pacote 'pacote-beta.json')
```

**Diagnóstico.** O verificador lê a página e o manifesto HTTPS e confirma a versão e o projeto Supabase do pacote. Para login, confira chave pública, confirmação dos usuários e Site URL. Em falha de voz, abra os registros de `lk-token` no projeto Beta. 403 indica acesso recusado. Em 503, confira a configuração do LiveKit. Em 502 na revisão, repita pelo botão e consulte o LiveKit Beta. Se a sala abrir sem mídia, confira permissões e teste outra rede.

**Limpeza.** Saia das contas, feche o Beta e remova o perfil Beta correspondente em `%LOCALAPPDATA%\RodaBeta` e a pasta local gerada. O atalho mostra qual perfil foi usado. Retire o site e pause ou remova apenas os projetos de teste, conforme a necessidade de preservar os dados fictícios.

## Sequência de verificação

Use a mesma versão de teste nos dois aparelhos, com contas diferentes que já sejam amigas. Sugestão: Windows com fones e um celular. Reserve dez minutos. Para testar o som da transmissão, abra uma aba com um áudio simples no computador.

1. **Voz:** a conta A liga para B. Cada pessoa fala e confirma que ouve a outra. Alterne o microfone, ligue a câmera e confirme que o vídeo aparece no outro aparelho.
2. **Tela e som:** em A, compartilhe a aba e marque a opção de compartilhar áudio, se aparecer. Em B, confirme imagem e som com A falando ao mesmo tempo. Teste o volume da voz e da transmissão separadamente. Registre se a opção de áudio não estiver disponível.
3. **Visualização:** em B, alterne Grade, Foco e Tela cheia. Abra a janela flutuante se o navegador oferecer esse controle. Navegue até uma conversa e volte para a chamada.
4. **Segundo plano e reconexão:** minimize A por 30 segundos e confirme em B se voz e vídeo seguem ativos. No celular, teste separadamente voltar da tela bloqueada. Desconecte o Wi-Fi de B por alguns segundos, reconecte e observe o retorno da mídia.
5. **Saída:** pare de compartilhar e inicie outra vez. Encerre a chamada voluntariamente em ambos. Confirme que a câmera, o microfone e a transmissão foram liberados e que a chamada não reiniciou ao voltar ao app.

Se houver conexão limitada, repita o passo 2 com 480p e 15 FPS selecionados antes de iniciar a transmissão. Anote se imagem e áudio ficaram estáveis. O seletor de captura, a resolução efetiva e as opções de áudio dependem da plataforma.

Em B, registre as dimensões mostradas no vídeo. Para FPS efetivo, use as estatísticas WebRTC do navegador se estiverem disponíveis. Em A, repita com **Compartilhar só imagem** e confirme em B que o som do sistema não é transmitido e que o microfone continua funcionando. Cancele o seletor e tente novamente. Encerre a chamada com o seletor ainda aberto e confirme que uma resposta tardia não mantém a captura ativa.

Em **Voz e vídeo**, teste o microfone e a prévia da câmera. Se o navegador pedir acesso, mude de categoria ou feche configurações antes de responder. Depois de conceder a permissão, confira se o indicador do dispositivo apaga quando não houver outra captura ativa. Em chamada, grave apenas os resultados do teste, com microfone mudo e ativo, ao salvar eco, redução de ruído e ganho.

Ative **Sensibilidade manual** e compare o medidor durante silêncio, fala baixa e fala normal. Ajuste o limiar entre o ruído ambiente e a fala. B confirma que o ruído abaixo do limiar some e as palavras continuam completas. Confira que o limiar não aciona o microfone mudo. Repita com push-to-talk e diga uma palavra baixa para confirmar que a tecla permite a fala. Teste após trocar a entrada de áudio.

Com dois compartilhamentos ativos, use **Transmissão em destaque** para alternar o foco. Abra o volume de um participante e silencie só a voz, depois só o som da tela. Pressione Esc para fechar o painel e confira que restaurar cada fonte recupera seu volume anterior.

Na candidata nativa do Windows, ative **Atalho global para abrir** na bandeja. Com o RODA minimizado e outro aplicativo em foco, pressione Ctrl+Shift+F9 e confira que a janela volta e a chamada mantém seu estado. Desative o atalho na bandeja e confira que ele deixa de responder.

No computador, escolha a tecla V, B ou T em **Voz e vídeo**. Com o microfone já preparado na chamada, ative **Aperte para falar**. B deve ouvir A apenas enquanto a tecla estiver pressionada. Teste soltar a tecla, alternar de janela com a tecla pressionada, digitar uma mensagem e sair da chamada durante uma tentativa de fala. Ao voltar à janela, a transmissão só deve começar com uma nova pressão deliberada.

6. **Canais privados:** A torna privados um canal de texto e um de voz, com uma mensagem e um anexo fictício no texto. Confirme que B não vê, busca nem entra nesses canais sem autorização. Autorize B e confirme leitura, acesso ao anexo e entrada na voz. B permanece conectado enquanto A revoga o acesso. Confirme que B foi removido, que A permanece na sala e que B não consegue obter um novo token nem baixar novamente o anexo pelo RODA. Antes de revogar, confirme que B consegue visualizar e baixar o anexo autenticado. Depois da revogação, reabra a conversa e confira novamente. Teste também tornar privado um canal de voz já ocupado. Depois, conceda acesso ao cargo de B na categoria, compare com a concessão direta no canal e negue acesso individualmente enquanto B ainda estiver conectado. Confira que a busca e os anexos também ficam indisponíveis. Em caso de falha, use Revisar acessos na voz. Tokens emitidos em servidores próprios e URLs assinadas anteriores podem funcionar até expirar. Os downloads já salvos permanecem com quem os recebeu.
7. **Efeitos:** em B, abra **Efeitos da chamada** e ative a escuta. Em A, use **Prévia** para verificar que apenas A ouve. Depois use **Enviar** para B ouvir o efeito. Repita rapidamente para conferir o intervalo de envio. Em B, silencie os efeitos de A sem silenciar o microfone de A. Use chamadas novas para testar o envio pelo servidor. Confirme que chamadas diretas e canais de voz reproduzem os efeitos e que reenvios dentro de 2,5 s são recusados.


8. **Comunidades:** A organiza os cargos e abre o histórico para conferir a mudança. B não deve ter acesso à ordenação ou ao histórico administrativo. Em **Convites temporários**, A cria um convite de um uso, B entra, e A confirma o contador após a entrada. Use outro convite para validar a revogação antes do uso. Confirme que o convite permanente do servidor continua funcionando. No fim, remova B do servidor enquanto estiver numa sala de voz privada e confira a expulsão da sala. Use Revise os acessos nas salas de voz privadas se o app indicar falha na revisão.

9. **Histórico de DMs.** Carregue pelo menos 180 mensagens fictícias. Ative **Usar histórico compacto** e teste uma mensagem antiga pelo resultado de busca, o retorno à leitura, imagens, Markdown e a chegada de novas mensagens. Use setas para avançar entre mensagens com foco. Teste seleção perto da borda da janela e confirme a volta à visão completa. Teste com NVDA no Windows e VoiceOver no celular. A visão completa é o padrão.
10. **Moderação e efeitos.** Como dono, atribua a B um cargo autorizado a remover membros de posição inferior. Com uma conta fictícia adicional, valide bloqueio contra cargos iguais ou superiores e remoção de membro inferior. Se B enxerga a sala privada da conta removida, confira a expulsão e a tentativa de reentrada. Em **Permissões de efeitos**, alterne entre permitir a todos, restringir por cargo e desativar. Confirme o comportamento em um canal de voz e em uma chamada direta. Mantenha os intervalos de 2,5 s por conta e 650 ms por sala. Em Sons do servidor, use um WAV PCM de 16 bits próprio ou autorizado, de até 1,25 s. Cadastre, visualize e renomeie. Envie numa sala de voz e confira a reprodução no segundo aparelho e o silêncio individual. Exclua o som e confirme que a sala deixa de enviar o efeito. Teste o modo compacto também em um canal de texto com mais de 180 linhas carregadas.

## Checklist da futura candidata à publicação

- [ ] Gerar e verificar a pasta web do Beta com origens exclusivas, aplicar as migrações apenas no Supabase Beta, instalar a função lk-token da mesma versão e preparar duas contas fictícias. Manter a aba **Ativar o Beta em ambiente isolado** como procedimento único.
- [ ] Rodar o roteiro em dois aparelhos e repetir captura e segundo plano nos navegadores e sistemas que a candidata anuncia. Registrar resolução e FPS efetivos, mídia compartilhada com áudio, PiP, perda de rede e encerramento voluntário.
- [ ] Conferir casos negativos de acesso a voz, busca, anexos, convites e histórico administrativo. Usar o Supabase e LiveKit Beta para confirmar as políticas, o comportamento de cache e a revogação de participantes conectados.
- [ ] Passar smoke, regressões automatizadas e as rotinas de autorização. Validar atualização e recuperação em cópia separada. Registrar como restaurar a versão anterior da interface e da função e como reverter migrações em ambiente isolado.
- [ ] Conferir orçamento e cotas, testar HTTPS em Windows e celular e registrar limitações de plataforma. Revisar backup e compatibilidade dos clientes antes de qualquer mudança de dados.
- [ ] Registrar o commit candidato e obter autorização específica para publicar ou migrar produção.

Anote a versão do RODA, sistema e navegador de cada aparelho, o número do passo e o que cada conta viu ou ouviu. Marque cada passo como **passou**, **falhou** ou **indisponível na plataforma**. Evite incluir senhas, telas privadas ou tokens nas capturas.

### Validação comparativa do desktop

Execute a mesma sessão isolada no Windows 2.0.2 e na candidata Tauri. Verifique X, minimizar, restaurar, bandeja e saída explícita. Ative o PTT da chamada e o atalho na bandeja. Confirme que a soltura em outro aplicativo silencia a faixa, inclusive após trocar de janela. Compare a transmissão principal, PiP, compartilhamento estéreo e som de retorno. Registre resultados com dois dispositivos, separadamente das capturas sintéticas.
