# Teste de chamadas do RODA com duas contas

## Configurar o RODA Beta

1. Reserve um projeto Supabase Free separado, se houver vaga, e um projeto LiveKit de teste dentro da franquia gratuita. Configure a origem HTTPS Beta em **Authentication → URL Configuration** no Supabase. Aplique as migrações versionadas em ordem exclusivamente no projeto de teste e instale a função `lk-token`. Configure `LK_URL`, `LK_KEY` e `LK_SECRET` como segredos dessa função. Quando LiveKit Cloud usar domínio personalizado, configure também `LK_CLOUD=true`. Use um domínio de teste diferente do endereço do RODA em produção.
2. Em **Authentication → Users**, crie duas contas fictícias confirmadas no projeto de teste. Entre com A, crie um servidor e um convite e entre com B pelo convite. Adicione as duas contas como amigas e crie salas de texto e voz contendo apenas dados fictícios.
3. Execute o comando abaixo na raiz do projeto. Sirva a pasta gerada em um host estático HTTPS que você controla e mantenha a URL exclusiva do Beta. Abra esse endereço no celular. No Windows, execute `Abrir-Roda-Beta.cmd` da pasta gerada. O atalho abre o Edge em janela de aplicativo com um perfil exclusivo para aquele endereço. O instalador nativo do RODA ainda serve a produção.

```powershell
$env:RODA_TEST_SUPABASE_URL = 'https://SEU-PROJETO-DE-TESTE.supabase.co'
$env:RODA_TEST_SUPABASE_KEY = 'SUA_CHAVE_PUBLICA_DO_PROJETO_DE_TESTE'
$env:RODA_BETA_WEB_URL = 'https://SEU-ENDERECO-BETA'
node ferramentas/preparar-roda-teste.cjs
```

**Diagnóstico.** Confira o título “Roda — teste isolado” e o cadeado HTTPS nos dois aparelhos. Falha no login indica verificar a URL e a chave pública de teste, a confirmação dos usuários e o domínio permitido no Supabase. Se apenas a voz falhar, verifique os registros da função `lk-token` no projeto Beta. Respostas 403 indicam acesso recusado. Em 503, confira os segredos LiveKit. Para 502 na revisão de acessos, use o botão de revisão e verifique a API do LiveKit. Se a sala abrir mas áudio ou vídeo falhar, confirme permissões locais de mídia e teste de outra rede.

**Limpeza.** Saia das contas, feche apenas a janela do Beta e remova a pasta gerada e o perfil Beta correspondente em `%LOCALAPPDATA%\RodaBeta`. O caminho do perfil consta no atalho. Retire a publicação de teste e pause ou remova apenas os projetos isolados, conforme a necessidade de preservar seus dados fictícios.

## Sequência de verificação

Use a mesma versão de teste nos dois aparelhos, com contas diferentes que já sejam amigas. Sugestão: Windows com fones e um celular. Reserve dez minutos. Para testar o som da transmissão, abra uma aba com um áudio simples no computador.

1. **Voz:** a conta A liga para B. Cada pessoa fala e confirma que ouve a outra. Alterne o microfone, ligue a câmera e confirme que o vídeo aparece no outro aparelho.
2. **Tela e som:** em A, compartilhe a aba e marque a opção de compartilhar áudio, se aparecer. Em B, confirme imagem e som com A falando ao mesmo tempo. Teste o volume da voz e da transmissão separadamente. Registre se a opção de áudio não estiver disponível.
3. **Visualização:** em B, alterne Grade, Foco e Tela cheia. Abra a janela flutuante se o navegador oferecer esse controle. Navegue até uma conversa e volte para a chamada.
4. **Segundo plano e reconexão:** minimize A por 30 segundos e confirme em B se voz e vídeo seguem ativos. No celular, teste separadamente voltar da tela bloqueada. Desconecte o Wi-Fi de B por alguns segundos, reconecte e observe o retorno da mídia.
5. **Saída:** pare de compartilhar e inicie outra vez. Encerre a chamada voluntariamente em ambos. Confirme que a câmera, o microfone e a transmissão foram liberados e que a chamada não reiniciou ao voltar ao app.

Se houver conexão limitada, repita o passo 2 com 480p e 15 FPS selecionados antes de iniciar a transmissão. Anote se imagem e áudio ficaram estáveis. O seletor de captura, a resolução efetiva e as opções de áudio dependem da plataforma.

No computador, escolha a tecla V, B ou T em **Voz e vídeo**. Com o microfone já preparado na chamada, ative **Aperte para falar**. B deve ouvir A apenas enquanto a tecla estiver pressionada. Teste soltar a tecla, alternar de janela com a tecla pressionada, digitar uma mensagem e sair da chamada durante uma tentativa de fala. Ao voltar à janela, a transmissão só deve começar com uma nova pressão deliberada.

6. **Canais privados:** A torna privados um canal de texto e um de voz, com uma mensagem e um anexo fictício no texto. Confirme que B não vê, busca nem entra nesses canais sem autorização. Autorize B e confirme leitura, acesso ao anexo e entrada na voz. B permanece conectado enquanto A revoga o acesso. Confirme que B foi removido, que A permanece na sala e que B não consegue obter um novo token nem baixar novamente o anexo pelo RODA. Teste também tornar privado um canal de voz já ocupado. Em caso de falha, use Revisar acessos na voz. Tokens emitidos em servidores próprios e URLs assinadas anteriores podem funcionar até expirar. Os downloads já salvos permanecem com quem os recebeu.
7. **Efeitos:** em B, abra **Efeitos da chamada** e ative a escuta. Em A, use **Prévia** para verificar que apenas A ouve. Depois use **Enviar** para B ouvir o efeito. Repita rapidamente para conferir o intervalo de envio. Em B, silencie os efeitos de A sem silenciar o microfone de A.

Anote a versão do RODA, sistema e navegador de cada aparelho, o número do passo e o que cada conta viu ou ouviu. Marque cada passo como **passou**, **falhou** ou **indisponível na plataforma**. Evite incluir senhas, telas privadas ou tokens nas capturas.
