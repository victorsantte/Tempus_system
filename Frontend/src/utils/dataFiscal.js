/**
 * Espelho no frontend de Backend/src/utils/dataFiscal.js.
 *
 * "prazo" é data de calendário gravada como meia-noite UTC; exibir ou comparar
 * em hora local desloca o dia em America/Recife (UTC-3).
 */

const FUSO = 'America/Recife';

const STATUS_ABERTOS = ['pendente', 'em_andamento'];

const formatadorDia = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function hojeRecifeISO(agora = new Date()) {
  return formatadorDia.format(agora);
}

export function hojeRecife(agora = new Date()) {
  return new Date(`${hojeRecifeISO(agora)}T00:00:00.000Z`);
}

export function isAtrasada(obrigacao, hoje = hojeRecife()) {
  if (!obrigacao) return false;
  if (obrigacao.status === 'atrasada') return true;
  if (!STATUS_ABERTOS.includes(obrigacao.status)) return false;
  return new Date(obrigacao.prazo).getTime() < hoje.getTime();
}

export function statusEfetivo(obrigacao, hoje = hojeRecife()) {
  if (obrigacao.status === 'atrasada' || isAtrasada(obrigacao, hoje)) return 'atrasada';
  return obrigacao.status;
}

export function proximaOcorrencia(dia, hoje = hojeRecife()) {
  const candidato = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), dia));
  if (candidato.getTime() >= hoje.getTime()) return candidato;
  return new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + 1, dia));
}

export function formatarPrazo(prazo) {
  const d = new Date(prazo);
  const dia = String(d.getUTCDate()).padStart(2, '0');
  const mes = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${dia}/${mes}/${d.getUTCFullYear()}`;
}

/** Mês/ano (1-12) de um prazo, lidos como data de calendário pura. */
export function mesAnoDoPrazo(prazo) {
  const d = new Date(prazo);
  return { mes: d.getUTCMonth() + 1, ano: d.getUTCFullYear() };
}
