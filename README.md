# CinemaBattle Online

Modo individual preservado. Multiplayer: 2 a 6 jogadores, mesmo filme por rodada, cinco tentativas individuais, pontos de 5 a 1 por acerto, zero por derrota. O anfitrião avança e pode encerrar a rodada antes dos demais com confirmação.

## Configurar Firebase (Spark)
1. Crie um projeto em https://console.firebase.google.com/ e registre um app Web (`</>`).
2. Copie o objeto `firebaseConfig` para `firebase-config.js`, preservando `export const firebaseConfig = ...;`.
3. Em Authentication > Sign-in method, habilite Anonymous/Anônimo. Em Settings > Authorized domains, adicione `opaulofelipe.github.io`.
4. Em Firestore Database, crie o banco (default), Standard, modo produção, região southamerica-east1 (São Paulo) se disponível.
5. Na aba Rules, cole integralmente o conteúdo de `firestore.rules` e publique.
6. Em GitHub > Settings > Pages, use Deploy from a branch > main > / (root). Abra https://opaulofelipe.github.io/CinemaBattle/ depois da publicação.
7. Teste em dois navegadores/perfis distintos. Digite apelidos, crie uma sala e compartilhe o código. Inicie com dois jogadores.

Não é necessário npm, CLI, Firebase Hosting, Cloud Functions ou cadastrar usuários por e-mail. O arquivo CSV fica no GitHub. O modo online precisa de internet e usa o SDK por CDN.

## Limitações
Uso casual entre amigos: o documento da sala é legível por usuários autenticados que conheçam o código; o CSV e a resposta estão disponíveis no cliente. Não é um sistema antifraude. Regras impedem modificar outros jogadores, iniciar rodadas sem ser anfitrião e inflar pontuação sem registrar o acerto, mas não impedem que alguém descubra a resposta pelo código. O anfitrião pode fechar a sala; se abandonar sem fechar, não há expiração automática nem transferência de anfitrião. Salas antigas podem ser excluídas manualmente no console. Recarregar o mesmo navegador tenta recuperar a sala pela identidade anônima; use outro perfil para simular outro jogador. Não foi testado contra um projeto Firebase ativo.
