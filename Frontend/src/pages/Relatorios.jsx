import { useEffect, useState, useCallback } from 'react';
import { api } from '../services/api';
import StatusBadge from '../components/shared/StatusBadge';
import Toast from '../components/shared/Toast';
import useToast from '../hooks/useToast';

const STATUS_ORDER = ['pendente', 'em_andamento', 'concluida', 'atrasada'];

// Mesmas cores do StatusBadge (components/shared/StatusBadge.jsx)
const STATUS_MINI = {
  pendente:     { label: 'Pendente',     bg: 'bg-yellow-100', text: 'text-yellow-700' },
  em_andamento: { label: 'Em Andamento', bg: 'bg-blue-100',   text: 'text-blue-700' },
  concluida:    { label: 'Concluída',    bg: 'bg-green-100',  text: 'text-green-700' },
  atrasada:     { label: 'Atrasada',     bg: 'bg-red-100',    text: 'text-red-600' },
};

function formatarPrazo(d) {
  if (!d) return '—';
  const dt = new Date(d);
  const dia = String(dt.getUTCDate()).padStart(2, '0');
  const mes = String(dt.getUTCMonth() + 1).padStart(2, '0');
  return `${dia}/${mes}/${dt.getUTCFullYear()}`;
}

function MiniCards({ porStatus }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
      {STATUS_ORDER.map((s) => {
        const cfg = STATUS_MINI[s];
        return (
          <div key={s} className={`${cfg.bg} rounded-lg px-4 py-3`}>
            <p className={`text-2xl font-semibold tabular-nums ${cfg.text}`}>{porStatus[s] ?? 0}</p>
            <p className={`text-xs font-medium mt-0.5 ${cfg.text}`}>{cfg.label}</p>
          </div>
        );
      })}
    </div>
  );
}

function TabelaObrigacoes({ obrigacoes }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-xs text-gray-600 uppercase tracking-wider border-b border-gray-100">
          <th className="text-left py-3 px-5 font-medium">Descrição</th>
          <th className="text-left py-3 px-5 font-medium">Prazo</th>
          <th className="text-left py-3 px-5 font-medium">Status</th>
        </tr>
      </thead>
      <tbody>
        {obrigacoes.length === 0 ? (
          <tr><td colSpan={3} className="text-center py-8 text-gray-600 text-sm">Nenhuma obrigação no período.</td></tr>
        ) : (
          obrigacoes.map((o) => (
            <tr key={o.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50/50 transition">
              <td className="py-3.5 px-5 text-gray-700">{o.descricao}</td>
              <td className="py-3.5 px-5 text-gray-500 tabular-nums">{formatarPrazo(o.prazo)}</td>
              <td className="py-3.5 px-5"><StatusBadge status={o.status} /></td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}

function CardResumo({ titulo, subtitulo, porStatus, obrigacoes }) {
  return (
    <div className="bg-white rounded-xl shadow-sm mb-6">
      <div className="p-5 border-b border-gray-100">
        <h3 className="font-serif text-lg text-gray-900">{titulo}</h3>
        {subtitulo && <p className="text-xs text-gray-600 mt-0.5">{subtitulo}</p>}
        <MiniCards porStatus={porStatus} />
      </div>
      {obrigacoes && <TabelaObrigacoes obrigacoes={obrigacoes} />}
    </div>
  );
}

function IdentificacaoCliente({ cliente }) {
  const itens = [
    ['Nome Fantasia', cliente.nome_fantasia],
    ['Inscrição Estadual', cliente.inscricao_estadual],
    ['Telefone', cliente.telefone],
    ['E-mail', cliente.email],
    ['Regime Tributário', cliente.regime_tributario],
  ].filter(([, valor]) => valor !== null && valor !== undefined && String(valor).trim() !== '');

  if (itens.length === 0) return null;

  return (
    <div className="bg-brand-surface rounded-xl shadow-sm border border-brand-border mb-6 px-5 py-4">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Identificação</p>
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
        {itens.map(([label, valor]) => (
          <div key={label} className="flex gap-2">
            <dt className="text-gray-500 shrink-0">{label}:</dt>
            <dd className="text-brand-ink break-all">{valor}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function enderecoFilial(filial) {
  const linhaLogradouro = [filial.logradouro, filial.numero].filter(Boolean).join(', ');
  const cidadeUf = [filial.cidade, filial.uf].filter(Boolean).join(' - ');
  return [linhaLogradouro, filial.bairro, cidadeUf, filial.cep ? `CEP ${filial.cep}` : null]
    .filter(Boolean)
    .join(' · ');
}

export default function Relatorios() {
  const [clientes, setClientes]       = useState([]);
  const [idCliente, setIdCliente]     = useState('');
  const [dataInicio, setDataInicio]   = useState('');
  const [dataFim, setDataFim]         = useState('');
  const [incluirFiliais, setIncluirFiliais] = useState(false);

  const [gerando, setGerando]           = useState(false);
  const [resultado, setResultado]       = useState(null);
  const [paramsGerados, setParamsGerados] = useState(null);
  const [filialAberta, setFilialAberta] = useState(null);

  const [pdfLoading, setPdfLoading]           = useState(false);
  const [planilhaLoading, setPlanilhaLoading] = useState(false);

  const { toast, showToast, hideToast } = useToast();

  useEffect(() => {
    api.getRelatorioClientes()
      .then(setClientes)
      .catch((err) => showToast(err.message || 'Erro ao carregar clientes.', 'error'));
  }, [showToast]);

  const params = useCallback(() => ({
    dataInicio,
    dataFim,
    incluirFiliais: String(incluirFiliais),
  }), [dataInicio, dataFim, incluirFiliais]);

  const validar = () => {
    if (!idCliente) { showToast('Selecione um cliente.', 'error'); return false; }
    if (!dataInicio || !dataFim) { showToast('Informe o período (data início e data fim).', 'error'); return false; }
    if (dataInicio > dataFim) { showToast('A data início não pode ser posterior à data fim.', 'error'); return false; }
    return true;
  };

  const handleGerar = async () => {
    if (!validar()) return;
    setGerando(true);
    setResultado(null);
    try {
      const filtros = params();
      const data = await api.getRelatorio(idCliente, filtros);
      setResultado(data);
      setParamsGerados({ idCliente, filtros });
      setFilialAberta(null);
    } catch (err) {
      showToast(err.message || 'Erro ao gerar relatório.', 'error');
    } finally {
      setGerando(false);
    }
  };

  const baixar = async (fn, setLoading, nome) => {
    if (!paramsGerados) return;
    setLoading(true);
    try {
      await fn(paramsGerados.idCliente, paramsGerados.filtros);
      showToast('Download iniciado', 'success');
    } catch (err) {
      showToast(err.message || `Erro ao exportar ${nome}.`, 'error');
    } finally {
      setLoading(false);
    }
  };

  const temFiliais = Array.isArray(resultado?.filiais) && resultado.filiais.length > 0;

  return (
    <div>
      <div className="flex items-start justify-between mb-6">
        <div>
          <h2 className="text-2xl font-serif text-gray-900">Relatórios</h2>
          <p className="text-sm text-gray-600 mt-1">Acompanhe as obrigações fiscais por cliente e período, com exportação em PDF e planilha.</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-white rounded-xl shadow-sm mb-6">
        <div className="p-4 flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[220px]">
            <label htmlFor="cliente" className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">Cliente</label>
            <select
              id="cliente"
              value={idCliente}
              onChange={(e) => setIdCliente(e.target.value)}
              className="w-full px-3 py-2.5 border border-gray-200 rounded text-sm bg-[#fafaf9] focus:outline-none focus:ring-2 focus:ring-black focus:bg-white transition appearance-none"
            >
              <option value="">Selecione um cliente…</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>{c.nome} ({c.cnpj})</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="dataInicio" className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">Data Início</label>
            <input
              id="dataInicio"
              type="date"
              value={dataInicio}
              onChange={(e) => setDataInicio(e.target.value)}
              className="px-3 py-2 border border-gray-200 rounded text-sm bg-[#fafaf9] focus:outline-none focus:ring-2 focus:ring-black"
            />
          </div>

          <div>
            <label htmlFor="dataFim" className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">Data Fim</label>
            <input
              id="dataFim"
              type="date"
              value={dataFim}
              onChange={(e) => setDataFim(e.target.value)}
              className="px-3 py-2 border border-gray-200 rounded text-sm bg-[#fafaf9] focus:outline-none focus:ring-2 focus:ring-black"
            />
          </div>

          <label className="flex items-center gap-2 py-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={incluirFiliais}
              onChange={(e) => setIncluirFiliais(e.target.checked)}
              className="w-4 h-4 rounded border-gray-300 text-black focus:ring-black"
            />
            <span className="text-sm text-gray-600">Incluir filiais</span>
          </label>

          <button
            type="button"
            onClick={handleGerar}
            disabled={gerando}
            className={`flex items-center justify-center gap-2 text-sm font-semibold px-5 py-2.5 rounded transition ${
              gerando ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-black text-white hover:bg-gray-800'
            }`}
          >
            {gerando ? (
              <>
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Gerando…
              </>
            ) : 'Gerar Relatório'}
          </button>
        </div>
      </div>

      {/* Estado vazio / loading */}
      {!resultado && !gerando && (
        <div className="bg-white rounded-xl shadow-sm py-16 flex flex-col items-center justify-center text-center px-6">
          <svg className="w-8 h-8 text-gray-300 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h10a2 2 0 012 2v14a2 2 0 01-2 2z" />
          </svg>
          <p className="text-sm text-gray-600">Selecione um cliente e um período para gerar o relatório.</p>
        </div>
      )}

      {gerando && (
        <div className="bg-white rounded-xl shadow-sm py-16 flex items-center justify-center">
          <svg className="w-6 h-6 animate-spin text-gray-400" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        </div>
      )}

      {resultado && (
        <>
          <CardResumo
            titulo="Resumo da Matriz"
            subtitulo={`${resultado.cliente.nome} · CNPJ ${resultado.cliente.cnpj} · ${resultado.periodo.dataInicio} a ${resultado.periodo.dataFim}`}
            porStatus={resultado.matriz.porStatus}
            obrigacoes={resultado.matriz.obrigacoes}
          />

          <IdentificacaoCliente cliente={resultado.cliente} />

          {temFiliais && (
            <div className="mb-6">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Filiais</p>
              {resultado.filiais.map((f, i) => {
                const aberta = filialAberta === i;
                return (
                  <div key={f.filial.id} className="bg-white rounded-xl shadow-sm mb-3 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setFilialAberta(aberta ? null : i)}
                      className="w-full flex items-center justify-between gap-3 p-5 text-left hover:bg-gray-50/50 transition"
                    >
                      <span className="min-w-0">
                        <span className="font-serif text-lg text-gray-900">{f.filial.apelido || f.filial.nome}</span>
                        <span className="text-xs text-gray-600 ml-3">{f.totalObrigacoes} obrigação(ões)</span>
                        {(enderecoFilial(f.filial) || f.filial.inscricao_municipal) && (
                          <span className="block text-xs text-gray-600 mt-1">
                            {[enderecoFilial(f.filial), f.filial.inscricao_municipal ? `IM ${f.filial.inscricao_municipal}` : null]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        )}
                      </span>
                      <svg
                        className={`w-4 h-4 shrink-0 text-gray-400 transition-transform ${aberta ? 'rotate-180' : ''}`}
                        fill="none" stroke="currentColor" viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                    {aberta && (
                      <div className="px-5 pb-5">
                        <MiniCards porStatus={f.porStatus} />
                        <div className="mt-4">
                          <TabelaObrigacoes obrigacoes={f.obrigacoes} />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <CardResumo
            titulo="Consolidado"
            subtitulo={`Matriz${temFiliais ? ' + filiais' : ''} · total de ${resultado.consolidado.totalObrigacoes} obrigação(ões)`}
            porStatus={resultado.consolidado.porStatus}
          />

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => baixar(api.baixarRelatorioPDF, setPdfLoading, 'PDF')}
              disabled={pdfLoading}
              className={`flex items-center gap-2 text-sm font-semibold px-5 py-2.5 rounded transition ${
                pdfLoading ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-black text-white hover:bg-gray-800'
              }`}
            >
              {pdfLoading && (
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              )}
              Exportar PDF
            </button>

            <button
              type="button"
              onClick={() => baixar(api.baixarRelatorioPlanilha, setPlanilhaLoading, 'planilha')}
              disabled={planilhaLoading}
              className={`flex items-center gap-2 text-sm font-semibold px-5 py-2.5 rounded transition ${
                planilhaLoading ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-black text-white hover:bg-gray-800'
              }`}
            >
              {planilhaLoading && (
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              )}
              Exportar Planilha
            </button>
          </div>
        </>
      )}

      <Toast {...toast} onClose={hideToast} />
    </div>
  );
}
