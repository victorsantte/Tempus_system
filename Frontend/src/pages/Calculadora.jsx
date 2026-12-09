import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../services/api';
import { FormField, Input, Select } from '../components/shared/FormField';
import Toast from '../components/shared/Toast';
import useToast from '../hooks/useToast';
import { useRegimeRegularForm } from '../hooks/useRegimeRegularForm';
import { useSimplesNacionalForm } from '../hooks/useSimplesNacionalForm';

const REGIME_SIMPLES_NACIONAL = 'Simples Nacional';

// Mesma lista de Cliente.regime_tributario (ver Clientes.jsx).
const REGIMES = ['Simples Nacional', 'Lucro Presumido', 'Lucro Real', 'Lucro Arbitrado'];

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const dataHoraRecife = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Recife',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function rotuloCliente(cliente) {
  return `${cliente.nome} (${cliente.cnpj}) — ${cliente.regime_tributario || '—'}`;
}

function formatarMoeda(valor) {
  const n = Number(valor);
  return moeda.format(Number.isFinite(n) ? n : 0);
}

// Totais do histórico chegam como string ("42.72") ou null quando nenhum item
// pôde ser calculado.
function formatarTotal(valor) {
  return valor === null || valor === undefined ? '—' : formatarMoeda(valor);
}

function formatarDataHora(valor) {
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? '—' : dataHoraRecife.format(d);
}

function BadgeStatus({ item, onErro }) {
  if (item.status === 'ok') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
        Calculado
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onErro(item.erro?.mensagem || 'Erro não detalhado pela calculadora.')}
      title={item.erro?.mensagem || 'Erro não detalhado pela calculadora.'}
      className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800 hover:bg-red-200 transition"
    >
      Erro
    </button>
  );
}

function ResultadoCalculo({ resultado, onErro, reaberta }) {
  if (!resultado) return null;
  const itens = resultado.resultado?.itens || [];
  const totais = resultado.resultado?.totais || {};
  const rotuloCalculadora =
    resultado.calculadoraUsada === 'simples-nacional' ? 'Simples Nacional' : 'Regime Geral';

  const miniCards = [
    { label: 'IBS', valor: totais.ibs },
    { label: 'CBS', valor: totais.cbs },
    { label: 'IS', valor: totais.is },
    { label: 'Total', valor: totais.total },
  ];

  return (
    <div className="bg-white rounded-xl shadow-sm p-5 mt-6">
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <h3 className="text-lg font-semibold text-gray-900">Resultado</h3>
        {reaberta && (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
            Simulação de {formatarDataHora(reaberta.data)} reaberta — exibindo o resultado salvo, sem novo cálculo
          </span>
        )}
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
          {rotuloCalculadora}
        </span>
      </div>

      <div className="overflow-x-auto mb-6">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs font-semibold text-gray-500 uppercase tracking-wider border-b border-gray-100">
              <th className="py-2 pr-4">Número</th>
              <th className="py-2 pr-4">IBS</th>
              <th className="py-2 pr-4">CBS</th>
              <th className="py-2 pr-4">IS</th>
              <th className="py-2 pr-4">Total</th>
              <th className="py-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {itens.map((item) => (
              <tr key={item.numero} className="border-b border-gray-50">
                <td className="py-2 pr-4 text-gray-700">{item.numero}</td>
                <td className="py-2 pr-4 text-gray-700">{formatarMoeda(item.ibs)}</td>
                <td className="py-2 pr-4 text-gray-700">{formatarMoeda(item.cbs)}</td>
                <td className="py-2 pr-4 text-gray-700">{formatarMoeda(item.is)}</td>
                <td className="py-2 pr-4 text-gray-900 font-medium">{formatarMoeda(item.total)}</td>
                <td className="py-2">
                  <BadgeStatus item={item} onErro={onErro} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {miniCards.map((card) => (
          <div key={card.label} className="border border-gray-100 rounded-lg p-4">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{card.label}</p>
            <p className="text-lg font-semibold text-gray-900">{formatarMoeda(card.valor)}</p>
          </div>
        ))}
      </div>

      <details className="border border-gray-100 rounded-lg">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 rounded-lg">
          Ver resposta técnica completa (JSON)
        </summary>
        <pre className="px-4 py-3 text-xs font-mono bg-gray-50 border-t border-gray-100 rounded-b-lg overflow-x-auto">
          {JSON.stringify(resultado.bruto, null, 2)}
        </pre>
      </details>
    </div>
  );
}

function Aviso({ variante, children }) {
  const estilo =
    variante === 'atencao'
      ? 'bg-amber-50 border-amber-200 text-amber-800'
      : 'bg-gray-50 border-gray-200 text-gray-700';
  return <p className={`text-xs border rounded px-3 py-2 mb-4 ${estilo}`}>{children}</p>;
}

function ToggleTipo({ valor, onChange }) {
  const opcoes = [
    { valor: 'produto', label: 'Produto (NCM)' },
    { valor: 'servico', label: 'Serviço (NBS)' },
  ];
  return (
    <div className="inline-flex rounded border border-gray-200 overflow-hidden text-xs" role="group" aria-label="Tipo do item">
      {opcoes.map((opcao) => (
        <button
          key={opcao.valor}
          type="button"
          aria-pressed={valor === opcao.valor}
          onClick={() => onChange(opcao.valor)}
          className={`px-3 py-1.5 transition ${
            valor === opcao.valor ? 'bg-black text-white' : 'bg-white text-gray-700 hover:bg-gray-50'
          }`}
        >
          {opcao.label}
        </button>
      ))}
    </div>
  );
}

function ItemRegimeRegular({
  item,
  indice,
  exigeAliquotas,
  podeRemover,
  atualizarItem,
  atualizarImpostoSeletivo,
  atualizarAliquota,
  removerItem,
}) {
  const set = (campo) => (e) => atualizarItem(item.chave, campo, e.target.value);
  const setIS = (campo) => (e) => atualizarImpostoSeletivo(item.chave, campo, e.target.value);
  const setAliq = (campo) => (e) => atualizarAliquota(item.chave, campo, e.target.value);

  return (
    <div className="border border-gray-100 rounded-lg p-4 mb-4 last:mb-0">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-gray-600 uppercase tracking-wider">
            Item {indice + 1}
          </span>
          <ToggleTipo valor={item.tipo} onChange={(v) => atualizarItem(item.chave, 'tipo', v)} />
        </div>
        <button
          type="button"
          onClick={() => removerItem(item.chave)}
          disabled={!podeRemover}
          className="text-xs text-red-700 font-medium hover:text-red-800 disabled:text-gray-400 disabled:cursor-not-allowed"
        >
          Remover
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4">
        <FormField label="Número">
          <Input value={indice + 1} readOnly disabled className="opacity-70" />
        </FormField>

        {item.tipo === 'servico' ? (
          <FormField label="NBS" required>
            <Input
              value={item.nbs}
              onChange={set('nbs')}
              inputMode="numeric"
              maxLength={9}
              placeholder="109052100"
              required
            />
          </FormField>
        ) : (
          <FormField label="NCM" required>
            <Input
              value={item.ncm}
              onChange={set('ncm')}
              inputMode="numeric"
              maxLength={8}
              pattern="[0-9]{8}"
              placeholder="24021000"
              required
            />
          </FormField>
        )}

        <FormField label="CST" required>
          <Input
            value={item.cst}
            onChange={set('cst')}
            inputMode="numeric"
            maxLength={3}
            pattern="[0-9]{3}"
            placeholder="000"
            required
          />
        </FormField>

        <FormField label="Classificação Tributária (cClassTrib)" required>
          <Input
            value={item.cClassTrib}
            onChange={set('cClassTrib')}
            inputMode="numeric"
            maxLength={6}
            pattern="[0-9]{6}"
            placeholder="000001"
            required
          />
        </FormField>

        <FormField label="Base de Cálculo" required={!item.temImpostoSeletivo}>
          <Input
            type="number"
            min="0"
            step="0.01"
            value={item.baseCalculo}
            onChange={set('baseCalculo')}
            disabled={item.temImpostoSeletivo}
            placeholder="200.00"
            required={!item.temImpostoSeletivo}
          />
        </FormField>

        <FormField label="Quantidade">
          <Input type="number" min="0" step="0.01" value={item.quantidade} onChange={set('quantidade')} placeholder="1" />
        </FormField>

        <FormField label="Unidade">
          <Input value={item.unidade} onChange={set('unidade')} maxLength={6} placeholder="KG" />
        </FormField>
      </div>

      <label className="flex items-center gap-2 text-sm text-gray-700 mb-4 cursor-pointer">
        <input
          type="checkbox"
          checked={item.temImpostoSeletivo}
          onChange={(e) => atualizarItem(item.chave, 'temImpostoSeletivo', e.target.checked)}
          className="h-4 w-4 accent-black"
        />
        Sujeito a Imposto Seletivo?
      </label>

      {item.temImpostoSeletivo && (
        <div className="bg-gray-50 rounded-lg p-4 mb-4">
          <p className="text-xs font-semibold text-gray-600 uppercase tracking-wider mb-3">Imposto Seletivo</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4">
            <FormField label="CST (IS)" required>
              <Input value={item.impostoSeletivo.cst} onChange={setIS('cst')} inputMode="numeric" maxLength={3} pattern="[0-9]{3}" placeholder="000" required />
            </FormField>
            <FormField label="cClassTrib (IS)" required>
              <Input value={item.impostoSeletivo.cClassTrib} onChange={setIS('cClassTrib')} inputMode="numeric" maxLength={6} pattern="[0-9]{6}" placeholder="000000" required />
            </FormField>
            <FormField label="Base de Cálculo (IS)" required>
              <Input type="number" min="0" step="0.01" value={item.impostoSeletivo.baseCalculo} onChange={setIS('baseCalculo')} placeholder="100.00" required />
            </FormField>
            <FormField label="Quantidade (IS)">
              <Input type="number" min="0" step="0.01" value={item.impostoSeletivo.quantidade} onChange={setIS('quantidade')} placeholder="1" />
            </FormField>
            <FormField label="Unidade (IS)">
              <Input value={item.impostoSeletivo.unidade} onChange={setIS('unidade')} maxLength={6} placeholder="LT" />
            </FormField>
            <FormField label="Imposto Informado" required>
              <Input type="number" min="0" step="0.01" value={item.impostoSeletivo.impostoInformado} onChange={setIS('impostoInformado')} placeholder="0.00" required />
            </FormField>
          </div>
        </div>
      )}

      {exigeAliquotas && (
        <div className="border-t border-gray-100 pt-4">
          <p className="text-xs font-semibold text-gray-600 uppercase tracking-wider mb-3">Alíquotas Nominais</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4">
            {[
              { campo: 'cbs', label: 'CBS' },
              { campo: 'ibsEstadual', label: 'IBS Estadual' },
              { campo: 'ibsMunicipal', label: 'IBS Municipal' },
            ].map(({ campo, label }) => (
              <FormField key={campo} label={label} required>
                <div className="relative">
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={item.aliquotas[campo]}
                    onChange={setAliq(campo)}
                    className="pr-8"
                    placeholder="0.00"
                    required
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-600">%</span>
                </div>
              </FormField>
            ))}
          </div>

          {item.temImpostoSeletivo && (
            <div className="mt-1">
              <p className="text-xs font-semibold text-gray-600 uppercase tracking-wider mb-3">Ad Valorem do Imposto Seletivo</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4">
                <FormField label="Ad Valorem">
                  <div className="relative">
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={item.aliquotas.adValorem}
                      onChange={setAliq('adValorem')}
                      className="pr-8"
                      placeholder="10.00"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-600">%</span>
                  </div>
                </FormField>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ItemSimplesNacional({ item, indice, podeRemover, atualizarItem, removerItem }) {
  const set = (campo) => (e) => atualizarItem(item.chave, campo, e.target.value);

  return (
    <div className="border border-gray-100 rounded-lg p-4 mb-4 last:mb-0">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-gray-600 uppercase tracking-wider">
            Item {indice + 1}
          </span>
          <ToggleTipo valor={item.tipo} onChange={(v) => atualizarItem(item.chave, 'tipo', v)} />
        </div>
        <button
          type="button"
          onClick={() => removerItem(item.chave)}
          disabled={!podeRemover}
          className="text-xs text-red-700 font-medium hover:text-red-800 disabled:text-gray-400 disabled:cursor-not-allowed"
        >
          Remover
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4">
        <FormField label="Número">
          <Input value={indice + 1} readOnly disabled className="opacity-70" />
        </FormField>

        {item.tipo === 'servico' ? (
          <FormField label="NBS" required>
            <Input
              value={item.nbs}
              onChange={set('nbs')}
              inputMode="numeric"
              maxLength={9}
              placeholder="109052100"
              required
            />
          </FormField>
        ) : (
          <FormField label="NCM" required>
            <Input
              value={item.ncm}
              onChange={set('ncm')}
              inputMode="numeric"
              maxLength={8}
              pattern="[0-9]{8}"
              placeholder="22030000"
              required
            />
          </FormField>
        )}

        <FormField label="Atividade (cAtivSN)">
          <Input
            value={item.cAtivSN}
            onChange={set('cAtivSN')}
            maxLength={2}
            placeholder="01"
          />
        </FormField>

        <FormField label="Classificação Tributária (cClassTrib)" required>
          <Input
            value={item.cClassTrib}
            onChange={set('cClassTrib')}
            inputMode="numeric"
            maxLength={6}
            pattern="[0-9]{6}"
            placeholder="000001"
            required
          />
        </FormField>

        <FormField label="Base de Cálculo" required>
          <Input
            type="number"
            min="0"
            step="0.01"
            value={item.baseCalculo}
            onChange={set('baseCalculo')}
            placeholder="950"
            required
          />
        </FormField>

        <FormField label="Valor do Imposto Seletivo">
          <Input
            type="number"
            min="0"
            step="0.01"
            value={item.valorImpostoSeletivo}
            onChange={set('valorImpostoSeletivo')}
            placeholder="0.00"
          />
        </FormField>

        <FormField label="Alíquota Efetiva de IBS (%)">
          <Input
            type="number"
            min="0"
            step="0.01"
            value={item.pIBSSN}
            onChange={set('pIBSSN')}
            placeholder="1.25"
          />
        </FormField>

        <FormField label="Alíquota Efetiva de CBS (%)">
          <Input
            type="number"
            min="0"
            step="0.01"
            value={item.pCBSSN}
            onChange={set('pCBSSN')}
            placeholder="1.25"
          />
        </FormField>
      </div>

      <p className="text-xs text-gray-500 mt-2">
        Se cAtivSN for inválido ou não informado, o item retorna como NAO_CALCULADO sem gerar erro.
        Alíquotas efetivas são exigidas em alguns tipos de receita bruta; deixe em branco se não souber.
      </p>
    </div>
  );
}

export default function Calculadora() {
  const [clientes, setClientes] = useState([]);
  const [idCliente, setIdCliente] = useState('');
  const [textoCliente, setTextoCliente] = useState('');
  const [regimeEscolhido, setRegimeEscolhido] = useState('');
  const [salvarSimulacao, setSalvarSimulacao] = useState(true);
  const [reabertaDe, setReabertaDe] = useState(null);
  const [historico, setHistorico] = useState({ total: 0, pagina: 1, totalPaginas: 0, simulacoes: [] });
  const [carregandoHistorico, setCarregandoHistorico] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [calculando, setCalculando] = useState(false);
  const [resultado, setResultado] = useState(null);
  const { toast, showToast, hideToast } = useToast();
  const regimeRegular = useRegimeRegularForm();
  const simplesNacional = useSimplesNacionalForm();

  const carregarClientes = useCallback(() => {
    setCarregando(true);
    api
      .getSimuladorClientes()
      .then((lista) => setClientes(Array.isArray(lista) ? lista : []))
      .catch((err) => showToast(err.message || 'Não foi possível carregar os clientes.', 'error'))
      .finally(() => setCarregando(false));
  }, [showToast]);

  useEffect(() => {
    carregarClientes();
  }, [carregarClientes]);

  const carregarHistorico = useCallback(
    (id, pagina = 1) => {
      if (!id) return;
      setCarregandoHistorico(true);
      api
        .getSimulacaoHistorico(id, { page: pagina, limit: 5 })
        .then((dados) =>
          setHistorico({
            total: dados.total ?? 0,
            pagina: dados.pagina ?? 1,
            totalPaginas: dados.totalPaginas ?? 0,
            simulacoes: Array.isArray(dados.simulacoes) ? dados.simulacoes : [],
          })
        )
        .catch((err) => showToast(err.message || 'Não foi possível carregar o histórico.', 'error'))
        .finally(() => setCarregandoHistorico(false));
    },
    [showToast]
  );

  useEffect(() => {
    if (idCliente) {
      carregarHistorico(idCliente);
    } else {
      setHistorico({ total: 0, pagina: 1, totalPaginas: 0, simulacoes: [] });
    }
  }, [idCliente, carregarHistorico]);

  const clientesPorRotulo = useMemo(() => {
    const mapa = new Map();
    clientes.forEach((cliente) => mapa.set(rotuloCliente(cliente), cliente));
    return mapa;
  }, [clientes]);

  const limparFormularios = () => {
    regimeRegular.resetar();
    simplesNacional.resetar();
    setResultado(null);
    setReabertaDe(null);
  };

  const selecionarCliente = (valor) => {
    const cliente = clientes.find((c) => String(c.id) === valor);
    setIdCliente(valor);
    // Pré-seleciona o regime do cadastro; cliente sem regime começa vazio.
    setRegimeEscolhido(cliente?.regime_tributario || '');
    setTextoCliente(cliente ? rotuloCliente(cliente) : '');
    limparFormularios();
  };

  const selecionarClienteTexto = (texto) => {
    const cliente = clientesPorRotulo.get(texto);
    if (cliente) {
      selecionarCliente(String(cliente.id));
    } else {
      setTextoCliente(texto);
      setIdCliente('');
      setRegimeEscolhido('');
      setResultado(null);
    }
  };

  // Devolve o cliente real só quando o texto digitado é idêntico a uma
  // entrada do datalist; texto parcial, vazio ou livre não corresponde.
  const clienteDoTexto = () => clientesPorRotulo.get(textoCliente);

  const escolherRegime = (regime) => {
    setRegimeEscolhido(regime);
    setResultado(null);
    setReabertaDe(null);
  };

  const validarFormulario = (listaItens, ehSimples) => {
    if (!clienteDoTexto()) {
      showToast('Selecione um cliente.', 'error');
      return false;
    }
    if (!regimeEscolhido) {
      showToast('Escolha o regime da simulação.', 'error');
      return false;
    }
    const preenchido = (v) => String(v ?? '').trim() !== '';

    const obrigatoriosOk =
      listaItens.length > 0 &&
      listaItens.every((item) => preenchido(item.cClassTrib) && (ehSimples || preenchido(item.cst)));
    if (!obrigatoriosOk) {
      showToast('Preencha os campos obrigatórios de todos os itens.', 'error');
      return false;
    }

    const ncmNbsOk = listaItens.every((item) => {
      const informados = [item.ncm, item.nbs].filter(preenchido).length;
      return informados === 1;
    });
    if (!ncmNbsOk) {
      showToast('Informe NCM ou NBS para cada item, nunca os dois nem nenhum.', 'error');
      return false;
    }

    return true;
  };

  // O regime exibido (não o cadastro) decide qual formulário e qual
  // calculadora são usados: Simples Nacional tem formulário próprio, os
  // outros 3 rótulos caem na calculadora de regime geral.
  const calcular = async () => {
    const ehSimples = regimeEscolhido === REGIME_SIMPLES_NACIONAL;
    const formulario = ehSimples ? simplesNacional : regimeRegular;
    if (!validarFormulario(formulario.itens, ehSimples)) return;

    const id = String(clienteDoTexto().id);
    setCalculando(true);
    setResultado(null);
    try {
      const resposta = await api.calcularRTC(id, formulario.montarPayload(), {
        regime: regimeEscolhido,
        salvar: salvarSimulacao,
      });
      setResultado(resposta);
      setReabertaDe(null);
      if (salvarSimulacao) carregarHistorico(id);
    } catch (err) {
      if (err?.code === 'CALCULADORA_OFFLINE' || err?.body?.code === 'CALCULADORA_OFFLINE') {
        showToast('Serviço de cálculo tributário indisponível no momento. Tente novamente em instantes.', 'error');
      } else {
        showToast(err.message || 'Não foi possível calcular.', 'error');
      }
    } finally {
      setCalculando(false);
    }
  };

  // Repopula regime + formulário com payload_entrada e mostra o resultado
  // salvo, sem chamar a calculadora.
  const reabrirSimulacao = async (idSimulacao) => {
    try {
      const detalhe = await api.getSimulacaoDetalhe(idCliente, idSimulacao);
      const ehSimples = detalhe.regime === REGIME_SIMPLES_NACIONAL;
      setRegimeEscolhido(detalhe.regime);
      if (ehSimples) {
        regimeRegular.resetar();
        simplesNacional.carregar(detalhe.payload_entrada);
      } else {
        simplesNacional.resetar();
        regimeRegular.carregar(detalhe.payload_entrada);
      }
      setResultado({
        regimeUsado: detalhe.regime,
        calculadoraUsada: ehSimples ? 'simples-nacional' : 'regime-geral',
        resultado: detalhe.resultado,
      });
      setReabertaDe({ id: detalhe.id, data: detalhe.created_at, regime: detalhe.regime });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      showToast(err.message || 'Não foi possível reabrir a simulação.', 'error');
    }
  };

  const clienteSelecionado = Boolean(idCliente);
  const ehSimplesNacional = regimeEscolhido === REGIME_SIMPLES_NACIONAL;
  const { raiz, itens, aliquotasObrigatorias } = regimeRegular;

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-2xl font-serif text-gray-900">Calculadora RTC</h2>
        <p className="text-sm text-gray-600 mt-1">Simule IBS, CBS e Imposto Seletivo por operação.</p>
      </div>

      <div className="bg-white rounded-xl shadow-sm p-5 mb-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
          <FormField label="Cliente" required>
            <Input
              list="opcoes-clientes"
              value={textoCliente}
              onChange={(e) => selecionarClienteTexto(e.target.value)}
              placeholder={carregando ? 'Carregando clientes...' : 'Selecione um cliente'}
              disabled={carregando}
              autoComplete="off"
            />
            <datalist id="opcoes-clientes">
              {clientes.map((c) => (
                <option key={c.id} value={rotuloCliente(c)} />
              ))}
            </datalist>
          </FormField>
          <FormField label="Regime da simulação" required>
            <Select
              value={regimeEscolhido}
              onChange={(e) => escolherRegime(e.target.value)}
              disabled={!clienteSelecionado}
            >
              <option value="">{clienteSelecionado ? 'Escolha o regime...' : 'Escolha um cliente'}</option>
              {REGIMES.map((regime) => (
                <option key={regime} value={regime}>
                  {regime}
                </option>
              ))}
            </Select>
          </FormField>
        </div>
        <label className="mt-2 inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
          <input
            type="checkbox"
            checked={salvarSimulacao}
            onChange={(e) => setSalvarSimulacao(e.target.checked)}
            className="h-4 w-4 accent-black"
          />
          Salvar esta simulação no histórico
        </label>
      </div>

      {clienteSelecionado && (
        <div className="bg-brand-surface rounded-xl shadow-sm border border-brand-border p-5 mb-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-lg font-semibold text-brand-ink">Histórico de Simulações</h3>
            {historico.total > 0 && (
              <span className="text-xs text-gray-500">{historico.total} simulação(ões)</span>
            )}
          </div>
          {carregandoHistorico ? (
            <p className="text-sm text-gray-600 text-center py-6">Carregando histórico...</p>
          ) : historico.simulacoes.length === 0 ? (
            <p className="text-sm text-gray-600 text-center py-6">
              Nenhuma simulação salva para este cliente ainda.
            </p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-gray-500 border-b border-brand-border">
                      <th className="py-2 pr-4 font-medium">Data</th>
                      <th className="py-2 pr-4 font-medium">Regime</th>
                      <th className="py-2 pr-4 font-medium text-right">Total Geral</th>
                      <th className="py-2 pr-4 font-medium">Usuário</th>
                      <th className="py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {historico.simulacoes.map((s) => (
                      <tr key={s.id} className="border-b border-gray-100">
                        <td className="py-2 pr-4 text-gray-700 whitespace-nowrap">
                          {formatarDataHora(s.created_at)}
                        </td>
                        <td className="py-2 pr-4 text-gray-700">{s.regime}</td>
                        <td className="py-2 pr-4 text-right text-gray-900">
                          {formatarTotal(s.total_geral)}
                        </td>
                        <td className="py-2 pr-4 text-gray-700">{s.usuario?.nome || '—'}</td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={() => reabrirSimulacao(s.id)}
                            className="text-sm underline underline-offset-2 text-brand-ink hover:text-gray-600 transition"
                          >
                            Reabrir
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {historico.totalPaginas > 1 && (
                <div className="flex items-center justify-end gap-3 mt-3 text-sm">
                  <button
                    type="button"
                    disabled={historico.pagina <= 1}
                    onClick={() => carregarHistorico(idCliente, historico.pagina - 1)}
                    className="px-3 py-1.5 border border-brand-border rounded disabled:opacity-40 hover:bg-white transition"
                  >
                    ← Anterior
                  </button>
                  <span className="text-gray-600">
                    Página {historico.pagina} de {historico.totalPaginas}
                  </span>
                  <button
                    type="button"
                    disabled={historico.pagina >= historico.totalPaginas}
                    onClick={() => carregarHistorico(idCliente, historico.pagina + 1)}
                    className="px-3 py-1.5 border border-brand-border rounded disabled:opacity-40 hover:bg-white transition"
                  >
                    Próxima →
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {!clienteSelecionado && (
        <div className="bg-white rounded-xl shadow-sm p-5">
          <p className="text-sm text-gray-600 text-center py-10">Selecione um cliente para começar a simulação.</p>
        </div>
      )}

      {clienteSelecionado && ehSimplesNacional && (
        <div className="bg-white rounded-xl shadow-sm p-5">
          <Aviso variante="atencao">
            O Simples Nacional, no novo modelo (IBS/CBS), somente realiza cálculos a partir de 2027. Datas
            anteriores retornarão erro da calculadora oficial.
          </Aviso>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4">
            <FormField label="Data" required>
              <Input
                type="date"
                value={simplesNacional.raiz.data}
                onChange={(e) => simplesNacional.atualizarRaiz('data', e.target.value)}
                required
              />
            </FormField>
            <FormField label="Tipo de Documento" required>
              <Select
                value={simplesNacional.raiz.tpDoc}
                onChange={(e) => simplesNacional.atualizarRaiz('tpDoc', e.target.value)}
              >
                <option value="55">55 - NF-e</option>
                <option value="65">65 - NFC-e</option>
              </Select>
            </FormField>
            <FormField label="CRT" required>
              <Select
                value={simplesNacional.raiz.CRT}
                onChange={(e) => simplesNacional.atualizarRaiz('CRT', e.target.value)}
              >
                <option value="1">1 - Simples Nacional</option>
                <option value="2">2 - Simples Nacional (excesso de sublimite)</option>
              </Select>
            </FormField>
          </div>

          <div className="border-t border-gray-100 pt-4">
            {simplesNacional.itens.map((item, indice) => (
              <ItemSimplesNacional
                key={item.chave}
                item={item}
                indice={indice}
                podeRemover={simplesNacional.itens.length > 1}
                atualizarItem={simplesNacional.atualizarItem}
                removerItem={simplesNacional.removerItem}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 mt-2">
            <button
              type="button"
              onClick={simplesNacional.adicionarItem}
              className="px-4 py-2.5 text-sm border border-gray-200 rounded hover:bg-gray-50 transition"
            >
              + Adicionar Item
            </button>
            <button
              type="button"
              onClick={() => calcular()}
              disabled={calculando}
              className="flex items-center gap-2 bg-black text-white text-sm font-semibold px-5 py-2.5 rounded hover:bg-gray-800 transition disabled:opacity-60"
            >
              {calculando ? 'Calculando...' : 'Calcular'}
            </button>
          </div>
        </div>
      )}

      {clienteSelecionado && !ehSimplesNacional && (
        <div className="bg-white rounded-xl shadow-sm p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4">
            <FormField label="Data/Hora do Fato Gerador" required>
              <Input
                type="datetime-local"
                value={raiz.dhFatoGerador}
                onChange={(e) => regimeRegular.atualizarRaiz('dhFatoGerador', e.target.value)}
                required
              />
            </FormField>
            <FormField label="Código do Município (IBGE)" required>
              <Input
                type="number"
                min="0"
                max="9999999"
                step="1"
                value={raiz.municipio}
                onChange={(e) => regimeRegular.atualizarRaiz('municipio', e.target.value)}
                placeholder="3550308"
                required
              />
            </FormField>
            <FormField label="UF">
              <Input
                value={raiz.uf}
                onChange={(e) => regimeRegular.atualizarRaiz('uf', e.target.value)}
                maxLength={2}
                placeholder="SP"
              />
            </FormField>
            <FormField label="Tipo de Documento">
              <Select value={raiz.tpDoc} onChange={(e) => regimeRegular.atualizarRaiz('tpDoc', e.target.value)}>
                <option value="55">55 - NF-e</option>
                <option value="65">65 - NFC-e</option>
              </Select>
            </FormField>
          </div>

          {aliquotasObrigatorias ? (
            <Aviso variante="atencao">
              A partir de 2027, as alíquotas devem ser informadas manualmente (não há mais tabela de referência
              automática).
            </Aviso>
          ) : (
            <Aviso>
              As alíquotas serão calculadas automaticamente com base nas tabelas oficiais vigentes em 2026.
            </Aviso>
          )}

          <div className="border-t border-gray-100 pt-4">
            {itens.map((item, indice) => (
              <ItemRegimeRegular
                key={item.chave}
                item={item}
                indice={indice}
                exigeAliquotas={aliquotasObrigatorias}
                podeRemover={itens.length > 1}
                atualizarItem={regimeRegular.atualizarItem}
                atualizarImpostoSeletivo={regimeRegular.atualizarImpostoSeletivo}
                atualizarAliquota={regimeRegular.atualizarAliquota}
                removerItem={regimeRegular.removerItem}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 mt-2">
            <button
              type="button"
              onClick={regimeRegular.adicionarItem}
              className="px-4 py-2.5 text-sm border border-gray-200 rounded hover:bg-gray-50 transition"
            >
              + Adicionar Item
            </button>
            <button
              type="button"
              onClick={() => calcular()}
              disabled={calculando}
              className="px-5 py-2.5 text-sm bg-black text-white rounded hover:bg-gray-800 transition disabled:opacity-60"
            >
              {calculando ? 'Calculando...' : 'Calcular'}
            </button>
          </div>
        </div>
      )}

      <ResultadoCalculo resultado={resultado} onErro={(msg) => showToast(msg, 'error')} reaberta={reabertaDe} />

      <Toast {...toast} onClose={hideToast} />
    </div>
  );
}
