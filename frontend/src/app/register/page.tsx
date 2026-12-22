'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Moon, Sun, UserPlus } from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLogo } from '@/components/SamsungLogo';
import { useTheme } from '@/components/ThemeProvider';

export default function RegisterPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [ownerName, setOwnerName] = useState('');
  const [documentCpf, setDocumentCpf] = useState('');
  const [rawPassword, setRawPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');

    const cleanCpf = documentCpf.replace(/\D/g, '');
    if (cleanCpf.length !== 11) {
      setError('Informe um CPF com 11 dígitos.');
      return;
    }
    if (rawPassword.length < 6) {
      setError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (rawPassword !== confirmPassword) {
      setError('As senhas não coincidem.');
      return;
    }

    setLoading(true);
    try {
      await api.post('/accounts/register', {
        ownerName: ownerName.trim(),
        documentCpf: cleanCpf,
        rawPassword,
      });

      setSuccess('Conta aberta com sucesso! Redirecionando para o login...');
      setTimeout(() => router.push('/login'), 1200);
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          (typeof err.response?.data === 'string' ? err.response.data : null) ||
          'Não foi possível abrir a conta. Verifique os dados informados.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-[460px]">
      <div className="samsung-card p-8 sm:p-10 relative">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Alternar tema"
          className="absolute right-5 top-5 p-2 rounded-full bg-[var(--sw-surface-muted)] hover:bg-[var(--sw-surface-hover)] text-[var(--sw-text)] transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>

        <div className="flex flex-col items-center text-center mb-7">
          <SamsungLogo className="h-[15px] w-auto" />
          <h1 className="text-[24px] font-bold tracking-tight text-[var(--sw-text)] mt-2.5">
            Abrir nova conta
          </h1>
          <p className="text-[13px] text-[var(--sw-text-secondary)] mt-1">
            Emitida por{' '}
            <strong className="font-semibold text-[var(--sw-text)]">
              999 - Banco Samsung Brasil S.A.
            </strong>{' '}
            (Sandbox).
          </p>
        </div>

        {success && (
          <div className="mb-5 p-3.5 rounded-2xl sw-alert-success text-[13px] flex items-center gap-2">
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {error && (
          <div className="mb-5 p-3.5 rounded-2xl sw-alert-danger text-[13px] flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1.5 ml-1">
              Nome completo
            </label>
            <input
              type="text"
              required
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="Ex.: Maria Silva"
              className="w-full sw-input rounded-2xl px-4 py-3 text-[14px]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1.5 ml-1">
              CPF fictício (apenas números)
            </label>
            <input
              type="text"
              required
              maxLength={14}
              value={documentCpf}
              onChange={(e) => setDocumentCpf(e.target.value)}
              placeholder="00000000000"
              className="w-full sw-input rounded-2xl px-4 py-3 text-[14px] tabular-nums"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1.5 ml-1">
              Senha
            </label>
            <input
              type="password"
              required
              value={rawPassword}
              onChange={(e) => setRawPassword(e.target.value)}
              placeholder="Mínimo de 6 caracteres"
              className="w-full sw-input rounded-2xl px-4 py-3 text-[14px]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1.5 ml-1">
              Confirmar senha
            </label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repita a senha"
              className="w-full sw-input rounded-2xl px-4 py-3 text-[14px]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full samsung-btn-primary disabled:opacity-50 font-semibold text-[14px] py-3.5 px-6 flex items-center justify-center gap-2 cursor-pointer mt-2"
          >
            <UserPlus size={17} />
            {loading ? 'Abrindo conta...' : 'Abrir conta'}
          </button>
        </form>

        <p className="text-center text-[13px] text-[var(--sw-text-secondary)] mt-6">
          Já tem conta?{' '}
          <Link
            href="/login"
            className="text-[var(--sw-blue)] hover:underline font-semibold"
          >
            Fazer login
          </Link>
        </p>
      </div>
    </div>
  );
}