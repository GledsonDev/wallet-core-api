'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Building2, Lock, Moon, Sun, User } from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLogo } from '@/components/SamsungLogo';
import { useTheme } from '@/components/ThemeProvider';

export default function LoginPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [cpf, setCpf] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await api.post('/auth/login', {
        documentCpf: cpf.replace(/\D/g, ''),
        rawPassword: password,
      });

      const token =
        response.data.token ||
        response.data.accessToken ||
        response.data.jwt;

      if (token) {
        localStorage.setItem('wallet_token', token);
        router.push('/');
      } else {
        setError('Token não retornado pela API.');
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          'Credenciais inválidas ou erro ao conectar com o servidor.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-[440px]">
      <div className="samsung-card p-8 sm:p-10 relative">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Alternar tema"
          className="absolute right-5 top-5 p-2 rounded-full bg-[var(--sw-surface-muted)] hover:bg-[var(--sw-surface-hover)] text-[var(--sw-text)] transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>

        <div className="flex flex-col items-center text-center mb-8">
          <SamsungLogo className="h-[17px] w-auto" />
          <h1 className="text-[26px] font-bold tracking-tight text-[var(--sw-text)] mt-2">
            Wallet
          </h1>
          <p className="text-[13px] text-[var(--sw-text-secondary)] mt-1.5">
            Acesse sua conta digital do{' '}
            <strong className="font-semibold text-[var(--sw-text)]">
              999 - Banco Samsung Brasil S.A.
            </strong>
          </p>
        </div>

        <div className="mb-6 rounded-2xl bg-[var(--sw-surface-muted)] border border-[var(--sw-border)] px-3.5 py-2.5 flex items-center gap-2.5 text-[11px] text-[var(--sw-text-secondary)]">
          <Building2 size={15} className="text-[var(--sw-blue)] shrink-0" />
          <span>
            Ambiente de demonstração. Utilize apenas CPF e senha fictícios de teste.
          </span>
        </div>

        {error && (
          <div className="mb-5 p-3.5 rounded-2xl sw-alert-danger text-[13px] text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1.5 ml-1">
              CPF
            </label>
            <div className="relative">
              <User
                className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--sw-text-muted)]"
                size={17}
              />
              <input
                type="text"
                required
                value={cpf}
                onChange={(e) => setCpf(e.target.value)}
                placeholder="000.000.000-00"
                maxLength={14}
                className="w-full sw-input rounded-2xl pl-11 pr-4 py-3 text-[14px] tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1.5 ml-1">
              Senha
            </label>
            <div className="relative">
              <Lock
                className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--sw-text-muted)]"
                size={17}
              />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full sw-input rounded-2xl pl-11 pr-4 py-3 text-[14px]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full samsung-btn-primary disabled:opacity-50 font-semibold text-[14px] py-3.5 px-6 flex items-center justify-center gap-2 cursor-pointer mt-2"
          >
            {loading ? 'Autenticando...' : 'Entrar'}
            {!loading && <ArrowRight size={17} />}
          </button>
        </form>

        <p className="text-center text-[13px] text-[var(--sw-text-secondary)] mt-6">
          Ainda não tem conta?{' '}
          <Link
            href="/register"
            className="text-[var(--sw-blue)] hover:underline font-semibold"
          >
            Abrir conta
          </Link>
        </p>
      </div>
    </div>
  );
}