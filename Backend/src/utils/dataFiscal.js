/**
 * Regras centrais de data e status das obrigações.
 *
 * Convenção do projeto: "prazo" é uma data de calendário pura, gravada como
 * meia-noite UTC do dia correspondente. Por isso toda comparação usa meia-noite
 * UTC do dia de calendário em America/Recife, nunca a hora local do servidor
 * nem a data UTC do relógio.
 */

const FUSO = 'America/Recife';

const STATUS_ABERTOS = ['pendente', 'em_andamento'];

const formatadorDia = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Dia corrente em America/Recife como "YYYY-MM-DD". */
function hojeRecifeISO(agora = new Date()) {
  return formatadorDia.format(agora);
}

/** Meia-noite UTC do dia corrente em America/Recife (convenção de "prazo"). */
function hojeRecife(agora = new Date()) {
  return new Date(`${hojeRecifeISO(agora)}T00:00:00.000Z`);
}

/** Intervalo [início, fim) de um mês, em meia-noite UTC (para gte/lt). */
function intervaloMes(ano, mes) {
  return {
    inicio: new Date(Date.UTC(ano, mes - 1, 1)),
    fim: new Date(Date.UTC(ano, mes, 1)),
  };
}

/** Intervalo [início, fim) do mês corrente em America/Recife. */
function mesAtualRecife(agora = new Date()) {
  const [ano, mes] = hojeRecifeISO(agora).split('-').map(Number);
  return intervaloMes(ano, mes);
}

/**
 * Regra única de "atrasada":
 * - status gravado 'atrasada' (marcação manual do usuário) → atrasada;
 * - status aberto (pendente/em_andamento) com prazo anterior a hoje → atrasada;
 * - qualquer outro caso → não atrasada.
 */
function isAtrasada(obrigacao, hoje = hojeRecife()) {
  if (!obrigacao) return false;
  if (obrigacao.status === 'atrasada') return true;
  if (!STATUS_ABERTOS.includes(obrigacao.status)) return false;
  return new Date(obrigacao.prazo).getTime() < hoje.getTime();
}

/** Status a exibir: uma obrigação aberta vencida aparece como 'atrasada'. */
function statusEfetivo(obrigacao, hoje = hojeRecife()) {
  if (obrigacao.status === 'atrasada' || isAtrasada(obrigacao, hoje)) return 'atrasada';
  return obrigacao.status;
}

/**
 * Próxima ocorrência de um dia fixo de vencimento (ex. DAS = dia 20):
 * no mês corrente se o dia ainda não passou, senão no mês seguinte.
 * Retorna meia-noite UTC do dia de calendário, como "prazo".
 */
function proximaOcorrencia(dia, hoje = hojeRecife()) {
  const candidato = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), dia));
  if (candidato.getTime() >= hoje.getTime()) return candidato;
  return new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + 1, dia));
}

/** dd/mm/aaaa lendo os componentes UTC: data de calendário, sem deslocar o dia. */
function formatarPrazo(prazo) {
  const d = new Date(prazo);
  const dia = String(d.getUTCDate()).padStart(2, '0');
  const mes = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${dia}/${mes}/${d.getUTCFullYear()}`;
}

module.exports = {
  FUSO,
  STATUS_ABERTOS,
  hojeRecifeISO,
  hojeRecife,
  intervaloMes,
  mesAtualRecife,
  isAtrasada,
  statusEfetivo,
  proximaOcorrencia,
  formatarPrazo,
};
