# Decisões técnicas — Tempus

Registro das decisões de arquitetura e das causas-raiz investigadas neste projeto.
Cada entrada segue o formato **contexto → causa → decisão/estado**, de modo que quem
retomar o repositório entenda *por que* o código está como está.

---

## 1. Usuários de demonstração: o único seed versionado é o do administrador

**Contexto.** O banco local de demonstração precisa ter credenciais previsíveis para
testes de ponta a ponta, mas não deve acumular usuários criados à mão.

**Causa.** Auditoria (`grep -rn` por contas de teste em todo o repositório, mais
inspeção de `Backend/prisma/migrations`) mostrou que nenhuma migration faz `INSERT`
em `usuario` e que existe um único seed versionado:
`Backend/src/scripts/seed-admin.js`, executado por `npm run seed`.

**Decisão.** O seed cria/atualiza **apenas** o usuário definido por `ADMIN_EMAIL`,
com `perfil: administrador`. Nenhuma conta adicional é criada por seed. O hash do
administrador deve casar com a senha documentada em `RODANDO_LOCALMENTE.md`;
quando diverge, o caminho de correção é rodar o seed, não editar o banco à mão.

---

## 2. Contas de verificação: criar por API, remover ao final

**Contexto.** A verificação manual da interface precisa de um login estável, e o
e-mail do administrador real não é adequado para automatizar formulários.

**Causa.** Em vez de um seed próprio, uma conta de verificação foi inserida
diretamente no banco com `POST /api/admin/usuarios`. Ela não existia em nenhum
arquivo versionado, então não havia o que "mover" para um seed de desenvolvimento:
era estado solto no banco de demonstração.

**Decisão.** A conta foi removida e o banco ficou com um único usuário (o
administrador), cujo login foi conferido depois da remoção
(`POST /api/auth/login` → 200, `perfil: administrador`).

Se uma verificação voltar a precisar de conta dedicada, o ciclo correto é: criar com
`POST /api/admin/usuarios` usando token de administrador e apagar com
`DELETE /api/admin/usuarios/:id` ao terminar. **Nunca** deixar a conta residente no
banco de demonstração nem transformá-la em seed.

---

## 3. Tokens de cor do Tailwind: nome de chave inválido quebra todo o tema

**Contexto.** `Frontend/tailwind.config.js` expõe a paleta da marca em
`theme.colors` (`brand-bg`, `brand-surface`, `brand-ink`, `brand-border`), usada por
`@apply` em `Frontend/src/pages/login.css` e por `className` nas telas.

**Causa.** Um commit gravou uma chave de cor com caracteres inválidos (colchetes) no
config. O Tailwind passou a interpretar o nome como valor arbitrário e abortou a
compilação com `The 'bg-[...]' class does not exist`. Com isso, todo `@apply` que
usava esses tokens quebrava e as classes correspondentes não geravam CSS; por isso
`login.css` manteve hex direto (`#111110`, `#FAF8F5`, `#DDD9D4`) por um período.

**Decisão.** As chaves foram renomeadas para `brand-*` (sem colchetes) e os usos
atualizados. Regra permanente: nomes de token em `tailwind.config.js` usam apenas
letras, números e hífen; nenhum valor arbitrário é aceito como chave.

---

## 4. Rotas profundas devolvendo 404: é o host, não o roteador

**Contexto.** Relatos de 404 ao abrir `/login`, `/redefinir-senha` e `/dashboard`.

**Causa.** `Frontend/src/App.js` usa `BrowserRouter` (History API): o servidor
precisa devolver `index.html` para qualquer caminho. Medido sobre o build estático
com `python3 -m http.server`: `/` = 200, `/login` = 404, `/redefinir-senha` = 404,
`/dashboard` = 404. O mesmo build, com rewrite para `index.html`, responde 200 em
todas as rotas e renderiza a tela de login (0 erros de página, 0 overflow).

**Decisão.** Não era bug de código, e sim de configuração de hospedagem. O frontend
de produção passa a ser servido por Nginx (`Frontend/nginx.conf`) com
`try_files $uri $uri/ /index.html`, a partir do build do CRA embutido em
`Frontend/Dockerfile` e publicado em `:3002`. Qualquer novo host precisa do mesmo
rewrite; um servidor estático puro não serve para este app.

---

## 5. Build do frontend: lockfile gerado pelo npm da imagem

**Contexto.** O build da imagem de produção (`Frontend/Dockerfile`) roda `npm ci` e
falhava com `Missing: yaml@2.9.1 from lock file`.

**Causa.** `tailwindcss` exige `yaml@^2`, enquanto a raiz do projeto resolve
`yaml@1.10.3` para outras dependências (eslint e afins). O npm 11 da máquina de
desenvolvimento considerava o peer opcional satisfeito e não gravava o pacote
aninhado `node_modules/tailwindcss/node_modules/yaml`, que o npm 10 (usado na
imagem) exige. `npm install --package-lock-only` com o npm do host, portanto, não
basta.

**Decisão.**

- Regenerar o `package-lock.json` com o npm da mesma major da imagem:
  `docker run --rm -v $PWD/Frontend:/app -w /app node:20-slim npm install --package-lock-only`
  e validar com `npm ci --dry-run` no mesmo container.
- **Imagem base:** `node:20-slim` (tag fixa de minor, sem digest), porque Tailwind 4
  e React Router 7 não suportam Node 18. Política de pinning: manter a tag
  `node:20-slim`; promover para `node:20-slim@sha256:...` quando houver CI
  publicando a imagem.
- **Segredos e configuração:** `.dockerignore` exclui `.env*`, então nada de
  ambiente entra na imagem. O bundle recebe `REACT_APP_API_URL` no momento do
  build (hoje `http://localhost:3333` para uso local); o Nginx de runtime não lê
  variáveis de ambiente, então trocar de API exige novo build.
- **Rollback:** `git revert <commit>` seguido de
  `docker compose --profile prod up -d --build frontend`. Nunca `down -v`, que
  apaga o volume do Postgres.

---

## 6. Datas fiscais: `prazo` é dia de calendário e "hoje" é America/Recife

**Contexto.** Obrigações têm vencimento (`prazo`) e o sistema precisa classificar o
que está atrasado, o que está em foco e o que vencem no mês, de forma consistente
entre Dashboard, Relatórios e lista de Obrigações.

**Causa.** `Obrigacao.prazo` é gravado como meia-noite UTC do dia (15/11 vira
`2026-11-15T00:00:00.000Z`) numa coluna `TIMESTAMP(3)` sem fuso. Comparar com a data
local do servidor — ou usar o dia UTC do relógio — desloca o resultado em ~3 horas:
o dia UTC fica adiantado em relação a Recife, então obrigações vencendo hoje
apareciam como atrasadas (ou o contrário) dependendo da hora.

**Decisão.**

- Toda leitura e comparação de data passa por `Backend/src/utils/dataFiscal.js`
  (espelho em `Frontend/src/utils/dataFiscal.js`): `hojeRecife()`,
  `mesAtualRecife()`/`intervaloMes()`, `isAtrasada()`, `statusEfetivo()`,
  `formatarPrazo()`. Nunca usar a hora local do servidor nem `getUTCHours()` do
  relógio para obter "hoje".
- `formatarPrazo()` lê os componentes **UTC** da data gravada. Formatar com fuso
  local exibe o dia anterior.
- **Regra única de "atrasada":** status `atrasada` gravado (marcação manual do
  usuário) **ou** status `pendente`/`em_andamento` com `prazo < hoje`. Vale para o
  Dashboard, os Relatórios e o filtro `?status=atrasada` do listado; a lógica não é
  duplicada em cada tela.
- A "Fila de Foco" do Dashboard lista `pendente`/`em_andamento` com
  `prazo >= hoje`; a obrigação sai da fila no dia seguinte ao vencimento e continua
  visível no histórico.
- Os indicadores do Dashboard são mensais (prazo dentro do mês corrente) e sem
  sobreposição: uma obrigação aberta e vencida conta apenas em Atrasadas.
  Concluídas usam `prazo`, porque não existe coluna de data de conclusão.
- O template de prazo por regime é exposto pelo backend
  (`GET /api/obrigacoes/templates`) e sugere a próxima ocorrência do dia fixo
  (mês corrente se o dia não passou, mês seguinte caso contrário), com a data
  sempre editável pelo usuário.

---

## 7. Drift entre `schema.prisma` e o banco: pendência conhecida, não corrigida

**Contexto.** O banco de desenvolvimento foi criado antes de o schema ser a única
fonte de verdade, e dois objetos divergem do que `Backend/prisma/schema.prisma`
declara:

- `filial.cnpj`: o banco tem um **índice único parcial** (aplicado apenas a valores
  não nulos), enquanto o schema declara `@unique` simples.
- `usuario.perfil`: no banco a coluna **não tem default**, enquanto o schema declara
  `@default("contador")`.

**Causa.** As migrations versionadas nunca descreveram esses objetos exatamente como
o banco real os tem, então a comparação entre schema e banco (a que `prisma migrate
dev` usa para decidir se o histórico é consistente) acusa diferença e aborta antes
de gerar qualquer migration nova.

**Decisão/estado.**

- O drift **não foi corrigido neste ciclo**: não bloqueia nenhuma funcionalidade
  atual e corrigi-lo exigiria uma migration própria de reconciliação, com impacto
  sobre dados existentes de `filial.cnpj`.
- Para criar a migration da `SimulacaoFiscal`, o caminho foi gerar o SQL com
  `prisma migrate diff` e aplicá-lo com `prisma migrate deploy`, sem editar as
  migrations já existentes.
- A reconciliação fica registrada como **pendência conhecida** para um ciclo futuro.
  Qualquer alteração de schema, até lá, deve seguir o mesmo caminho
  (`migrate diff` + `migrate deploy`) e nunca recriar migrations antigas.
