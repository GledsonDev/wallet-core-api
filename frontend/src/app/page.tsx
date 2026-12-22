'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  Barcode,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  HandCoins,
  History,
  Plus,
  Send,
  UserCog,
  Wallet,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLogo } from '@/components/SamsungLogo';

interface AccountMe {
  id: string;
  ownerName: string;
  balance: number;
  status: string;
  email?: string;
  phone?: string;
  rewardsPoints?: number;
}

interface TransactionItem {
  id?: string;
  type?: string;
  amount?: number;
  status?: string;
  endToEndId?: string;
  counterpartyName?: string;
  createdAt?: string;
}

function formatBRL(value: number) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

function formatDate(raw?: string) {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export default function DashboardPage() {
  const router = useRouter();
  const [account, setAccount] = useState<AccountMe | null>(null);
  const [statement, setStatement] = useState<TransactionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showBalance, setShowBalance] = useState(true);
  const [error, setError] = useState('');

  const [depositOpen, setDepositOpen] = useState(false);
  const [depositAmount, setDepositAmount] = useState('');
  const [depositBusy, setDepositBusy] = useState(false);
  const [depositMessage, setDepositMessage] = useState('');

  async function loadData() {
    setError('');
    try {
      const [meRes, stmtRes] = await Promise.all([
        api.get<AccountMe>('/accounts/me'),
        api.get<TransactionItem[]>('/accounts/statement'),
      ]);
      setAccount(meRes.data);
      const list = Array.isArray(stmtRes.data) ? stmtRes.data : [];
      list.sort((a, b) => {
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tb - ta;
      });
      setStatement(list);
    } catch (err: any) {
      if (err.response?.status === 401) {
        router.replace('/login');
      } else {
        setError('Não foi possível sincronizar os dados da conta.');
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
    loadData();
  }, [router]);

  async function handleDeposit(e: React.FormEvent) {
    e.preventDefault();
    const numeric = Number(depositAmount.replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setDepositMessage('Informe um valor válido maior que zero.');
      return;
    }

    setDepositBusy(true);
    setDepositMessage('');
    try {
      await api.post('/transactions', {
        amount: numeric,
        type: 'CREDIT',
        idempotencyKey: crypto.randomUUID(),
      });
      setDepositAmount('');
      setDepositOpen(false);
      setTimeout(() => loadData(), 1000);
    } catch (err: any) {
      setDepositMessage(
        err.response?.data?.message ||
          (typeof err.response?.data === 'string' ? err.response.data : null) ||
          'Erro ao enfileirar depósito.'
      );
    } finally {
      setDepositBusy(false);
    }
  }

  const recent = statement.slice(0, 6);
  const rewards =
    typeof account?.rewardsPoints === 'number'
      ? account.rewardsPoints
      : statement.length * 25;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-8">
      {/* Cabeçalho Institucional Limpo */}
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <SamsungLogo className="h-3 w-auto" />
            <span className="text-[12px] font-semibold text-[var(--sw-text-secondary)]">
              · 999 - Banco Samsung Brasil S.A.
            </span>
          </div>
          <h1 className="text-[28px] sm:text-[34px] font-bold tracking-tight mt-1.5 leading-tight">
            {loading
              ? 'Carregando carteira...'
              : `Olá, ${account?.ownerName?.split(' ')[0] || 'Titular'}`}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => {
            setDepositMessage('');
            setDepositOpen(true);
          }}
          className="samsung-btn-primary inline-flex items-center justify-center gap-2 px-5 py-3 text-[13px] font-semibold cursor-pointer self-start sm:self-auto"
        >
          <Plus size={16} />
          Adicionar saldo
        </button>
      </header>

      {error && (
        <div className="p-4 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#C81E1E] text-[13px]">
          {error}
        </div>
      )}

      {/* Grid Principal: Saldo + Resumo do Usuário */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Card Saldo & Ações */}
        <div className="samsung-card lg:col-span-2 p-7 flex flex-col justify-between gap-6">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sw-text-muted)]">
                Saldo em conta · Ag. 0001
              </span>
              <p className="text-[36px] sm:text-[44px] font-bold tracking-tight tabular-nums mt-1 leading-none">
                {loading
                  ? '—'
                  : showBalance
                  ? formatBRL(Number(account?.balance ?? 0))
                  : 'R$ ••••••'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowBalance((v) => !v)}
              aria-label={showBalance ? 'Ocultar saldo' : 'Mostrar saldo'}
              className="p-2.5 rounded-full bg-[var(--sw-surface-muted)] hover:opacity-80 text-[var(--sw-text)] transition-opacity cursor-pointer"
            >
              {showBalance ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          {/* Atalhos Rápidos */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <Link
              href="/pix"
              className="flex flex-col items-start gap-2 p-3.5 rounded-2xl bg-[var(--sw-surface-muted)] hover:opacity-85 transition-opacity"
            >
              <span className="w-9 h-9 rounded-full bg-[var(--sw-blue)] text-white flex items-center justify-center">
                <Send size={16} />
              </span>
              <span className="text-[13px] font-bold">Pix &amp; Crédito</span>
            </Link>

            <Link
              href="/cards"
              className="flex flex-col items-start gap-2 p-3.5 rounded-2xl bg-[var(--sw-surface-muted)] hover:opacity-85 transition-opacity"
            >
              <span className="w-9 h-9 rounded-full bg-[var(--sw-btn-bg)] text-[var(--sw-btn-text)] flex items-center justify-center">
                <Wallet size={16} />
              </span>
              <span className="text-[13px] font-bold">Carteira &amp; Cartões</span>
            </Link>

            <Link
              href="/services"
              className="flex flex-col items-start gap-2 p-3.5 rounded-2xl bg-[var(--sw-surface-muted)] hover:opacity-85 transition-opacity"
            >
              <span className="w-9 h-9 rounded-full bg-[var(--sw-btn-bg)] text-[var(--sw-btn-text)] flex items-center justify-center">
                <Barcode size={16} />
              </span>
              <span className="text-[13px] font-bold">Pagar Boleto</span>
            </Link>

            <Link
              href="/services?tab=loans"
              className="flex flex-col items-start gap-2 p-3.5 rounded-2xl bg-[var(--sw-surface-muted)] hover:opacity-85 transition-opacity"
            >
              <span className="w-9 h-9 rounded-full bg-[var(--sw-btn-bg)] text-[var(--sw-btn-text)] flex items-center justify-center">
                <HandCoins size={16} />
              </span>
              <span className="text-[13px] font-bold">Empréstimos</span>
            </Link>
          </div>
        </div>

        {/* Card Resumo do Usuário + Samsung Rewards */}
        <div className="samsung-card p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--sw-text-muted)]">
                Dados do titular
              </span>
              <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[#EBF7F4] text-[#0D7A5F]">
                {account?.status || 'ACTIVE'}
              </span>
            </div>

            <div>
              <p className="text-[16px] font-bold truncate">
                {account?.ownerName || '—'}
              </p>
              <p className="text-[12px] text-[var(--sw-text-secondary)] mt-0.5">
                999 - Banco Samsung Brasil S.A. · Ag. 0001
              </p>
              {account?.email && (
                <p className="text-[11px] text-[var(--sw-text-muted)] truncate mt-0.5">
                  {account.email}
                </p>
              )}
            </div>

            {/* Samsung Rewards resumo */}
            <div className="rounded-2xl bg-[var(--sw-surface-muted)] p-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Award size={18} className="text-[var(--sw-blue)] shrink-0" />
                <div>
                  <p className="text-[11px] font-semibold text-[var(--sw-text-secondary)]">
                    Samsung Rewards
                  </p>
                  <p className="text-[15px] font-bold tabular-nums">
                    {rewards.toLocaleString('pt-BR')} pts
                  </p>
                </div>
              </div>
              <Link
                href="/cards?tab=passes"
                className="text-[11px] font-semibold text-[var(--sw-blue)] hover:underline"
              >
                Resgatar
              </Link>
            </div>
          </div>

          <Link
            href="/profile"
            className="w-full inline-flex items-center justify-between px-4 py-2.5 rounded-full border border-[var(--sw-border)] hover:bg-[var(--sw-surface-muted)] text-[12px] font-semibold transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <UserCog size={15} className="text-[var(--sw-blue)]" />
              Gerenciar perfil e conta
            </span>
            <ChevronRight size={15} />
          </Link>
        </div>
      </section>

      {/* Movimentações Recentes */}
      <section className="samsung-card overflow-hidden">
        <div className="px-6 py-5 border-b border-[var(--sw-border)] flex items-center justify-between">
          <div>
            <h2 className="text-[16px] font-bold">Movimentações recentes</h2>
            <p className="text-[12px] text-[var(--sw-text-muted)] mt-0.5">
              Clique em qualquer lançamento para abrir o comprovante oficial.
            </p>
          </div>
          <Link
            href="/extract"
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--sw-blue)] hover:underline"
          >
            <History size={14} />
            Ver extrato completo
          </Link>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-14 rounded-2xl bg-[var(--sw-surface-muted)] animate-pulse"
              />
            ))}
          </div>
        ) : recent.length === 0 ? (
          <div className="p-12 text-center text-[13px] text-[var(--sw-text-muted)]">
            Nenhuma movimentação registrada ainda.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--sw-border)]">
            {recent.map((tx, idx) => {
              const isCredit =
                (tx.type ?? '').toUpperCase() === 'CREDIT' ||
                (tx.type ?? '').toUpperCase() === 'DEPOSIT';
              const amount = Math.abs(Number(tx.amount ?? 0));
              const row = (
                <div className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-[var(--sw-surface-muted)]/60 transition-colors">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                        isCredit
                          ? 'bg-[#EBF7F4] text-[#0D7A5F]'
                          : 'bg-[var(--sw-surface-muted)] text-[var(--sw-text)]'
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDownLeft size={18} />
                      ) : (
                        <ArrowUpRight size={18} />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold truncate">
                        {tx.counterpartyName
                          ? `${isCredit ? 'De' : 'Para'} ${tx.counterpartyName}`
                          : isCredit
                          ? 'Crédito / Depósito'
                          : 'Débito / Pagamento'}
                      </p>
                      <p className="text-[11px] text-[var(--sw-text-muted)] truncate tabular-nums">
                        {formatDate(tx.createdAt)}
                        {tx.endToEndId ? ` · ${tx.endToEndId}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p
                      className={`text-[14px] font-bold tabular-nums ${
                        isCredit ? 'text-[#0D7A5F]' : ''
                      }`}
                    >
                      {isCredit ? '+' : '-'} {formatBRL(amount)}
                    </p>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--sw-text-muted)]">
                      {tx.status || 'COMPLETED'}
                    </p>
                  </div>
                </div>
              );

              return (
                <li key={tx.id ?? idx}>
                  {tx.id ? <Link href={`/extract/${tx.id}`}>{row}</Link> : row}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Modal Depósito */}
      {depositOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]">
          <div className="samsung-card w-full max-w-md p-7 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-[18px] font-bold">Adicionar saldo</h2>
                <p className="text-[12px] text-[var(--sw-text-muted)]">
                  Crédito assíncrono via fila RabbitMQ.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDepositOpen(false)}
                className="p-2 rounded-full hover:bg-[var(--sw-surface-muted)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {depositMessage && (
              <div className="mb-4 p-3 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#C81E1E] text-[12px]">
                {depositMessage}
              </div>
            )}

            <form onSubmit={handleDeposit} className="space-y-4">
              <div>
                <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1.5 ml-1">
                  Valor (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  placeholder="250.00"
                  className="w-full bg-[var(--sw-surface-muted)] border border-[var(--sw-border)] rounded-2xl px-4 py-3 text-[15px] font-semibold tabular-nums focus:outline-none focus:border-[var(--sw-blue)]"
                />
              </div>

              <button
                type="submit"
                disabled={depositBusy}
                className="w-full samsung-btn-primary py-3.5 text-[14px] font-semibold disabled:opacity-50 cursor-pointer"
              >
                {depositBusy ? 'Enfileirando...' : 'Confirmar depósito'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}