# RIKVEN Sistemas — ERP multissistema

ERP com cinco sistemas prontos — **locação, clínicas, oficinas, lojas e barbearias** —
cada um com suas telas, cadastros, agenda, financeiro e documentos. O sistema de
locação inclui pedidos, estoque, caixa, relatórios e contratos em PDF. Feito em **React + TypeScript + Vite**,
com **Firebase** (Authentication + Firestore) e **Cloudinary** (fotos),
hospedado no **GitHub Pages**. Funciona 100% no navegador, sem servidor próprio.

## Central de painéis (dono da plataforma)

Acesso em `#/central`, só para contas listadas em `platformAdmins/{uid}`.

- **Painéis**: indicadores, alerta de vencimentos, filtros (situação, sistema, busca), ordenação,
  seleção em lote (somar/tirar dias, desativar, reativar), exportação para planilha (CSV).
- **Gerenciar (por painel)**:
  - *Plano e dias*: somar ou tirar dias do teste (−7, −1, +1, +7, +15, +30 ou qualquer número),
    definir data exata, encerrar agora; virar assinante (com ou sem validade); renovar a assinatura;
    registrar pagamento; voltar para teste; desativar; renomear; excluir.
  - *Contato e notas*: telefone, e-mail, mensalidade e observações (área privada) e mensagens
    prontas de WhatsApp/e-mail conforme a situação do painel.
  - *Usuários*: lista de usuários, contagem de uso e envio de e-mail de redefinição de senha.
  - *Histórico*: tudo o que foi feito no painel e os pagamentos registrados.
- **Financeiro**: recebido no mês, receita mensal combinada e assinaturas vencendo.
- **Atividade**: auditoria de tudo o que a Central fez.
- **Ajustes**: duração padrão do teste para painéis novos (1 a 90 dias) e "alinhar" os testes
  que já estão rodando à nova duração.

### Regras de acesso por data

- **Teste vencido**: painel bloqueado no próximo acesso (dados preservados).
- **Assinante sem validade**: nunca vence (comportamento antigo).
- **Assinante com validade**: bloqueado 3 dias depois de vencer (carência). Ajuste em
  `SUBSCRIPTION_GRACE_DAYS` (`src/firebase/tenant.ts`).

### Coleções novas no Firestore (só o dono da plataforma acessa, exceto `platformConfig`)

| Coleção | Para quê |
|---|---|
| `platformConfig/main` | `trialDays` — duração padrão do teste (leitura pública, para o site mostrar) |
| `platformMeta/{código}` | contato, observações e mensalidade de cada painel (privado) |
| `platformPayments/{id}` | pagamentos registrados na Central |
| `platformLog/{id}` | histórico/auditoria (só criação; não edita nem apaga) |

**Importante:** depois de atualizar o projeto, publique o arquivo `firestore.rules` no Console do
Firebase. Sem isso o cadastro de painéis novos falha (o limite do teste nas regras mudou de 15 para
a duração configurada + 1 dia) e a Central não consegue gravar contato, pagamentos nem histórico.

## Funcionalidades

- **Login** por nome de usuário, com bloqueio temporário após tentativas erradas
- **Permissões** por módulo e ação, por funcionário (admin tem acesso total)
- **Clientes** e **Produtos/Estoque** com busca, edição e fotos
- **Pedidos** com número sequencial, verificação de conflito de disponibilidade,
  múltiplos pagamentos, cancelamento e edição
- **Documentos** em PDF: contrato, retirada e pedido interno
- **Financeiro**, **Caixa** e **Despesas** com gráficos e filtros por período
- **Agenda** (provas, retiradas, devoluções e eventos próprios)
- **Relatórios** e **Lista de separação** com exportação em PDF e Excel
- **Logs de auditoria**, **pesquisa global** e **notificações**
- **Backup** e tema claro/escuro, com layout responsivo para celular

## Como rodar

Pré-requisito: Node.js 20 ou superior.

```bash
npm install
npm run dev
```

Build de produção: `npm run build` (gera a pasta `dist/`).

## Configuração

Os dados de conexão ficam em dois arquivos. **Preencha com os dados do seu
próprio projeto** e nunca publique chaves secretas.

**`src/firebase/firebaseConfig.ts`** — configuração web do Firebase
(Console Firebase > Configurações do projeto > Seus apps):

```ts
const firebaseConfig = {
  apiKey: "...",
  authDomain: "SEU-PROJETO.firebaseapp.com",
  projectId: "SEU-PROJETO",
  storageBucket: "SEU-PROJETO.firebasestorage.app",
  messagingSenderId: "...",
  appId: "...",
};
```

**`src/cloudinary/cloudinaryConfig.ts`** — apenas dois valores:

- `CLOUDINARY_CLOUD_NAME`: o *cloud name* da conta
- `CLOUDINARY_UPLOAD_PRESET`: nome de um *upload preset* do tipo **Unsigned**

> **Segurança:** o sistema roda no navegador, então tudo que está no código é
> público. Nunca coloque o **API Secret** do Cloudinary, senhas ou chaves de
> serviço em nenhum arquivo do repositório. A proteção dos dados é feita pelas
> regras do Firestore (`firestore.rules`) e pelo login.

## Primeira instalação

1. No Firebase, ative **Authentication** (método E-mail/Senha) e **Firestore Database**.
2. Na aba *Regras* do Firestore, publique o conteúdo de `firestore.rules`.
3. Em *Authentication > Configurações > Domínios autorizados*, adicione o
   domínio do GitHub Pages (`SEU-USUARIO.github.io`).
4. Crie o primeiro administrador:
   - Em *Authentication*, adicione um usuário com e-mail e senha e anote o **UID**.
   - No Firestore, crie o documento `users/<UID>` com os campos:
     `loginUsername` (texto), `email` (texto, o mesmo do Authentication),
     `name` (texto), `role` = `admin`, `active` = `true` e `permissions` (mapa vazio).
5. Entre no sistema, abra **Configurações > Empresa** e preencha os dados da
   empresa antes de gerar o primeiro contrato. Os demais funcionários são
   criados em **Configurações > Funcionários**.

## Publicação (GitHub Pages)

O workflow `.github/workflows/deploy.yml` compila o projeto e publica a pasta
`dist/` na branch `gh-pages` a cada push na `main`.

1. Envie o código para o repositório (branch `main`).
2. Em *Settings > Pages*, selecione a branch `gh-pages` e a pasta `/ (root)`.
3. O site fica disponível em `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`.

O `vite.config.ts` usa `base: "./"`, então funciona com qualquer nome de repositório.

> **Tela branca após publicar?** Confirme que a branch `gh-pages` está
> selecionada em *Pages*, que o domínio está em *Domínios autorizados* no
> Firebase e que a `apiKey` foi copiada corretamente.

## Estrutura de pastas

```
src/
  components/   componentes reutilizáveis (modais, busca, notificações...)
  contexts/     autenticação e tema
  firebase/     configuração do Firebase e sessão secundária
  cloudinary/   configuração do Cloudinary
  hooks/        hooks compartilhados
  layouts/      layout principal (menu lateral e topo)
  pages/        telas (Dashboard, Pedidos, Clientes, Produtos, Financeiro...)
  services/     toda a comunicação com o Firestore
  types/        tipos compartilhados
  utils/        funções auxiliares (datas, totais, exportação...)
```

As páginas nunca acessam o Firestore diretamente: tudo passa por `services/`.

## Observações

- O e-mail do contrato abre o aplicativo de e-mail do usuário (`mailto:`);
  o PDF precisa ser anexado manualmente.
- Para cadastrar funcionários sem deslogar o administrador, o sistema usa uma
  segunda instância isolada do Firebase (`src/firebase/secondaryAuth.ts`).
- O histórico completo de alterações do projeto está em `docs/HISTORICO.md`.

---

## Sistemas disponíveis (locação, clínica, oficina e loja)

Ao criar o painel, a empresa escolhe o sistema (`segment` no documento `tenants/{codigo}`):

| Sistema | Telas principais |
|---|---|
| `locacao` (padrão; painéis antigos) | Pedidos, estoque, agenda, caixa, relatórios, notas fiscais |
| `clinica` | Agenda de consultas, pacientes + prontuário, procedimentos, profissionais, faturamento |
| `oficina` (prestação de serviço) | Ordens de serviço, veículos, clientes, peças (estoque com baixa automática), serviços, mecânicos, faturamento |
| `loja` | Vendas no balcão (PDV com carrinho, pagamento misto, fiado, recibo), produtos com estoque, clientes, faturamento |

- Configuração dos sistemas: `src/utils/segments.ts`
- Menu por sistema: `NAV_ITEMS` em `src/layouts/MainLayout.tsx` (campo `segments`)
- Rotas por sistema: `src/App.tsx` (`Only`, `Home`, `BySegment`)
- Textos da página inicial: `src/pages/Landing/landingContent.ts`
- Cadastro direto em um sistema: `#/criar-painel?sistema=clinica` (ou `oficina`, `locacao`)

**Importante ao publicar:** publique o `firestore.rules` atualizado (novo campo `segment` e coleções
`patients`, `appointments`, `medicalRecords`, `vehicles`, `parts`, `serviceOrders`, `staff`, `services`).
Sem isso, criar painéis e usar as telas novas será negado pelo Firestore.

### Tema visual por sistema
- Cores: `index.css`, blocos `[data-segment="..."]` (claro) e `html.dark [data-segment="..."]` (escuro).
  O app põe `data-segment` no `<html>`; a página inicial e o cadastro usam o atributo em blocos isolados.
- Figuras decorativas: `src/components/SegmentArt.tsx` (`ART_GLYPHS` define as figuras de cada sistema).
- Para criar um sistema novo: acrescente o id em `utils/segments.ts`, um bloco de cores no `index.css`,
  as figuras em `ART_GLYPHS`, o conteúdo em `landingContent.ts`, o menu (`NAV_ITEMS`) e as rotas (`App.tsx`).
- A "cor de destaque" escolhida em Configurações continua valendo por cima da cor do sistema.

---

## AGENDAMENTOS COM CLIENTES (todos os sistemas) e sistema de Barbearia/Salão

Aba **AGENDAMENTOS COM CLIENTES** (`/agendamentos-clientes`, módulo `bookings`), separada da "Agenda" interna da locação.

- **Página pública** em `#/agendar/<código-do-painel>` — sem login, com capa, logo, cor e tema escolhidos pelo dono
  (`src/pages/Booking/PublicBooking.tsx`). Serviço → profissional → calendário e horários livres → dados → confirmação.
- **Painel** (`src/pages/Bookings/`): *Agenda* (dia, mês, pendentes, novo, remarcar, pagamento, WhatsApp),
  *Tipos de agendamento* (duração, intervalo, gratuito / sinal / total, quem atende),
  *Equipe e horários* (dias, faixas, pausas, folgas) e *Página e link* (personalização, regras, Pix).
- **Sem choque de horário:** o dia é dividido em blocos de 15 min; cada bloco ocupado vira um documento em
  `bookingSlots` com id único (`pessoa_data_hhmm`). O Firestore não deixa criar dois iguais.
- **Coleções novas** (por painel): `bookingConfig/main`, `bookingServices`, `bookingStaff`, `bookings`, `bookingSlots`.
- **Cobrança:** gera o Pix "copia e cola" com o valor; a confirmação do recebimento é manual no painel.
- **Sistema `barbearia`:** novo segmento (`utils/segments.ts`) com dashboard, clientes (montados dos agendamentos),
  faturamento e despesas, tema rosa/dourado.

**Importante ao publicar:** publique o `firestore.rules` atualizado. Sem isso a página pública e a criação de painéis
`barbearia` serão negadas. Depois teste no Console do Firebase (aba Regras → Simulador) ou faça um agendamento de teste.

---

## Segurança — o que as regras garantem (e o que não)

**Painel original (RIKVEN) e painéis novos**

- `users` (raiz) **não é mais legível sem login**: cada pessoa lê o próprio perfil e só o admin lista/escreve. O login por nome de usuário usa o índice público `loginLookup` (chave `codigo__usuario`; no painel original, `rikven__usuario`), que só permite leitura direta pela chave.
- Funcionários ficam sempre na coleção **`users`**. Não existe mais a coleção `employees` (regras, backup e exclusão de painel foram alinhados).
- Permissões finas por módulo (ver/criar/editar por tela) são aplicadas **na interface** (`ProtectedRoute`, `useAuth().can()`). No Firestore a garantia é por **role** e por **isolamento de painel**: cancelar pedido/venda, excluir cadastros, pagamentos, despesas e notas fiscais exigem gerente/admin; excluir caixa, pedidos, vendas e ordens de serviço exige admin; configurações são só do admin.
- **Bloqueio de tentativas de login** (5 tentativas / 15 min) é guardado no `localStorage` do navegador: serve para desencorajar erro de digitação, **não é proteção real** contra ataque (basta limpar o storage ou trocar de aparelho). Proteção real exige backend (Cloud Function / App Check / limite no Auth).
- **Aprovação de admin** (cancelar pedido, excluir pagamento): a senha do aprovador é digitada na sessão do operador e usada numa segunda instância do Firebase (`secondaryAuth`), descartada em seguida. É um risco operacional conhecido; evolução futura: Custom Claims ou Cloud Function.
- **Teste grátis**: ao vencer, o painel é bloqueado (login recusado e sessão encerrada). Controlado por `BLOCK_EXPIRED_TRIAL` em `src/firebase/tenant.ts`; com `false` só aparece o aviso. O painel original e painéis `active` nunca vencem.

**Ao empacotar/entregar o projeto:** não inclua a pasta `.git` (use `git archive` ou exclua ao zipar). Nunca coloque API Secret do Cloudinary nem service account. No Cloudinary, restrinja o *upload preset unsigned* (tipos de arquivo, tamanho, pasta).

### Ordem de publicação (migração do painel original)

1. Publique o **app** novo (build) — o admin do painel original, ao entrar, cria os registros `loginLookup` dos funcionários que ainda não tinham.
2. Publique o `firestore.rules` no Console do Firebase.
   - Atenção: se publicar as regras **antes** de o admin entrar uma vez com o app novo, ninguém do painel original consegue logar (falta o `loginLookup`). Por isso: regras só depois do passo 1 — e o passo 1 precisa das regras novas de `loginLookup` para gravar. Caminho seguro: (a) publicar primeiro **apenas o bloco `loginLookup`** novo mantendo `/users` com `allow read: if true` temporariamente, (b) admin entra uma vez, (c) publicar o arquivo completo.
3. Teste: login no painel original, login em um tenant, criar funcionário nos dois, backup e exclusão de painel de teste na Central.

## Venda de produtos e código de barras

**Venda de produtos em todos os sistemas.** A Loja sempre tem *Produtos* e *Vendas*. Clínica, Barbearia/Salão e Oficina
podem ligar em **Configurações → Empresa → "Também vendo produtos"** (o administrador liga e desliga; desligar só esconde as
telas). Ligado, o estoque baixa sozinho, as vendas entram no Financeiro (faturamento e "a receber"), na busca do topo, no sino
de avisos (estoque baixo, fiado) e no backup. Na ficha do paciente há o atalho **Vender produto**.

**Código de barras.** Funciona em Produtos, Vendas, Peças e Ordem de Serviço (oficina), Produtos e Pedidos (locação):
- *Bipador (USB/Bluetooth)*: nenhuma configuração; vale no campo de busca e com o cursor fora de qualquer campo.
- *Câmera*: botão com ícone de código de barras. Usa `BarcodeDetector` quando o navegador tem e, senão, o ZXing (carregado sob demanda). Exige https (ou localhost).
- Bipar um código ainda não cadastrado abre o cadastro já preenchido; o botão **Gerar** cria um EAN-13 interno; **Etiqueta** imprime 50×30 mm (Code 128).

Código: `src/utils/barcode.ts`, `src/components/BarcodeScanner.tsx`, `src/hooks/useBarcodeWedge.ts`, `src/hooks/useProductSales.ts`.
