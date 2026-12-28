'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Moon,
  Sun,
  UserPlus,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLogo } from '@/components/SamsungLogo';
import { useTheme } from '@/components/ThemeProvider';

interface LoginApiResponse {
  token?: string;
  accessToken?: string;
  jwt?: string;
  access_token?: string;
}

function formatCpfInput(raw: string) {
  const d = raw.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

const HOW_IT_WORKS = [
  {
    step: '1- Abra sua conta digital',
    text: 'Cadastre seus dados em poucos minutos e receba na hora sua Agência e Conta Banco Samsung.',
  },
  {
    step: '2- Movimente com Pix e Cartões Visa',
    text: 'Faça Pix 24h, gerencie cartões físicos e virtuais e acompanhe sua fatura com total transparência.',
  },
  {
    step: '3- Invista e controle seu crédito',
    text: 'Aplique em Renda Fixa, Multimercado ou Renda Variável e consulte limites, Cheque Especial e financiamentos.',
  },
  {
    step: '4- Acumule no Samsung Rewards',
    text: 'Ganhe pontos em compras, troque por benefícios ou milhas e emita passes DragonPass para Salas VIP.',
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { theme, mounted, toggleTheme } = useTheme();

  const [cpf, setCpf] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const cleanCpf = cpf.replace(/\D/g, '');
    if (cleanCpf.length !== 11) {
      setError('Informe um CPF válido com 11 dígitos.');
      return;
    }
    if (!password) {
      setError('Informe sua senha de acesso.');
      return;
    }

    setBusy(true);
    try {
      const res = await api.post<LoginApiResponse | string>('/auth/login', {
        documentCpf: cleanCpf,
        rawPassword: password,
      });

      const payload = res.data;
      const resolvedToken =
        typeof payload === 'string'
          ? payload.trim()
          : payload?.token || payload?.accessToken || payload?.jwt || payload?.access_token || '';

      if (resolvedToken) {
        localStorage.setItem('wallet_token', resolvedToken);
        router.replace('/');
      } else {
        setError('Não foi possível autenticar sua sessão. Tente novamente.');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'CPF ou senha incorretos.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-between sw-fade-in">
      {/* Barra superior estilo Samsung Portal */}
      <header className="w-full border-b border-(--sw-border) fluid-glass">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-10 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <SamsungLogo className="h-4 w-auto" />
            <span className="h-4 w-px bg-(--sw-border)" />
            <span className="text-[15px] font-bold tracking-tight text-(--sw-text)">Wallet</span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Alternar tema"
              className="p-2.5 rounded-full sw-fluid-pill text-(--sw-text) cursor-pointer transition-transform hover:scale-105"
            >
              {mounted && theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            <Link
              href="/register"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-[12.5px] font-bold samsung-btn-primary"
            >
              <UserPlus size={14} />
              <span>Abrir conta</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Corpo central em 2 colunas simétricas */}
      <div className="flex-1 flex items-center justify-center px-5 sm:px-8 py-12">
        <div className="w-full max-w-[940px] grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Coluna Esquerda: Acesso (CPF e Senha) */}
          <section className="lg:col-span-6 samsung-card sw-card-enter sw-stagger-1 p-7 sm:p-9 flex flex-col justify-center space-y-6">
            <div className="text-center space-y-1.5">
              <h1 className="text-[22px] sm:text-[24px] font-bold tracking-tight text-(--sw-text)">
                Seja bem-vindo à Samsung Wallet!
              </h1>
              <p className="text-[13px] text-(--sw-text-secondary)">
                Acesse com seu CPF e senha
              </p>
            </div>

            {error && (
              <div className="p-3.5 rounded-2xl sw-alert-danger text-[12.5px] flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-[12px] font-bold text-(--sw-text) mb-1.5">
                  CPF
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={cpf}
                  onChange={(e) => setCpf(formatCpfInput(e.target.value))}
                  placeholder="000.000.000-00"
                  className="w-full sw-input rounded-xl px-4 py-3 text-[14px] font-mono"
                />
              </div>

              <div>
                <label className="block text-[12px] font-bold text-(--sw-text) mb-1.5">
                  Senha
                </label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Digite sua senha"
                    className="w-full sw-input rounded-xl pl-4 pr-11 py-3 text-[14px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-(--sw-text-muted) hover:text-(--sw-text) cursor-pointer"
                    aria-label={showPass ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-full py-3.5 text-[13px] font-bold uppercase tracking-wider text-white bg-gradient-to-r from-[#1428A0] to-[#0072DE] hover:brightness-110 transition-all shadow-md cursor-pointer disabled:opacity-50 mt-2"
              >
                {busy ? 'Entrando...' : 'Entrar'}
              </button>
            </form>

            <div className="pt-4 border-t border-(--sw-border) text-center space-y-3">
              <p className="text-[12.5px] text-(--sw-text-secondary)">
                Ainda não tem um cadastro? Faça agora:
              </p>
              <Link
                href="/register"
                className="block w-full rounded-full py-3 text-[12.5px] font-bold uppercase tracking-wider text-(--sw-text) border border-(--sw-border-strong) hover:bg-(--sw-surface-muted) transition-colors"
              >
                Cadastrar
              </Link>
            </div>
          </section>

          {/* Coluna Direita: Como funciona? */}
          <aside className="lg:col-span-6 samsung-card sw-card-enter sw-stagger-2 p-7 sm:p-9 flex flex-col justify-center space-y-6 text-center">
            <h2 className="text-[18px] font-bold text-(--sw-text)">Como funciona?</h2>

            <div className="space-y-5">
              {HOW_IT_WORKS.map((item) => (
                <div key={item.step} className="space-y-1">
                  <p className="text-[14px] font-bold text-[#0072DE] dark:text-[#60A5FA]">
                    {item.step}
                  </p>
                  <p className="text-[12.5px] text-(--sw-text-secondary) leading-relaxed max-w-sm mx-auto">
                    {item.text}
                  </p>
                </div>
              ))}
            </div>
          </aside>
        </div>
      </div>

      {/* Rodapé institucional */}
      <footer className="w-full border-t border-(--sw-border) fluid-glass">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-10 py-5 space-y-2 text-[11px] text-(--sw-text-muted)">
          <p>
            Copyright © 2026 999 - Banco Samsung Brasil S.A. · CNPJ 99.845.900/0001-05 · Todos os direitos reservados.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-(--sw-border)/60">
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-bold text-(--sw-text)">BRASIL / PORTUGUÊS</span>
              <Link href="/seguranca" className="hover:text-(--sw-text) hover:underline transition-colors">
                Segurança
              </Link>
              <Link href="/privacidade" className="hover:text-(--sw-text) hover:underline transition-colors">
                Privacidade (LGPD)
              </Link>
              <Link href="/termos" className="hover:text-(--sw-text) hover:underline transition-colors">
                Termos e Condições
              </Link>
            </div>
            <span>Central 24h: 4004-0999 · SAC: 0800 999 0001 · Ouvidoria: 0800 999 0002</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
