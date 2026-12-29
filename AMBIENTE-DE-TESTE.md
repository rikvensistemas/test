# Ambiente de teste das notas fiscais

Nada aqui mexe no projeto dos seus clientes, desde que você use sempre `--project SEU-ID-DE-TESTE`.

## 1. No console do Firebase (console.firebase.google.com)
1. Crie um projeto novo (ex.: rikven-teste).
2. Ative **Authentication > E-mail/senha** e **Firestore Database** (região southamerica-east1).
3. Mude para o plano **Blaze** (necessário para as funções) e crie um alerta de orçamento.
4. Em Configurações do projeto, adicione um app da Web e copie os dados da configuração.

## 2. No seu computador, na pasta do projeto
Crie o arquivo `.env.teste.local` com uma linha só (use os dados do passo 1.4, em formato JSON, com aspas nos nomes):

    VITE_FIREBASE_CONFIG={"apiKey":"...","authDomain":"...","projectId":"...","storageBucket":"...","messagingSenderId":"...","appId":"..."}

Depois:

    npm install
    cd functions && npm install && cd ..
    npx firebase-tools login
    openssl rand -base64 32
    npx firebase-tools functions:secrets:set FISCAL_KEY --project SEU-ID-DE-TESTE
    npx firebase-tools deploy --project SEU-ID-DE-TESTE --only firestore:rules,functions:salvarCertificado,functions:apagarFiscal,functions:gerarCodigoCaixa,functions:sincronizarCaixa,functions:emitirNota,functions:cancelarNota,functions:consultarPrefeitura,functions:emitirNfceTeste,functions:cancelarNfce,functions:resolverNota,functions:cartaCorrecao,functions:inutilizarNumeros
    npm run dev -- --mode teste

No Windows sem `openssl`: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`

## 3. Primeiro acesso
1. Em Authentication, crie o seu usuário e copie o UID.
2. No Firestore, crie o documento `platformAdmins/SEU-UID` (pode ter só o campo `nome`).
3. Abra o endereço que o `npm run dev` mostrar, entre e crie um painel de teste.

## Cuidados
- Publique só as funções da lista acima. As de pagamento têm endereços do projeto oficial.
- Não envie `git push` para a branch principal antes de testar: o GitHub publica o site automaticamente.
- Mesmo no projeto de teste, o botão **oficial** emite nota de verdade. Use só o botão de teste.
