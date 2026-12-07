# Teste de chamadas do RODA com duas contas

## Montar o ambiente isolado

Use um Supabase de teste com as migrações deste checkout, a função `lk-token` e credenciais de um LiveKit de teste configuradas apenas na função. Para testar canais privados, aplique a migração de categorias antes da migração de acesso. Crie duas contas fictícias e adicione ambas a um servidor de teste. Mantenha uma como administradora e outra como membro.

Em PowerShell, informe o endereço HTTPS e **a chave pública** do Supabase de teste. Gere o pacote na raiz do repositório:

```powershell
$env:RODA_TEST_SUPABASE_URL = 'https://SEU-PROJETO-DE-TESTE.supabase.co'
$env:RODA_TEST_SUPABASE_KEY = 'SUA_CHAVE_PUBLICA_DO_PROJETO_DE_TESTE'
node ferramentas/preparar-roda-teste.cjs
```

Sirva por HTTPS a pasta `bin/roda-teste-…` indicada pelo comando em um endereço de teste acessível aos dois aparelhos. Abra a URL nos navegadores. A versão instalada do Windows continua apontada para produção. A preparação do pacote não cria contas nem publica a pasta.

## Sequência de verificação

Use a mesma versão de teste nos dois aparelhos, com contas diferentes que já sejam amigas. Sugestão: Windows com fones e um celular. Reserve dez minutos. Para testar o som da transmissão, abra uma aba com um áudio simples no computador.

1. **Voz:** a conta A liga para B. Cada pessoa fala e confirma que ouve a outra. Alterne o microfone, ligue a câmera e confirme que o vídeo aparece no outro aparelho.
2. **Tela e som:** em A, compartilhe a aba e marque a opção de compartilhar áudio, se aparecer. Em B, confirme imagem e som com A falando ao mesmo tempo. Teste o volume da voz e da transmissão separadamente. Registre se a opção de áudio não estiver disponível.
3. **Visualização:** em B, alterne Grade, Foco e Tela cheia. Abra a janela flutuante se o navegador oferecer esse controle. Navegue até uma conversa e volte para a chamada.
4. **Segundo plano e reconexão:** minimize A por 30 segundos e confirme em B se voz e vídeo seguem ativos. No celular, teste separadamente voltar da tela bloqueada. Desconecte o Wi-Fi de B por alguns segundos, reconecte e observe o retorno da mídia.
5. **Saída:** pare de compartilhar e inicie outra vez. Encerre a chamada voluntariamente em ambos. Confirme que a câmera, o microfone e a transmissão foram liberados e que a chamada não reiniciou ao voltar ao app.

Se houver conexão limitada, repita o passo 2 com 480p e 15 FPS selecionados antes de iniciar a transmissão. Anote se imagem e áudio ficaram estáveis. O seletor de captura, a resolução efetiva e as opções de áudio dependem da plataforma.

No computador, escolha a tecla V, B ou T em **Voz e vídeo**. Com o microfone já preparado na chamada, ative **Aperte para falar**. B deve ouvir A apenas enquanto a tecla estiver pressionada. Teste soltar a tecla, alternar de janela com a tecla pressionada, digitar uma mensagem e sair da chamada durante uma tentativa de fala. Ao voltar à janela, a transmissão só deve começar com uma nova pressão deliberada.

6. **Canais privados:** A torna privados um canal de texto e um de voz, com uma mensagem e um anexo fictício no texto. Confirme que B não vê, busca nem entra nesses canais sem autorização. Autorize B e confirme leitura, acesso ao anexo e entrada na voz. B sai da voz, A revoga o acesso e B tenta entrar novamente. A revogação não encerra conexões que já estavam ativas e links assinados emitidos antes da revogação podem continuar válidos até a expiração.
7. **Efeitos:** em B, abra **Efeitos da chamada** e ative a escuta. Em A, use **Prévia** para verificar que apenas A ouve. Depois use **Enviar** para B ouvir o efeito. Repita rapidamente para conferir o intervalo de envio. Em B, silencie os efeitos de A sem silenciar o microfone de A.

Anote a versão do RODA, sistema e navegador de cada aparelho, o número do passo e o que cada conta viu ou ouviu. Marque cada passo como **passou**, **falhou** ou **indisponível na plataforma**. Evite incluir senhas, telas privadas ou tokens nas capturas.
