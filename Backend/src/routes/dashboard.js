const express = require('express');
const router = express.Router();
const prisma = require('../config/database');
const { autenticar } = require('../middleware/auth');
const { hojeRecife, mesAtualRecife, isAtrasada } = require('../utils/dataFiscal');

router.use(autenticar);

const STATUS_LABELS = {
  pendente:     'Pendente',
  em_andamento: 'Em Andamento',
  concluida:    'Concluída',
  atrasada:     'Atrasada',
};
const STATUS_ORDER = ['pendente', 'em_andamento', 'concluida', 'atrasada'];

// GET /dashboard/stats
router.get('/stats', async (req, res) => {
  try {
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
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao carregar dashboard.' });
  }
});

module.exports = router;
