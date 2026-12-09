const express = require('express');
const router = express.Router();
const PDFDocument = require('pdfkit');
const ExcelJS = require('exceljs');
const prisma = require('../config/database');
const { autenticar } = require('../middleware/auth');
const { FUSO, hojeRecife, statusEfetivo, formatarPrazo } = require('../utils/dataFiscal');

router.use(autenticar);

// ── Helpers ───────────────────────────────────────────────────────────────────

const STATUS_ORDER = ['pendente', 'em_andamento', 'concluida', 'atrasada'];
const STATUS_LABELS = {
  pendente: 'Pendente',
  em_andamento: 'Em andamento',
  concluida: 'Concluída',
  atrasada: 'Atrasada',
};

function zerarPorStatus() {
  const porStatus = {};
  STATUS_ORDER.forEach((s) => { porStatus[s] = 0; });
  return porStatus;
}

/** YYYY-MM-DD → Date (meia-noite UTC), ou null se a data for inválida. */
function parseData(valor) {
  if (typeof valor !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor.trim());
  if (!m) return null;
  const ano = Number(m[1]);
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  return d;
}

/**
 * Valida os query params do relatório. Retorna o período normalizado
 * ou null depois de já ter respondido 400.
 */
function lerPeriodo(req, res) {
  const { dataInicio, dataFim, incluirFiliais } = req.query;

  if (!dataInicio || !dataFim) {
    res.status(400).json({ error: 'dataInicio e dataFim são obrigatórios (formato YYYY-MM-DD).' });
    return null;
  }

  const inicio = parseData(dataInicio);
  const fimDia = parseData(dataFim);

  if (!inicio || !fimDia) {
    res.status(400).json({ error: 'dataInicio e dataFim devem ser datas válidas no formato YYYY-MM-DD.' });
    return null;
  }

  if (inicio > fimDia) {
    res.status(400).json({ error: 'dataInicio não pode ser posterior a dataFim.' });
    return null;
  }

  return {
    inicio,
    fim: new Date(Date.UTC(fimDia.getUTCFullYear(), fimDia.getUTCMonth(), fimDia.getUTCDate(), 23, 59, 59, 999)),
    dataInicio: dataInicio.trim(),
    dataFim: dataFim.trim(),
    incluirFiliais: incluirFiliais === 'true' || incluirFiliais === '1',
  };
}

/** Mesma regra do Dashboard: obrigação aberta vencida aparece como 'atrasada'. */
function derivarStatus(lista) {
  const hoje = hojeRecife();
  return lista.map((o) => ({ ...o, status: statusEfetivo(o, hoje) }));
}

function contarPorStatusLista(lista) {
  const porStatus = zerarPorStatus();
  lista.forEach((o) => {
    if (o.status in porStatus) porStatus[o.status] += 1;
  });
  return porStatus;
}

/** Data sem horário (YYYY-MM-DD): não passa por fuso, para não deslocar o dia. */
function formatarDataISO(valor) {
  const [ano, mes, dia] = String(valor).split('-');
  return `${dia}/${mes}/${ano}`;
}

function slugNome(nome) {
  return String(nome)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function nomeArquivoRelatorio(clienteNome, periodo, extensao) {
  return `relatorio-${slugNome(clienteNome)}-${periodo.dataInicio}-a-${periodo.dataFim}.${extensao}`;
}

/**
 * Busca e monta o relatório completo (matriz + filiais + consolidado).
 * Retorna null quando o cliente não existe.
 */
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

  const filiais = [];

  if (periodo.incluirFiliais) {
    const listaFiliais = await prisma.filial.findMany({
      where: { id_cliente: idCliente },
      select: {
        id: true,
        nome: true,
        apelido: true,
        inscricao_municipal: true,
        cep: true,
        logradouro: true,
        numero: true,
        bairro: true,
        cidade: true,
        uf: true,
      },
      orderBy: { nome: 'asc' },
    });

    const idsFiliais = listaFiliais.map((f) => f.id);

    if (idsFiliais.length > 0) {
      const whereFiliais = { id_filial: { in: idsFiliais }, prazo: filtroPrazo };

      const obrigacoesFiliais = await prisma.obrigacao.findMany({
        where: whereFiliais,
        select: { id: true, descricao: true, prazo: true, status: true, id_filial: true },
        orderBy: { prazo: 'asc' },
      });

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

function desenharCabecalhoTabela(doc, topo) {
  const x = doc.page.margins.left;
  const largura = doc.page.width - doc.page.margins.left - doc.page.margins.right;

  doc.rect(x, topo, largura, 20).fill('#e5e7eb');
  doc.fillColor('#111827').font('Helvetica-Bold').fontSize(9);
  doc.text('Descrição', x + 6, topo + 6, { width: largura * 0.55 - 10, lineBreak: false });
  doc.text('Prazo', x + largura * 0.55, topo + 6, { width: largura * 0.25 - 10, lineBreak: false });
  doc.text('Status', x + largura * 0.80, topo + 6, { width: largura * 0.20 - 6, lineBreak: false });
  doc.fillColor('#000000');

  return topo + 20;
}

function desenharTabelaObrigacoes(doc, obrigacoes) {
  const x = doc.page.margins.left;
  const largura = doc.page.width - doc.page.margins.left - doc.page.margins.right;

  if (obrigacoes.length === 0) {
    doc.font('Helvetica').fontSize(9).fillColor('#6b7280');
    doc.text('Nenhuma obrigação no período.', x + 6, doc.y + 4);
    doc.fillColor('#000000');
    doc.x = x;
    doc.moveDown(1);
    return;
  }

  let y = desenharCabecalhoTabela(doc, doc.y);

  obrigacoes.forEach((o) => {
    if (y > RODAPE_TOTAL - 20) {
      doc.addPage();
      if (typeof doc.cabecalhoRepeticao === 'function') doc.cabecalhoRepeticao();
      y = desenharCabecalhoTabela(doc, doc.y);
    }

    if (obrigacoes.indexOf(o) % 2 === 1) {
      doc.rect(x, y, largura, 18).fill('#f9fafb');
    }

    doc.fillColor('#111827').font('Helvetica').fontSize(9);
    doc.text(o.descricao, x + 6, y + 5, { width: largura * 0.55 - 10, lineBreak: false });
    doc.text(formatarPrazo(o.prazo), x + largura * 0.55, y + 5, { width: largura * 0.25 - 10, lineBreak: false });
    doc.text(STATUS_LABELS[o.status] || o.status, x + largura * 0.80, y + 5, { width: largura * 0.20 - 6, lineBreak: false });

    y += 18;
  });

  // O último texto é escrito na coluna Status; sem voltar o cursor, o próximo
  // .text() sem x começaria em x + largura*0.80.
  doc.x = x;
  doc.y = y;
  doc.moveDown(1);
}

function escreverTotais(doc, titulo, porStatus) {
  const texto = STATUS_ORDER
    .map((s) => `${STATUS_LABELS[s] || s}: ${porStatus[s]}`)
    .join('   |   ');
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#111827').text(`${titulo}: `, { continued: true });
  doc.font('Helvetica').text(texto);
}

/** Cabeçalho de identificação repetido no topo das páginas 2+. */
function desenharCabecalhoRepetido(doc, cliente, periodo) {
  const margem = doc.page.margins;
  const largura = doc.page.width - margem.left - margem.right;
  doc.font('Helvetica-Bold').fontSize(10).fillColor('#111827')
    .text(cliente.nome, margem.left, margem.top, { width: largura, lineBreak: false });
  doc.font('Helvetica').fontSize(8).fillColor('#374151')
    .text(`CNPJ: ${cliente.cnpj}   |   Período: ${formatarDataISO(periodo.dataInicio)} a ${formatarDataISO(periodo.dataFim)}`,
      margem.left, doc.y, { width: largura, lineBreak: false });
  doc.fillColor('#000000');
  doc.x = margem.left;
  doc.y += 16;
}

function gerarPdf(doc, relatorio) {
  const { cliente, periodo, matriz, filiais, consolidado } = relatorio;

  doc.cabecalhoRepeticao = () => desenharCabecalhoRepetido(doc, cliente, periodo);

  doc.font('Helvetica-Bold').fontSize(16).fillColor('#111827')
    .text(cliente.nome);
  doc.font('Helvetica').fontSize(10).fillColor('#374151');
  if (cliente.nome_fantasia) doc.text(`Nome Fantasia: ${cliente.nome_fantasia}`);
  doc.text(`CNPJ: ${cliente.cnpj}`);
  if (cliente.inscricao_estadual) doc.text(`Inscrição Estadual: ${cliente.inscricao_estadual}`);
  if (cliente.telefone) doc.text(`Telefone: ${cliente.telefone}`);
  if (cliente.email) doc.text(`E-mail: ${cliente.email}`);
  if (cliente.regime_tributario) doc.text(`Regime tributário: ${cliente.regime_tributario}`);
  doc.text(`Período: ${formatarDataISO(periodo.dataInicio)} a ${formatarDataISO(periodo.dataFim)}`);
  doc.text(`Emitido em: ${new Date().toLocaleString('pt-BR', { timeZone: FUSO, dateStyle: 'short', timeStyle: 'short' })}`);
  doc.fillColor('#000000');
  doc.moveDown(1.5);

  doc.font('Helvetica-Bold').fontSize(12).text(`Matriz (${matriz.totalObrigacoes} obrigação(ões))`);
  doc.moveDown(0.5);
  desenharTabelaObrigacoes(doc, matriz.obrigacoes);
  doc.x = doc.page.margins.left;

  if (Array.isArray(filiais)) {
    filiais.forEach((f) => {
      const nomeFilial = f.filial.apelido || f.filial.nome;
      doc.font('Helvetica-Bold').fontSize(12)
        .text(`${nomeFilial} (${f.totalObrigacoes} obrigação(ões))`);
      doc.font('Helvetica').fontSize(9).fillColor('#374151')
        .text(`Filial: ${f.filial.nome}`);
      doc.fillColor('#000000');
      doc.moveDown(0.5);
      desenharTabelaObrigacoes(doc, f.obrigacoes);
      doc.x = doc.page.margins.left;
    });
  }

  if (doc.y > RODAPE_TOTAL - 60) {
    doc.addPage();
    doc.cabecalhoRepeticao();
  }

  doc.x = doc.page.margins.left;
  doc.moveDown(1);
  doc.font('Helvetica-Bold').fontSize(12).fillColor('#111827').text('Consolidado');
  doc.moveDown(0.3);
  doc.font('Helvetica').fontSize(9).text(`Total de obrigações: ${consolidado.totalObrigacoes}`);
  doc.moveDown(0.3);
  escreverTotais(doc, 'Por status', consolidado.porStatus);
}

// ── Rotas ─────────────────────────────────────────────────────────────────────

// GET /relatorios/clientes
router.get('/clientes', async (req, res) => {
  try {
    const clientes = await prisma.cliente.findMany({
      where: { status: 'ativo' },
      select: { id: true, nome: true, cnpj: true },
      orderBy: { nome: 'asc' },
    });

    res.json(clientes);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao listar clientes para relatório.' });
  }
});

// GET /relatorios/:idCliente
router.get('/:idCliente', async (req, res) => {
  try {
    const idCliente = parseInt(req.params.idCliente);
    if (!idCliente || isNaN(idCliente)) {
      return res.status(400).json({ error: 'idCliente inválido.' });
    }

    const periodo = lerPeriodo(req, res);
    if (!periodo) return;

    const relatorio = await montarRelatorio(idCliente, periodo);
    if (!relatorio) return res.status(404).json({ error: 'Cliente não encontrado.' });

    res.json(relatorio);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao gerar relatório.' });
  }
});

// GET /relatorios/:idCliente/pdf
router.get('/:idCliente/pdf', async (req, res) => {
  try {
    const idCliente = parseInt(req.params.idCliente);
    if (!idCliente || isNaN(idCliente)) {
      return res.status(400).json({ error: 'idCliente inválido.' });
    }

    const periodo = lerPeriodo(req, res);
    if (!periodo) return;

    const relatorio = await montarRelatorio(idCliente, periodo);
    if (!relatorio) return res.status(404).json({ error: 'Cliente não encontrado.' });

    const nomeArquivo = nomeArquivoRelatorio(relatorio.cliente.nome, periodo, 'pdf');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${nomeArquivo}"`);

    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    doc.pipe(res);
    gerarPdf(doc, relatorio);
    doc.end();
  } catch (error) {
    console.error('[relatorios/pdf]', error);
    if (!res.headersSent) {
      return res.status(500).json({ error: 'Erro ao gerar relatório em PDF.' });
    }
    res.destroy();
  }
});

// GET /relatorios/:idCliente/planilha
router.get('/:idCliente/planilha', async (req, res) => {
  try {
    const idCliente = parseInt(req.params.idCliente);
    if (!idCliente || isNaN(idCliente)) {
      return res.status(400).json({ error: 'idCliente inválido.' });
    }

    const periodo = lerPeriodo(req, res);
    if (!periodo) return;

    const relatorio = await montarRelatorio(idCliente, periodo);
    if (!relatorio) return res.status(404).json({ error: 'Cliente não encontrado.' });

    const nomeArquivo = nomeArquivoRelatorio(relatorio.cliente.nome, periodo, 'xlsx');

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${nomeArquivo}"`);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Tempus';
    workbook.created = new Date();

    const identificacao = workbook.addWorksheet('Identificação');
    identificacao.columns = [
      { header: 'Campo', key: 'campo', width: 28 },
      { header: 'Valor', key: 'valor', width: 60 },
    ];
    identificacao.getRow(1).font = { bold: true };

    const linhasIdentificacao = [
      ['Cliente', relatorio.cliente.nome],
      ['Nome Fantasia', relatorio.cliente.nome_fantasia],
      ['CNPJ', relatorio.cliente.cnpj],
      ['Inscrição Estadual', relatorio.cliente.inscricao_estadual],
      ['Telefone', relatorio.cliente.telefone],
      ['E-mail', relatorio.cliente.email],
      ['Regime Tributário', relatorio.cliente.regime_tributario],
      ['Período', `${formatarDataISO(periodo.dataInicio)} a ${formatarDataISO(periodo.dataFim)}`],
    ];
    linhasIdentificacao
      .filter(([, valor]) => valor !== null && valor !== undefined && valor !== '')
      .forEach(([campo, valor]) => identificacao.addRow({ campo, valor }));
    identificacao.addRow({});
    identificacao.addRow({ campo: 'Emitido em', valor: new Date().toLocaleString('pt-BR', { timeZone: FUSO, dateStyle: 'short', timeStyle: 'short' }) });

    const preencherAba = (worksheet, obrigacoes) => {
      worksheet.columns = [
        { header: 'Descrição', key: 'descricao', width: 40 },
        { header: 'Prazo', key: 'prazo', width: 14 },
        { header: 'Status', key: 'status', width: 20 },
      ];
      worksheet.getRow(1).font = { bold: true };

      obrigacoes.forEach((o) => {
        worksheet.addRow({
          descricao: o.descricao,
          prazo: formatarPrazo(o.prazo),
          status: STATUS_LABELS[o.status] || o.status,
        });
      });
    };

    preencherAba(workbook.addWorksheet('Matriz'), relatorio.matriz.obrigacoes);

    if (Array.isArray(relatorio.filiais)) {
      const usados = new Set(['matriz', 'consolidado']);

      relatorio.filiais.forEach((f) => {
        const base = (f.filial.apelido || f.filial.nome).substring(0, 31);
        let nomeAba = base;
        let sufixo = 2;
        while (usados.has(nomeAba.toLowerCase())) {
          const marca = ` (${sufixo++})`;
          nomeAba = base.substring(0, 31 - marca.length) + marca;
        }
        usados.add(nomeAba.toLowerCase());

        preencherAba(workbook.addWorksheet(nomeAba), f.obrigacoes);
      });
    }

    const consolidado = workbook.addWorksheet('Consolidado');
    consolidado.columns = [
      { header: 'Métrica', key: 'metrica', width: 28 },
      { header: 'Total', key: 'total', width: 14 },
    ];
    consolidado.getRow(1).font = { bold: true };
    consolidado.addRow({ metrica: 'Total de obrigações', total: relatorio.consolidado.totalObrigacoes });
    STATUS_ORDER.forEach((s) => {
      consolidado.addRow({ metrica: STATUS_LABELS[s] || s, total: relatorio.consolidado.porStatus[s] });
    });

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error('[relatorios/planilha]', error);
    if (!res.headersSent) {
      return res.status(500).json({ error: 'Erro ao gerar relatório em planilha.' });
    }
    res.destroy();
  }
});

module.exports = router;
