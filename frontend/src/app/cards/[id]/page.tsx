'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Award,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  EyeOff,
  FileText,
  Flag,
  Globe,
  Info,
  Layers,
  Lock,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  Settings2,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLogo } from '@/components/SamsungLogo';
import { VisaLogo } from '@/components/VisaLogo';
import { SamsungLoader } from '@/components/SamsungLoader';
import { AuthStepUpModal } from '@/components/AuthStepUpModal';
import { InvoicePdfDocument, PdfInstallment, PdfInvoiceData } from '@/components/InvoicePdfDocument';
import { cardGradient, minSliderLimit, tierLabel } from '@/lib/cardTiers';

interface CardInfo {
  id: string;
  parentCardId?: string | null;
  virtualMode?: string | null;
  virtualExpiresAt?: string | null;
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
  rewardProgram?: string;
  preApprovedLimit?: number;
  creditLimit?: number;
  minSliderLimit?: number;
  flexMultiplier?: number;
  effectiveMaxLimit?: number;
  monthlyInterestRate?: number;
  usedLimit?: number;
  availableLimit?: number;
  annualFee?: number;
  dueDay?: number | null;
  closingDay?: number | null;
}

interface PurchaseItem {
  id: string;
  virtualCardId?: string | null;
  cardLast4: string;
  cardLabel: string;
  merchantName: string;
  category: string;
  channel: string;
  totalAmount: number;
  installments: number;
  installmentAmount: number;
  firstInvoiceMonth: string;
  pointsEarned: number;
  disputed?: boolean;
  status: string;
  createdAt?: string;
}

interface InvoiceItem extends PdfInvoiceData {
  pastDueDate?: boolean;
  canPay: boolean;
  paidAt?: string | null;
  paymentTransactionId?: string | null;
}

interface CardDetailsResponse {
  card: CardInfo;
  holderAddress: string;
  virtualCards: CardInfo[];
  virtualCardsCount: number;
  maxVirtualCards: number;
  billingConfigured: boolean;
  dueDay: number | null;
  closingDay: number | null;
  currentInvoiceMonth: string | null;
  currentInvoiceTotal: number;
  futureTotal: number;
  paidTotal: number;
  closedInvoice: InvoiceItem | null;
  openInvoice: InvoiceItem | null;
  currentInvoice: InvoiceItem | null;
  futureInvoices: InvoiceItem[];
  paidInvoices: InvoiceItem[];
  purchases: PurchaseItem[];
}

interface FeeWaiverCriterion {
  type: string;
  label: string;
  currentValue: number;
  targetValue: number;
  remainingValue: number;
  progressPercent: number;
  achieved: boolean;
}

interface FeeWaiverStatus {
  tier: string;
  tierLabel: string;
  annualFee: number;
  naturallyFree: boolean;
  waived: boolean;
  summary: string;
  criteria: FeeWaiverCriterion[];
}

interface RevealedInfo {
  cvv: string;
  cardNumber: string;
  expirationDate: string;
  holderName?: string;
  numberComplete: boolean;
}

type DetailTab = 'closed' | 'open' | 'future' | 'paid' | 'purchases' | 'virtuals';

type PendingAuthAction =
  | { type: 'reveal'; targetCardId: string; title: string }
  | { type: 'payInvoice' }
  | { type: 'createVirtual' }
  | { type: 'disputePurchase' };

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

function formatMonthLabel(ym?: string | null) {
  if (!ym || !ym.includes('-')) return ym || '—';
  const [y, m] = ym.split('-');
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(
    new Date(Number(y), Number(m) - 1, 1)
  );
}

function formatShortDate(raw?: string | null) {
  if (!raw) return '—';
  const d = new Date(raw.length === 10 ? `${raw}T12:00:00` : raw);
  return Number.isNaN(d.getTime())
    ? raw
    : new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

function formatExpiration(raw?: string) {
  if (!raw) return '—';
  const m = raw.match(/^(\d{4})-(\d{2})/);
  return m ? `${m[2]}/${m[1].slice(2)}` : raw;
}

function invoiceStatusStyle(status: string) {
  switch (status) {
    case 'PAID':
      return { label: 'Paga', cls: 'bg-(--sw-success-bg) text-(--sw-success)' };
    case 'OVERDUE':
    case 'OVERDUE_PARTIAL':
      return { label: 'Em atraso (vencida)', cls: 'bg-(--sw-danger-bg) text-(--sw-danger)' };
    case 'PARTIAL':
      return { label: 'Parcial (Rotativo)', cls: 'bg-(--sw-warning-bg) text-(--sw-warning)' };
    case 'CLOSED':
      return { label: 'Fechada · Aguardando pagamento', cls: 'bg-(--sw-danger-bg) text-(--sw-danger)' };
    case 'FUTURE':
      return { label: 'Futura', cls: 'bg-(--sw-surface-muted) text-(--sw-text-secondary)' };
    default:
      return { label: 'Aberta atual', cls: 'bg-(--sw-blue-soft) text-(--sw-blue)' };
  }
}

export default function CardDetailsPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const cardId = typeof params?.id === 'string' ? params.id : '';
  const revealTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const initializedTabRef = useRef(false);

  const [data, setData] = useState<CardDetailsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<DetailTab>('open');

  const [revealedMap, setRevealedMap] = useState<Record<string, RevealedInfo>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const [pendingAuth, setPendingAuth] = useState<PendingAuthAction | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authErr, setAuthErr] = useState('');

  const [payModalInvoice, setPayModalInvoice] = useState<InvoiceItem | null>(null);
  const [payAmountInput, setPayAmountInput] = useState('');
  const [payErr, setPayErr] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [editDueDay, setEditDueDay] = useState('');
  const [editLimit, setEditLimit] = useState(0);
  const [editBusy, setEditBusy] = useState(false);
  const [editErr, setEditErr] = useState('');

  const [virtOpen, setVirtOpen] = useState(false);
  const [virtMode, setVirtMode] = useState<'TEMPORARY_24H' | 'RECURRING'>('RECURRING');
  const [virtNick, setVirtNick] = useState('');
  const [virtLimit, setVirtLimit] = useState(500);
  const [virtErr, setVirtErr] = useState('');

  const [waiverOpen, setWaiverOpen] = useState(false);
  const [waiver, setWaiver] = useState<FeeWaiverStatus | null>(null);
  const [waiverLoading, setWaiverLoading] = useState(false);

  const [disputePurchase, setDisputePurchase] = useState<PurchaseItem | null>(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [disputeErr, setDisputeErr] = useState('');

  const [printInvoice, setPrintInvoice] = useState<InvoiceItem | null>(null);

  function clearReveal(id: string) {
    if (revealTimersRef.current[id]) {
      clearTimeout(revealTimersRef.current[id]);
      delete revealTimersRef.current[id];
    }
    setRevealedMap((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  async function loadDetails() {
    if (!cardId) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.get<CardDetailsResponse>(`/cards/${cardId}`);
      setData(res.data);
      // Se há fatura fechada aguardando pagamento, abre nela por padrão; se foi quitada, cai na aberta!
      if (!initializedTabRef.current) {
        initializedTabRef.current = true;
        setTab(res.data.closedInvoice ? 'closed' : 'open');
      } else if (!res.data.closedInvoice && tab === 'closed') {
        setTab('open');
      }
    } catch (err: any) {
      if (err.response?.status === 401) router.replace('/login');
      else setError(err.response?.data?.message || 'Não foi possível carregar os detalhes do cartão.');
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
    initializedTabRef.current = false;
    loadDetails();
    return () => {
      Object.values(revealTimersRef.current).forEach((t) => clearTimeout(t));
      revealTimersRef.current = {};
    };
  }, [router, cardId]);

  const card = data?.card;
  const limit = Number(card?.creditLimit ?? 0);
  const preApproved = Number(card?.preApprovedLimit ?? Math.max(limit, 100));
  const sliderMin = Number(card?.minSliderLimit ?? minSliderLimit(preApproved));
  const used = Number(card?.usedLimit ?? 0);
  const available = Number(card?.availableLimit ?? limit - used);
  const isNegativeAvailable = available < 0;
  const flexMultiplier = Number(card?.flexMultiplier ?? 1);
  const effectiveMax = Number(card?.effectiveMaxLimit ?? limit * flexMultiplier);
  const usedPct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const isDebitOnly = (card?.cardFunction ?? '').toUpperCase() === 'DEBIT';
  const isBlocked = card?.status === 'BLOCKED';
  const isCancelled = card?.status === 'CANCELLED';

  async function openWaiverModal() {
    setWaiverOpen(true);
    setWaiverLoading(true);
    try {
      const res = await api.get<FeeWaiverStatus>(`/cards/${cardId}/fee-waiver`);
      setWaiver(res.data);
    } catch {
      setWaiver(null);
    } finally {
      setWaiverLoading(false);
    }
  }

  function openBillingModal() {
    if (!data) return;
    setEditErr('');
    setEditDueDay(data.dueDay ? String(data.dueDay) : '');
    setEditLimit(Math.max(sliderMin, Number(data.card.creditLimit ?? sliderMin)));
    setEditOpen(true);
  }

  async function handleSaveBilling(e: React.FormEvent) {
    e.preventDefault();
    setEditErr('');
    const parsedDue = Number(editDueDay);
    if (!Number.isInteger(parsedDue) || parsedDue < 1 || parsedDue > 28) {
      setEditErr('Escolha um dia de vencimento inteiro entre 1 e 28.');
      return;
    }
    if (!Number.isFinite(editLimit) || editLimit < sliderMin || (!card?.external && editLimit > preApproved)) {
      setEditErr(`O limite deve ficar entre ${formatBRL(sliderMin)} e ${formatBRL(preApproved)}.`);
      return;
    }
    setEditBusy(true);
    try {
      await api.patch(`/cards/${cardId}/billing`, { dueDay: parsedDue, creditLimit: editLimit });
      setEditOpen(false);
      setNotice('Vencimento e limite atualizados com sucesso.');
      await loadDetails();
    } catch (err: any) {
      setEditErr(err.response?.data?.message || 'Erro ao atualizar vencimento e limite.');
    } finally {
      setEditBusy(false);
    }
  }

  async function handleToggleBlock(targetCard: CardInfo) {
    setBusyAction(true);
    const action = targetCard.status === 'BLOCKED' ? 'unblock' : 'block';
    try {
      await api.patch(`/cards/${targetCard.id}/${action}`);
      if (action === 'block') clearReveal(targetCard.id);
      await loadDetails();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao atualizar status do cartão.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleDeleteVirtual(v: CardInfo) {
    setBusyAction(true);
    try {
      clearReveal(v.id);
      await api.delete(`/cards/${v.id}`);
      setNotice(`Cartão virtual ${v.cardNumberMasked} removido.`);
      await loadDetails();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao remover cartão virtual.');
    } finally {
      setBusyAction(false);
    }
  }

  function handlePreparePayInvoice(e: React.FormEvent) {
    e.preventDefault();
    setPayErr('');
    if (!payModalInvoice) return;
    const numeric = Number(payAmountInput.replace(',', '.'));
    const rem = Number(payModalInvoice.remainingAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setPayErr('Informe um valor maior que R$ 0,00.');
      return;
    }
    setAuthErr('');
    setPendingAuth({ type: 'payInvoice' });
  }

  function handlePrepareCreateVirtual(e: React.FormEvent) {
    e.preventDefault();
    setVirtErr('');
    const minV = minSliderLimit(limit);
    if (!isDebitOnly && (virtLimit < minV || virtLimit > limit)) {
      setVirtErr(`O limite do virtual deve estar entre ${formatBRL(minV)} e ${formatBRL(limit)}.`);
      return;
    }
    setAuthErr('');
    setPendingAuth({ type: 'createVirtual' });
  }

  function handlePrepareDispute(e: React.FormEvent) {
    e.preventDefault();
    setDisputeErr('');
    if (!disputeReason.trim()) {
      setDisputeErr('Descreva o motivo da contestação.');
      return;
    }
    setAuthErr('');
    setPendingAuth({ type: 'disputePurchase' });
  }

  async function handleConfirmStepUp(creds: { password: string; stoken: string }) {
    if (!pendingAuth) return;
    setAuthBusy(true);
    setAuthErr('');
    try {
      if (pendingAuth.type === 'reveal') {
        const res = await api.post<RevealedInfo>(`/cards/${pendingAuth.targetCardId}/reveal`, creds);
        const id = pendingAuth.targetCardId;
        setRevealedMap((prev) => ({ ...prev, [id]: res.data }));
        if (revealTimersRef.current[id]) clearTimeout(revealTimersRef.current[id]);
        revealTimersRef.current[id] = setTimeout(() => clearReveal(id), 30000);
        setPendingAuth(null);
      } else if (pendingAuth.type === 'payInvoice' && payModalInvoice) {
        const res = await api.post<{ message?: string }>(
          `/cards/${cardId}/invoices/${payModalInvoice.referenceMonth}/pay`,
          {
            amount: Number(payAmountInput.replace(',', '.')),
            password: creds.password,
            stoken: creds.stoken,
          }
        );
        setPendingAuth(null);
        setPayModalInvoice(null);
        setNotice(res.data?.message || 'Pagamento da fatura confirmado.');
        await loadDetails();
      } else if (pendingAuth.type === 'createVirtual') {
        await api.post(`/cards/${cardId}/virtuals`, {
          mode: virtMode,
          nickname: virtNick.trim() || undefined,
          creditLimit: isDebitOnly ? 0 : virtLimit,
          password: creds.password,
          stoken: creds.stoken,
        });
        setPendingAuth(null);
        setVirtOpen(false);
        setVirtNick('');
        setNotice('Cartão virtual emitido e vinculado ao físico!');
        setTab('virtuals');
        await loadDetails();
      } else if (pendingAuth.type === 'disputePurchase' && disputePurchase) {
        await api.post('/disputes/card-purchase', {
          referenceId: disputePurchase.id,
          reason: disputeReason.trim(),
          password: creds.password,
          stoken: creds.stoken,
        });
        setPendingAuth(null);
        setDisputePurchase(null);
        setDisputeReason('');
        setNotice('Contestação registrada com sucesso. Acompanhe em Seguros → Contestações.');
        await loadDetails();
      }
    } catch (err: any) {
      setAuthErr(err.response?.data?.message || 'Não foi possível autorizar a operação.');
    } finally {
      setAuthBusy(false);
    }
  }

  function handlePrintInvoice(inv: InvoiceItem) {
    setPrintInvoice(inv);
    const prevTitle = document.title;
    const digits = (card?.cardNumberMasked || '').replace(/\D/g, '');
    const last4 = digits.length >= 4 ? digits.slice(-4) : '0000';
    document.title = `Fatura_BancoSamsung_${inv.referenceMonth}_Final${last4}`;
    const restore = () => {
      document.title = prevTitle || 'Samsung Wallet';
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
    setTimeout(() => window.print(), 150);
  }

  function renderChannelBadge(ch?: string) {
    const isOnline = (ch || '').toUpperCase() === 'ONLINE';
    return (
      <span
        className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
          isOnline
            ? 'bg-(--sw-blue-soft) text-(--sw-blue)'
            : 'bg-(--sw-surface-muted) text-(--sw-text-secondary) border border-(--sw-border)'
        }`}
      >
        {isOnline ? <Globe size={10} /> : <Store size={10} />}
        {isOnline ? 'Online' : 'Loja física'}
      </span>
    );
  }

  function renderInvoiceCard(inv: InvoiceItem, highlightBanner = false) {
    const st = invoiceStatusStyle(inv.status);
    const remaining = Number(inv.remainingAmount ?? inv.totalAmount ?? 0);

    const groups = new Map<string, { label: string; last4: string; items: PdfInstallment[]; subtotal: number }>();
    for (const item of inv.items) {
      const key = `${item.cardLabel || 'Cartão Físico'}|${item.cardLast4 || '0000'}`;
      const bucket = groups.get(key) || {
        label: item.cardLabel || 'Cartão Físico',
        last4: item.cardLast4 || '0000',
        items: [],
        subtotal: 0,
      };
      bucket.items.push(item);
      bucket.subtotal += Number(item.amount || 0);
      groups.set(key, bucket);
    }

    return (
      <div
        key={inv.referenceMonth}
        className={`samsung-card p-6 space-y-4 ${
          highlightBanner ? 'ring-2 ring-(--sw-blue)/35' : ''
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[18px] font-bold capitalize text-(--sw-text)">
                {formatMonthLabel(inv.referenceMonth)}
              </h3>
              <span className={`text-[10.5px] font-bold px-2.5 py-0.5 rounded-full ${st.cls}`}>
                {st.label}
              </span>
              {(inv.totalPointsEarned ?? 0) > 0 && (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-bold px-2.5 py-0.5 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) tabular-nums">
                  <Sparkles size={10} /> +{inv.totalPointsEarned} pts Rewards
                </span>
              )}
            </div>
            <p className="text-[12px] text-(--sw-text-muted) mt-1 flex flex-wrap items-center gap-1.5 tabular-nums">
              <CalendarDays size={13} />
              Fecha {formatShortDate(inv.closingDate)} · Vence{' '}
              <strong className="text-(--sw-text)">{formatShortDate(inv.dueDate)}</strong>
              {inv.dueDateAdjusted && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-(--sw-warning-bg) text-(--sw-warning) font-semibold">
                  Prorrogado de {formatShortDate(inv.originalDueDate)} ({inv.dueDateAdjustmentReason})
                </span>
              )}
              {inv.paidAt ? ` · Último pgto. ${formatShortDate(inv.paidAt)}` : ''}
            </p>
            {(Number(inv.paidAmount) > 0 || Number(inv.interestCharged) > 0 || Number(inv.fineCharged) > 0) && (
              <p className="text-[11.5px] text-(--sw-text-secondary) mt-1 tabular-nums">
                Faturado: {formatBRL(Number(inv.totalAmount))} · Já pago/antecipado:{' '}
                <strong className="text-(--sw-success)">{formatBRL(Number(inv.paidAmount))}</strong>
                {Number(inv.interestCharged) > 0 && ` · Rotativo: ${formatBRL(Number(inv.interestCharged))}`}
                {Number(inv.fineCharged) > 0 && ` · Multa: ${formatBRL(Number(inv.fineCharged))}`}
                {Number(inv.lateInterestCharged) > 0 && ` · Mora: ${formatBRL(Number(inv.lateInterestCharged))}`}
                {Number(inv.iofCharged) > 0 && ` · IOF: ${formatBRL(Number(inv.iofCharged))}`}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="text-right">
              <p className={`text-[26px] font-extrabold tabular-nums ${remaining < 0 ? 'text-(--sw-success)' : 'text-(--sw-text)'}`}>
                {formatBRL(inv.status === 'PAID' ? Number(inv.paidAmount) : remaining)}
              </p>
              {remaining < 0 && (
                <span className="inline-block text-[10.5px] font-bold px-2.5 py-0.5 rounded-full bg-(--sw-success-bg) text-(--sw-success)">
                  Crédito a favor na fatura
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => handlePrintInvoice(inv)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 samsung-btn-outline text-[12px] font-semibold cursor-pointer"
            >
              <Printer size={13} />
              Fatura PDF
            </button>

            {inv.canPay && (
              <button
                type="button"
                onClick={() => {
                  setPayErr('');
                  setPayAmountInput(remaining.toFixed(2));
                  setPayModalInvoice(inv);
                }}
                className="samsung-btn-blue px-5 py-2 text-[12px] font-semibold cursor-pointer"
              >
                {inv.status === 'OPEN' || inv.status === 'FUTURE' ? 'Antecipar' : 'Pagar fatura'}
              </button>
            )}

            {inv.paymentTransactionId && (
              <Link
                href={`/extract/${inv.paymentTransactionId}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 samsung-btn-outline text-[12px] font-semibold"
              >
                <FileText size={13} />
                Comprovante
              </Link>
            )}
          </div>
        </div>

        {inv.overdue && (
          <div className="p-3 rounded-2xl sw-alert-danger text-[12px] flex items-center gap-2">
            <AlertTriangle size={15} className="shrink-0" />
            <span>
              Esta fatura ultrapassou o vencimento e <strong>está em atraso</strong> (sujeita a multa de 2%, mora de 1% a.m., rotativo e IOF).
            </span>
          </div>
        )}

        {groups.size === 0 ? (
          <p className="text-[13px] text-(--sw-text-muted) bg-(--sw-surface-muted) rounded-2xl p-5 text-center">
            Nenhum lançamento nesta fatura.
          </p>
        ) : (
          <div className="space-y-3 border-t border-(--sw-border) pt-4">
            {Array.from(groups.values()).map((grp) => (
              <div key={`${grp.label}-${grp.last4}`} className="rounded-2xl border border-(--sw-border) overflow-hidden">
                <div className="bg-(--sw-surface-muted) px-4 py-2.5 flex items-center justify-between text-[12px] font-bold">
                  <span className="text-(--sw-text)">
                    {grp.label} · Final {grp.last4}
                  </span>
                  <span className="tabular-nums text-(--sw-text-secondary)">
                    Subtotal: <strong className="text-(--sw-text)">{formatBRL(grp.subtotal)}</strong>
                  </span>
                </div>
                <ul className="divide-y divide-(--sw-border) px-4">
                  {grp.items.map((item) => (
                    <li key={item.id} className="py-3 flex items-center justify-between gap-4">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[13.5px] font-semibold text-(--sw-text) truncate">{item.merchantName}</p>
                          {renderChannelBadge(item.channel)}
                          {item.pointsEarned > 0 && (
                            <span className="text-[10px] font-semibold text-(--sw-blue) tabular-nums">
                              +{item.pointsEarned} pts
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-(--sw-text-muted) tabular-nums">
                          {item.category}
                          {item.totalInstallments > 1
                            ? ` · Parcela ${item.installmentNumber}/${item.totalInstallments}`
                            : ' · À vista'}
                        </p>
                      </div>
                      <p className={`text-[13.5px] font-bold tabular-nums shrink-0 ${Number(item.amount ?? 0) < 0 ? 'text-(--sw-success)' : item.category === 'ENCARGOS' ? 'text-(--sw-danger)' : 'text-(--sw-text)'}`}>
                        {formatBRL(Number(item.amount ?? 0))}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const physicalRevealed = card ? revealedMap[card.id] : undefined;
  const payNumeric = Number(payAmountInput.replace(',', '.'));
  const payRemainingAfter = payModalInvoice
    ? Math.max(0, Number(payModalInvoice.remainingAmount) - (Number.isFinite(payNumeric) ? payNumeric : 0))
    : 0;
  const isPayPastDue = Boolean(payModalInvoice?.pastDueDate || payModalInvoice?.overdue);
  const isPayBelowMinAfterDue =
    Boolean(payModalInvoice) &&
    isPayPastDue &&
    Number.isFinite(payNumeric) &&
    payNumeric > 0 &&
    payNumeric < Number(payModalInvoice!.minimumPayment) &&
    payNumeric < Number(payModalInvoice!.remainingAmount);
  const payEstimatedInterest =
    payModalInvoice && isPayPastDue && payRemainingAfter > 0
      ? payRemainingAfter * Number(payModalInvoice.monthlyInterestRate || 0.12)
      : 0;

  return (
    <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-6 sw-fade-in">
      <div className={printInvoice ? 'no-print space-y-6' : 'space-y-6'}>
        <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div className="space-y-1.5">
            <Link href="/cards" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-(--sw-text-secondary) hover:text-(--sw-text)">
              <ArrowLeft size={15} /> Voltar para a carteira
            </Link>
            <h1 className="text-[28px] lg:text-[32px] font-bold tracking-tight text-(--sw-text)">
              {card?.nickname || `${card?.brand || 'VISA'} ${card?.external ? card.issuerName : tierLabel(card?.tier, false)}`}
            </h1>
            <p className="text-[13px] text-(--sw-text-secondary)">
              {card?.external ? `Cartão externo (${card.issuerName})` : '999 - Banco Samsung Brasil S.A.'} · Físico, virtuais vinculados, limite, isenção de anuidade e faturas.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={loadDetails} disabled={loading} className="inline-flex items-center gap-2 px-4 py-2.5 samsung-btn-outline text-[13px] font-semibold cursor-pointer disabled:opacity-50">
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Atualizar
            </button>
            {card && !card.external && (
              <button type="button" onClick={openWaiverModal} className="inline-flex items-center gap-2 px-4 py-2.5 samsung-btn-outline text-[13px] font-semibold cursor-pointer">
                <Award size={15} className="text-(--sw-blue)" /> Isenção de anuidade
              </button>
            )}
            {card && !isDebitOnly && !isCancelled && (
              <button type="button" onClick={openBillingModal} className="samsung-btn-blue inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer">
                <Settings2 size={15} /> Ajustar limite / vencimento
              </button>
            )}
          </div>
        </header>

        {notice && (
          <div className="p-3.5 rounded-2xl sw-alert-success text-[13px] flex items-center gap-2">
            <CheckCircle2 size={16} className="shrink-0" /> <span>{notice}</span>
          </div>
        )}
        {error && (
          <div className="p-3.5 rounded-2xl sw-alert-danger text-[13px] flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" /> <span>{error}</span>
          </div>
        )}

        {loading || !data || !card ? (
          <div className="samsung-card py-14"><SamsungLoader label="Carregando detalhes do cartão e faturas..." /></div>
        ) : (
          <>
            {/* BANNER DESTAQUE QUANDO HÁ FATURA FECHADA AGUARDANDO PAGAMENTO */}
            {data.closedInvoice && (
              <div
                className={`rounded-3xl p-5 border flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  data.closedInvoice.overdue
                    ? 'sw-alert-danger border-(--sw-danger)'
                    : 'bg-(--sw-blue-soft) border-(--sw-blue)/30 text-(--sw-text)'
                }`}
              >
                <div className="space-y-0.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider">
                    {data.closedInvoice.overdue ? 'Fatura em atraso · Atenção' : 'Fatura fechada em destaque'}
                  </p>
                  <p className="text-[15px] font-bold capitalize">
                    {formatMonthLabel(data.closedInvoice.referenceMonth)} · Vencimento{' '}
                    {formatShortDate(data.closedInvoice.dueDate)} ·{' '}
                    <span className="tabular-nums">{formatBRL(Number(data.closedInvoice.remainingAmount))}</span>
                  </p>
                  <p className="text-[12px] opacity-85">
                    Você também pode alternar para a aba <strong>Fatura aberta atual</strong> a qualquer momento para ver compras do próximo ciclo.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPayErr('');
                      setPayAmountInput(Number(data.closedInvoice!.remainingAmount).toFixed(2));
                      setPayModalInvoice(data.closedInvoice!);
                    }}
                    className="samsung-btn-blue px-5 py-2.5 text-[12.5px] font-semibold cursor-pointer"
                  >
                    Pagar fatura fechada
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('open')}
                    className="samsung-btn-outline px-4 py-2.5 text-[12.5px] font-semibold cursor-pointer"
                  >
                    Ver fatura aberta ({formatBRL(Number(data.openInvoice?.remainingAmount ?? 0))})
                  </button>
                </div>
              </div>
            )}

            {/* HERO DO CARTÃO + LIMITES (GRID 12 COLUNAS) */}
            <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              <div className="samsung-card xl:col-span-4 p-5 flex flex-col gap-4">
                <div className={`rounded-2xl p-5 text-white flex flex-col justify-between min-h-48 ${cardGradient(card)}`}>
                  <div className="flex items-center justify-between">
                    {card.external ? (
                      <span className="text-[12px] font-extrabold uppercase tracking-wider">{card.issuerName}</span>
                    ) : (
                      <SamsungLogo variant="white" className="h-3.5 w-auto" />
                    )}
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-white/15">
                      {card.external ? 'Externo' : `Físico · ${tierLabel(card.tier, false)}`}
                    </span>
                  </div>

                  <div className="my-4 space-y-1">
                    <p className="font-mono text-[15px] font-semibold tracking-[0.1em] tabular-nums">{card.cardNumberMasked}</p>
                    <p className="text-[10px] text-white/75">
                      16 dígitos completos disponíveis apenas nos cartões virtuais vinculados.
                    </p>
                  </div>

                  <div className="flex items-end justify-between text-[11px] gap-2">
                    <span className="font-semibold truncate">{card.holderName || 'TITULAR'}</span>
                    <span className="font-mono tabular-nums">
                      {physicalRevealed ? physicalRevealed.expirationDate : formatExpiration(card.expirationDate)}
                    </span>
                    <span className="font-mono tabular-nums">CVV {physicalRevealed ? physicalRevealed.cvv : '•••'}</span>
                    {(!card.brand || card.brand.toUpperCase() === 'VISA') && <VisaLogo variant="white" className="h-3.5 w-auto" />}
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    disabled={busyAction || isCancelled}
                    onClick={() => handleToggleBlock(card)}
                    className={`w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full text-[12.5px] font-semibold cursor-pointer disabled:opacity-40 ${
                      isBlocked ? 'samsung-btn-blue' : 'samsung-btn-primary'
                    }`}
                  >
                    {isBlocked ? <Unlock size={14} /> : <Lock size={14} />} {isBlocked ? 'Ativar cartão físico' : 'Bloquear cartão físico'}
                  </button>
                </div>
              </div>

              <div className="samsung-card xl:col-span-8 p-7 flex flex-col justify-between gap-6">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-(--sw-text-muted)">
                      {data.closedInvoice ? 'Fatura fechada' : 'Fatura aberta'}
                    </p>
                    <p className={`text-[24px] font-bold tabular-nums mt-1 ${data.closedInvoice ? 'text-(--sw-danger)' : 'text-(--sw-blue)'}`}>
                      {formatBRL(Number(data.currentInvoiceTotal ?? 0))}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-(--sw-text-muted)">Faturas futuras</p>
                    <p className="text-[24px] font-bold text-(--sw-text) tabular-nums mt-1">{formatBRL(Number(data.futureTotal ?? 0))}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-(--sw-text-muted)">Limite disponível</p>
                    <p className={`text-[24px] font-bold tabular-nums mt-1 ${isNegativeAvailable ? 'text-(--sw-danger)' : 'text-(--sw-success)'}`}>
                      {formatBRL(available)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-(--sw-text-muted)">Total pago</p>
                    <p className="text-[24px] font-bold text-(--sw-text-secondary) tabular-nums mt-1">{formatBRL(Number(data.paidTotal ?? 0))}</p>
                  </div>
                </div>

                {isNegativeAvailable && (
                  <div className="p-3 rounded-2xl sw-alert-danger text-[12px] flex items-center justify-between gap-3">
                    <span>
                      Limite disponível <strong>negativo ({formatBRL(available)})</strong> devido à redução de limite ou uso flexível. Pagamentos de fatura amortizam esse valor gradualmente.
                    </span>
                    <Link href="/investments" className="shrink-0 px-3 py-1.5 rounded-full bg-white/90 text-[#111827] text-[11px] font-bold">
                      CDB Mais Limite
                    </Link>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex flex-wrap justify-between gap-2 text-[12px] text-(--sw-text-secondary) tabular-nums">
                    <span>Utilizado: <strong className="text-(--sw-text)">{formatBRL(used)}</strong> ({usedPct}%)</span>
                    <span>
                      Limite ajustado: <strong className="text-(--sw-text)">{formatBRL(limit)}</strong>
                      {flexMultiplier > 1 && (
                        <span className="ml-2 text-[11px] px-2 py-0.5 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) font-semibold">
                          Flex {flexMultiplier}x até {formatBRL(effectiveMax)}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-(--sw-surface-muted) overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${isNegativeAvailable ? 'bg-(--sw-danger)' : 'bg-(--sw-blue)'}`}
                      style={{ width: `${usedPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-(--sw-text-muted) tabular-nums">
                    {data.billingConfigured && data.dueDay
                      ? `Vencimento todo dia ${data.dueDay} · Fechamento 7 dias antes · Rotativo ${(Number(card.monthlyInterestRate ?? 0.12) * 100).toFixed(2)}% a.m.`
                      : 'Configure vencimento e limite para liberar faturas.'}
                  </p>
                </div>
              </div>
            </section>

            {/* NAVEGAÇÃO POR ABAS: FATURA FECHADA (SE HOUVER) + FATURA ABERTA ATUAL + FUTURAS + PAGAS + COMPRAS + VIRTUAIS */}
            <div className="flex flex-wrap gap-2">
              {data.closedInvoice && (
                <button
                  type="button"
                  onClick={() => setTab('closed')}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer ${
                    tab === 'closed' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'
                  }`}
                >
                  <AlertCircle size={15} className="text-(--sw-danger)" />
                  Fatura fechada ({formatBRL(Number(data.closedInvoice.remainingAmount))})
                </button>
              )}
              <button
                type="button"
                onClick={() => setTab('open')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer ${
                  tab === 'open' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'
                }`}
              >
                <ReceiptText size={15} />
                Fatura aberta atual
              </button>
              <button
                type="button"
                onClick={() => setTab('future')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer ${
                  tab === 'future' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'
                }`}
              >
                <CalendarDays size={15} /> Futuras ({data.futureInvoices.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('paid')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer ${
                  tab === 'paid' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'
                }`}
              >
                <CheckCircle2 size={15} /> Pagas ({data.paidInvoices.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('purchases')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer ${
                  tab === 'purchases' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'
                }`}
              >
                <ShoppingBag size={15} /> Compras ({data.purchases.length})
              </button>
              {!card.external && (
                <button
                  type="button"
                  onClick={() => setTab('virtuals')}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer ${
                    tab === 'virtuals' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'
                  }`}
                >
                  <Layers size={15} /> Virtuais ({data.virtualCardsCount}/{data.maxVirtualCards})
                </button>
              )}
            </div>

            {tab === 'closed' && data.closedInvoice && renderInvoiceCard(data.closedInvoice, true)}

            {tab === 'open' &&
              (data.openInvoice ? (
                renderInvoiceCard(data.openInvoice, false)
              ) : (
                <div className="samsung-card p-10 text-center text-[13px] text-(--sw-text-muted)">
                  Configure vencimento e limite para visualizar a fatura aberta.
                </div>
              ))}

            {tab === 'future' && (
              <div className="space-y-4">
                {data.futureInvoices.length === 0 ? (
                  <div className="samsung-card p-10 text-center text-[13px] text-(--sw-text-muted)">
                    Nenhuma parcela agendada para faturas futuras.
                  </div>
                ) : (
                  data.futureInvoices.map((inv) => renderInvoiceCard(inv, false))
                )}
              </div>
            )}

            {tab === 'paid' && (
              <div className="space-y-4">
                {data.paidInvoices.length === 0 ? (
                  <div className="samsung-card p-10 text-center text-[13px] text-(--sw-text-muted)">
                    Nenhuma fatura paga ainda.
                  </div>
                ) : (
                  data.paidInvoices.map((inv) => renderInvoiceCard(inv, false))
                )}
              </div>
            )}

            {tab === 'purchases' && (
              <div className="samsung-card overflow-hidden">
                {data.purchases.length === 0 ? (
                  <div className="p-10 text-center text-[13px] text-(--sw-text-muted)">Nenhuma compra registrada neste cartão ainda.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[13px]">
                      <thead className="bg-(--sw-surface-muted) border-b border-(--sw-border) text-[11px] uppercase tracking-wider text-(--sw-text-muted)">
                        <tr>
                          <th className="py-3.5 px-5">Estabelecimento</th>
                          <th className="py-3.5 px-3">Cartão</th>
                          <th className="py-3.5 px-3">Canal</th>
                          <th className="py-3.5 px-3">Parcelas</th>
                          <th className="py-3.5 px-3">Rewards</th>
                          <th className="py-3.5 px-3 text-right">Total</th>
                          <th className="py-3.5 px-5 text-right">Ação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-(--sw-border)">
                        {data.purchases.map((p) => (
                          <tr key={p.id}>
                            <td className="py-3.5 px-5 font-semibold text-(--sw-text)">
                              {p.merchantName}
                              <span className="block text-[10px] font-normal text-(--sw-text-muted)">{p.category} · {formatShortDate(p.createdAt)}</span>
                            </td>
                            <td className="py-3.5 px-3 text-[11.5px] text-(--sw-text-secondary)">
                              {p.cardLabel}
                              <span className="block font-mono text-[10px] text-(--sw-text-muted)">Final {p.cardLast4}</span>
                            </td>
                            <td className="py-3.5 px-3">{renderChannelBadge(p.channel)}</td>
                            <td className="py-3.5 px-3 tabular-nums text-(--sw-text-secondary)">{p.installments}x de {formatBRL(Number(p.installmentAmount))}</td>
                            <td className="py-3.5 px-3 tabular-nums font-semibold text-(--sw-blue)">{p.pointsEarned > 0 ? `+${p.pointsEarned} pts` : '—'}</td>
                            <td className="py-3.5 px-3 text-right font-bold text-(--sw-text) tabular-nums">{formatBRL(Number(p.totalAmount))}</td>
                            <td className="py-3.5 px-5 text-right">
                              {p.disputed ? (
                                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-(--sw-warning-bg) text-(--sw-warning)">Em contestação</span>
                              ) : (
                                <button type="button" onClick={() => { setDisputeErr(''); setDisputeReason(''); setDisputePurchase(p); }} className="inline-flex items-center gap-1 text-[11px] font-semibold text-(--sw-danger) hover:underline cursor-pointer">
                                  <Flag size={11} /> Contestar
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {tab === 'virtuals' && !card.external && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[13px] text-(--sw-text-secondary)">
                    Gastos dos virtuais somam na fatura deste cartão físico. Máximo de <strong>{data.maxVirtualCards} cartões virtuais</strong> ativos.
                  </p>
                  <button
                    type="button"
                    disabled={isBlocked || isCancelled || data.virtualCardsCount >= data.maxVirtualCards}
                    onClick={() => {
                      setVirtErr('');
                      setVirtLimit(Math.max(minSliderLimit(limit), Math.round(limit * 0.5)));
                      setVirtOpen(true);
                    }}
                    className="samsung-btn-blue inline-flex items-center gap-2 px-5 py-2.5 text-[12px] font-semibold cursor-pointer disabled:opacity-40"
                  >
                    <Plus size={14} /> Criar cartão virtual ({data.virtualCardsCount}/{data.maxVirtualCards})
                  </button>
                </div>

                {data.virtualCards.length === 0 ? (
                  <div className="samsung-card p-10 text-center text-[13px] text-(--sw-text-muted)">
                    Nenhum cartão virtual vinculado ainda. Crie um <strong>Temporário 24h</strong> ou <strong>Recorrente</strong>.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
                    {data.virtualCards.map((v) => {
                      const vRev = revealedMap[v.id];
                      const isTemp = v.virtualMode === 'TEMPORARY_24H';
                      const vBlocked = v.status === 'BLOCKED';
                      return (
                        <div key={v.id} className="samsung-card p-5 space-y-4">
                          <div className={`rounded-2xl p-4 text-white space-y-3 ${cardGradient(v)}`}>
                            <div className="flex items-center justify-between">
                              <SamsungLogo variant="white" className="h-2.5 w-auto" />
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/15">
                                {isTemp ? <Clock size={10} /> : <Layers size={10} />}
                                {isTemp ? 'Temporário 24h' : 'Recorrente'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-1">
                              <p className="font-mono text-[14px] font-semibold tracking-[0.09em] tabular-nums">{vRev ? vRev.cardNumber : v.cardNumberMasked}</p>
                              {vRev?.numberComplete && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(vRev.cardNumber.replace(/\s+/g, ''));
                                    setCopiedId(v.id);
                                    setTimeout(() => setCopiedId(null), 1600);
                                  }}
                                  className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
                                >
                                  {copiedId === v.id ? <Check size={12} /> : <Copy size={12} />}
                                </button>
                              )}
                            </div>
                            <div className="flex items-end justify-between text-[11px]">
                              <span className="truncate font-semibold">{v.nickname}</span>
                              <span className="font-mono tabular-nums">{vRev ? vRev.expirationDate : formatExpiration(v.expirationDate)}</span>
                              <span className="font-mono tabular-nums">CVV {vRev ? vRev.cvv : '•••'}</span>
                              <VisaLogo variant="white" className="h-2.5 w-auto" />
                            </div>
                          </div>
                          <div className="flex justify-between text-[11px] text-(--sw-text-secondary) bg-(--sw-surface-muted) rounded-xl px-3 py-2 tabular-nums">
                            <span>Limite: <strong className="text-(--sw-text)">{formatBRL(Number(v.creditLimit ?? 0))}</strong></span>
                            <span>Usado: <strong>{formatBRL(Number(v.usedLimit ?? 0))}</strong></span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={vBlocked}
                              onClick={() => {
                                if (vRev) clearReveal(v.id);
                                else {
                                  setAuthErr('');
                                  setPendingAuth({ type: 'reveal', targetCardId: v.id, title: 'Revelar 16 dígitos e CVV' });
                                }
                              }}
                              className="flex-1 inline-flex items-center justify-center gap-1 py-2 samsung-btn-outline text-[11px] font-semibold cursor-pointer disabled:opacity-40"
                            >
                              {vRev ? <EyeOff size={12} /> : <Eye size={12} />} {vRev ? 'Ocultar' : 'Ver 16 dígitos'}
                            </button>
                            <button type="button" onClick={() => handleToggleBlock(v)} className="px-3 py-2 rounded-full text-[11px] font-semibold samsung-btn-primary cursor-pointer">
                              {vBlocked ? 'Ativar' : 'Bloquear'}
                            </button>
                            <button type="button" onClick={() => handleDeleteVirtual(v)} className="p-2 rounded-full border border-(--sw-border) text-(--sw-danger) hover:bg-(--sw-danger-bg) cursor-pointer">
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {printInvoice && card && data && (
        <InvoicePdfDocument invoice={printInvoice} card={card} holderAddress={data.holderAddress} futureTotal={Number(data.futureTotal ?? 0)} />
      )}

      {/* MODAL ISENÇÃO DE ANUIDADE */}
      {waiverOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/55 backdrop-blur-[2px] p-4 flex items-start sm:items-center justify-center">
          <div className="samsung-card sw-modal-in w-full max-w-md p-7 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award size={19} className="text-(--sw-blue)" />
                <h2 className="text-[18px] font-bold text-(--sw-text)">Isenção de anuidade</h2>
              </div>
              <button type="button" onClick={() => setWaiverOpen(false)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"><X size={18} /></button>
            </div>
            {waiverLoading || !waiver ? (
              <SamsungLoader label="Calculando seu progresso..." size="sm" />
            ) : (
              <div className="space-y-4">
                <div className={`p-4 rounded-2xl text-[12.5px] ${waiver.waived ? 'sw-alert-success' : 'bg-(--sw-surface-muted) text-(--sw-text)'}`}>
                  <p className="font-bold">{waiver.tierLabel} · {waiver.naturallyFree ? 'Anuidade Isenta' : `${formatBRL(waiver.annualFee)}/ano`}</p>
                  <p className="mt-1 opacity-90">{waiver.summary}</p>
                </div>
                {waiver.criteria.length > 0 && (
                  <div className="space-y-3">
                    {waiver.criteria.map((c) => (
                      <div key={c.type} className="rounded-2xl border border-(--sw-border) p-4 space-y-2 tabular-nums">
                        <div className="flex items-center justify-between text-[12.5px]">
                          <span className="font-bold text-(--sw-text)">{c.label}</span>
                          <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${c.achieved ? 'bg-(--sw-success-bg) text-(--sw-success)' : 'bg-(--sw-blue-soft) text-(--sw-blue)'}`}>
                            {c.achieved ? 'Meta atingida!' : `${c.progressPercent}%`}
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-(--sw-surface-muted) overflow-hidden">
                          <div className={`h-full rounded-full ${c.achieved ? 'bg-(--sw-success)' : 'bg-(--sw-blue)'}`} style={{ width: `${c.progressPercent}%` }} />
                        </div>
                        <div className="flex justify-between text-[11px] text-(--sw-text-secondary)">
                          <span>Atual: <strong className="text-(--sw-text)">{formatBRL(c.currentValue)}</strong></span>
                          <span>{c.achieved ? <strong className="text-(--sw-success)">100% isento</strong> : <>Faltam <strong className="text-(--sw-text)">{formatBRL(c.remainingValue)}</strong></>}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL PAGAR / ANTECIPAR FATURA (CORRIGIDO: ANTECIPAÇÃO/ANTES DO VENCIMENTO NÃO GERA ATRASO!) */}
      {payModalInvoice && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/55 backdrop-blur-[2px] p-4 flex items-start sm:items-center justify-center">
          <div className="samsung-card sw-modal-in w-full max-w-md p-7 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[18px] font-bold text-(--sw-text)">
                  {payModalInvoice.status === 'OPEN' || payModalInvoice.status === 'FUTURE' ? 'Antecipar fatura' : 'Pagar fatura'}
                </h2>
                <p className="text-[12px] text-(--sw-text-muted) capitalize">
                  {formatMonthLabel(payModalInvoice.referenceMonth)} · Saldo:{' '}
                  <strong>{formatBRL(Number(payModalInvoice.remainingAmount))}</strong> · Vence {formatShortDate(payModalInvoice.dueDate)}
                </p>
              </div>
              <button type="button" onClick={() => setPayModalInvoice(null)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"><X size={18} /></button>
            </div>

            {payErr && <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">{payErr}</div>}

            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setPayAmountInput(Number(payModalInvoice.remainingAmount).toFixed(2))} className="samsung-btn-outline px-3 py-1.5 text-[11px] font-semibold cursor-pointer">
                Total ({formatBRL(Number(payModalInvoice.remainingAmount))})
              </button>
              {payModalInvoice.status !== 'FUTURE' && Number(payModalInvoice.minimumPayment) > 0 && (
                <button type="button" onClick={() => setPayAmountInput(Number(payModalInvoice.minimumPayment).toFixed(2))} className="samsung-btn-outline px-3 py-1.5 text-[11px] font-semibold cursor-pointer">
                  Mínimo 15% ({formatBRL(Number(payModalInvoice.minimumPayment))})
                </button>
              )}
              <button type="button" onClick={() => setPayAmountInput((Number(payModalInvoice.remainingAmount) / 2).toFixed(2))} className="samsung-btn-outline px-3 py-1.5 text-[11px] font-semibold cursor-pointer">
                50% ({formatBRL(Number(payModalInvoice.remainingAmount) / 2)})
              </button>
            </div>

            <form onSubmit={handlePreparePayInvoice} className="space-y-3.5">
              <div>
                <label className="block text-[12px] font-semibold text-(--sw-text-secondary) mb-1">Valor que deseja pagar agora (R$)</label>
                <input type="number" step="0.01" min="0.01" required value={payAmountInput} onChange={(e) => setPayAmountInput(e.target.value)} className="w-full sw-input rounded-2xl px-4 py-3 text-[15px] font-bold tabular-nums" />
              </div>

              {Number.isFinite(payNumeric) && payNumeric > Number(payModalInvoice.remainingAmount) ? (
                <div className="p-3.5 rounded-2xl sw-alert-success text-[12px] space-y-1 tabular-nums">
                  <p className="font-bold flex items-center gap-1.5">
                    <CheckCircle2 size={14} /> Pagamento a maior · Crédito na próxima fatura
                  </p>
                  <p>
                    Esta fatura será quitada integralmente e o excedente de{' '}
                    <strong>{formatBRL(payNumeric - Number(payModalInvoice.remainingAmount))}</strong> ficará como{' '}
                    <strong>saldo credor negativo</strong> abatendo suas próximas compras automaticamente.
                  </p>
                </div>
              ) : !isPayPastDue && payRemainingAfter > 0 ? (
                <div className="p-3.5 rounded-2xl bg-(--sw-blue-soft) text-(--sw-blue) text-[12px] space-y-1 tabular-nums">
                  <p className="font-bold flex items-center gap-1.5">
                    <Info size={14} /> Pagamento antecipado / antes do vencimento
                  </p>
                  <p>
                    Este valor será abatido da sua fatura <strong>sem gerar atraso nem encargos</strong>. Ainda restarão{' '}
                    <strong>{formatBRL(payRemainingAfter)}</strong> para complementar até o vencimento ({formatShortDate(payModalInvoice.dueDate)}).
                  </p>
                </div>
              ) : isPayBelowMinAfterDue ? (
                <div className="p-3.5 rounded-2xl sw-alert-danger text-[12px] space-y-1 tabular-nums">
                  <p className="font-bold flex items-center gap-1.5">
                    <AlertTriangle size={14} /> Fatura vencida · Valor abaixo do mínimo ({formatBRL(Number(payModalInvoice.minimumPayment))})
                  </p>
                  <p>
                    Você pode pagar este valor, mas <strong>a fatura continuará em atraso</strong>, incidindo multa de 2%, mora de 1% a.m., rotativo e IOF (teto legal de 100%).
                  </p>
                </div>
              ) : (
                isPayPastDue &&
                payRemainingAfter > 0 && (
                  <div className="p-3.5 rounded-2xl sw-alert-warning text-[12px] space-y-1 tabular-nums">
                    <p className="font-bold">Pagamento parcial pós-vencimento (Rotativo)</p>
                    <p>
                      Restam <strong>{formatBRL(payRemainingAfter)}</strong> no rotativo ({(Number(payModalInvoice.monthlyInterestRate) * 100).toFixed(2)}% a.m.). Juros estimado:{' '}
                      <strong>{formatBRL(payEstimatedInterest)}</strong> + IOF.
                    </p>
                  </div>
                )
              )}

              <button type="submit" className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer">
                Confirmar pagamento
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL AJUSTAR LIMITE & VENCIMENTO */}
      {editOpen && card && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/55 backdrop-blur-[2px] p-4 flex items-start sm:items-center justify-center">
          <div className="samsung-card sw-modal-in w-full max-w-md p-7 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-bold text-(--sw-text)">Ajustar limite e vencimento</h2>
              <button type="button" onClick={() => setEditOpen(false)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"><X size={18} /></button>
            </div>
            {editErr && <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">{editErr}</div>}
            <form onSubmit={handleSaveBilling} className="space-y-4">
              <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-(--sw-text-secondary)">Limite desejado</span>
                  <span className="text-[20px] font-bold text-(--sw-blue) tabular-nums">{formatBRL(editLimit)}</span>
                </div>
                <input type="range" min={sliderMin} max={preApproved} step={50} value={Math.min(preApproved, Math.max(sliderMin, editLimit))} onChange={(e) => setEditLimit(Number(e.target.value))} className="sw-slider" />
                <div className="flex justify-between text-[11px] text-(--sw-text-muted) tabular-nums">
                  <span>Mín: {formatBRL(sliderMin)}</span>
                  <span>Máx aprovado: {formatBRL(preApproved)}</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Valor exato (R$)</label>
                  <input type="number" min={sliderMin} max={card.external ? undefined : preApproved} step="1" required value={editLimit} onChange={(e) => setEditLimit(Number(e.target.value))} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] tabular-nums" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Vencimento (1–28)</label>
                  <input type="number" min={1} max={28} required value={editDueDay} onChange={(e) => setEditDueDay(e.target.value)} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] tabular-nums" />
                </div>
              </div>
              <button type="submit" disabled={editBusy} className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer disabled:opacity-50">{editBusy ? 'Salvando...' : 'Salvar ajustes'}</button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CRIAR VIRTUAL */}
      {virtOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/55 backdrop-blur-[2px] p-4 flex items-start sm:items-center justify-center">
          <div className="samsung-card sw-modal-in w-full max-w-md p-7 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[18px] font-bold text-(--sw-text)">Novo cartão virtual</h2>
                <p className="text-[12px] text-(--sw-text-muted)">Limite máximo: {formatBRL(limit)}.</p>
              </div>
              <button type="button" onClick={() => setVirtOpen(false)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"><X size={18} /></button>
            </div>
            {virtErr && <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">{virtErr}</div>}
            <form onSubmit={handlePrepareCreateVirtual} className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setVirtMode('TEMPORARY_24H')} className={`p-3 rounded-2xl border text-left cursor-pointer ${virtMode === 'TEMPORARY_24H' ? 'border-(--sw-blue) bg-(--sw-blue-soft)' : 'border-(--sw-border) bg-(--sw-surface-muted)'}`}>
                  <p className="text-[12px] font-bold text-(--sw-text)">Temporário 24h</p>
                  <p className="text-[10px] text-(--sw-text-secondary)">Expira automaticamente em 24h</p>
                </button>
                <button type="button" onClick={() => setVirtMode('RECURRING')} className={`p-3 rounded-2xl border text-left cursor-pointer ${virtMode === 'RECURRING' ? 'border-(--sw-blue) bg-(--sw-blue-soft)' : 'border-(--sw-border) bg-(--sw-surface-muted)'}`}>
                  <p className="text-[12px] font-bold text-(--sw-text)">Recorrente</p>
                  <p className="text-[10px] text-(--sw-text-secondary)">Ideal para assinaturas e apps</p>
                </button>
              </div>
              <input type="text" value={virtNick} onChange={(e) => setVirtNick(e.target.value)} placeholder="Apelido (ex.: Streaming, Viagem)" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
              {!isDebitOnly && limit >= 50 && (
                <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-2.5">
                  <div className="flex justify-between">
                    <span className="text-[12px] font-semibold text-(--sw-text-secondary)">Limite deste virtual</span>
                    <span className="text-[16px] font-bold text-(--sw-blue) tabular-nums">{formatBRL(virtLimit)}</span>
                  </div>
                  <input type="range" min={minSliderLimit(limit)} max={limit} step={50} value={Math.min(limit, Math.max(minSliderLimit(limit), virtLimit))} onChange={(e) => setVirtLimit(Number(e.target.value))} className="sw-slider" />
                </div>
              )}
              <button type="submit" className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer">Criar cartão virtual</button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CONTESTAR COMPRA */}
      {disputePurchase && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/55 backdrop-blur-[2px] p-4 flex items-start sm:items-center justify-center">
          <div className="samsung-card sw-modal-in w-full max-w-md p-7 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-bold text-(--sw-text)">Contestar compra</h2>
              <button type="button" onClick={() => setDisputePurchase(null)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"><X size={18} /></button>
            </div>
            <p className="text-[12px] text-(--sw-text-secondary)"><strong>{disputePurchase.merchantName}</strong> · {formatBRL(disputePurchase.totalAmount)}</p>
            {disputeErr && <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">{disputeErr}</div>}
            <form onSubmit={handlePrepareDispute} className="space-y-3">
              <textarea rows={3} required value={disputeReason} onChange={(e) => setDisputeReason(e.target.value)} placeholder="Motivo da contestação..." className="w-full sw-input rounded-2xl p-3.5 text-[13px]" />
              <button type="submit" className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer">Enviar contestação</button>
            </form>
          </div>
        </div>
      )}

      <AuthStepUpModal
        open={pendingAuth !== null}
        title={
          pendingAuth?.type === 'reveal'
            ? pendingAuth.title
            : pendingAuth?.type === 'payInvoice'
            ? 'Autorizar pagamento de fatura'
            : pendingAuth?.type === 'disputePurchase'
            ? 'Autorizar abertura de contestação'
            : 'Autorizar criação de cartão virtual'
        }
        busy={authBusy}
        error={authErr}
        onClose={() => { setPendingAuth(null); setAuthErr(''); }}
        onConfirm={handleConfirmStepUp}
      />
    </div>
  );
}
