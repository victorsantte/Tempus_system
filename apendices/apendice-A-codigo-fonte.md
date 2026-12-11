# Apêndice A — Código-fonte (trechos representativos)

Recortes da lógica de negócio de cada domínio, um trecho ilustrativo por domínio, com
caminho do arquivo e comentário de contexto. Quando trechos intermediários são omitidos,
o corte está marcado dentro do bloco com a faixa de linhas suprimida.

## 1. Autenticação e Controle de Acesso (RBAC)

Handler de login: valida presença dos campos, compara o hash com bcrypt e emite o JWT de 8h com `role` no payload.

`Backend/src/routes/auth.js`

```javascript
router.post('/login', async (req, res) => {
  const { email, senha } = req.body;

  if (!email || !senha) {
    return res.status(400).json({ error: 'Email e senha são obrigatórios.', code: 'MISSING_FIELDS' });
  }

  try {
    const usuario = await prisma.usuario.findUnique({ where: { email } });

    if (!usuario) {
      // Generic message prevents user-enumeration
      return res.status(401).json({ error: 'Credenciais inválidas.', code: 'INVALID_CREDENTIALS' });
    }

    const senhaValida = await bcrypt.compare(senha, usuario.senha);
    if (!senhaValida) {
      return res.status(401).json({ error: 'Credenciais inválidas.', code: 'INVALID_CREDENTIALS' });
    }

    // Canonical JWT payload — always includes `role` (maps to perfil in DB)
    const payload = {
      id:    usuario.id,
      email: usuario.email,
      nome:  usuario.nome,
      role:  usuario.perfil,   // 'administrador' | 'contador' | 'auxiliar'
      // legacy alias so older middleware reading perfil still works
      perfil: usuario.perfil,
    };

    const token = jwt.sign(payload, JWT_SECRET, {
      expiresIn:  '8h',
      issuer:     'tempus-api',
      audience:   'tempus-app',
    });

    return res.json({
      token,
      expiresIn: 28800, // 8 h in seconds
      usuario: {
        id:     usuario.id,
        nome:   usuario.nome,
        email:  usuario.email,
        role:   usuario.perfil,
        perfil: usuario.perfil,
      },
    });
  } catch (err) {
    console.error('[auth/login]', err);
    res.status(500).json({ error: 'Erro interno no servidor.', code: 'SERVER_ERROR' });
  }
});

```

Middleware que valida o Bearer token e anexa o payload a `req.user`; erros distinguem token ausente (401), expirado e inválido (403).

`Backend/src/middleware/auth.js`

```javascript
function verifyToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Token não fornecido.', code: 'MISSING_TOKEN' });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    // backwards-compat: some older code reads req.usuario
    req.usuario = payload;
    next();
  } catch (err) {
    const code = err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN';
    return res.status(403).json({ error: 'Token inválido ou expirado.', code });
  }
}
```

Fábrica de middleware por perfil, usada nas rotas como `contadorOrAbove` / `apenasAdmin`. É o ponto único de decisão de RBAC.

`Backend/src/middleware/auth.js`

```javascript
function hasRole(roles = []) {
  return (req, res, next) => {
    const userRole = req.user?.role || req.user?.perfil;
    if (!roles.includes(userRole)) {
      return res.status(403).json({
        error: 'Acesso negado: permissão insuficiente.',
        required: roles,
        current: userRole,
        code: 'INSUFFICIENT_ROLE',
      });
    }
    next();
  };
}

```

## 2. Clientes

Criação de cliente: valida campos obrigatórios, rejeita CNPJ fora do padrão de 14 dígitos com 400 e traduz as violações do Prisma em 409 (CNPJ duplicado) e 500.

`Backend/src/routes/clientes.js`

```javascript
router.post('/', async (req, res) => {
  try {
    const { nome, cnpj, nome_fantasia, inscricao_estadual, telefone, email, regime_tributario, status } = req.body;

    if (!nome || !cnpj) {
      return res.status(400).json({ error: 'Nome e CNPJ são obrigatórios.' });
    }

    if (!validarCnpj(cnpj)) {
      return res.status(400).json({ error: 'CNPJ inválido: informe 14 dígitos numéricos.' });
    }

    const cliente = await prisma.cliente.create({
      data: { nome, cnpj, nome_fantasia, inscricao_estadual, telefone, email, regime_tributario, status: status || 'ativo' },
    });

    res.status(201).json(cliente);
  } catch (error) {
    console.error(error);
    if (error.code === 'P2002') return res.status(409).json({ error: 'CNPJ já cadastrado.' });
    res.status(500).json({ error: 'Erro ao criar cliente.' });
  }
});

```

As demais rotas de Clientes (GET `/`, GET `/:id`, PUT `/:id`, DELETE `/:id`) seguem padrão equivalente de validação e resposta: `router.use(autenticar)` na linha 7 aplica o token a todas, PUT e DELETE acrescentam `contadorOrAbove`, e o `catch` de cada handler traduz `P2025` em 404 e `P2002` em 409. O DELETE confere obrigações vinculadas antes de excluir e responde 409 quando existem.

## 3. Filiais

Sem código repetido: `Backend/src/routes/filiais.js` é estruturalmente igual a Clientes — mesmo `router.use(autenticar)`, mesmo par validação/`catch`, mesma tradução de códigos Prisma, com duas diferenças de negócio: o CNPJ da filial é opcional (só é validado quando enviado, linha 21) e o POST trata `P2003` como 400 ("Cliente informado não existe"), porque `id_cliente` é chave estrangeira obrigatória.

## 4. Obrigações

O núcleo automatizado do domínio: `POST /gerar-template` resolve o regime do cliente, busca o template de obrigações, bloqueia regeração no mesmo mês com 409 e grava o lote com prazos calculados a partir do mês corrente em America/Recife.

`Backend/src/routes/obrigacoes.js`

```javascript
router.post('/gerar-template', async (req, res) => {
  try {
    const clienteId = parseInt(req.body.cliente_id);
    if (!clienteId || isNaN(clienteId)) {
      return res.status(400).json({ error: 'cliente_id é obrigatório.' });
    }

    const cliente = await prisma.cliente.findUnique({
      where: { id: clienteId },
      select: { id: true, nome: true, regime_tributario: true },
    });

    if (!cliente) {
      return res.status(404).json({ error: 'Cliente não encontrado.' });
    }

    if (!cliente.regime_tributario) {
      return res.status(422).json({
        error: 'O cliente não possui regime tributário definido. Edite o cadastro e defina o regime antes de gerar obrigações.',
        code: 'NO_REGIME',
      });
    }

    const templates = TEMPLATES[cliente.regime_tributario];
    if (!templates) {
      return res.status(422).json({
        error: `Regime tributário "${cliente.regime_tributario}" não possui template configurado.`,
        code: 'UNKNOWN_REGIME',
      });
    }

    // Mês corrente em America/Recife, em meia-noite UTC (convenção de "prazo")
    const { inicio, fim } = mesAtualRecife();
    const ano = inicio.getUTCFullYear();
    const mes = inicio.getUTCMonth();        // 0-indexed

    // Duplicate guard — check if ANY template obligation already exists this month
    const existentes = await prisma.obrigacao.findMany({
      where: {
        id_cliente: cliente.id,
        descricao:  { in: templates.map((t) => t.descricao) },
        prazo:      { gte: inicio, lt: fim },
      },
      select: { descricao: true },
    });

    if (existentes.length > 0) {
      const nomeMes = nomeDoMes(inicio);
      return res.status(409).json({
        error: `As obrigações de ${nomeMes} já foram geradas para este cliente.`,
        code: 'ALREADY_GENERATED',
        existentes: existentes.map((e) => e.descricao),
      });
    }

    // Build records and insert
    await prisma.obrigacao.createMany({
      data: templates.map((t) => ({
        descricao:  t.descricao,
        prazo:      new Date(Date.UTC(ano, mes, t.dia)),
        status:     'pendente',
        id_cliente: cliente.id,
      })),
    });
    // … linhas 157–166 omitidas: releitura das linhas recém-criadas (createMany não as devolve)
    const nomeMes = nomeDoMes(inicio);

    return res.status(201).json({
      message:     `${criadas.length} obrigação(ões) gerada(s) com sucesso para ${nomeMes}.`,
      regime:      cliente.regime_tributario,
      mes:         nomeMes,
      obrigacoes:  criadas,
    });
  } catch (err) {
    console.error('[gerar-template]', err);
    res.status(500).json({ error: 'Erro interno ao gerar obrigações.' });
  }
});
```

## 5. Relatórios

Agregação do relatório consolidado: carrega o cliente, monta a matriz (obrigações sem filial) e inicializa o consolidado que soma matriz + filiais.

`Backend/src/routes/relatorios.js`

```javascript
async function montarRelatorio(idCliente, periodo) {
  const cliente = await prisma.cliente.findUnique({
    where: { id: idCliente },
    select: {
      id: true,
      nome: true,
      cnpj: true,
      nome_fantasia: true,
      inscricao_estadual: true,
      telefone: true,
      email: true,
      regime_tributario: true,
    },
  });

  if (!cliente) return null;

  const filtroPrazo = { gte: periodo.inicio, lte: periodo.fim };
  const whereMatriz = { id_cliente: idCliente, id_filial: null, prazo: filtroPrazo };

  const obrigacoesMatriz = derivarStatus(await prisma.obrigacao.findMany({
    where: whereMatriz,
    select: { id: true, descricao: true, prazo: true, status: true },
    orderBy: { prazo: 'asc' },
  }));

  const matriz = {
    totalObrigacoes: obrigacoesMatriz.length,
    porStatus: contarPorStatusLista(obrigacoesMatriz),
    obrigacoes: obrigacoesMatriz,
  };

  const consolidado = {
    totalObrigacoes: matriz.totalObrigacoes,
    porStatus: { ...matriz.porStatus },
  };
  // … linhas 147–176 omitidas: busca das obrigações de cada filial com o mesmo filtro de prazo

      listaFiliais.forEach((filial) => {
        const doFilial = derivarStatus(obrigacoesFiliais
          .filter((o) => o.id_filial === filial.id))
          .map(({ id_filial, ...resto }) => resto);

        const porStatus = contarPorStatusLista(doFilial);

        filiais.push({
          filial,
          totalObrigacoes: doFilial.length,
          porStatus,
          obrigacoes: doFilial,
        });

        consolidado.totalObrigacoes += doFilial.length;
        STATUS_ORDER.forEach((s) => { consolidado.porStatus[s] += porStatus[s]; });
      });
    }
  }

  const relatorio = {
    cliente,
    periodo: { dataInicio: periodo.dataInicio, dataFim: periodo.dataFim },
    matriz,
    consolidado,
  };

  if (periodo.incluirFiliais) relatorio.filiais = filiais;

  return relatorio;
}

// ── PDF ───────────────────────────────────────────────────────────────────────

const RODAPE_TOTAL = 760;
```

Os geradores de arquivo não são copiados: consomem exatamente este objeto agregado.

`Backend/src/routes/relatorios.js`

```javascript
// PDF (linha 291) — cabeçalho, tabela por seção com quebra de página e bloco consolidado.
function gerarPdf(doc, relatorio) { … }

// Planilha (rota na linha 415) — ExcelJS.Workbook com as abas Identificação, Matriz,
// uma aba por filial (nomes únicos, limite de 31 caracteres) e Consolidado.
```

## 6. Simulador Fiscal e Memória de Cálculo

Decisão de qual calculadora acionar: o regime explícito do corpo tem precedência, o regime do cadastro serve de fallback (422 quando ausente), e `escolherCalculadora` traduz o rótulo do cadastro na chave interna — a chamada externa tem timeout de 10s.

`Backend/src/routes/simulador.js`

```javascript
router.post('/calcular', async (req, res) => {
  try {
    const { idCliente, payload, regime: regimeInformado, salvar } = req.body || {};
    const clienteId = parseInt(idCliente);

    if (!clienteId || isNaN(clienteId)) {
      return res.status(400).json({ error: 'idCliente é obrigatório.' });
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return res.status(400).json({ error: 'payload é obrigatório e deve ser um objeto.' });
    }
    // Mesma regra e mensagem do cadastro de Clientes (utils/validarCnpj.js):
    // rejeita antes de qualquer chamada às calculadoras externas.
    if (payload.cnpj !== undefined && !validarCnpj(payload.cnpj)) {
      return res.status(400).json({ error: 'CNPJ inválido: informe 14 dígitos numéricos.' });
    }
    // … linhas 109–119 omitidas: validação do regime informado contra REGIMES_ACEITOS
    const cliente = await prisma.cliente.findUnique({
      where: { id: clienteId },
      select: { id: true, nome: true, regime_tributario: true },
    });

    if (!cliente) {
      return res.status(404).json({ error: 'Cliente não encontrado.' });
    }

    // O 422 só vale no fallback: o override existe justamente para clientes
    // sem regime definido no cadastro.
    let regime = regimeExplicito;
    if (!regime) {
      regime = (cliente.regime_tributario || '').trim();
      if (!regime) {
        return res.status(422).json({
          error: 'O cliente não possui regime tributário definido. Edite o cadastro antes de simular.',
        });
      }
    }

    const calculadora = escolherCalculadora(regime);
    const baseUrl = CALCULADORA_URLS[calculadora]();
    if (!baseUrl) {
      console.error(`[simulador] variável de ambiente ausente para ${calculadora}.`);
      return res.status(500).json({ error: 'Calculadora não configurada no servidor.' });
    }

    const url = `${baseUrl.replace(/\/+$/, '')}${PATH_CALCULADORA[calculadora]}`;
    // … linhas 151–158: fetch(url, { method: POST, signal: AbortSignal.timeout(10000) })
    // … linhas 159–187 omitidas: tradução de timeout/ECONNREFUSED em 503 e de erro upstream
```

Persistência opcional do histórico: normaliza o corpo conforme a calculadora, e só grava quando `salvar !== false`, com totais nulos quando nenhum item foi calculado.

`Backend/src/routes/simulador.js`

```javascript
    const resultado = calculadora === 'simples-nacional'
      ? normalizarSimplesNacional(corpo)
      : normalizarRegimeRegular(corpo);

    let idSimulacao = null;
    if (salvar !== false) {
      const totais = totaisParaPersistir(resultado);
      const simulacao = await prisma.simulacaoFiscal.create({
        data: {
          id_cliente: cliente.id,
          id_usuario: req.user.id,
          regime,
          payload_entrada: payload,
          resultado,
          total_ibs: totais.ibs,
          total_cbs: totais.cbs,
          total_is: totais.is,
          total_geral: totais.geral,
        },
        select: { id: true },
      });
      idSimulacao = simulacao.id;
    }

    res.json({
      cliente: { id: cliente.id, nome: cliente.nome, regime_tributario: cliente.regime_tributario },
      regimeUsado: regime,
      calculadoraUsada: calculadora,
      resultado,
      bruto: corpo,
      ...(idSimulacao !== null ? { idSimulacao } : {}),
    });
```

## 7. Dashboard

Agregação principal: duas consultas em paralelo (fila de foco do dia e obrigações do mês) e classificação em quatro baldes sem sobreposição, com a regra de "atrasada" centralizada em `isAtrasada`.

`Backend/src/routes/dashboard.js`

```javascript
    // "Hoje" no calendário de America/Recife, como meia-noite UTC (convenção de prazo).
    const hoje = hojeRecife();

    // Indicadores do mês corrente (prazo dentro do mês de Recife).
    const { inicio, fim } = mesAtualRecife();

    const [filaDeFoco, doMes] = await Promise.all([
      // Fila de Foco — obrigações abertas que ainda não venceram.
      prisma.obrigacao.findMany({
        where: {
          status: { in: ['pendente', 'em_andamento'] },
          prazo:  { gte: hoje },
        },
        include: {
          cliente: { select: { nome: true } },
          filial:  { select: { apelido: true, nome: true } },
        },
        orderBy: { prazo: 'asc' },
        take: 8,
      }),
      prisma.obrigacao.findMany({
        where: { prazo: { gte: inicio, lt: fim } },
        select: { status: true, prazo: true },
      }),
    ]);

    // Sem sobreposição: cada obrigação do mês cai em exatamente um balde.
    const stats = { emAndamento: 0, pendentes: 0, concluidas: 0, atrasadas: 0 };
    doMes.forEach((o) => {
      if (isAtrasada(o, hoje)) stats.atrasadas += 1;
      else if (o.status === 'pendente') stats.pendentes += 1;
      else if (o.status === 'em_andamento') stats.emAndamento += 1;
      else if (o.status === 'concluida') stats.concluidas += 1;
    });

    // Demandas — mesmo mês e mesma regra de "atrasada" dos indicadores.
    const porStatus = {
      pendente: stats.pendentes,
      em_andamento: stats.emAndamento,
      concluida: stats.concluidas,
      atrasada: stats.atrasadas,
    };
    const demandas = STATUS_ORDER
      .map((key) => ({ key, label: STATUS_LABELS[key], quantidade: porStatus[key] }))
      .filter((d) => d.quantidade > 0);

    res.json({ stats, filaDeFoco, demandas });
```

## 8. Administração

RBAC do módulo inteiro em uma linha: `router.use(autenticar, apenasAdmin)` (linha 7) protege os quatro endpoints. Abaixo, a criação de usuário, que faz o hash com bcrypt e responde 409 em e-mail duplicado.

`Backend/src/routes/admin.js`

```javascript
router.post('/usuarios', async (req, res) => {
  try {
    const { nome, email, senha, perfil, permissoes } = req.body;

    if (!nome || !email || !senha) {
      return res.status(400).json({ error: 'Nome, email e senha são obrigatórios.' });
    }

    const hash = await bcrypt.hash(senha, 10);

    const usuario = await prisma.usuario.create({
      data: { nome, email, senha: hash, perfil: perfil || 'contador', permissoes: permissoes || null },
      select: { id: true, nome: true, email: true, perfil: true, permissoes: true },
    });

    res.status(201).json(usuario);
  } catch (error) {
    console.error(error);
    if (error.code === 'P2002') return res.status(409).json({ error: 'Email já cadastrado.' });
    res.status(500).json({ error: 'Erro ao criar usuário.' });
  }
});

// PUT /admin/usuarios/:id
```

## Serviços de Cálculo Fiscal (Java)

Endpoint principal do Simples Nacional: recebe `OperacaoSimplesInput` e delega o cálculo ao serviço de observabilidade, anexando os cabeçalhos de versão da aplicação.

`Calculadoras/simples-nacional/src/main/java/br/gov/serpro/rtc/api/simplesnacional/controller/SimplesNacionalController.java`

```java
    @Override
    @PostMapping(consumes = APPLICATION_JSON_VALUE, produces = APPLICATION_JSON_VALUE)
    public ResponseEntity<ObservabilidadeSimplesDomain> calcularTributosSimplesNacional(
            @RequestBody OperacaoSimplesInput operacao) {
        String baseURL = HttpUtils.getBaseURL();

        log.debug("Observabilidade Simples Nacional ID {}", operacao.id());
        ObservabilidadeSimplesDomain resultado = observabilidadeService.processarOperacao(operacao, baseURL);

        return ResponseEntity.ok()
                .headers(versaoAplicacaoService.getHeaders())
                .body(resultado);
    }
```

Método de cálculo central do Simples Nacional: valida os campos globais e o documento (422 agregado), resolve o regime de apuração pela tabela de enquadramento e devolve a operação com a resolução de alíquotas, os objetos por item e os totais.

`Calculadoras/simples-nacional/src/main/java/br/gov/serpro/rtc/api/simplesnacional/service/CalculoSimplesUnificadoService.java`

```java
    public ObservabilidadeSimplesDomain processar(DadosOperacaoSimples operacao, FonteLinhaAliquotasSimples fonte,
            String baseURL) {
        // 1. Validação global (HTTP 422).
        List<ErroDetalhe> erros = new ArrayList<>();
        LocalDate data = validarCamposGlobais(operacao, erros, baseURL);
        TipoDfeCalculoSimples documento = validarDocumento(operacao, data, erros, baseURL);
        if (documento != null) {
            validarRegime(operacao, documento.getVocabularioRegime(), erros, baseURL);
            validarQuantidadeItens(operacao, documento, erros, baseURL);
        }
        if (!erros.isEmpty()) {
            throw new ErrosCalculoException(erros);
        }
        final VocabularioRegimeSimplesEnum vocabulario = documento.getVocabularioRegime();
        final String siglaDfe = tipoDfeRepository.buscarSiglaVigentePorId(documento.getTipoDfeId(), data)
                .orElse(null);
        final boolean permiteNcmZero = tipoDfeRepository.permiteNcmZeroVigentePorId(documento.getTipoDfeId(), data)
                .orElse(false);
        final RegimeInformado informado = converterRegime(operacao);

        // 2. Regime de apuração (código neutro) pela tabela de enquadramento.
        final RegimeApuracaoSimples regime = parametroService.buscarRegimeApuracao(vocabulario, informado.crt(),
                informado.tpRegimeIBSCBS(), informado.opSimpNac(), informado.regApIBSCBSSN(), data)
                .orElseThrow(() -> new ErrosCalculoException(List.of(erroForaDoEscopo(vocabulario, informado, data,
                        baseURL))));
        final boolean calculaTributos = Boolean.TRUE.equals(regime.getCalculaTributos());
        // … linhas 163–209 omitidas: fator de transição de compra governamental, linha de
        // alíquotas, resolução por item e processamento dos itens
        // 6. Saída.
        return new ObservabilidadeSimplesDomain(
                new OperacaoSimplesDomain(operacao.data(), operacao.tpDoc(), operacao.CRT(), operacao.tpRegimeIBSCBS(),
                        operacao.opSimpNac(), operacao.regApIBSCBSSN(), operacao.regApTribSN(), operacao.tpEnteGov(),
                        regime.getCodigo()),
                resolucao,
                objetos,
                TotalSimplesDomain.totalizar(objetos));
    }
```

Endpoint principal do Regime Geral: valida o corpo com Bean Validation, delega a `CalculadoraService` e acrescenta o cabeçalho `x-warning-dados-simulados` quando aplicável.

`Calculadoras/regime-regular/src/main/java/br/gov/serpro/rtc/api/controller/CalculadoraTributoController.java`

```java
    @Override    
    @PostMapping(
        value = "regime-geral",
        consumes = APPLICATION_JSON_VALUE,
        produces = APPLICATION_JSON_VALUE
    )
    public ResponseEntity<ROCDomain> calcularTributos(@RequestBody @Valid OperacaoInput operacao) {
        
        log.debug("ROC ID {}", operacao.getId());
        ROCDomain resultado = calculadoraService.calcularTributos(operacao);

        ResponseEntity.BodyBuilder responseBuilder = ResponseEntity.ok()
                .headers(versaoAplicacaoService.getHeaders());

        TipoWarningDadosSimulados warningDadosSimulados = avisoDadosSimuladosService.getWarningDadosSimulados(operacao);
        if (warningDadosSimulados != null) {
            responseBuilder.header("x-warning-dados-simulados", String.valueOf(warningDadosSimulados.getValor()));
        }
        
        return responseBuilder.body(resultado);
    }
```

Método de cálculo central do Regime Geral: calcula o Imposto Seletivo, dispara CBS, IBS estadual e IBS municipal em paralelo, gera a memória de cálculo e devolve o `TributosDomain` consolidado.

`Calculadoras/regime-regular/src/main/java/br/gov/serpro/rtc/domain/service/calculotributo/CalculoTributoService.java`

```java
	public TributosDomain calcular(OperacaoModel operacao) {
		ItemOperacaoInput item = operacao.getItem();
		LocalDate data = operacao.getData();
		String nbs = item.getNbs();

		TratamentoClassificacaoDTO tratamentoClassificacaoCbsIbs = operacao
				.getTratamentoClassificacao().getTratamentoClassificacaoCbsIbs();
		TratamentoClassificacaoDTO tratamentoClassificacaoImpostoSeletivo = operacao
				.getTratamentoClassificacao().getTratamentoClassificacaoImpostoSeletivo();

		boolean temDesoneracao = operacao.getTratamentoClassificacao().isTemDesoneracao();

		TratamentoClassificacaoDTO tratamentoClassificacaoCbsIbsDesoneracao = null;
		if (temDesoneracao) {
			tratamentoClassificacaoCbsIbsDesoneracao = operacao
				.getTratamentoClassificacao().getTratamentoClassificacaoCbsIbsDesoneracao();
		}
		
		TratamentoClassificacaoDTO tratamentoClassificacao = temDesoneracao ? tratamentoClassificacaoCbsIbsDesoneracao : tratamentoClassificacaoCbsIbs;

		ImpostoSeletivoDomain impostoSeletivo = null;
        if (tratamentoClassificacaoImpostoSeletivo != null) {
            AliquotaImpostoSeletivoModel aliquotaImpostoSeletivo = operacao.getTratamentoClassificacao()
                    .getAliquotaImpostoSeletivo();
            impostoSeletivo = calculoImpostoSeletivoService.calcularImpostoSeletivo(1L, item,
                    tratamentoClassificacaoImpostoSeletivo, aliquotaImpostoSeletivo, data);
            memoriaCalculoService.gerarMemoriaCalculoImpostoSeletivo(tratamentoClassificacaoImpostoSeletivo,
                    impostoSeletivo, item.getImpostoSeletivo().getQuantidade(), item.getImpostoSeletivo().getUnidade(),
                    data);
        }

        CbsIbsOutput cbs = null;
        CbsIbsOutput ibsEstadual = null;
        CbsIbsOutput ibsMunicipal = null;
        MemoriaCalculoDomain memoriaCalculo = null;
        // … linhas 111–171 omitidas: cálculo assíncrono de CBS/IBS (três CompletableFuture),
        // join com relançamento de RuntimeException e montagem da memória de cálculo
        final var ibsCbs = getIBSCBS(item, cbs, ibsEstadual, ibsMunicipal, operacao.getTpEnteGov(), data);
        ibsCbs.setMemoriaCalculo(memoriaCalculo);
		return TributosDomain
				.builder()
				.IS(impostoSeletivo)
                .IBSCBS(ibsCbs)
				.build();
	}
```
