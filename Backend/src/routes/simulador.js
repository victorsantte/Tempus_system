const express = require('express');
const router = express.Router();
const prisma = require('../config/database');
const { autenticar } = require('../middleware/auth');
const { normalizarRegimeRegular, normalizarSimplesNacional } = require('../utils/normalizarRTC');
const validarCnpj = require('../utils/validarCnpj');

router.use(autenticar);

// Rótulos aceitos em Cliente.regime_tributario e em SimulacaoFiscal.regime
// (mesma lista do cadastro em Frontend/src/pages/Clientes.jsx).
const REGIMES_ACEITOS = ['Simples Nacional', 'Lucro Presumido', 'Lucro Real', 'Lucro Arbitrado'];

const CALCULADORA_URLS = {
  'regime-geral': () => process.env.CALCULADORA_REGIME_REGULAR_URL,
  'simples-nacional': () => process.env.CALCULADORA_SIMPLES_NACIONAL_URL,
};

const PATH_CALCULADORA = {
  'regime-geral': '/api/calculadora/observabilidade/regime-geral',
  'simples-nacional': '/api/calculadora/observabilidade/simples-nacional',
};

/**
 * Única tradução rótulo do cadastro → chave interna da calculadora.
 * Serve tanto ao regime explícito do corpo quanto ao fallback do cadastro.
 */
function escolherCalculadora(regimeRotulo) {
  return regimeRotulo === 'Simples Nacional' ? 'simples-nacional' : 'regime-geral';
}

/** Extrai a mensagem mais útil de um corpo de erro da calculadora (JSON ou texto). */
function mensagemDoErro(corpo, statusHttp) {
  if (corpo && typeof corpo === 'object') {
    return corpo.error || corpo.message || corpo.title || corpo.detail ||
      `a calculadora respondeu HTTP ${statusHttp}.`;
  }
  const texto = String(corpo || '').trim();
  return texto || `a calculadora respondeu HTTP ${statusHttp}.`;
}

/** Total formatado ('1234.56') → número; null quando não há valor utilizável. */
function totalNumerico(valor) {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

/**
 * Totais para gravar em Decimal(15,2). Sem nenhum item calculado com sucesso
 * o resultado não tem total válido: os quatro campos vão null (nunca 0/NaN).
 */
function totaisParaPersistir(resultado) {
  const itens = Array.isArray(resultado?.itens) ? resultado.itens : [];
  const temCalculo = itens.some((item) => item && item.status === 'ok');
  if (!temCalculo) {
    return { ibs: null, cbs: null, is: null, geral: null };
  }
  const totais = resultado?.totais || {};
  return {
    ibs: totalNumerico(totais.ibs),
    cbs: totalNumerico(totais.cbs),
    is: totalNumerico(totais.is),
    geral: totalNumerico(totais.total),
  };
}

function inteiroPositivo(valor, padrao) {
  const n = Number.parseInt(valor, 10);
  return Number.isInteger(n) && n > 0 ? n : padrao;
}

// ── GET /simulador/clientes ───────────────────────────────────────────────────
router.get('/clientes', async (req, res) => {
  try {
    // Clientes sem regime_tributario também entram: o usuário pode simular
    // escolhendo o regime explicitamente (override).
    const clientes = await prisma.cliente.findMany({
      where: { status: 'ativo' },
      select: { id: true, nome: true, cnpj: true, regime_tributario: true },
      orderBy: { nome: 'asc' },
    });

    res.json(clientes);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao listar clientes para simulação.' });
  }
});

// ── POST /simulador/calcular ──────────────────────────────────────────────────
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

    let regimeExplicito = null;
    if (regimeInformado !== undefined && regimeInformado !== null && regimeInformado !== '') {
      if (typeof regimeInformado !== 'string' || !REGIMES_ACEITOS.includes(regimeInformado.trim())) {
        return res.status(400).json({
          error: `Regime inválido. Valores aceitos: ${REGIMES_ACEITOS.join(', ')}.`,
          code: 'REGIME_INVALIDO',
          aceitos: REGIMES_ACEITOS,
        });
      }
      regimeExplicito = regimeInformado.trim();
    }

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

    let upstream;
    try {
      upstream = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Internal-Token': process.env.CALCULADORA_INTERNAL_TOKEN,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });
    } catch (err) {
      if (
        err.name === 'TimeoutError' || err.name === 'AbortError' ||
        err.code === 'ECONNREFUSED' || err.cause?.code === 'ECONNREFUSED'
      ) {
        console.error(`[simulador] ${calculadora} indisponível:`, err.message);
        return res.status(503).json({
          error: 'Serviço de cálculo tributário indisponível no momento. Tente novamente em instantes.',
          code: 'CALCULADORA_OFFLINE',
        });
      }
      throw err;
    }

    const textoCorpo = await upstream.text();
    let corpo;
    try {
      corpo = JSON.parse(textoCorpo);
    } catch {
      corpo = textoCorpo;
    }

    if (!upstream.ok) {
      return res.status(upstream.status).json({
        error: `Erro ao calcular tributos: ${mensagemDoErro(corpo, upstream.status)}`,
        code: 'CALCULADORA_ERRO',
        detalhe: corpo,
      });
    }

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
  } catch (error) {
    console.error('[simulador]', error);
    res.status(500).json({ error: 'Erro ao processar a simulação tributária.' });
  }
});

// ── GET /simulador/historico/:idCliente ───────────────────────────────────────
router.get('/historico/:idCliente', async (req, res) => {
  try {
    const clienteId = parseInt(req.params.idCliente);
    if (!clienteId || isNaN(clienteId)) {
      return res.status(400).json({ error: 'idCliente inválido.' });
    }

    const pagina = inteiroPositivo(req.query.page, 1);
    const limite = Math.min(inteiroPositivo(req.query.limit, 10), 100);

    const cliente = await prisma.cliente.findUnique({
      where: { id: clienteId },
      select: { id: true },
    });
    if (!cliente) {
      return res.status(404).json({ error: 'Cliente não encontrado.' });
    }

    const usuarioId = req.user.id;
    const perfil = req.user.role || req.user.perfil;
    // Auxiliar só vê as simulações que ele mesmo criou; contador e
    // administrador veem todas as do cliente.
    const where = { id_cliente: clienteId, ...(perfil === 'auxiliar' ? { id_usuario: usuarioId } : {}) };

    const [total, simulacoes] = await Promise.all([
      prisma.simulacaoFiscal.count({ where }),
      prisma.simulacaoFiscal.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip: (pagina - 1) * limite,
        take: limite,
        select: {
          id: true,
          regime: true,
          total_ibs: true,
          total_cbs: true,
          total_is: true,
          total_geral: true,
          created_at: true,
          usuario: { select: { id: true, nome: true } },
        },
      }),
    ]);

    res.json({
      total,
      pagina,
      limite,
      totalPaginas: Math.ceil(total / limite) || 0,
      simulacoes,
    });
  } catch (error) {
    console.error('[simulador]', error);
    res.status(500).json({ error: 'Erro ao listar o histórico de simulações.' });
  }
});

// ── GET /simulador/historico/:idCliente/:idSimulacao ──────────────────────────
router.get('/historico/:idCliente/:idSimulacao', async (req, res) => {
  try {
    const clienteId = parseInt(req.params.idCliente);
    const simulacaoId = parseInt(req.params.idSimulacao);
    if (!clienteId || isNaN(clienteId) || !simulacaoId || isNaN(simulacaoId)) {
      return res.status(400).json({ error: 'idCliente ou idSimulacao inválido.' });
    }

    const perfil = req.user.role || req.user.perfil;
    const simulacao = await prisma.simulacaoFiscal.findFirst({
      // 404 também quando pertence a outro usuário: um auxiliar não deve
      // descobrir que existe simulação alheia que ele não pode ver.
      where: {
        id: simulacaoId,
        id_cliente: clienteId,
        ...(perfil === 'auxiliar' ? { id_usuario: req.user.id } : {}),
      },
      include: { usuario: { select: { id: true, nome: true } } },
    });

    if (!simulacao) {
      return res.status(404).json({ error: 'Simulação não encontrada para este cliente.' });
    }

    res.json(simulacao);
  } catch (error) {
    console.error('[simulador]', error);
    res.status(500).json({ error: 'Erro ao buscar a simulação.' });
  }
});

module.exports = router;
