'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Plus,
  ReceiptText,
  RefreshCw,
  Settings2,
  ShoppingBag,
  Unlock,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLogo } from '@/components/SamsungLogo';

interface CardInfo {
  id: string;
  cardNumberMasked?: string;
  type?: string;
  status?: string;
  expirationDate?: string;
  brand?: string;
  tier?: string;
  nickname?: string;
  issuerName?: string;
  external?: boolean;
  cardFunction?: string;
  holderName?: string;
  creditLimit?: number;
  usedLimit?: number;
  availableLimit?: number;
  annualFee?: number;
  dueDay?: number | null;
  closingDay?: number | null;
  loungeEligible?: boolean;
  loungeQuotaAnnual?: number | null;
  loungeVisitsUsed?: number;
}

interface InstallmentItem {
  id: string;
  purchaseId: string;
  merchantName: string;
  category: string;
  installmentNumber: number;
  totalInstallments: number;
  amount: number;
  invoiceMonth: string;
  paid: boolean;
  createdAt?: string;
}

interface InvoiceItem {
  referenceMonth: string;
  closingDate: string;
  originalDueDate: string;
  dueDate: string;
  dueDateAdjusted: boolean;
  dueDateAdjustmentReason?: string | null;
  status: 'OPEN' | 'CLOSED' | 'FUTURE' | 'PAID';
  totalAmount: number;
  canPay: boolean;
  paidAt?: string | null;
  paymentTransactionId?: string | null;
  items: InstallmentItem[];
}

interface PurchaseItem {
  id: string;
  merchantName: string;
  category: string;
  totalAmount: number;
  installments: number;
  installmentAmount: number;
  firstInvoiceMonth: string;
  status: string;
  createdAt?: string;
}

interface CardDetailsResponse {
  card: CardInfo;
  billingConfigured: boolean;
  dueDay: number | null;
  closingDay: number | null;
  currentInvoiceMonth: string | null;
  currentInvoiceTotal: number;
  futureTotal: number;
  paidTotal: number;
  currentInvoice: InvoiceItem | null;
  futureInvoices: InvoiceItem[];
  paidInvoices: InvoiceItem[];
  purchases: PurchaseItem[];
}

interface RevealedInfo {
  cvv: string;
  cardNumber: string;
  expirationDate: string;
  holderName?: string;
  numberComplete: boolean;
}

type DetailTab = 'current' | 'future' | 'paid' | 'purchases';

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(v);
}

function formatMonthLabel(ym?: string | null) {
  if (!ym || !ym.includes('-')) return ym || '—';
  const [y, m] = ym.split('-');
  const d = new Date(Number(y), Number(m) - 1, 1);
  return new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
  }).format(d);
}

function formatShortDate(raw?: string | null) {
  if (!raw) return '—';
  const clean = raw.length === 10 ? `${raw}T12:00:00` : raw;
  const d = new Date(clean);
  if (Number.isNaN(d.getTime())) return raw;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

function formatExpiration(raw?: string) {
  if (!raw) return '—';
  const m = raw.match(/^(\d{4})-(\d{2})/);
  return m ? `${m[2]}/${m[1].slice(2)}` : raw;
}

function invoiceStatusStyle(status: string) {
  switch (status) {
    case 'PAID':
      return {
        label: 'Paga',
        cls: 'bg-[var(--sw-success-bg)] text-[var(--sw-success)]',
      };
    case 'CLOSED':
      return {
        label: 'Fechada',
        cls: 'bg-[var(--sw-danger-bg)] text-[var(--sw-danger)]',
      };
    case 'FUTURE':
      return {
        label: 'Futura',
        cls: 'bg-[var(--sw-surface-muted)] text-[var(--sw-text-secondary)]',
      };
    default:
      return {
        label: 'Aberta',
        cls: 'bg-[var(--sw-blue-soft)] text-[var(--sw-blue)]',
      };
  }
}

export default function CardDetailsPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const cardId = typeof params?.id === 'string' ? params.id : '';
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [data, setData] = useState<CardDetailsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<DetailTab>('current');

  const [revealed, setRevealed] = useState<RevealedInfo | null>(null);
  const [copied, setCopied] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [payingMonth, setPayingMonth] = useState<string | null>(null);

  // Modal simular compra
  const [buyOpen, setBuyOpen] = useState(false);
  const [merchant, setMerchant] = useState('');
  const [category, setCategory] = useState('ELETRONICOS');
  const [amount, setAmount] = useState('');
  const [installments, setInstallments] = useState(1);
  const [buyBusy, setBuyBusy] = useState(false);

  // Modal editar vencimento e limite
  const [editOpen, setEditOpen] = useState(false);
  const [editDueDay, setEditDueDay] = useState('');
  const [editLimit, setEditLimit] = useState('');
  const [editBusy, setEditBusy] = useState(false);

  async function loadDetails() {
    if (!cardId) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.get<CardDetailsResponse>(`/cards/${cardId}`);
      setData(res.data);
    } catch (err: any) {
      if (err.response?.status === 401) {
        router.replace('/login');
      } else {
        setError(
          err.response?.data?.message ||
            'Não foi possível carregar os detalhes do cartão.'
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
    loadDetails();
    return () => {
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    };
  }, [router, cardId]);

  function openBillingModal() {
    if (!data) return;
    setEditDueDay(data.dueDay ? String(data.dueDay) : '');
    setEditLimit(
      data.card.creditLimit && Number(data.card.creditLimit) > 0
        ? String(data.card.creditLimit)
        : ''
    );
    setEditOpen(true);
  }

  async function handleSaveBilling(e: React.FormEvent) {
    e.preventDefault();
    const parsedDue = Number(editDueDay);
    const parsedLimit = Number(editLimit.replace(',', '.'));
    if (!Number.isInteger(parsedDue) || parsedDue < 1 || parsedDue > 28) {
      setError('Escolha um dia de vencimento inteiro entre 1 e 28.');
      return;
    }
    if (!Number.isFinite(parsedLimit) || parsedLimit <= 0) {
      setError('Informe um limite total maior que zero.');
      return;
    }

    setEditBusy(true);
    setError('');
    setNotice('');
    try {
      await api.patch(`/cards/${cardId}/billing`, {
        dueDay: parsedDue,
        creditLimit: parsedLimit,
      });
      setEditOpen(false);
      setNotice('Vencimento e limite atualizados com sucesso.');
      await loadDetails();
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Erro ao atualizar vencimento e limite.'
      );
    } finally {
      setEditBusy(false);
    }
  }

  async function handleToggleReveal() {
    if (revealed) {
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
      setRevealed(null);
      return;
    }
    setBusyAction(true);
    setError('');
    try {
      const res = await api.get<RevealedInfo>(`/cards/${cardId}/reveal-cvv`);
      setRevealed(res.data);
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
      revealTimerRef.current = setTimeout(() => setRevealed(null), 30000);
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Não foi possível revelar os dados.'
      );
    } finally {
      setBusyAction(false);
    }
  }

  async function handleToggleBlock() {
    if (!data) return;
    setBusyAction(true);
    setError('');
    const action = data.card.status === 'BLOCKED' ? 'unblock' : 'block';
    try {
      await api.patch(`/cards/${cardId}/${action}`);
      if (action === 'block') setRevealed(null);
      await loadDetails();
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Erro ao atualizar status do cartão.'
      );
    } finally {
      setBusyAction(false);
    }
  }

  async function handleCreatePurchase(e: React.FormEvent) {
    e.preventDefault();
    const numeric = Number(amount.replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setError('Informe um valor válido maior que zero.');
      return;
    }
    setBuyBusy(true);
    setError('');
    setNotice('');
    try {
      await api.post(`/cards/${cardId}/purchases`, {
        merchantName: merchant.trim(),
        category,
        totalAmount: numeric,
        installments,
      });
      setBuyOpen(false);
      setMerchant('');
      setAmount('');
      setInstallments(1);
      setNotice('Compra lançada no cartão e parcelas distribuídas nas faturas.');
      await loadDetails();
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Não foi possível lançar a compra.'
      );
    } finally {
      setBuyBusy(false);
    }
  }

  async function handlePayInvoice(month: string) {
    setPayingMonth(month);
    setError('');
    setNotice('');
    try {
      const res = await api.post<{ message?: string }>(
        `/cards/${cardId}/invoices/${month}/pay`
      );
      setNotice(res.data?.message || `Fatura ${month} paga com sucesso.`);
      await loadDetails();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao pagar fatura.');
    } finally {
      setPayingMonth(null);
    }
  }

  function renderInvoiceCard(inv: InvoiceItem) {
    const st = invoiceStatusStyle(inv.status);
    return (
      <div key={inv.referenceMonth} className="samsung-card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-[17px] font-bold capitalize text-[var(--sw-text)]">
                {formatMonthLabel(inv.referenceMonth)}
              </h3>
              <span
                className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${st.cls}`}
              >
                {st.label}
              </span>
            </div>
            <p className="text-[12px] text-[var(--sw-text-muted)] mt-1 flex flex-wrap items-center gap-1.5 tabular-nums">
              <CalendarDays size={13} />
              Fecha {formatShortDate(inv.closingDate)} · Vence{' '}
              <strong className="text-[var(--sw-text)]">
                {formatShortDate(inv.dueDate)}
              </strong>
              {inv.dueDateAdjusted && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--sw-warning-bg)] text-[var(--sw-warning)] font-semibold">
                  Prorrogado de {formatShortDate(inv.originalDueDate)} (
                  {inv.dueDateAdjustmentReason})
                </span>
              )}
              {inv.paidAt ? ` · Pago em ${formatShortDate(inv.paidAt)}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <p className="text-[24px] font-bold text-[var(--sw-text)] tabular-nums">
              {formatBRL(Number(inv.totalAmount ?? 0))}
            </p>

            {inv.canPay && (
              <button
                type="button"
                disabled={payingMonth === inv.referenceMonth}
                onClick={() => handlePayInvoice(inv.referenceMonth)}
                className="samsung-btn-blue px-5 py-2.5 text-[12px] font-semibold cursor-pointer disabled:opacity-50"
              >
                {payingMonth === inv.referenceMonth
                  ? 'Pagando...'
                  : inv.status === 'FUTURE'
                  ? 'Antecipar fatura'
                  : 'Pagar fatura'}
              </button>
            )}

            {inv.status === 'PAID' && inv.paymentTransactionId && (
              <Link
                href={`/extract/${inv.paymentTransactionId}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 samsung-btn-outline text-[12px] font-semibold"
              >
                <FileText size={13} />
                Comprovante
              </Link>
            )}
          </div>
        </div>

        {inv.items.length === 0 ? (
          <p className="text-[13px] text-[var(--sw-text-muted)] bg-[var(--sw-surface-muted)] rounded-2xl p-5 text-center">
            Nenhum lançamento nesta fatura.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--sw-border)] border-t border-[var(--sw-border)]">
            {inv.items.map((item) => (
              <li
                key={item.id}
                className="py-3.5 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-[var(--sw-text)] truncate">
                    {item.merchantName}
                  </p>
                  <p className="text-[11px] text-[var(--sw-text-muted)] tabular-nums">
                    {item.category}
                    {item.totalInstallments > 1
                      ? ` · Parcela ${item.installmentNumber}/${item.totalInstallments}`
                      : ' · À vista'}
                  </p>
                </div>
                <p className="text-[14px] font-bold text-[var(--sw-text)] tabular-nums shrink-0">
                  {formatBRL(Number(item.amount ?? 0))}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  const card = data?.card;
  const limit = Number(card?.creditLimit ?? 0);
  const used = Number(card?.usedLimit ?? 0);
  const available = Number(card?.availableLimit ?? Math.max(0, limit - used));
  const usedPct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const isVirtualSamsung =
    !card?.external && (card?.type ?? '').toUpperCase() === 'VIRTUAL';
  const isDebitOnly = (card?.cardFunction ?? '').toUpperCase() === 'DEBIT';
  const isBlocked = card?.status === 'BLOCKED';
  const isCancelled = card?.status === 'CANCELLED';
  const numericAmount = Number(amount.replace(',', '.'));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            href="/cards"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--sw-text-secondary)] hover:text-[var(--sw-text)]"
          >
            <ArrowLeft size={15} />
            Voltar para a carteira
          </Link>
          <h1 className="text-[28px] font-bold tracking-tight text-[var(--sw-text)]">
            {card?.nickname ||
              `${card?.brand || 'VISA'} ${
                card?.external ? card.issuerName : card?.tier || ''
              }`}
          </h1>
          <p className="text-[13px] text-[var(--sw-text-secondary)]">
            {card?.external
              ? `Cartão externo (${card.issuerName})`
              : '999 - Banco Samsung Brasil S.A.'}{' '}
            · Limite, compras, parcelas e faturas.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={loadDetails}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 samsung-btn-outline text-[13px] font-semibold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Atualizar
          </button>

          {card && !isDebitOnly && !isCancelled && (
            <button
              type="button"
              onClick={openBillingModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 samsung-btn-outline text-[13px] font-semibold cursor-pointer"
            >
              <Settings2 size={15} />
              Alterar vencimento / limite
            </button>
          )}

          {card &&
            data?.billingConfigured &&
            !isDebitOnly &&
            !isCancelled &&
            !isBlocked && (
              <button
                type="button"
                onClick={() => setBuyOpen(true)}
                className="samsung-btn-blue inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-semibold cursor-pointer"
              >
                <Plus size={15} />
                Simular compra
              </button>
            )}
        </div>
      </header>

      {notice && (
        <div className="p-3.5 rounded-2xl sw-alert-success text-[13px] flex items-center gap-2">
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-2xl sw-alert-danger text-[13px] flex items-center gap-2">
          <AlertCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading || !data || !card ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="samsung-card h-64 animate-pulse bg-[var(--sw-surface-muted)]" />
          <div className="samsung-card lg:col-span-2 h-64 animate-pulse bg-[var(--sw-surface-muted)]" />
        </div>
      ) : (
        <>
          {/* Hero Cartão + Resumo de Limite */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="samsung-card p-5 flex flex-col gap-4">
              <div className="rounded-2xl p-5 text-white flex flex-col justify-between min-h-[190px] bg-gradient-to-br from-[#1428A0] via-[#102080] to-[#0a134f]">
                <div className="flex items-center justify-between">
                  {card.external ? (
                    <span className="text-[12px] font-extrabold uppercase tracking-wider">
                      {card.issuerName}
                    </span>
                  ) : (
                    <SamsungLogo variant="white" className="h-[13px] w-auto" />
                  )}
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-white/15">
                    {isVirtualSamsung
                      ? 'Virtual'
                      : card.external
                      ? 'Externo'
                      : 'Físico'}
                  </span>
                </div>

                <div className="my-4 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono text-[15px] font-semibold tracking-[0.1em] tabular-nums">
                      {revealed ? revealed.cardNumber : card.cardNumberMasked}
                    </p>
                    {revealed?.numberComplete && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(
                            revealed.cardNumber.replace(/\s+/g, '')
                          );
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1600);
                        }}
                        title="Copiar número do cartão"
                        className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
                      >
                        {copied ? <Check size={12} /> : <Copy size={12} />}
                      </button>
                    )}
                  </div>
                  {!isVirtualSamsung && (
                    <p className="text-[10px] text-white/75">
                      Cartão Físico.
                    </p>
                  )}
                </div>

                <div className="flex items-end justify-between text-[11px]">
                  <span className="font-semibold truncate">
                    {card.holderName || 'TITULAR'}
                  </span>
                  <span className="font-mono tabular-nums">
                    {revealed
                      ? revealed.expirationDate
                      : formatExpiration(card.expirationDate)}
                  </span>
                  <span className="font-mono tabular-nums">
                    CVV {revealed ? revealed.cvv : '•••'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busyAction || isBlocked || isCancelled}
                  onClick={handleToggleReveal}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 samsung-btn-outline text-[12px] font-semibold cursor-pointer disabled:opacity-40"
                >
                  {revealed ? <EyeOff size={14} /> : <Eye size={14} />}
                  {revealed
                    ? 'Ocultar'
                    : isVirtualSamsung
                    ? 'Ver dados'
                    : 'Ver CVV'}
                </button>
                <button
                  type="button"
                  disabled={busyAction || isCancelled}
                  onClick={handleToggleBlock}
                  className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full text-[12px] font-semibold cursor-pointer disabled:opacity-40 ${
                    isBlocked ? 'samsung-btn-blue' : 'samsung-btn-primary'
                  }`}
                >
                  {isBlocked ? <Unlock size={14} /> : <Lock size={14} />}
                  {isBlocked ? 'Ativar' : 'Bloquear'}
                </button>
              </div>
            </div>

            <div className="samsung-card lg:col-span-2 p-7 flex flex-col justify-between gap-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sw-text-muted)]">
                    Fatura atual
                  </p>
                  <p className="text-[22px] font-bold text-[var(--sw-blue)] tabular-nums mt-1">
                    {formatBRL(Number(data.currentInvoiceTotal ?? 0))}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sw-text-muted)]">
                    Faturas futuras
                  </p>
                  <p className="text-[22px] font-bold text-[var(--sw-text)] tabular-nums mt-1">
                    {formatBRL(Number(data.futureTotal ?? 0))}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sw-text-muted)]">
                    Limite disponível
                  </p>
                  <p className="text-[22px] font-bold text-[var(--sw-success)] tabular-nums mt-1">
                    {formatBRL(available)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sw-text-muted)]">
                    Total pago
                  </p>
                  <p className="text-[22px] font-bold text-[var(--sw-text-secondary)] tabular-nums mt-1">
                    {formatBRL(Number(data.paidTotal ?? 0))}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-[12px] text-[var(--sw-text-secondary)] tabular-nums">
                  <span>
                    Limite comprometido:{' '}
                    <strong className="text-[var(--sw-text)]">
                      {formatBRL(used)}
                    </strong>{' '}
                    ({usedPct}%)
                  </span>
                  <span>
                    Limite total:{' '}
                    <strong className="text-[var(--sw-text)]">
                      {formatBRL(limit)}
                    </strong>
                  </span>
                </div>
                <div className="h-3 rounded-full bg-[var(--sw-surface-muted)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--sw-blue)] transition-all duration-300"
                    style={{ width: `${usedPct}%` }}
                  />
                </div>
                <p className="text-[11px] text-[var(--sw-text-muted)] tabular-nums">
                  {data.billingConfigured && data.dueDay ? (
                    <>
                      Vencimento todo dia <strong>{data.dueDay}</strong>{' '}
                      (fechamento 7 dias antes · próximo dia útil em feriados e
                      fins de semana)
                    </>
                  ) : isDebitOnly ? (
                    'Cartão apenas na função Débito (sem fatura).'
                  ) : (
                    'Vencimento e limite ainda não configurados para este cartão.'
                  )}{' '}
                  · Anuidade:{' '}
                  {Number(card.annualFee ?? 0) === 0
                    ? 'Isenta'
                    : `${formatBRL(Number(card.annualFee))}/ano`}
                </p>
              </div>
            </div>
          </section>

          {!data.billingConfigured && !isDebitOnly ? (
            <div className="samsung-card p-8 text-center space-y-4">
              <p className="text-[15px] font-bold text-[var(--sw-text)]">
                Configure o vencimento e o limite deste cartão
              </p>
              <p className="text-[13px] text-[var(--sw-text-secondary)] max-w-md mx-auto">
                Como este cartão foi emitido antes da configuração personalizada,
                defina o dia de vencimento (1 a 28) e o limite total desejado
                para liberar faturas e compras parceladas.
              </p>
              <button
                type="button"
                onClick={openBillingModal}
                className="samsung-btn-blue px-6 py-3 text-[13px] font-semibold cursor-pointer inline-flex items-center gap-2"
              >
                <Settings2 size={15} />
                Configurar vencimento e limite
              </button>
            </div>
          ) : (
            <>
              {/* Navegação por abas */}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'current', label: 'Fatura atual', icon: ReceiptText },
                    {
                      id: 'future',
                      label: `Futuras (${data.futureInvoices.length})`,
                      icon: CalendarDays,
                    },
                    {
                      id: 'paid',
                      label: `Pagas (${data.paidInvoices.length})`,
                      icon: CheckCircle2,
                    },
                    {
                      id: 'purchases',
                      label: `Compras (${data.purchases.length})`,
                      icon: ShoppingBag,
                    },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer ${
                      tab === id ? 'samsung-btn-tab-active' : 'samsung-btn-tab'
                    }`}
                  >
                    <Icon size={15} />
                    {label}
                  </button>
                ))}
              </div>

              {/* Conteúdo das Abas */}
              {tab === 'current' &&
                (data.currentInvoice ? (
                  renderInvoiceCard(data.currentInvoice)
                ) : (
                  <div className="samsung-card p-10 text-center text-[13px] text-[var(--sw-text-muted)]">
                    Nenhuma fatura aberta no momento.
                  </div>
                ))}

              {tab === 'future' && (
                <div className="space-y-4">
                  {data.futureInvoices.length === 0 ? (
                    <div className="samsung-card p-10 text-center text-[13px] text-[var(--sw-text-muted)]">
                      Nenhuma parcela agendada para faturas futuras.
                    </div>
                  ) : (
                    data.futureInvoices.map(renderInvoiceCard)
                  )}
                </div>
              )}

              {tab === 'paid' && (
                <div className="space-y-4">
                  {data.paidInvoices.length === 0 ? (
                    <div className="samsung-card p-10 text-center text-[13px] text-[var(--sw-text-muted)]">
                      Nenhuma fatura paga ainda neste cartão.
                    </div>
                  ) : (
                    data.paidInvoices.map(renderInvoiceCard)
                  )}
                </div>
              )}

              {tab === 'purchases' && (
                <div className="samsung-card overflow-hidden">
                  {data.purchases.length === 0 ? (
                    <div className="p-10 text-center text-[13px] text-[var(--sw-text-muted)]">
                      Nenhuma compra registrada. Clique em{' '}
                      <strong>Simular compra</strong> para testar parcelas e
                      faturas futuras.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-[13px]">
                        <thead className="bg-[var(--sw-surface-muted)] border-b border-[var(--sw-border)] text-[11px] uppercase tracking-wider text-[var(--sw-text-muted)]">
                          <tr>
                            <th className="py-3.5 px-6">Estabelecimento</th>
                            <th className="py-3.5 px-4">Categoria</th>
                            <th className="py-3.5 px-4">Parcelas</th>
                            <th className="py-3.5 px-4">1ª fatura</th>
                            <th className="py-3.5 px-4">Data</th>
                            <th className="py-3.5 px-6 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--sw-border)]">
                          {data.purchases.map((p) => (
                            <tr key={p.id}>
                              <td className="py-3.5 px-6 font-semibold text-[var(--sw-text)]">
                                {p.merchantName}
                              </td>
                              <td className="py-3.5 px-4 text-[var(--sw-text-secondary)]">
                                {p.category}
                              </td>
                              <td className="py-3.5 px-4 tabular-nums text-[var(--sw-text-secondary)]">
                                {p.installments}x de{' '}
                                {formatBRL(Number(p.installmentAmount))}
                              </td>
                              <td className="py-3.5 px-4 capitalize text-[var(--sw-text-secondary)]">
                                {formatMonthLabel(p.firstInvoiceMonth)}
                              </td>
                              <td className="py-3.5 px-4 tabular-nums text-[var(--sw-text-secondary)]">
                                {formatShortDate(p.createdAt)}
                              </td>
                              <td className="py-3.5 px-6 text-right font-bold text-[var(--sw-text)] tabular-nums">
                                {formatBRL(Number(p.totalAmount))}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* Modal Simular Compra */}
      {buyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]">
          <div className="samsung-card w-full max-w-md p-7 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CreditCard size={18} className="text-[var(--sw-blue)]" />
                <h2 className="text-[18px] font-bold text-[var(--sw-text)]">
                  Simular compra
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setBuyOpen(false)}
                className="p-2 rounded-full hover:bg-[var(--sw-surface-muted)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreatePurchase} className="space-y-3.5">
              <input
                type="text"
                required
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder="Estabelecimento (ex.: Galaxy Store)"
                className="w-full sw-input rounded-2xl px-4 py-3 text-[13px]"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full sw-input rounded-2xl px-4 py-3 text-[13px]"
              >
                <option value="ELETRONICOS">Eletrônicos</option>
                <option value="MERCADO">Supermercado</option>
                <option value="VIAGEM">Viagem / Passagem</option>
                <option value="RESTAURANTE">Restaurante</option>
                <option value="SERVICOS">Serviços / Assinatura</option>
                <option value="COMPRAS">Compras Gerais</option>
              </select>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Valor R$ (ex.: 600)"
                  className="sw-input rounded-2xl px-4 py-3 text-[13px] tabular-nums"
                />
                <select
                  value={installments}
                  onChange={(e) => setInstallments(Number(e.target.value))}
                  className="sw-input rounded-2xl px-4 py-3 text-[13px]"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
                    <option key={n} value={n}>
                      {n}x{' '}
                      {Number.isFinite(numericAmount) && numericAmount > 0
                        ? `de ${formatBRL(numericAmount / n)}`
                        : ''}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={buyBusy}
                className="w-full samsung-btn-blue py-3.5 text-[14px] font-semibold cursor-pointer disabled:opacity-50"
              >
                {buyBusy ? 'Lançando...' : 'Confirmar compra no cartão'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Alterar Vencimento e Limite */}
      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]">
          <div className="samsung-card w-full max-w-md p-7 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-bold text-[var(--sw-text)]">
                Vencimento e limite
              </h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="p-2 rounded-full hover:bg-[var(--sw-surface-muted)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveBilling} className="space-y-3.5">
              <div>
                <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1">
                  Dia de vencimento (1 a 28)
                </label>
                <input
                  type="number"
                  min={1}
                  max={28}
                  required
                  value={editDueDay}
                  onChange={(e) => setEditDueDay(e.target.value)}
                  placeholder="Ex.: 10"
                  className="w-full sw-input rounded-2xl px-4 py-3 text-[13px] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[var(--sw-text-secondary)] mb-1">
                  Limite total (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={editLimit}
                  onChange={(e) => setEditLimit(e.target.value)}
                  placeholder="Ex.: 8000"
                  className="w-full sw-input rounded-2xl px-4 py-3 text-[13px] tabular-nums"
                />
              </div>
              <p className="text-[11px] text-[var(--sw-text-muted)]">
                O fechamento é recalculado para 7 dias antes do vencimento. Finais de semana e feriados bancários nacionais prorrogam o pagamento para o próximo dia útil.
              </p>
              <button
                type="submit"
                disabled={editBusy}
                className="w-full samsung-btn-blue py-3 text-[14px] font-semibold cursor-pointer disabled:opacity-50"
              >
                {editBusy ? 'Salvando...' : 'Salvar configurações'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}