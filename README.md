# CinemaBattle Online

Modo individual preservado. Multiplayer por turnos: 2 a 6 jogadores, mesmo filme e pistas compartilhadas por rodada. Cada erro libera a próxima pista conforme as regras originais; o primeiro acerto ou cinco erros coletivos encerram a rodada para todos. O primeiro jogador alterna entre rodadas. O painel mostra o último chute de cada participante e a vez atual. A pontuação continua compatível com as regras existentes do Firestore: 5 menos os erros individuais do jogador que acertou. Apenas o anfitrião inicia a próxima rodada. Todos devem recarregar o jogo e criar uma nova sala ao atualizar.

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
Uso casual entre amigos: o documento da sala é legível por usuários autenticados que conheçam o código; o CSV e a resposta estão disponíveis no cliente. Não é um sistema antifraude. Regras impedem modificar outros jogadores, iniciar rodadas sem ser anfitrião e inflar pontuação sem registrar o acerto, mas não impedem que alguém descubra a resposta pelo código. O anfitrião pode fechar a sala; se abandonar sem fechar, não há expiração automática nem transferência de anfitrião. Salas antigas podem ser excluídas manualmente no console. Recarregar o mesmo navegador tenta recuperar a sala pela identidade anônima; use outro perfil para simular outro jogador. A vez e o encerramento coletivo são verificados pelo cliente e na transação, mas as regras existentes do Firestore não impõem essas restrições a clientes modificados. O histórico mostra apenas o último chute de cada jogador; a saída durante uma rodada remove seus dados e pode alterar a contagem e a ordem dos turnos. A lógica de turnos foi testada por simulação de estados, sem teste ponta a ponta com dois clientes reais conectados ao Firebase.
