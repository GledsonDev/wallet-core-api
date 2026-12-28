'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  Flag,
  History,
  Landmark,
  Lock,
  Package,
  ReceiptText,
  RefreshCw,
  Send,
  Shield,
  TrendingUp,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLoader } from '@/components/SamsungLoader';
import { SamsungLogo } from '@/components/SamsungLogo';
import { VisaLogo } from '@/components/VisaLogo';
import { MiniAreaChart } from '@/components/MiniAreaChart';
import { cardGradient, tierLabel } from '@/lib/cardTiers';

interface HomeCardSummary {
  id: string;
  nickname?: string;
  brand?: string;
  tier?: string;
  external?: boolean;
  issuerName?: string;
  cardNumberMasked?: string;
  holderName?: string;
  status?: string;
  deliveryStatus?: string;
  trackingCode?: string;
  dueDay?: number | null;
  creditLimit: number;
  usedLimit: number;
  availableLimit: number;
  hasClosedInvoice: boolean;
  closedInvoiceMonth?: string;
  closedInvoiceTotal?: number;
  closedInvoiceDueDate?: string;
  closedInvoiceOverdue?: boolean;
  openInvoiceMonth?: string;
  openInvoiceTotal?: number;
}

interface HomeInvestmentItem {
  id: string;
  productName: string;
  issuer: string;
  assetClass: string;
  grossValue: number;
  netValue: number;
  annualYieldRate: number;
  monthlySeries: { label: string; value: number }[];
}

interface ClosedHighlight {
  cardId: string;
  cardTitle: string;
  cardNumberMasked: string;
  referenceMonth: string;
  remainingAmount: number;
  minimumPayment: number;
  dueDate: string;
  overdue: boolean;
  itemsCount: number;
}

interface OverviewResponse {
  ownerName: string;
  balance: number;
  blockedBalance: number;
  rewardsPoints: number;
  daysOverdue: number;
  openDisputesCount: number;
  closedInvoicesHighlight: ClosedHighlight[];
  cards: {
    count: number;
    totalLimit: number;
    totalUsed: number;
    totalAvailable: number;
    currentInvoicesTotal: number;
    closedInvoicesTotal: number;
    items: HomeCardSummary[];
  };
  credit: {
    creditScore: number;
    scoreBand: string;
    overdraftEnabled: boolean;
    overdraftEligible: boolean;
    overdraftPreApproved: number;
    overdraftLimit: number;
    overdraftUsed: number;
    overdraftAvailable: number;
    activeContractsCount: number;
    totalDebtBalance: number;
    totalBankAvailable: number;
    creditBlockedByDelinquency: boolean;
  };
  investments: {
    investorProfile?: string | null;
    totalValue: number;
    totalNetValue: number;
    fixedIncomeTotal: number;
    variableIncomeTotal: number;
    investbackTotal: number;
    cdbLimitTotal: number;
    positionsCount: number;
    items: HomeInvestmentItem[];
  };
  insurances: {
    activeCount: number;
    totalMonthlyPremium: number;
    totalCoverage: number;
  };
}

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

function formatShortDate(raw?: string) {
  if (!raw) return '—';
  const d = new Date(raw.length === 10 ? `${raw}T12:00:00` : raw);
  return Number.isNaN(d.getTime())
    ? raw
    : new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

function formatMonth(ym?: string) {
  if (!ym || !ym.includes('-')) return ym || '—';
  const [y, m] = ym.split('-');
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(
    new Date(Number(y), Number(m) - 1, 1)
  );
}

export default function HomePage() {
  const router = useRouter();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [hideValues, setHideValues] = useState(false);
  const [cardIdx, setCardIdx] = useState(0);
  const [invIdx, setInvIdx] = useState(0);

  async function loadOverview() {
    setLoading(true);
    try {
      const res = await api.get<OverviewResponse>('/accounts/overview');
      setData(res.data);
      setCardIdx((prev) => {
        const len = res.data?.cards?.items?.length || 0;
        return len === 0 ? 0 : Math.min(prev, len - 1);
      });
      setInvIdx((prev) => {
        const len = res.data?.investments?.items?.length || 0;
        return len === 0 ? 0 : Math.min(prev, len - 1);
      });
    } catch (err: any) {
      if (err.response?.status === 401) router.replace('/login');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!localStorage.getItem('wallet_token')) {
      router.replace('/login');
      return;
    }
    loadOverview();
  }, [router]);

  const show = (val: number) => (hideValues ? 'R$ •••••' : formatBRL(val));
  const firstName = data?.ownerName?.trim().split(/\s+/)[0] || 'Cliente';
  const cardList = data?.cards?.items || [];
  const activeCard = cardList[cardIdx] || null;
  const invList = data?.investments?.items || [];
  const activeInv = invList[invIdx] || null;

  const totalUsedPct =
    data && data.cards.totalLimit > 0
      ? Math.min(100, Math.round((data.cards.totalUsed / data.cards.totalLimit) * 100))
      : 0;

  return (
    <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-6 sw-fade-in">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-wider text-(--sw-blue)">
            Banco Samsung
          </p>
          <h1 className="text-[28px] lg:text-[32px] font-bold tracking-tight text-(--sw-text)">
            Olá, {firstName}
          </h1>
          <p className="text-[13px] text-(--sw-text-secondary)">
            Acompanhe sua conta, cartões, investimentos e proteções em um só lugar.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setHideValues((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 samsung-btn-outline text-[12.5px] font-semibold cursor-pointer"
          >
            {hideValues ? <Eye size={15} /> : <EyeOff size={15} />}
            {hideValues ? 'Mostrar valores' : 'Ocultar'}
          </button>
          <button
            type="button"
            onClick={loadOverview}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 samsung-btn-outline text-[12.5px] font-semibold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Atualizar
          </button>
        </div>
      </header>

      {loading || !data ? (
        <div className="samsung-card py-16">
          <SamsungLoader label="Carregando sua conta..." />
        </div>
      ) : (
        <>
          {/* DESTAQUE DE FATURA FECHADA / VENCIDA */}
          {data.closedInvoicesHighlight && data.closedInvoicesHighlight.length > 0 && (
            <section className="space-y-3">
              {data.closedInvoicesHighlight.map((hl) => (
                <div
                  key={`${hl.cardId}-${hl.referenceMonth}`}
                  className={`rounded-3xl p-5 border flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    hl.overdue
                      ? 'sw-alert-danger border-(--sw-danger)'
                      : 'bg-(--sw-blue-soft) border-(--sw-blue)/30 text-(--sw-text)'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${hl.overdue ? 'bg-(--sw-danger) text-white' : 'bg-(--sw-blue) text-white'}`}>
                      <ReceiptText size={19} />
                    </span>
                    <div className="space-y-0.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider">
                        {hl.overdue ? 'Fatura em atraso' : 'Fatura fechada pronta para pagamento'}
                      </p>
                      <h2 className="text-[16px] font-bold capitalize">
                        {hl.cardTitle} ({hl.cardNumberMasked}) · {formatMonth(hl.referenceMonth)}
                      </h2>
                      <p className="text-[12.5px] opacity-85 tabular-nums">
                        Vencimento: <strong>{formatShortDate(hl.dueDate)}</strong> · Mínimo: <strong>{show(hl.minimumPayment)}</strong> · {hl.itemsCount} compra(s)
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 self-end lg:self-center">
                    <div className="text-right">
                      <p className="text-[10px] uppercase font-semibold opacity-75">Valor da fatura</p>
                      <p className="text-[24px] font-extrabold tabular-nums">{show(hl.remainingAmount)}</p>
                    </div>
                    <Link href={`/cards/${hl.cardId}`} className="samsung-btn-blue px-5 py-2.5 text-[13px] font-semibold whitespace-nowrap">
                      Pagar e ver compras
                    </Link>
                  </div>
                </div>
              ))}
            </section>
          )}

          {data.credit.creditBlockedByDelinquency && (
            <div className="p-4 rounded-2xl sw-alert-danger text-[13px] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle size={18} className="shrink-0" />
                <span>Há pendências em aberto na sua conta. Regularize para restabelecer suas linhas de crédito.</span>
              </div>
              <Link href="/credit" className="shrink-0 font-bold underline">Ver crédito</Link>
            </div>
          )}

          {/* CONTA CORRENTE */}
          <section className="samsung-card sw-card-enter sw-stagger-1 p-6 lg:p-7">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-(--sw-text-muted)">
                  Saldo em conta
                </p>
                <p className={`text-[36px] font-extrabold tracking-tight tabular-nums ${Number(data.balance) < 0 ? 'text-(--sw-danger)' : 'text-(--sw-text)'}`}>
                  {show(data.balance)}
                </p>
                <div className="flex flex-wrap items-center gap-3 text-[12px] text-(--sw-text-secondary) tabular-nums pt-1">
                  {Number(data.blockedBalance) > 0 && (
                    <Link href="/disputes" className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-(--sw-warning-bg) text-(--sw-warning) font-semibold">
                      <Lock size={12} /> Bloqueado em contestação: {show(data.blockedBalance)}
                    </Link>
                  )}

                  {data.credit.overdraftEnabled ? (
                    <span>
                      Cheque Especial:{' '}
                      <strong className="text-(--sw-text)">
                        {show(data.credit.overdraftAvailable)} disponível
                        {data.credit.overdraftUsed > 0 && (
                          <span className="text-(--sw-danger)"> ({show(data.credit.overdraftUsed)} em uso)</span>
                        )}
                      </strong>
                    </span>
                  ) : data.credit.overdraftEligible ? (
                    <Link href="/credit" className="text-(--sw-blue) font-semibold hover:underline">
                      Cheque Especial disponível até {show(data.credit.overdraftPreApproved)}
                    </Link>
                  ) : null}

                  <Link href="/cards?tab=passes" className="inline-flex items-center gap-1 text-(--sw-blue) font-semibold hover:underline">
                    <Award size={13} /> {data.rewardsPoints.toLocaleString('pt-BR')} pts Samsung Rewards
                  </Link>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <Link href="/transfers" className="samsung-btn-blue inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-semibold">
                  <Send size={14} /> Transferir
                </Link>
                <Link href="/pix" className="samsung-btn-outline inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold">
                  Chaves e QR Pix
                </Link>
                <Link href="/investments" className="samsung-btn-outline inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold">
                  <TrendingUp size={14} /> Investir
                </Link>
                <Link href="/extract" className="samsung-btn-outline inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold">
                  <History size={14} /> Extrato
                </Link>
              </div>
            </div>
          </section>

          {/* GRID 12 COLUNAS: CARTÕES BANCO SAMSUNG + INVESTIMENTOS (COM GRÁFICO E CARROSSEL) */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* COLUNA ESQUERDA (7 cols): CARTÕES BANCO SAMSUNG (SEM EXTERNOS) */}
            <div className="xl:col-span-7 samsung-card sw-card-enter sw-stagger-2 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CreditCard size={19} className="text-(--sw-blue)" />
                  <h2 className="text-[17px] font-bold text-(--sw-text)">
                    Cartões Banco Samsung ({cardList.length})
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  {cardList.length > 1 && (
                    <div className="inline-flex items-center gap-1 bg-(--sw-surface-muted) rounded-full p-1">
                      <button
                        type="button"
                        onClick={() => setCardIdx((i) => (i - 1 + cardList.length) % cardList.length)}
                        className="p-1.5 rounded-full hover:bg-(--sw-surface-hover) cursor-pointer"
                        aria-label="Cartão anterior"
                      >
                        <ChevronLeft size={15} />
                      </button>
                      <span className="text-[11px] font-bold px-2 tabular-nums text-(--sw-text-secondary)">
                        {cardIdx + 1} / {cardList.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCardIdx((i) => (i + 1) % cardList.length)}
                        className="p-1.5 rounded-full hover:bg-(--sw-surface-hover) cursor-pointer"
                        aria-label="Próximo cartão"
                      >
                        <ChevronRight size={15} />
                      </button>
                    </div>
                  )}
                  <Link href="/cards" className="samsung-btn-outline px-3.5 py-1.5 text-[12px] font-semibold">
                    Ver carteira
                  </Link>
                </div>
              </div>

              {activeCard ? (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                  <Link
                    key={activeCard.id}
                    href={`/cards/${activeCard.id}`}
                    className={`md:col-span-6 rounded-2xl p-5 text-white flex flex-col justify-between min-h-44 sw-card-lift sw-card-enter ${cardGradient(activeCard)}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <SamsungLogo variant="white" className="h-3 w-auto" />
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-white/15">
                        {activeCard.deliveryStatus && activeCard.deliveryStatus !== 'ACTIVATED'
                          ? 'Em entrega'
                          : activeCard.hasClosedInvoice
                          ? 'Fatura fechada'
                          : tierLabel(activeCard.tier, false)}
                      </span>
                    </div>

                    <div className="my-3 space-y-1">
                      <p className="font-mono text-[14.5px] font-semibold tracking-[0.11em] tabular-nums">
                        {activeCard.cardNumberMasked}
                      </p>
                      <p className="text-[11px] text-white/80 truncate">
                        {activeCard.nickname || `Visa ${tierLabel(activeCard.tier, false)}`}
                      </p>
                    </div>

                    <div className="flex items-end justify-between text-[11px]">
                      <span className="truncate font-semibold">{activeCard.holderName || 'TITULAR'}</span>
                      <VisaLogo variant="white" className="h-3 w-auto" />
                    </div>
                  </Link>

                  <div className="md:col-span-6 space-y-3.5 tabular-nums">
                    {activeCard.deliveryStatus && activeCard.deliveryStatus !== 'ACTIVATED' && (
                      <div className="p-2.5 rounded-xl bg-(--sw-blue-soft) text-(--sw-blue) text-[11.5px] flex items-center gap-2 font-semibold">
                        <Package size={14} className="shrink-0" />
                        <span>Rastreio {activeCard.trackingCode} · Aguardando entrega/ativação</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[11px] font-semibold uppercase text-(--sw-text-muted)">
                          {activeCard.hasClosedInvoice ? 'Fatura fechada' : 'Fatura atual'}
                        </p>
                        <p className={`text-[24px] font-extrabold ${activeCard.hasClosedInvoice ? 'text-(--sw-danger)' : 'text-(--sw-blue)'}`}>
                          {show(activeCard.hasClosedInvoice ? Number(activeCard.closedInvoiceTotal ?? 0) : Number(activeCard.openInvoiceTotal ?? 0))}
                        </p>
                      </div>
                      {activeCard.hasClosedInvoice && (
                        <div className="text-right">
                          <p className="text-[10px] uppercase text-(--sw-text-muted)">Fatura aberta</p>
                          <p className="text-[13px] font-bold text-(--sw-text)">{show(Number(activeCard.openInvoiceTotal ?? 0))}</p>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-[11.5px] text-(--sw-text-secondary)">
                        <span>
                          Disponível:{' '}
                          <strong className={activeCard.availableLimit < 0 ? 'text-(--sw-danger)' : 'text-(--sw-success)'}>
                            {show(activeCard.availableLimit)}
                          </strong>
                        </span>
                        <span>Limite: <strong className="text-(--sw-text)">{show(activeCard.creditLimit)}</strong></span>
                      </div>
                      <div className="h-2.5 rounded-full bg-(--sw-surface-muted) overflow-hidden">
                        <div
                          className={`h-full rounded-full sw-bar-grow ${activeCard.availableLimit < 0 ? 'bg-(--sw-danger)' : 'bg-(--sw-blue)'}`}
                          style={{
                            width: `${activeCard.creditLimit > 0 ? Math.min(100, Math.round((activeCard.usedLimit / activeCard.creditLimit) * 100)) : 0}%`,
                          }}
                        />
                      </div>
                      <p className="text-[11px] text-(--sw-text-muted)">
                        Utilizado: {show(activeCard.usedLimit)}{activeCard.dueDay ? ` · Vence dia ${activeCard.dueDay}` : ''}
                      </p>
                    </div>

                    <Link href={`/cards/${activeCard.id}`} className="block text-center samsung-btn-blue py-2 text-[12px] font-semibold">
                      {activeCard.hasClosedInvoice ? 'Pagar fatura fechada' : 'Ver fatura e detalhes'}
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-(--sw-surface-muted) p-8 text-center space-y-3">
                  <p className="text-[13px] text-(--sw-text-secondary)">Você ainda não possui um cartão Banco Samsung.</p>
                  <Link href="/cards" className="samsung-btn-blue inline-block px-5 py-2 text-[12.5px] font-semibold">
                    Pedir cartão Visa
                  </Link>
                </div>
              )}

              {/* CONSOLIDADO LOGO ABAIXO */}
              <div className="pt-4 border-t border-(--sw-border) space-y-3">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-bold text-(--sw-text)">Total de todos os cartões Banco Samsung ({data.cards.count})</span>
                  <span className="text-(--sw-text-muted) tabular-nums">{totalUsedPct}% utilizado</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                  <div className="rounded-2xl bg-(--sw-surface-muted) p-3.5">
                    <p className="text-[10.5px] uppercase font-semibold text-(--sw-text-muted)">Limite total</p>
                    <p className="text-[16px] font-bold text-(--sw-text) mt-0.5">{show(data.cards.totalLimit)}</p>
                  </div>
                  <div className="rounded-2xl bg-(--sw-surface-muted) p-3.5">
                    <p className="text-[10.5px] uppercase font-semibold text-(--sw-text-muted)">Utilizado total</p>
                    <p className="text-[16px] font-bold text-(--sw-text) mt-0.5">{show(data.cards.totalUsed)}</p>
                  </div>
                  <div className="rounded-2xl bg-(--sw-surface-muted) p-3.5">
                    <p className="text-[10.5px] uppercase font-semibold text-(--sw-text-muted)">Disponível</p>
                    <p className={`text-[16px] font-bold mt-0.5 ${data.cards.totalAvailable < 0 ? 'text-(--sw-danger)' : 'text-(--sw-success)'}`}>
                      {show(data.cards.totalAvailable)}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-(--sw-surface-muted) p-3.5">
                    <p className="text-[10.5px] uppercase font-semibold text-(--sw-text-muted)">Total faturas</p>
                    <p className="text-[16px] font-bold text-(--sw-blue) mt-0.5">
                      {show(Number(data.cards.closedInvoicesTotal || 0) + Number(data.cards.currentInvoicesTotal || 0))}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* COLUNA DIREITA (5 cols): INVESTIMENTOS COM GRÁFICO + CARROSSEL + CRÉDITO + SEGUROS */}
            <div className="xl:col-span-5 space-y-5">
              {/* INVESTIMENTOS COM GRÁFICO E SELETOR RÁPIDO */}
              <div className="samsung-card sw-card-enter sw-stagger-3 p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <Link href="/investments" className="inline-flex items-center gap-2 text-[15px] font-bold text-(--sw-text) hover:text-(--sw-blue)">
                    <TrendingUp size={18} className="text-(--sw-blue)" /> Investimentos ({invList.length})
                  </Link>
                  <div className="flex items-center gap-2">
                    {invList.length > 1 && (
                      <div className="inline-flex items-center gap-1 bg-(--sw-surface-muted) rounded-full p-0.5">
                        <button
                          type="button"
                          onClick={() => setInvIdx((i) => (i - 1 + invList.length) % invList.length)}
                          className="p-1 rounded-full hover:bg-(--sw-surface-hover) cursor-pointer"
                          aria-label="Investimento anterior"
                        >
                          <ChevronLeft size={14} />
                        </button>
                        <span className="text-[10.5px] font-bold px-1.5 tabular-nums text-(--sw-text-secondary)">
                          {invIdx + 1}/{invList.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => setInvIdx((i) => (i + 1) % invList.length)}
                          className="p-1 rounded-full hover:bg-(--sw-surface-hover) cursor-pointer"
                          aria-label="Próximo investimento"
                        >
                          <ChevronRight size={14} />
                        </button>
                      </div>
                    )}
                    <Link href="/investments" className="text-[12px] font-semibold text-(--sw-blue) hover:underline">
                      Ver carteira
                    </Link>
                  </div>
                </div>

                {activeInv ? (
                  <div className="space-y-3">
                    <div className="flex items-end justify-between gap-2 tabular-nums">
                      <div className="min-w-0">
                        <p className="text-[11px] text-(--sw-text-muted) truncate">{activeInv.issuer}</p>
                        <p className="text-[14px] font-bold text-(--sw-text) truncate">{activeInv.productName}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[18px] font-extrabold text-(--sw-blue)">{show(activeInv.grossValue)}</p>
                        <p className="text-[10.5px] text-(--sw-text-muted)">Líq. est.: {show(activeInv.netValue)}</p>
                      </div>
                    </div>

                    {!hideValues && activeInv.monthlySeries && activeInv.monthlySeries.length > 1 && (
                      <MiniAreaChart points={activeInv.monthlySeries} height={92} showLabels={false} />
                    )}

                    <div className="flex items-center justify-between text-[11.5px] text-(--sw-text-secondary) pt-2 border-t border-(--sw-border) tabular-nums">
                      <span>Patrimônio total: <strong className="text-(--sw-text)">{show(data.investments.totalValue)}</strong></span>
                      {data.investments.investorProfile && (
                        <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-(--sw-blue-soft) text-(--sw-blue)">
                          Perfil {data.investments.investorProfile}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <p className="text-[12.5px] text-(--sw-text-secondary)">
                      Comece a investir em Renda Fixa, Fundos ou Renda Variável a partir de R$ 50,00.
                    </p>
                    <Link href="/investments" className="samsung-btn-outline inline-block px-4 py-2 text-[12px] font-semibold">
                      Explorar investimentos
                    </Link>
                  </div>
                )}
              </div>

              {/* CRÉDITO & SEGUROS LADO A LADO */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Link href="/credit" className="samsung-card sw-card-lift p-5 space-y-2.5 block">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[14px] font-bold text-(--sw-text)">
                      <Landmark size={16} className="text-(--sw-blue)" /> Crédito
                    </span>
                    <ArrowUpRight size={15} className="text-(--sw-text-muted)" />
                  </div>
                  <p className="text-[11px] text-(--sw-text-muted)">Disponível no banco</p>
                  <p className="text-[20px] font-bold text-(--sw-success) tabular-nums">{show(data.credit.totalBankAvailable)}</p>
                  <p className="text-[11px] text-(--sw-text-secondary)">
                    Momento: <strong>{data.credit.scoreBand}</strong> ({data.credit.creditScore})
                  </p>
                </Link>

                <Link href="/services" className="samsung-card sw-card-lift p-5 space-y-2.5 block">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[14px] font-bold text-(--sw-text)">
                      <Shield size={16} className="text-(--sw-blue)" /> Seguros
                    </span>
                    <ArrowUpRight size={15} className="text-(--sw-text-muted)" />
                  </div>
                  <p className="text-[11px] text-(--sw-text-muted)">Apólices ativas</p>
                  <p className="text-[20px] font-bold text-(--sw-text) tabular-nums">{data.insurances.activeCount}</p>
                  <p className="text-[11px] text-(--sw-text-secondary) tabular-nums">
                    Cobertura: <strong>{show(data.insurances.totalCoverage)}</strong>
                  </p>
                </Link>
              </div>

              {data.openDisputesCount > 0 && (
                <Link href="/disputes" className="samsung-card sw-card-lift p-4 flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-(--sw-text)">
                    <Flag size={16} className="text-(--sw-warning)" />
                    Você tem {data.openDisputesCount} contestação(ões) em andamento
                  </span>
                  <span className="text-[12px] font-bold text-(--sw-blue)">Acompanhar</span>
                </Link>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
