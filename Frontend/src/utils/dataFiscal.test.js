import {
  hojeRecifeISO,
  hojeRecife,
  isAtrasada,
  statusEfetivo,
  proximaOcorrencia,
  formatarPrazo,
  mesAnoDoPrazo,
} from './dataFiscal';

const HOJE = new Date('2026-12-10T00:00:00.000Z');

describe('dataFiscal (frontend) — fuso horário', () => {
  test('hojeRecifeISO segue o dia de Recife, não o UTC', () => {
    expect(hojeRecifeISO(new Date('2026-12-10T01:30:00Z'))).toBe('2026-12-09');
    expect(hojeRecifeISO(new Date('2026-12-10T02:59:00Z'))).toBe('2026-12-09');
    expect(hojeRecifeISO(new Date('2026-12-10T03:00:00Z'))).toBe('2026-12-10');
  });

  test('hojeRecife devolve meia-noite UTC do dia de Recife', () => {
    expect(hojeRecife(new Date('2027-01-01T01:30:00Z'))).toEqual(
      new Date('2026-12-31T00:00:00.000Z')
    );
  });
});

describe('dataFiscal (frontend) — isAtrasada / statusEfetivo', () => {
  test('status gravado é respeitado', () => {
    expect(isAtrasada({ status: 'atrasada', prazo: '2027-01-01T00:00:00Z' }, HOJE)).toBe(true);
    expect(isAtrasada({ status: 'concluida', prazo: '2020-01-01T00:00:00Z' }, HOJE)).toBe(false);
  });

  test('aberta com prazo anterior a hoje é atrasada; igual não é', () => {
    expect(isAtrasada({ status: 'pendente', prazo: '2026-12-09T00:00:00Z' }, HOJE)).toBe(true);
    expect(isAtrasada({ status: 'em_andamento', prazo: '2026-12-09T00:00:00Z' }, HOJE)).toBe(true);
    expect(isAtrasada({ status: 'pendente', prazo: '2026-12-10T00:00:00Z' }, HOJE)).toBe(false);
  });

  test('valores nulos não estouram', () => {
    expect(isAtrasada(null, HOJE)).toBe(false);
    expect(isAtrasada({ status: 'pendente', prazo: 'data-invalida' }, HOJE)).toBe(false);
    expect(statusEfetivo({ status: 'atrasada' }, HOJE)).toBe('atrasada');
    expect(statusEfetivo({ status: 'pendente', prazo: '2026-11-01T00:00:00Z' }, HOJE)).toBe(
      'atrasada'
    );
  });
});

describe('dataFiscal (frontend) — proximaOcorrencia', () => {
  test('dia futuro no mês corrente e limite no próprio dia', () => {
    expect(proximaOcorrencia(20, HOJE)).toEqual(new Date('2026-12-20T00:00:00Z'));
    expect(proximaOcorrencia(10, HOJE)).toEqual(new Date('2026-12-10T00:00:00Z'));
  });

  test('dia já passado cai no mês seguinte (com virada de ano)', () => {
    expect(proximaOcorrencia(9, new Date('2026-12-10T00:00:00Z'))).toEqual(
      new Date('2027-01-09T00:00:00Z')
    );
  });
});

describe('dataFiscal (frontend) — formatação', () => {
  test('formatarPrazo usa componentes UTC e não desloca o dia', () => {
    expect(formatarPrazo('2026-12-10T00:00:00Z')).toBe('10/12/2026');
    expect(formatarPrazo('2026-02-05T02:00:00Z')).toBe('05/02/2026');
  });

  test('mesAnoDoPrazo retorna mês 1-12 e ano', () => {
    expect(mesAnoDoPrazo('2026-12-10T00:00:00Z')).toEqual({ mes: 12, ano: 2026 });
    expect(mesAnoDoPrazo('2027-01-01T02:00:00Z')).toEqual({ mes: 1, ano: 2027 });
  });
});
