const {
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
} = require('./dataFiscal');

// Meia-noite UTC do dia 10/12/2026 (convenção de "prazo").
const HOJE = new Date('2026-12-10T00:00:00.000Z');

describe('dataFiscal (backend) — fuso horário', () => {
  test('FUSO e STATUS_ABERTOS expostos', () => {
    expect(FUSO).toBe('America/Recife');
    expect(STATUS_ABERTOS).toEqual(['pendente', 'em_andamento']);
  });

  test('hojeRecifeISO usa o dia de Recife, não o dia UTC', () => {
    // 01:30 UTC de 10/12 ainda é 22:30 de 09/12 em Recife (UTC-3).
    expect(hojeRecifeISO(new Date('2026-12-10T01:30:00Z'))).toBe('2026-12-09');
    // A partir de 03:00 UTC (00:00 em Recife) vira o dia 10.
    expect(hojeRecifeISO(new Date('2026-12-10T02:59:00Z'))).toBe('2026-12-09');
    expect(hojeRecifeISO(new Date('2026-12-10T03:00:00Z'))).toBe('2026-12-10');
  });

  test('hojeRecife retorna meia-noite UTC do dia corrente em Recife', () => {
    expect(hojeRecife(new Date('2026-12-10T01:30:00Z'))).toEqual(
      new Date('2026-12-09T00:00:00.000Z')
    );
  });

  test('mesAtualRecife cruza o mês no fuso de Recife', () => {
    // 01:30 UTC de 01/01/2027 ainda é 31/12/2026 em Recife.
    const { inicio, fim } = mesAtualRecife(new Date('2027-01-01T01:30:00Z'));
    expect(inicio).toEqual(new Date('2026-12-01T00:00:00Z'));
    expect(fim).toEqual(new Date('2027-01-01T00:00:00Z'));
  });
});

describe('dataFiscal (backend) — intervaloMes', () => {
  test('intervalo [início, fim) de mês qualquer', () => {
    expect(intervaloMes(2026, 2)).toEqual({
      inicio: new Date('2026-02-01T00:00:00Z'),
      fim: new Date('2026-03-01T00:00:00Z'),
    });
  });

  test('mês 12 fecha em janeiro do ano seguinte', () => {
    expect(intervaloMes(2026, 12).fim).toEqual(new Date('2027-01-01T00:00:00Z'));
  });
});

describe('dataFiscal (backend) — isAtrasada / statusEfetivo', () => {
  test('status gravado atrasada é atrasada mesmo com prazo futuro', () => {
    const ob = { status: 'atrasada', prazo: '2027-06-01T00:00:00Z' };
    expect(isAtrasada(ob, HOJE)).toBe(true);
    expect(statusEfetivo(ob, HOJE)).toBe('atrasada');
  });

  test('aberta com prazo anterior a hoje é atrasada', () => {
    expect(isAtrasada({ status: 'pendente', prazo: '2026-12-09T00:00:00Z' }, HOJE)).toBe(true);
    expect(isAtrasada({ status: 'em_andamento', prazo: '2026-11-30T00:00:00Z' }, HOJE)).toBe(true);
  });

  test('limite: prazo igual a hoje NÃO é atrasada (comparação <)', () => {
    expect(isAtrasada({ status: 'pendente', prazo: '2026-12-10T00:00:00Z' }, HOJE)).toBe(false);
  });

  test('aberta com prazo futuro não é atrasada', () => {
    expect(isAtrasada({ status: 'pendente', prazo: '2026-12-11T00:00:00Z' }, HOJE)).toBe(false);
    expect(statusEfetivo({ status: 'pendente', prazo: '2026-12-11T00:00:00Z' }, HOJE)).toBe(
      'pendente'
    );
  });

  test('status fechado (concluída) nunca vira atrasada por prazo', () => {
    const ob = { status: 'concluida', prazo: '2020-01-01T00:00:00Z' };
    expect(isAtrasada(ob, HOJE)).toBe(false);
    expect(statusEfetivo(ob, HOJE)).toBe('concluida');
  });

  test('valores nulos/inválidos', () => {
    expect(isAtrasada(null, HOJE)).toBe(false);
    expect(isAtrasada(undefined, HOJE)).toBe(false);
    expect(statusEfetivo({ status: null, prazo: null }, HOJE)).toBe(null);
  });

  test('prazo inválido (não parseável) não estoura e não marca atrasada', () => {
    expect(isAtrasada({ status: 'pendente', prazo: 'não-é-data' }, HOJE)).toBe(false);
  });
});

describe('dataFiscal (backend) — proximaOcorrencia', () => {
  test('dia ainda não passou: volta no mês corrente', () => {
    expect(proximaOcorrencia(20, HOJE)).toEqual(new Date('2026-12-20T00:00:00Z'));
  });

  test('limite: dia igual a hoje volta hoje (>=)', () => {
    expect(proximaOcorrencia(10, HOJE)).toEqual(new Date('2026-12-10T00:00:00Z'));
  });

  test('dia já passou: volta no mês seguinte', () => {
    expect(proximaOcorrencia(9, HOJE)).toEqual(new Date('2027-01-09T00:00:00Z'));
  });
});

describe('dataFiscal (backend) — formatarPrazo', () => {
  test('formata dd/mm/aaaa lendo componentes UTC (sem deslocar o dia)', () => {
    expect(formatarPrazo('2026-12-10T00:00:00Z')).toBe('10/12/2026');
  });

  test('não desloca o dia nem em fuso positivo nem negativo', () => {
    // 23:00 de 09/12 em Recife é 02:00 UTC de 10/12 — o calendário continua 10/12.
    expect(formatarPrazo('2026-02-05T02:00:00Z')).toBe('05/02/2026');
  });
});
