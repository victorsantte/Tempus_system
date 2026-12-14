import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import AuthLayout, { Icon } from './AuthLayout';
export default function Login() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setErro('');
    try {
      await login(email, senha);
      navigate('/dashboard');
    } catch (err) {
      setErro(
        err?.status === 401
          ? 'Credenciais inválidas.'
          : err?.message || 'Credenciais inválidas.',
      );
    } finally {
      setLoading(false);
    }
  };
  return (
    <AuthLayout
      title="Bem-vindo de volta"
      description="Entre com seu e-mail e senha para acessar o Tempus."
    >
      <form onSubmit={handleSubmit} noValidate aria-busy={loading}>
        <label htmlFor="email">E-mail</label>
        <div className="tempus-login-field mb-[22px]">
          <input
            id="email"
            name="email"
            type="email"
            placeholder="seu@email.com"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            disabled={loading}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <label htmlFor="senha">Senha</label>
        <div className="tempus-login-field">
          <input
            id="senha"
            name="senha"
            type={mostrarSenha ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Digite sua senha"
            required
            disabled={loading}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
          <button
            type="button"
            aria-controls="senha"
            aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
            disabled={loading}
            onClick={() => setMostrarSenha((v) => !v)}
            className="grid place-items-center w-11 h-11 shrink-0 text-[#87857f] hover:text-brand-ink"
          >
            <Icon
              size={18}
              path={
                mostrarSenha
                  ? 'M3 3l18 18M10 5h2c6 0 10 7 10 7s-1 2-3 4M6 6C3 8 2 12 2 12s4 7 10 7q3 0 5-2M10 10a3 3 0 0 0 4 4'
                  : 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0'
              }
            />
          </button>
        </div>
        <div className="flex justify-end mt-3 mb-[26px]">
          <Link
            to="/redefinir-senha"
            className="text-xs text-[#666762] hover:underline underline-offset-4 hover:text-brand-ink"
          >
            Esqueci minha senha
          </Link>
        </div>
        <div aria-live="polite" aria-atomic="true">
          {erro && (
            <p className="bg-status-atrasada/10 border border-status-atrasada/25 text-[#8e4545] rounded-lg p-3 text-[13px] break-words mb-4">
              {erro}
            </p>
          )}
        </div>
        <button
          className="tempus-login-submit bg-brand-ink"
          type="submit"
          disabled={loading}
        >
          {loading ? (
            <>
              <span
                aria-hidden="true"
                className="w-4 h-4 border-2 rounded-full border-white/30 border-t-white animate-spin"
              />
              Entrando…
            </>
          ) : (
            <>
              Entrar
              <Icon size={17} path="M4 12h16M14 6l6 6-6 6" />
            </>
          )}
        </button>
      </form>
    </AuthLayout>
  );
}
