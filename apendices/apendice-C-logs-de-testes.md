# Apêndice C — Logs de testes

Saídas brutas das duas suítes de teste do projeto, capturadas na mesma execução e
transcritas sem edição, resumo ou truncamento. A única intervenção é a marcação do
bloco de código em volta de cada saída.

Tudo o que aparece dentro dos blocos é saída literal do terminal, inclusive strings que
parecem caminhos de arquivo, comandos ou URLs emitidas pelo próprio log (saída do Prisma,
avisos do runner de teste). São texto do programa, não links: este
documento não contém hiperlink nenhum e, por isso, não há nele página a abrir ou a
verificar em navegador.

## Testes de Integração (Jest + Supertest)

A suíte cobre autenticação, controle de acesso por perfil (RBAC), validação de entrada e os fluxos de negócio dos módulos de Clientes, Filiais, Obrigações, Simulador Fiscal, Administração e Dashboard.

Comando, em `Backend/`: `set -a; . ./.env; set +a; npx jest --verbose --silent`
(o `.env` é carregado porque as suítes exigem `DATABASE_URL_TEST` e recusam rodar
contra o banco de desenvolvimento; sem ele o Jest aborta com 7 suítes e exit 1.
`--silent` suprime os `console.log`/`console.error` emitidos dentro dos testes — em
grande parte ruído esperado de casos negativos, como os erros de constraint do Prisma
provocados de propósito nos cenários de CNPJ duplicado e de FK inválida. Nomes de teste,
suítes e o resumo final permanecem intactos).

```text
◇ injected env (0) from .env // tip: ⌘ suppress logs { quiet: true }
◇ injected env (0) from .env // tip: ⌘ suppress logs { quiet: true }
[test-db-setup] prisma migrate deploy → postgresql://testuser:***@localhost:5435/[hidden: stored credential]_test?schema=public
Environment variables loaded from .env
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "[hidden:%20stored%20credential]_test", schema "public" at "localhost:5435"

4 migrations found in prisma/migrations


No pending migrations to apply.
[test-db-teardown] 5 tabelas limpas.
[test-db-setup] banco de teste pronto.
PASS tests/dashboard.test.js
  GET /api/dashboard/stats
    ✓ sem token: 401 (5 ms)
    ✓ contadores e Fila de Foco refletem os dados inseridos no banco (96 ms)
    ✓ auxiliar, contador e administrador veem as mesmas linhas (sem filtro por perfil) (30 ms)

PASS tests/clientes.test.js
  GET /api/clientes + POST /api/clientes — sem guard contadorOrAbove
    ✓ auxiliar autenticado lista todos os clientes, inclusive os criados por outro perfil (35 ms)
    ✓ auxiliar autenticado cria cliente (create é permitido pelo RBAC documentado) (8 ms)
    ✓ contador e administrador também listam e criam (visão completa cruzada) (19 ms)
    ✓ sem token: 401 MISSING_TOKEN (autenticar vale para todos os verbos) (1 ms)
    ✓ filtros q e status são aplicados na listagem (16 ms)
    ✓ POST sem campos obrigatórios: 400 (6 ms)
    ✓ CNPJ malformado: 400 e nada é persistido (7 ms)
    ✓ CNPJ válido com máscara é aceito (strip de caracteres não numéricos) (5 ms)
    ✓ CNPJ duplicado: 409 P2002 (20 ms)
  GET /api/clientes/:id
    ✓ cliente existente: 200 com filiais e obrigações (11 ms)
    ✓ id inexistente: 404 (3 ms)
  PUT /api/clientes/:id — exige contadorOrAbove
    ✓ auxiliar recebe 403 INSUFFICIENT_ROLE e o registro não muda (8 ms)
    ✓ contador e administrador editam: 200 com dados novos (17 ms)
    ✓ id inexistente com contador: 404 P2025 (6 ms)
  DELETE /api/clientes/:id — exige contadorOrAbove
    ✓ auxiliar recebe 403 e o cliente continua existindo (14 ms)
    ✓ administrador exclui: 200 e o registro some (17 ms)
    ✓ id inexistente com contador: 404 (7 ms)

PASS tests/filiais.test.js
  Nível de proteção dos 5 endpoints
    ✓ auxiliar autenticado cria e lista filiais (POST e GET sem guard de perfil) (31 ms)
    ✓ contador e administrador também criam e listam (visão completa cruzada) (34 ms)
    ✓ PUT e DELETE com auxiliar: 403 INSUFFICIENT_ROLE e nenhum efeito (19 ms)
    ✓ sem token: 401 MISSING_TOKEN (2 ms)
  CNPJ da filial (campo próprio, validado após a correção)
    ✓ CNPJ malformado no POST: 400 e nada é persistido (9 ms)
    ✓ CNPJ malformado no PUT: 400 e o registro não muda (12 ms)
    ✓ CNPJ opcional: filial sem CNPJ é aceita; CNPJ válido com máscara também (17 ms)
    ✓ CNPJ de filial duplicado: 409 (29 ms)
  Relacionamento com Cliente e isolamento cross-client
    ✓ criar filial com id_cliente inexistente: 400 (9 ms)
    ✓ filial de cliente alheio é acessível: 200 (diverge do 404 de Simulação Fiscal) (18 ms)
    ✓ GET /:id inexistente: 404 (3 ms)
  Ciclo de escrita com contador e administrador
    ✓ PUT edita e DELETE remove com contador/administrador (69 ms)
    ✓ PUT e DELETE com id inexistente: 404 (15 ms)
    ✓ DELETE de filial com obrigação vinculada: 409 (26 ms)

PASS tests/obrigacoes.test.js
  Nível de proteção dos endpoints
    ✓ auxiliar autenticado cria e lista obrigações (POST/GET sem guard de perfil) (64 ms)
    ✓ PUT e DELETE com auxiliar: 403 INSUFFICIENT_ROLE e nenhum efeito (21 ms)
    ✓ sem token: 401 MISSING_TOKEN (3 ms)
  Isolamento cross-client
    ✓ obrigação de cliente alheio é acessível: 200 (diverge do 404 de Simulação Fiscal) (20 ms)
  Relacionamento com Cliente/Filial (FK)
    ✓ id_cliente inexistente: 400 e nada é persistido (30 ms)
    ✓ id_filial inexistente: 400 (15 ms)
    ✓ PUT trocando para id_cliente inexistente: 400 e o registro não muda (22 ms)
    ✓ obrigação vinculada a filial existente do cliente: 201 com filial aninhada (22 ms)
  Payload inválido
    ✓ campos obrigatórios ausentes: 400 (12 ms)
    ✓ prazo malformado: 400 e nada é persistido (15 ms)
    ✓ prazo malformado no PUT: 400 e o registro não muda (14 ms)
  Cálculo de status (utilitário central dataFiscal)
    ✓ status=atrasada pega aberto vencido, inclusive o gravado como atrasada (34 ms)
    ✓ status=pendente exclui o aberto já vencido (prazo >= hoje em Recife) (38 ms)
  Ciclo de escrita e leitura
    ✓ GET /:id inexistente, PUT e DELETE inexistentes: 404 (31 ms)
    ✓ contador e administrador editam e excluem (52 ms)

PASS src/utils/normalizarRTC.test.js
  normalizarRegimeRegular — sucesso
    ✓ normaliza itens e totais com 2 casas decimais em string
  normalizarRegimeRegular — erros da calculadora
    ✓ item em erro zera valores e preserva código/mensagem (1 ms)
  normalizarRegimeRegular — respostas incompletas ou inesperadas
    ✓ resposta nula devolve estrutura vazia com totais zerados
    ✓ objetos que não é array é tratado como vazio
    ✓ campos ausentes viram "0.00" e campos inesperados são ignorados (1 ms)
    ✓ valores não numéricos são convertidos para 0.00 em vez de NaN (1 ms)
    ✓ estado CALCULADO sem tribCalc não estoura (2 ms)
  normalizarSimplesNacional — sucesso
    ✓ normaliza itens e totais do Simples (1 ms)
  normalizarSimplesNacional — incompleta e inválida
    ✓ item CALCULADO sem tribCalc zera os campos
    ✓ resposta nula ou sem objetos devolve lista vazia (1 ms)
    ✓ item em erro usa o estado na mensagem e ignora tribCalc

PASS tests/health.test.js
  GET /api/health (smoke)
    ✓ responde 200 em porta efêmera isolada (8 ms)
  GET /api/health/services (dependências)
    ✓ todas as dependências online → status ok (4 ms)
    ✓ Prisma fora do ar ($queryRaw falha) → database offline e status degraded (6 ms)
    ✓ timeout do Prisma na contagem de templates → templates offline, database online (2 ms)
    ✓ erro simultâneo de banco e templates → ambos offline e degraded (3 ms)
    ✓ calculadora/Receita indisponível (timeout) → receitaFederal offline, status segue ok (2 ms)
    ✓ BrasilAPI responde HTTP 500 → receitaFederal offline (3 ms)
    ✓ o HEAD externo usa timeout abortável e User-Agent do Tempus (2 ms)

PASS src/utils/dataFiscal.test.js
  dataFiscal (backend) — fuso horário
    ✓ FUSO e STATUS_ABERTOS expostos (1 ms)
    ✓ hojeRecifeISO usa o dia de Recife, não o dia UTC
    ✓ hojeRecife retorna meia-noite UTC do dia corrente em Recife
    ✓ mesAtualRecife cruza o mês no fuso de Recife (1 ms)
  dataFiscal (backend) — intervaloMes
    ✓ intervalo [início, fim) de mês qualquer
    ✓ mês 12 fecha em janeiro do ano seguinte
  dataFiscal (backend) — isAtrasada / statusEfetivo
    ✓ status gravado atrasada é atrasada mesmo com prazo futuro
    ✓ aberta com prazo anterior a hoje é atrasada
    ✓ limite: prazo igual a hoje NÃO é atrasada (comparação <)
    ✓ aberta com prazo futuro não é atrasada (1 ms)
    ✓ status fechado (concluída) nunca vira atrasada por prazo
    ✓ valores nulos/inválidos
    ✓ prazo inválido (não parseável) não estoura e não marca atrasada
  dataFiscal (backend) — proximaOcorrencia
    ✓ dia ainda não passou: volta no mês corrente
    ✓ limite: dia igual a hoje volta hoje (>=)
    ✓ dia já passou: volta no mês seguinte
  dataFiscal (backend) — formatarPrazo
    ✓ formata dd/mm/aaaa lendo componentes UTC (sem deslocar o dia) (1 ms)
    ✓ não desloca o dia nem em fuso positivo nem negativo

PASS tests/cnpj.test.js
  GET /api/cnpj/:cnpj
    ✓ sucesso: normaliza campos da BrasilAPI (4 ms)
    ✓ sucesso: aceita CNPJ mascarado e infere Simples/MEI (1 ms)
    ✓ campos ausentes no upstream viram string vazia, não undefined (1 ms)
    ✓ formato inválido: 400 sem chamar a API externa (1 ms)
    ✓ formato inválido: letras não completam 14 dígitos (1 ms)
    ✓ timeout da API externa: 503 (1 ms)
    ✓ abort sem rede: 503 (1 ms)
    ✓ erro genérico de rede: 500 (1 ms)
    ✓ CNPJ inexistente no upstream: 404 repassado (1 ms)
    ✓ erro HTTP do upstream é repassado com o mesmo status (1 ms)

PASS tests/simulador.test.js
  GET /api/simulador/clientes
    ✓ lista apenas clientes ativos, com o mesmo catálogo para qualquer perfil (17 ms)
  POST /api/simulador/calcular
    ✓ auxiliar calcula e a simulação é persistida com o próprio id_usuario (12 ms)
    ✓ salvar: false calcula sem persistir e nada aparece no histórico (29 ms)
    ✓ override: Simples Nacional do cadastro → Lucro Presumido força a calculadora de regime geral (10 ms)
    ✓ override: Lucro Real do cadastro → Simples Nacional usa a calculadora simples (6 ms)
    ✓ cliente sem regime no cadastro: 422 sem override, 200 com override (9 ms)
    ✓ idCliente ausente, payload inválido ou regime inexistente: 400 sem chamar a calculadora (6 ms)
    ✓ cliente inexistente: 404 (2 ms)
    ✓ CNPJ malformado: 400 local, sem chamar a calculadora e sem persistir (5 ms)
    ✓ CNPJ válido com máscara é aceito e repassado intacto à calculadora (8 ms)
    ✓ erro 400 da calculadora continua propagado quando o payload é válido (7 ms)
    ✓ calculadora indisponível (timeout): 503 CALCULADORA_OFFLINE (7 ms)
  Histórico: RBAC e isolamento por usuário
    ✓ auxiliar vê só as próprias; contador e administrador veem todas (21 ms)
    ✓ GET /:id de simulação alheia responde 404 para auxiliar (não 403) (8 ms)
    ✓ simulação de outro cliente e ids inválidos: 404 e 400 (9 ms)
  Histórico paginado
    ✓ página cheia, última página parcial, ordem desc e limite máximo (29 ms)

PASS tests/admin.test.js (5.432 s)
  RBAC: apenas administrador passa
    ✓ contador recebe 403 em todos os endpoints administrativos (16 ms)
    ✓ auxiliar recebe 403 em todos os endpoints administrativos (24 ms)
    ✓ sem token: 401 em todos os endpoints (7 ms)
  GET /api/admin/usuarios
    ✓ administrador lista usuários sem expor a senha (15 ms)
  POST /api/admin/usuarios
    ✓ administrador cria usuário, com perfil padrão contador e senha em hash (485 ms)
    ✓ payload inválido (faltando nome, email ou senha): 400 (6 ms)
    ✓ email duplicado: 409 (124 ms)
  PUT /api/admin/usuarios/:id
    ✓ administrador atualiza dados e, com senha, troca a credencial de login (470 ms)
    ✓ id inexistente: 404 (8 ms)
  DELETE /api/admin/usuarios/:id
    ✓ administrador exclui e a conta deixa de autenticar (127 ms)
    ✓ id inexistente: 404 (6 ms)

PASS tests/auth.test.js (7.583 s)
  POST /api/auth/login
    ✓ credenciais válidas: token + payload do usuário (59 ms)
    ✓ senha incorreta → 401 genérico, igual ao de usuário inexistente (9 ms)
    ✓ usuário inexistente → 401 com corpo idêntico ao de senha errada (6 ms)
    ✓ campos ausentes → 400 (4 ms)
  GET /api/auth/me
    ✓ token válido: dados do usuário autenticado (23 ms)
    ✓ token ausente → 401 (1 ms)
    ✓ token expirado → 403 TOKEN_EXPIRED (desvio do 401 pedido) (2 ms)
    ✓ token malformado → 403 INVALID_TOKEN (desvio do 401 pedido) (2 ms)
    ✓ token assinado com outro segredo → 401 (2 ms)
  POST /reset-password + /confirm-reset (ponta a ponta)
    ✓ fluxo completo: antiga para de autenticar, nova funciona (1552 ms)
    ✓ email inexistente: resposta neutra (não vaza cadastro) (13 ms)
    ✓ token inválido → 400 (10 ms)
    ✓ token de login (purpose errado) → 400 (7 ms)
    ✓ token de reset expirado (TTL simulado) → 400 (8 ms)
    ✓ token de reset não pode ser reutilizado após confirmação (2381 ms)
    ✓ novo reset após o uso: token emitido depois vale (versão atual) (1459 ms)

Test Suites: 11 passed, 11 total
Tests:       139 passed, 139 total
Snapshots:   0 total
Time:        7.952 s, estimated 16 s
◇ injected env (0) from .env // tip: ⌘ enable debugging { debug: true }
[test-db-teardown] 5 tabelas limpas.
```

## Testes E2E (Playwright)

A suíte valida, a partir da perspectiva do usuário final, os fluxos de login, navegação protegida por perfil, cadastro de clientes e simulação fiscal.

Comando, na raiz do projeto: `npx playwright test --reporter=line`

```text

Running 17 tests using 4 workers

(node:75254) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)

(node:75255) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)

(node:75253) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)

(node:75256) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)

[1/17] [chromium] › testes/login.spec.js:4:1 › página de login carrega em :3002
[2/17] [chromium] › testes/rbac-ui.spec.js:44:3 › RBAC na interface › administrador vê o Painel do Administrador e entra em /admin
[3/17] [chromium] › testes/auth.spec.js:7:3 › Login › credenciais válidas levam ao dashboard
[4/17] [chromium] › testes/clientes-crud.spec.js:57:3 › Clientes: criar, listar, editar e excluir › cria, edita e exclui um cliente, conferindo a API em cada passo
[5/17] [chromium] › testes/simulacao.spec.js:31:3 › Simulação fiscal › executa a simulação e exibe exatamente os valores devolvidos pela API
[6/17] [chromium] › testes/auth.spec.js:18:3 › Login › credenciais inválidas mostram erro e a tela continua utilizável
[7/17] [chromium] › testes/rbac-ui.spec.js:54:3 › RBAC na interface › contador não vê o Painel do Administrador e /admin o devolve ao dashboard
[8/17] [chromium] › testes/rbac-ui.spec.js:64:3 › RBAC na interface › auxiliar vê os botões de criar, editar e excluir em Clientes (a UI não mitiga o RBAC ausente)
[9/17] [chromium] › testes/auth.spec.js:34:3 › Login › email inexistente também é recusado, sem revelar o motivo
[10/17] [chromium] › testes/simulacao.spec.js:106:3 › Simulação fiscal › valores da simulação só aparecem depois do cálculo, não antes
[11/17] [chromium] › testes/auth.spec.js:49:5 › Rotas protegidas › sem sessão, /dashboard redireciona para /login
[12/17] [chromium] › testes/clientes-crud.spec.js:125:3 › Clientes: criar, listar, editar e excluir › formulário recusa CNPJ incompleto sem criar registro
[13/17] [chromium] › testes/auth.spec.js:49:5 › Rotas protegidas › sem sessão, /clientes redireciona para /login
[14/17] [chromium] › testes/auth.spec.js:49:5 › Rotas protegidas › sem sessão, /filiais redireciona para /login
[15/17] [chromium] › testes/auth.spec.js:49:5 › Rotas protegidas › sem sessão, /obrigacoes redireciona para /login
[16/17] [chromium] › testes/auth.spec.js:49:5 › Rotas protegidas › sem sessão, /calculadora redireciona para /login
[17/17] [chromium] › testes/auth.spec.js:55:3 › Rotas protegidas › usuário no localStorage sem token: a guarda deixa passar e a API responde 401
  17 passed (24.1s)
```

## Verificação de Integridade

Comando, na raiz do projeto: `git status`

```text
On branch main
Your branch is up to date with 'origin/main'.

Changes not staged for commit:
  (use "git add <file>..." to update what will be committed)
  (use "git restore <file>..." to discard changes in working directory)
	modified:   playwright.config.js

Untracked files:
  (use "git add <file>..." to include in what will be committed)
	apendices/

no changes added to commit (use "git add" and/or "git commit -a")
```

A execução das duas suítes não acrescentou nenhuma alteração: `playwright.config.js`
já estava modificado antes delas (é a alteração da rodada anterior, `testDir` apontando
para `./testes`) e os testes não o tocaram, enquanto `apendices/` é o diretório não
rastreado que contém este próprio documento. Nenhuma alteração em
`Backend/prisma/schema.prisma`, em migrações ou em arquivos de configuração de teste
apareceu entre o `git status` feito antes das execuções e este. Os artefatos que os
runners escrevem (`test-results/`, `coverage/`) são ignorados pelo Git e por isso não
aparecem na listagem.
