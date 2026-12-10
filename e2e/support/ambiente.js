// Apoio comum das specs E2E: credenciais e criação de usuários de teste.
//
// As credenciais do administrador vêm de Backend/.env (ADMIN_EMAIL/ADMIN_SENHA,
// as mesmas usadas por `npm run seed`), para que nenhuma senha fique escrita
// aqui. Elas são lidas do arquivo, nunca impressas.
const fs = require('fs');
const path = require('path');

function lerEnv(caminho) {
  if (!fs.existsSync(caminho)) return {};
  return fs
    .readFileSync(caminho, 'utf8')
    .split('\n')
    .filter((linha) => linha.includes('=') && !linha.trim().startsWith('#'))
    .reduce((acc, linha) => {
      const i = linha.indexOf('=');
      const chave = linha.slice(0, i).trim();
      const valor = linha.slice(i + 1).trim().replace(/^["']|["']$/g, '');
      acc[chave] = valor;
      return acc;
    }, {});
}

const envBackend = lerEnv(path.join(__dirname, '..', '..', 'Backend', '.env'));

const credenciais = {
  admin: {
    email: envBackend.ADMIN_EMAIL || 'admin@example.local',
    senha: envBackend.ADMIN_SENHA || 'Admin@123',
  },
  // Criados e removidos pelas próprias specs (ver garantirUsuario/removerUsuario).
  contador: { nome: 'E2E Contador', email: 'e2e.contador@example.com', senha: 'E2e@Teste123', perfil: 'contador' },
  auxiliar: { nome: 'E2E Auxiliar', email: 'e2e.auxiliar@example.com', senha: 'E2e@Teste123', perfil: 'auxiliar' },
};

const API = process.env.E2E_API_URL || 'http://localhost:3333';

async function requisicao(request, metodo, caminho, { token, body } = {}) {
  const resposta = await request.fetch(`${API}${caminho}`, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    data: body,
  });
  const texto = await resposta.text();
  let json = null;
  try {
    json = texto ? JSON.parse(texto) : null;
  } catch {
    json = { raw: texto };
  }
  return { status: resposta.status(), body: json };
}

function tokenDaResposta(login) {
  return login.body?.token || null;
}

async function loginAdmin(request) {
  const login = await requisicao(request, 'POST', '/api/auth/login', {
    body: { email: credenciais.admin.email, senha: credenciais.admin.senha },
  });
  if (!tokenDaResposta(login)) {
    throw new Error(
      `Login de administrador falhou (${login.status}). Confira ADMIN_EMAIL/ADMIN_SENHA em Backend/.env e se o backend responde em ${API}.`
    );
  }
  return login;
}

// Login pela interface. Os campos da tela de login têm id (email/senha), então
// getByLabel funciona; o botão é localizado pelo texto "ENTRAR".
async function loginPelaUI(page, { email, senha }) {
  await page.goto('/login');
  await page.getByLabel(/e-mail/i).fill(email);
  await page.locator('#senha').fill(senha);
  await page.getByRole('button', { name: /entrar/i }).click();
}

// Garante que o usuário de teste exista e tenha a senha conhecida pela spec.
// Idempotente: tenta criar; se o e-mail já existe, procura na listagem, redefine
// a senha e devolve o id — em vez de tratar um status fixo como "sucesso".
async function garantirUsuario(request, adminToken, usuario) {
  const criado = await requisicao(request, 'POST', '/api/admin/usuarios', { token: adminToken, body: usuario });

  if (criado.body?.id) return criado.body.id;

  // Criação não devolveu usuário (e-mail já cadastrado, por exemplo): reaproveita
  // o registro existente pela listagem e redefine a senha com o valor da spec.
  const lista = await requisicao(request, 'GET', '/api/admin/usuarios', { token: adminToken });
  const existente = (lista.body || []).find((u) => u.email === usuario.email);
  if (!existente) {
    throw new Error(`Não foi possível criar o usuário ${usuario.email}: ${criado.status} ${JSON.stringify(criado.body)}`);
  }
  await requisicao(request, 'PUT', `/api/admin/usuarios/${existente.id}`, {
    token: adminToken,
    body: { nome: usuario.nome, senha: usuario.senha, perfil: usuario.perfil },
  });
  return existente.id;
}

async function removerUsuario(request, adminToken, email) {
  const lista = await requisicao(request, 'GET', '/api/admin/usuarios', { token: adminToken });
  const alvo = (lista.body || []).find((u) => u.email === email);
  if (alvo) await requisicao(request, 'DELETE', `/api/admin/usuarios/${alvo.id}`, { token: adminToken });
}

module.exports = {
  API,
  credenciais,
  requisicao,
  loginAdmin,
  loginPelaUI,
  garantirUsuario,
  removerUsuario,
};
