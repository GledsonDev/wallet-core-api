'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  Eye,
  EyeOff,
  LogOut,
  PlusCircle,
  RefreshCw,
  Send,
  Wallet,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';

interface AccountProfile {
  id: string;
  ownerName: string;
  balance: number;
  status: string;
}

interface StatementItem {
  id?: string;
  type?: string;
  amount?: number;
  status?: string;
  createdAt?: string;
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

function formatDate(raw?: string) {
  if (!raw) return '—';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export default function DashboardPage() {
  const router = useRouter();
  const [account, setAccount] = useState<AccountProfile | null>(null);
  const [statement, setStatement] = useState<StatementItem[]>([]);
  const [showBalance, setShowBalance] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modal de depósito
  const [depositOpen, setDepositOpen] = useState(false);
  const [depositAmount, setDepositAmount] = useState('');
  const [depositLoading, setDepositLoading] = useState(false);
  const [depositError, setDepositError] = useState('');

  async function loadDashboard() {
    setLoading(true);
    setError('');
    try {
      const [meRes, statementRes] = await Promise.all([
        api.get<AccountProfile>('/accounts/me'),
        api.get<StatementItem[]>('/accounts/statement'),
      ]);

      setAccount(meRes.data);
      setStatement(Array.isArray(statementRes.data) ? statementRes.data : []);
    } catch (err: any) {
      if (err.response?.status !== 401) {
        setError(
          err.response?.data?.message ||
            'Não foi possível carregar os dados da conta.'
        );
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const token = localStorage.getItem('wallet_token');
    if (!token) {
      router.replace('/login');
      return;
    }
    loadDashboard();
  }, [router]);

  async function handleDeposit(e: React.FormEvent) {
    e.preventDefault();
    if (!account?.id) return;

    const numericAmount = Number(depositAmount.replace(',', '.'));
    if (!numericAmount || numericAmount <= 0) {
      setDepositError('Informe um valor maior que zero.');
      return;
    }

    setDepositLoading(true);
    setDepositError('');
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `dep-${Date.now()}`;

      await api.post('/transactions', {
        accountId: account.id,
        amount: numericAmount,
        type: 'CREDIT',
        idempotencyKey,
      });

      setDepositAmount('');
      setDepositOpen(false);

      // Aguarda o worker do RabbitMQ finalizar o crédito antes de atualizar
      setTimeout(() => {
        loadDashboard();
      }, 600);
    } catch (err: any) {
      setDepositError(
        err.response?.data?.message ||
          (typeof err.response?.data === 'string' ? err.response.data : null) ||
          'Erro ao processar depósito.'
      );
    } finally {
      setDepositLoading(false);
    }
  }

  function handleLogout() {
    localStorage.removeItem('wallet_token');
    router.replace('/login');
  }

  const displayName = account?.ownerName || 'Cliente';
  const balance = Number(account?.balance ?? 0);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-10">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Cabeçalho */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <p className="text-sm text-slate-400">Bem-vindo de volta,</p>
            <div className="flex items-center gap-3 mt-0.5">
              <h1 className="text-2xl font-bold text-white">
                {loading ? 'Carregando...' : displayName}
              </h1>
              {account?.status && (
                <span
                  className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                    account.status === 'ACTIVE'
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-amber-500/15 text-amber-400'
                  }`}
                >
                  {account.status}
                </span>
              )}
            </div>
            {account?.id && (
              <p className="text-xs text-slate-500 mt-1 font-mono">
                ID: {account.id}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={loadDashboard}
              disabled={loading}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-sm text-slate-300 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
              Atualizar
            </button>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-rose-500/40 hover:text-rose-400 text-sm text-slate-300 transition-colors cursor-pointer"
            >
              <LogOut size={16} />
              Sair
            </button>
          </div>
        </header>

        {error && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm">
            {error}
          </div>
        )}

        {/* Card de Saldo + Ações Rápidas */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-slate-400 text-sm font-medium">
                <Wallet size={18} className="text-indigo-400" />
                Saldo disponível
              </div>
              <button
                onClick={() => setShowBalance((prev) => !prev)}
                className="text-slate-400 hover:text-white transition-colors cursor-pointer"
                aria-label="Alternar visibilidade do saldo"
              >
                {showBalance ? <Eye size={18} /> : <EyeOff size={18} />}
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
              {loading ? (
                <div className="h-10 w-48 bg-slate-800 rounded-lg animate-pulse" />
              ) : (
                <p className="text-4xl font-bold tracking-tight text-white">
                  {showBalance ? formatCurrency(balance) : 'R$ ••••••'}
                </p>
              )}

              <button
                onClick={() => {
                  setDepositError('');
                  setDepositOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-sm font-medium text-white transition-colors cursor-pointer"
              >
                <PlusCircle size={16} />
                Depositar
              </button>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col justify-center gap-3 shadow-xl">
            <Link
              href="/pix"
              className="w-full flex items-center justify-between px-4 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium transition-colors"
            >
              <span className="flex items-center gap-2.5">
                <Send size={18} />
                Área Pix
              </span>
              <ArrowUpRight size={18} />
            </Link>

            <Link
              href="/cards"
              className="w-full flex items-center justify-between px-4 py-3.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-200 font-medium transition-colors"
            >
              <span className="flex items-center gap-2.5">
                <CreditCard size={18} className="text-indigo-400" />
                Meus Cartões
              </span>
              <ArrowUpRight size={18} className="text-slate-500" />
            </Link>
          </div>
        </section>

        {/* Extrato Recente */}
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-semibold text-white">
              Extrato recente
            </h2>
            <span className="text-xs text-slate-400">
              {statement.length}{' '}
              {statement.length === 1 ? 'movimentação' : 'movimentações'}
            </span>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="h-16 bg-slate-950/60 border border-slate-800/60 rounded-xl animate-pulse"
                />
              ))}
            </div>
          ) : statement.length === 0 ? (
            <div className="text-center py-10 text-slate-500 text-sm">
              Nenhuma transação encontrada para esta conta ainda.
            </div>
          ) : (
            <ul className="divide-y divide-slate-800">
              {statement.map((tx, idx) => {
                const rawAmount = Number(tx.amount ?? 0);
                const txType = (tx.type ?? '').toUpperCase();
                const isCredit = txType === 'CREDIT' || txType === 'DEPOSIT';

                return (
                  <li
                    key={tx.id ?? idx}
                    className="py-4 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                          isCredit
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : 'bg-rose-500/10 text-rose-400'
                        }`}
                      >
                        {isCredit ? (
                          <ArrowDownLeft size={18} />
                        ) : (
                          <ArrowUpRight size={18} />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium text-white">
                            {isCredit ? 'Crédito / Depósito' : 'Débito / Transferência'}
                          </p>
                          {tx.status && (
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                                tx.status === 'COMPLETED'
                                  ? 'bg-emerald-500/10 text-emerald-400'
                                  : tx.status === 'FAILED'
                                  ? 'bg-rose-500/10 text-rose-400'
                                  : 'bg-amber-500/10 text-amber-400'
                              }`}
                            >
                              {tx.status}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400">
                          {formatDate(tx.createdAt)}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`text-sm font-semibold ${
                        isCredit ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {isCredit ? '+' : '-'}{' '}
                      {formatCurrency(Math.abs(rawAmount))}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Modal de Depósito */}
      {depositOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">
                Depositar na conta
              </h3>
              <button
                onClick={() => setDepositOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {depositError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm">
                {depositError}
              </div>
            )}

            <form onSubmit={handleDeposit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1.5">
                  Valor do depósito (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  autoFocus
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  placeholder="1000.00"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <button
                type="submit"
                disabled={depositLoading}
                className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-medium py-3 px-4 rounded-xl transition-colors cursor-pointer"
              >
                {depositLoading ? 'Processando...' : 'Confirmar Depósito'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}