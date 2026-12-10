// Validação de formato de CNPJ: 14 dígitos numéricos após strip de máscara.
// Regra idêntica à já aplicada inline no proxy de BrasilAPI (src/routes/cnpj.js:34-37);
// extraída aqui para as rotas que persistem CNPJ reutilizarem a mesma checagem.
function validarCnpj(valor) {
  if (typeof valor !== 'string') return false;
  const digits = valor.replace(/\D/g, '');
  return digits.length === 14;
}

module.exports = validarCnpj;
