import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import AuthLayout, { Icon } from './AuthLayout';

export default function RedefinirSenha() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [erro, setErro] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setErro('');
    try {
      await api.resetPassword(email);
      setEnviado(true);
    } catch (err) {
      setErro(
        err?.message ||
          'Não foi possível enviar as instruções. Tente novamente.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      recovery
      title={enviado ? 'Verifique seu e-mail' : 'Redefinir senha'}
      description={
        enviado
          ? 'Se o e-mail estiver cadastrado, você receberá as instruções para redefinir sua senha em breve.'
          : 'Informe o e-mail da sua conta para receber as instruções de redefinição de senha.'
      }
    >
      {!enviado && (
        <form onSubmit={handleSubmit} aria-busy={loading}>
          <label htmlFor="email">E-mail</label>
          <div className="tempus-login-field mb-[22px]">
            <input
              id="email"
              name="email"
              type="email"
              placeholder="seu@email.com"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              required
              disabled={loading}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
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
                Enviando…
              </>
            ) : (
              <>
                Enviar instruções
                <Icon size={17} path="M4 12h16M14 6l6 6-6 6" />
              </>
            )}
          </button>
        </form>
      )}
      <Link
        className="flex items-center justify-center gap-2 mt-6 text-sm text-[#666762] hover:text-brand-ink hover:underline underline-offset-4"
        to="/login"
      >
        <Icon size={16} path="M20 12H4M10 6l-6 6 6 6" />
        Voltar ao login
      </Link>
    </AuthLayout>
  );
}
