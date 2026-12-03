const express = require('express');
const router = express.Router();
const prisma = require('../config/database');
const { autenticar } = require('../middleware/auth');
const { normalizarRegimeRegular, normalizarSimplesNacional } = require('../utils/normalizarRTC');

router.use(autenticar);

const CALCULADORA_URLS = {
  'regime-geral': () => process.env.CALCULADORA_REGIME_REGULAR_URL,
  'simples-nacional': () => process.env.CALCULADORA_SIMPLES_NACIONAL_URL,
};

const PATH_CALCULADORA = {
  'regime-geral': '/api/calculadora/observabilidade/regime-geral',
  'simples-nacional': '/api/calculadora/observabilidade/simples-nacional',
};

function escolherCalculadora(regimeTributario) {
  return regimeTributario === 'Simples Nacional' ? 'simples-nacional' : 'regime-geral';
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

// ── GET /simulador/clientes ───────────────────────────────────────────────────
router.get('/clientes', async (req, res) => {
  try {
    const clientes = await prisma.cliente.findMany({
      where: {
        status: 'ativo',
        regime_tributario: { not: null },
        NOT: { regime_tributario: '' },
      },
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
    const { idCliente, payload } = req.body || {};
    const clienteId = parseInt(idCliente);

    if (!clienteId || isNaN(clienteId)) {
      return res.status(400).json({ error: 'idCliente é obrigatório.' });
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return res.status(400).json({ error: 'payload é obrigatório e deve ser um objeto.' });
    }

    const cliente = await prisma.cliente.findUnique({
      where: { id: clienteId },
      select: { id: true, nome: true, regime_tributario: true },
    });

    if (!cliente) {
      return res.status(404).json({ error: 'Cliente não encontrado.' });
    }

    const regime = (cliente.regime_tributario || '').trim();
    if (!regime) {
      return res.status(422).json({
        error: 'O cliente não possui regime tributário definido. Edite o cadastro antes de simular.',
      });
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
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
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

    res.json({
      cliente: { id: cliente.id, nome: cliente.nome, regime_tributario: cliente.regime_tributario },
      calculadoraUsada: calculadora,
      resultado,
      bruto: corpo,
    });
  } catch (error) {
    console.error('[simulador]', error);
    res.status(500).json({ error: 'Erro ao processar a simulação tributária.' });
  }
});

module.exports = router;
