'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  CreditCard,
  Info,
  Lock,
  PieChart,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLoader } from '@/components/SamsungLoader';
import { AuthStepUpModal } from '@/components/AuthStepUpModal';
import { MiniAreaChart } from '@/components/MiniAreaChart';

interface CompositionSlice {
  label: string;
  percent: number;
  color: string;
}

interface ChartPoint {
  label: string;
  value: number;
}

interface CatalogItem {
  productCode: string;
  productName: string;
  issuer: string;
  guarantee: string;
  assetClass: string;
  recommendedProfile: string;
  riskLevel: string;
  riskScale: number;
  indexer: string;
  liquidity: string;
  redemptionRule: string;
  settlementDays: number;
  lockupDays: number;
  maturityMonths: number;
  minRedemption: number;
  cutoffTime: string;
  adminFee: string;
  taxRegime: string;
  taxDetails: string;
  taxExempt: boolean;
  iofApplicable: boolean;
  annualYieldRate: number;
  minApplication: number;
  description: string;
  pastPerformanceDisclaimer?: string | null;
  composition: CompositionSlice[];
}

interface PositionDetail {
  id: string;
  assetClass: string;
  productCode: string;
  productName: string;
  issuer: string;
  guarantee: string;
  riskLevel: string;
  riskScale: number;
  liquidity: string;
  redemptionRule: string;
  redemptionAllowed: boolean;
  redemptionBlockedReason?: string | null;
  unlockDate?: string | null;
  maturityDate?: string | null;
  minRedemption: number;
  maxRedeemableAmount: number;
  adminFee: string;
  taxRegime: string;
  investedAmount: number;
  grossValue: number;
  grossProfit: number;
  iofRatePercent: number;
  iofAmount: number;
  irRatePercent: number;
  irAmount: number;
  netValue: number;
  annualYieldRate: number;
  daysHeld: number;
  linkedCardId?: string | null;
  grantedLimitAmount?: number;
  pastPerformanceDisclaimer?: string | null;
  composition: CompositionSlice[];
  dailySeries: ChartPoint[];
  monthlySeries: ChartPoint[];
  annualSeries: ChartPoint[];
}

interface PendingRedemption {
  id: string;
  productCode: string;
  productName: string;
  grossAmount: number;
  iofAmount: number;
  irAmount: number;
  netAmount: number;
  liquidityLabel: string;
  expectedSettlementDate: string;
  status: string;
}

interface Portfolio {
  investorProfile?: string | null;
  investorProfileDescription: string;
  totalInvested: number;
  totalCurrentValue: number;
  totalNetValue: number;
  fixedIncomeTotal: number;
  variableIncomeTotal: number;
  investbackTotal: number;
  cdbLimitTotal: number;
  positions: PositionDetail[];
  pendingRedemptions: PendingRedemption[];
  catalog: CatalogItem[];
}

interface CardItem {
  id: string;
  nickname?: string;
  brand?: string;
  tier?: string;
  cardNumberMasked?: string;
  external?: boolean;
}

const SUITABILITY_QUESTIONS = [
  {
    q: '1. Qual é o seu principal objetivo ao investir?',
    options: [
      { score: 1, label: 'Preservar meu patrimônio com segurança e liquidez' },
      { score: 2, label: 'Equilibrar segurança com rentabilidade acima da poupança' },
      { score: 3, label: 'Maximizar o retorno no longo prazo, aceitando oscilações' },
    ],
  },
  {
    q: '2. Por quanto tempo você pretende deixar a maior parte dos recursos aplicada?',
    options: [
      { score: 1, label: 'Menos de 1 ano' },
      { score: 2, label: 'Entre 1 e 3 anos' },
      { score: 3, label: 'Acima de 3 anos' },
    ],
  },
  {
    q: '3. Se um investimento cair 10% em um mês de mercado agitado, o que você faria?',
    options: [
      { score: 1, label: 'Resgataria tudo para evitar novas perdas' },
      { score: 2, label: 'Manteria a aplicação e aguardaria recuperação' },
      { score: 3, label: 'Aproveitaria a queda para aportar mais' },
    ],
  },
  {
    q: '4. Qual é a sua experiência com produtos financeiros?',
    options: [
      { score: 1, label: 'Poupança, CDB ou Tesouro Direto' },
      { score: 2, label: 'Renda Fixa diversificada e Fundos Multimercado' },
      { score: 3, label: 'Ações, ETFs, Fundos Imobiliários e renda variável' },
    ],
  },
  {
    q: '5. Qual parcela da sua reserva financeira pode ficar sem liquidez imediata?',
    options: [
      { score: 1, label: 'Até 15% (preciso de acesso rápido)' },
      { score: 2, label: 'Entre 15% e 40%' },
      { score: 3, label: 'Mais de 40%' },
    ],
  },
];

const PROFILE_RANK: Record<string, number> = { CONSERVADOR: 1, MODERADO: 2, ARROJADO: 3 };

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

function formatDate(raw?: string | null) {
  if (!raw) return '—';
  const d = new Date(raw.length === 10 ? `${raw}T12:00:00` : raw);
  return Number.isNaN(d.getTime())
    ? raw
    : new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

function classLabel(cls: string) {
  switch (cls) {
    case 'FIXED_INCOME': return 'Renda Fixa';
    case 'VARIABLE_INCOME': return 'Renda Variável';
    case 'MULTIMARKET_INVESTBACK': return 'Fundo Multimercado';
    case 'CDB_CREDIT_LIMIT': return 'CDB Mais Limite';
    default: return cls;
  }
}

function liquidityBadge(rule: string) {
  switch (rule) {
    case 'DAILY_D0': return { label: 'Liquidez diária (D+0)', cls: 'bg-(--sw-success-bg) text-(--sw-success)' };
    case 'D_PLUS_1': return { label: 'Liquidação D+1 útil', cls: 'bg-(--sw-blue-soft) text-(--sw-blue)' };
    case 'D_PLUS_2': return { label: 'Liquidação D+2 úteis', cls: 'bg-(--sw-blue-soft) text-(--sw-blue)' };
    case 'LOCKED_CARENCIA': return { label: 'Carência 90 dias', cls: 'bg-(--sw-warning-bg) text-(--sw-warning)' };
    case 'AT_MATURITY': return { label: 'No vencimento', cls: 'bg-(--sw-warning-bg) text-(--sw-warning)' };
    default: return { label: rule, cls: 'bg-(--sw-surface-muted) text-(--sw-text-secondary)' };
  }
}

export default function InvestmentsPage() {
  const router = useRouter();
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [cards, setCards] = useState<CardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [selectedPosId, setSelectedPosId] = useState<string | null>(null);
  const [chartPeriod, setChartPeriod] = useState<'daily' | 'monthly' | 'annual'>('monthly');

  // Questionário Perfil do Investidor
  const [quizOpen, setQuizOpen] = useState(false);
  const [answers, setAnswers] = useState<number[]>([1, 1, 1, 1, 1]);
  const [quizBusy, setQuizBusy] = useState(false);

  // Modal Lâmina Completa + Aplicar
  const [applyItem, setApplyItem] = useState<CatalogItem | null>(null);
  const [applyAmount, setApplyAmount] = useState('1000');
  const [applyCardId, setApplyCardId] = useState('');
  const [cdbPreviewLimit, setCdbPreviewLimit] = useState<number>(0);
  const [applyErr, setApplyErr] = useState('');

  // Modal Resgate Individual (Parcial ou Total)
  const [redeemPos, setRedeemPos] = useState<PositionDetail | null>(null);
  const [redeemAmountInput, setRedeemAmountInput] = useState('');
  const [redeemErr, setRedeemErr] = useState('');

  const [pendingAction, setPendingAction] = useState<{ type: 'apply' } | { type: 'redeem' } | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authErr, setAuthErr] = useState('');

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [pRes, cRes] = await Promise.all([
        api.get<Portfolio>('/investments'),
        api.get<CardItem[]>('/cards'),
      ]);
      setPortfolio(pRes.data);
      if (pRes.data.positions?.length > 0) {
        setSelectedPosId((prev) =>
          prev && pRes.data.positions.some((x) => x.id === prev) ? prev : pRes.data.positions[0].id
        );
      } else {
        setSelectedPosId(null);
      }
      const samsungCards = (Array.isArray(cRes.data) ? cRes.data : []).filter((c) => !c.external);
      setCards(samsungCards);
      if (samsungCards.length > 0 && !applyCardId) setApplyCardId(samsungCards[0].id);
    } catch (err: any) {
      if (err.response?.status === 401) router.replace('/login');
      else setError('Não foi possível carregar sua carteira de investimentos.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!localStorage.getItem('wallet_token')) {
      router.replace('/login');
      return;
    }
    loadAll();
  }, [router]);

  useEffect(() => {
    if (!applyItem || applyItem.assetClass !== 'CDB_CREDIT_LIMIT') return;
    const val = Number(applyAmount.replace(',', '.'));
    if (!Number.isFinite(val) || val <= 0) {
      setCdbPreviewLimit(0);
      return;
    }
    const timer = setTimeout(() => {
      api
        .get<{ grantedLimit: number }>(`/investments/cdb-preview?amount=${val}`)
        .then((res) => setCdbPreviewLimit(Number(res.data?.grantedLimit || val)))
        .catch(() => setCdbPreviewLimit(val));
    }, 180);
    return () => clearTimeout(timer);
  }, [applyItem, applyAmount]);

  async function handleSaveQuiz(e: React.FormEvent) {
    e.preventDefault();
    setQuizBusy(true);
    try {
      const res = await api.post<{ message: string }>('/investments/profile', { answers });
      setQuizOpen(false);
      setNotice(res.data?.message || 'Perfil atualizado!');
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao salvar perfil.');
    } finally {
      setQuizBusy(false);
    }
  }

  function openRedeemModal(pos: PositionDetail) {
    setRedeemPos(pos);
    setRedeemErr('');
    setRedeemAmountInput(pos.redemptionAllowed ? Number(pos.maxRedeemableAmount).toFixed(2) : '');
  }

  function handlePrepareRedeem(e: React.FormEvent) {
    e.preventDefault();
    setRedeemErr('');
    if (!redeemPos) return;
    if (!redeemPos.redemptionAllowed) {
      setRedeemErr(redeemPos.redemptionBlockedReason || 'Resgate indisponível no momento.');
      return;
    }
    const val = Number(redeemAmountInput.replace(',', '.'));
    const maxVal = Number(redeemPos.maxRedeemableAmount);
    if (!Number.isFinite(val) || val <= 0 || val > maxVal) {
      setRedeemErr(`Informe um valor entre ${formatBRL(Math.min(redeemPos.minRedemption, maxVal))} e ${formatBRL(maxVal)}.`);
      return;
    }
    const isFull = Math.abs(redeemPos.grossValue - val) <= 0.01;
    if (!isFull && val < redeemPos.minRedemption) {
      setRedeemErr(`O resgate parcial mínimo para este produto é ${formatBRL(redeemPos.minRedemption)}.`);
      return;
    }
    setAuthErr('');
    setPendingAction({ type: 'redeem' });
  }

  async function handleConfirmAuth(creds: { password: string; stoken: string }) {
    if (!pendingAction) return;
    setAuthBusy(true);
    setAuthErr('');
    setNotice('');
    try {
      if (pendingAction.type === 'apply' && applyItem) {
        await api.post('/investments/apply', {
          productCode: applyItem.productCode,
          amount: Number(applyAmount.replace(',', '.')),
          linkedCardId: applyItem.assetClass === 'CDB_CREDIT_LIMIT' ? applyCardId : null,
          password: creds.password,
          stoken: creds.stoken,
        });
        setPendingAction(null);
        setApplyItem(null);
        setNotice(`Aplicação em ${applyItem.productName} confirmada!`);
        await loadAll();
      } else if (pendingAction.type === 'redeem' && redeemPos) {
        const val = Number(redeemAmountInput.replace(',', '.'));
        const res = await api.post<{ message: string }>(`/investments/${redeemPos.id}/redeem`, {
          amount: val,
          password: creds.password,
          stoken: creds.stoken,
        });
        setPendingAction(null);
        setRedeemPos(null);
        setNotice(res.data?.message || 'Resgate registrado.');
        await loadAll();
      }
    } catch (err: any) {
      setAuthErr(err.response?.data?.message || 'Não foi possível autorizar a operação.');
    } finally {
      setAuthBusy(false);
    }
  }

  const parsedApply = Number(applyAmount.replace(',', '.')) || 0;
  const focusedPos = portfolio?.positions.find((p) => p.id === selectedPosId) || portfolio?.positions[0] || null;
  const activeSeries = focusedPos
    ? chartPeriod === 'daily'
      ? focusedPos.dailySeries
      : chartPeriod === 'annual'
      ? focusedPos.annualSeries
      : focusedPos.monthlySeries
    : [];

  // Simulador ao vivo de 12 meses dentro da Lâmina do Produto
  const simGross12m = applyItem ? parsedApply * (1 + Number(applyItem.annualYieldRate)) : 0;
  const simProfit12m = Math.max(0, simGross12m - parsedApply);
  const simIrRate12m = applyItem
    ? applyItem.taxExempt
      ? 0
      : applyItem.assetClass === 'VARIABLE_INCOME'
      ? applyItem.productCode === 'FII_HGLG11'
        ? 0.2
        : 0.15
      : 0.2
    : 0;
  const simIr12m = simProfit12m * simIrRate12m;
  const simNet12m = simGross12m - simIr12m;
  const isProfileMismatch =
    Boolean(applyItem && portfolio?.investorProfile) &&
    (PROFILE_RANK[applyItem!.recommendedProfile] || 1) > (PROFILE_RANK[portfolio!.investorProfile!] || 1);

  // Prévia proporcional ao vivo no Modal de Resgate Individual
  const parsedRedeem = Number(redeemAmountInput.replace(',', '.')) || 0;
  const redeemRatio =
    redeemPos && redeemPos.grossValue > 0 ? Math.min(1, Math.max(0, parsedRedeem / redeemPos.grossValue)) : 0;
  const redeemIofEst = redeemPos ? redeemPos.iofAmount * redeemRatio : 0;
  const redeemIrEst = redeemPos ? redeemPos.irAmount * redeemRatio : 0;
  const redeemNetEst = Math.max(0, parsedRedeem - redeemIofEst - redeemIrEst);
  const redeemRemainingEst = redeemPos ? Math.max(0, redeemPos.grossValue - parsedRedeem) : 0;

  return (
    <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-6 sw-fade-in">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Link href="/" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-(--sw-text-secondary) hover:text-(--sw-text)">
            <ArrowLeft size={15} /> Voltar ao início
          </Link>
          <h1 className="text-[28px] lg:text-[32px] font-bold tracking-tight text-(--sw-text)">Investimentos</h1>
          <p className="text-[13px] text-(--sw-text-secondary)">
            Acompanhe rentabilidade, tributação (IR e IOF), regras de liquidez, composição e resgate parcial por investimento.
          </p>
        </div>
        <button type="button" onClick={loadAll} className="inline-flex items-center gap-2 px-4 py-2.5 samsung-btn-outline text-[13px] font-semibold cursor-pointer self-start">
          <RefreshCw size={15} /> Atualizar
        </button>
      </header>

      {notice && <div className="p-3.5 rounded-2xl sw-alert-success text-[13px] flex items-center gap-2"><CheckCircle2 size={16} /> <span>{notice}</span></div>}
      {error && <div className="p-3.5 rounded-2xl sw-alert-danger text-[13px] flex items-center gap-2"><AlertCircle size={16} /> <span>{error}</span></div>}

      {loading || !portfolio ? (
        <div className="samsung-card py-14"><SamsungLoader label="Carregando sua carteira..." /></div>
      ) : (
        <>
          {/* PERFIL DO INVESTIDOR (SUITABILITY) */}
          <section className="samsung-card sw-card-enter p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
                <Compass size={20} />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-(--sw-text-muted)">Perfil do Investidor</p>
                  {portfolio.investorProfile && (
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-(--sw-blue-soft) text-(--sw-blue)">
                      {portfolio.investorProfile}
                    </span>
                  )}
                </div>
                <p className="text-[13px] text-(--sw-text-secondary) mt-0.5">{portfolio.investorProfileDescription}</p>
              </div>
            </div>
            <button type="button" onClick={() => setQuizOpen(true)} className="samsung-btn-outline px-4 py-2.5 text-[12.5px] font-semibold cursor-pointer shrink-0 self-start md:self-center">
              {portfolio.investorProfile ? 'Refazer questionário' : 'Descobrir meu perfil'}
            </button>
          </section>

          {/* RESUMO PATRIMONIAL */}
          <section className="grid grid-cols-2 lg:grid-cols-6 gap-4 tabular-nums">
            <div className="samsung-card sw-card-enter sw-stagger-1 p-5">
              <p className="text-[10.5px] font-semibold uppercase text-(--sw-text-muted)">Saldo bruto</p>
              <p className="text-[20px] font-bold text-(--sw-blue) mt-1">{formatBRL(portfolio.totalCurrentValue)}</p>
            </div>
            <div className="samsung-card sw-card-enter sw-stagger-2 p-5">
              <p className="text-[10.5px] font-semibold uppercase text-(--sw-text-muted)">Líquido estimado</p>
              <p className="text-[20px] font-bold text-(--sw-success) mt-1">{formatBRL(portfolio.totalNetValue)}</p>
            </div>
            <div className="samsung-card sw-card-enter sw-stagger-3 p-5">
              <p className="text-[10.5px] font-semibold uppercase text-(--sw-text-muted)">Renda Fixa</p>
              <p className="text-[18px] font-bold text-(--sw-text) mt-1">{formatBRL(portfolio.fixedIncomeTotal)}</p>
            </div>
            <div className="samsung-card sw-card-enter sw-stagger-4 p-5">
              <p className="text-[10.5px] font-semibold uppercase text-(--sw-text-muted)">Renda Variável</p>
              <p className="text-[18px] font-bold text-(--sw-text) mt-1">{formatBRL(portfolio.variableIncomeTotal)}</p>
            </div>
            <div className="samsung-card sw-card-enter sw-stagger-5 p-5">
              <p className="text-[10.5px] font-semibold uppercase text-(--sw-text-muted)">Multimercado</p>
              <p className="text-[18px] font-bold text-(--sw-text) mt-1">{formatBRL(portfolio.investbackTotal)}</p>
            </div>
            <div className="samsung-card sw-card-enter sw-stagger-6 p-5">
              <p className="text-[10.5px] font-semibold uppercase text-(--sw-text-muted)">CDB Mais Limite</p>
              <p className="text-[18px] font-bold text-(--sw-text) mt-1">{formatBRL(portfolio.cdbLimitTotal)}</p>
            </div>
          </section>

          {/* RESGATES EM LIQUIDAÇÃO (D+1 / D+2) */}
          {portfolio.pendingRedemptions && portfolio.pendingRedemptions.length > 0 && (
            <section className="samsung-card p-5 space-y-3 border-l-4 border-(--sw-blue)">
              <div className="flex items-center gap-2">
                <Clock size={17} className="text-(--sw-blue)" />
                <h2 className="text-[15px] font-bold text-(--sw-text)">
                  Resgates em liquidação ({portfolio.pendingRedemptions.length})
                </h2>
              </div>
              <div className="divide-y divide-(--sw-border)">
                {portfolio.pendingRedemptions.map((r) => (
                  <div key={r.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12.5px]">
                    <div>
                      <p className="font-bold text-(--sw-text)">{r.productName}</p>
                      <p className="text-[11.5px] text-(--sw-text-secondary) tabular-nums">
                        Bruto: {formatBRL(r.grossAmount)} · IOF: {formatBRL(r.iofAmount)} · IR: {formatBRL(r.irAmount)} · {r.liquidityLabel}
                      </p>
                    </div>
                    <div className="text-left sm:text-right tabular-nums">
                      <p className="text-[14px] font-extrabold text-(--sw-success)">{formatBRL(r.netAmount)} líquido</p>
                      <p className="text-[11px] text-(--sw-text-muted)">
                        Crédito previsto em <strong>{formatDate(r.expectedSettlementDate)}</strong>
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* MINHAS POSIÇÕES + ANÁLISE & GRÁFICO DA POSIÇÃO SELECIONADA */}
          {portfolio.positions.length > 0 && focusedPos && (
            <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              <div className="xl:col-span-5 samsung-card p-6 space-y-3">
                <h2 className="text-[16px] font-bold text-(--sw-text)">Minhas posições ({portfolio.positions.length})</h2>
                <div className="space-y-2.5">
                  {portfolio.positions.map((pos) => {
                    const selected = pos.id === focusedPos.id;
                    const badge = liquidityBadge(pos.redemptionRule);
                    return (
                      <div
                        key={pos.id}
                        onClick={() => setSelectedPosId(pos.id)}
                        className={`rounded-2xl border p-4 cursor-pointer transition-all space-y-2.5 ${
                          selected ? 'border-(--sw-blue) bg-(--sw-blue-soft)/40' : 'border-(--sw-border) bg-(--sw-surface-muted)'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-bold uppercase text-(--sw-blue)">{classLabel(pos.assetClass)}</span>
                              <span className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full ${badge.cls}`}>{badge.label}</span>
                            </div>
                            <p className="text-[14px] font-bold text-(--sw-text) truncate mt-0.5">{pos.productName}</p>
                            <p className="text-[11px] text-(--sw-text-muted)">{pos.issuer} · Risco {pos.riskLevel}</p>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <p className="text-[15px] font-bold text-(--sw-text)">{formatBRL(pos.grossValue)}</p>
                            <p className="text-[10.5px] text-(--sw-success)">Líq.: {formatBRL(pos.netValue)}</p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-(--sw-text-secondary) pt-1.5 border-t border-(--sw-border)">
                          <span>
                            {pos.daysHeld} dia(s)
                            {pos.maturityDate ? ` · Venc. ${formatDate(pos.maturityDate)}` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openRedeemModal(pos);
                            }}
                            className={`inline-flex items-center gap-1 font-bold cursor-pointer ${
                              pos.redemptionAllowed ? 'text-(--sw-blue) hover:underline' : 'text-(--sw-text-muted)'
                            }`}
                          >
                            {!pos.redemptionAllowed && <Lock size={11} />}
                            {pos.redemptionAllowed ? 'Resgatar' : 'Ver regra de resgate'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="xl:col-span-7 samsung-card p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase text-(--sw-text-muted)">{focusedPos.issuer}</p>
                    <h2 className="text-[18px] font-bold text-(--sw-text)">{focusedPos.productName}</h2>
                    <p className="text-[11.5px] text-(--sw-text-secondary) mt-0.5">{focusedPos.liquidity}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex gap-1 bg-(--sw-surface-muted) p-1 rounded-full">
                      {([
                        { id: 'daily', label: 'Diária' },
                        { id: 'monthly', label: 'Mensal' },
                        { id: 'annual', label: 'Anual' },
                      ] as const).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setChartPeriod(p.id)}
                          className={`px-3 py-1.5 rounded-full text-[11.5px] font-semibold cursor-pointer ${
                            chartPeriod === p.id ? 'bg-(--sw-blue) text-white' : 'text-(--sw-text-secondary)'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => openRedeemModal(focusedPos)}
                      className={`px-4 py-2 text-[12px] font-semibold cursor-pointer ${
                        focusedPos.redemptionAllowed ? 'samsung-btn-blue' : 'samsung-btn-outline'
                      }`}
                    >
                      {focusedPos.redemptionAllowed ? 'Resgatar valor' : 'Regras de resgate'}
                    </button>
                  </div>
                </div>

                <MiniAreaChart points={activeSeries} height={150} />

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11.5px] tabular-nums">
                  <div className="rounded-xl bg-(--sw-surface-muted) p-3">
                    <p className="text-[10px] text-(--sw-text-muted)">Aplicado / Bruto</p>
                    <p className="font-bold text-(--sw-text)">{formatBRL(focusedPos.investedAmount)}</p>
                    <p className="text-[10.5px] text-(--sw-blue)">Bruto: {formatBRL(focusedPos.grossValue)}</p>
                  </div>
                  <div className="rounded-xl bg-(--sw-surface-muted) p-3">
                    <p className="text-[10px] text-(--sw-text-muted)">IOF (até 29 dias)</p>
                    <p className="font-bold text-(--sw-text)">{formatBRL(focusedPos.iofAmount)}</p>
                    <p className="text-[10px] text-(--sw-text-muted)">Dia {focusedPos.daysHeld}: {focusedPos.iofRatePercent}%</p>
                  </div>
                  <div className="rounded-xl bg-(--sw-surface-muted) p-3">
                    <p className="text-[10px] text-(--sw-text-muted)">IR estimado</p>
                    <p className="font-bold text-(--sw-text)">{formatBRL(focusedPos.irAmount)}</p>
                    <p className="text-[10px] text-(--sw-text-muted)">Alíquota: {focusedPos.irRatePercent}%</p>
                  </div>
                  <div className="rounded-xl bg-(--sw-success-bg) p-3">
                    <p className="text-[10px] text-(--sw-success)">Líquido hoje</p>
                    <p className="font-extrabold text-[15px] text-(--sw-success)">{formatBRL(focusedPos.netValue)}</p>
                    <p className="text-[10px] text-(--sw-success)">Livre de impostos</p>
                  </div>
                </div>

                {!focusedPos.redemptionAllowed && focusedPos.redemptionBlockedReason && (
                  <div className="p-3.5 rounded-2xl sw-alert-warning text-[12px] flex items-center gap-2">
                    <Lock size={15} className="shrink-0" />
                    <span>{focusedPos.redemptionBlockedReason}</span>
                  </div>
                )}

                {focusedPos.composition && focusedPos.composition.length > 0 && (
                  <div className="space-y-2.5 pt-2 border-t border-(--sw-border)">
                    <p className="text-[12px] font-bold text-(--sw-text) inline-flex items-center gap-1.5">
                      <PieChart size={14} className="text-(--sw-blue)" /> Composição do investimento
                    </p>
                    <div className="h-3 rounded-full overflow-hidden flex">
                      {focusedPos.composition.map((sl, i) => (
                        <div key={i} style={{ width: `${sl.percent}%`, backgroundColor: sl.color }} title={`${sl.label}: ${sl.percent}%`} />
                      ))}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11.5px]">
                      {focusedPos.composition.map((sl, i) => (
                        <div key={i} className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-(--sw-text-secondary)">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: sl.color }} />
                            {sl.label}
                          </span>
                          <strong className="tabular-nums text-(--sw-text)">{sl.percent}%</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="text-[11px] text-(--sw-text-muted) space-y-1 pt-2 border-t border-(--sw-border)">
                  <p><strong>Garantia:</strong> {focusedPos.guarantee}</p>
                  <p><strong>Taxas:</strong> {focusedPos.adminFee} · <strong>Tributação:</strong> {focusedPos.taxRegime}</p>
                  {focusedPos.pastPerformanceDisclaimer && (
                    <p className="inline-flex items-start gap-1.5 text-(--sw-text-secondary)">
                      <Info size={13} className="shrink-0 mt-0.5 text-(--sw-blue)" />
                      <span>{focusedPos.pastPerformanceDisclaimer}</span>
                    </p>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* VITRINE DE PRODUTOS */}
          <section className="space-y-3">
            <h2 className="text-[17px] font-bold text-(--sw-text)">Produtos disponíveis</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
              {portfolio.catalog.map((item, idx) => {
                const badge = liquidityBadge(item.redemptionRule);
                return (
                  <div key={item.productCode} className={`samsung-card sw-card-lift sw-card-enter sw-stagger-${(idx % 6) + 1} p-5 flex flex-col justify-between gap-4`}>
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-(--sw-blue-soft) text-(--sw-blue)">
                          {classLabel(item.assetClass)}
                        </span>
                        <span className="text-[11.5px] font-bold text-(--sw-success) tabular-nums">
                          {(Number(item.annualYieldRate) * 100).toFixed(2)}% a.a.
                        </span>
                      </div>
                      <div>
                        <p className="text-[10.5px] text-(--sw-text-muted)">{item.issuer}</p>
                        <h3 className="text-[15px] font-bold text-(--sw-text)">{item.productName}</h3>
                      </div>
                      <span className={`inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <p className="text-[12px] text-(--sw-text-secondary) leading-relaxed">{item.description}</p>
                      <div className="rounded-xl bg-(--sw-surface-muted) p-3 text-[10.5px] text-(--sw-text-secondary) space-y-0.5 tabular-nums">
                        <p><strong>Mínimo:</strong> {formatBRL(item.minApplication)} · <strong>Risco:</strong> {item.riskLevel}</p>
                        <p><strong>Taxas:</strong> {item.adminFee}</p>
                        <p><strong>Impostos:</strong> {item.taxRegime}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setApplyErr('');
                        setApplyAmount(String(Math.max(item.minApplication, 500)));
                        setApplyItem(item);
                      }}
                      className="w-full samsung-btn-blue py-2.5 text-[12.5px] font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      {item.assetClass === 'CDB_CREDIT_LIMIT' ? <CreditCard size={14} /> : <TrendingUp size={14} />}
                      Ver detalhes e investir
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}

      {/* MODAL LÂMINA COMPLETA DO PRODUTO + SIMULADOR + APLICAR */}
      {applyItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]">
          <div className="samsung-card sw-modal-in w-full max-w-2xl p-7 space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10.5px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-(--sw-blue-soft) text-(--sw-blue)">
                    {classLabel(applyItem.assetClass)}
                  </span>
                  <span className={`text-[10.5px] font-bold px-2.5 py-0.5 rounded-full ${liquidityBadge(applyItem.redemptionRule).cls}`}>
                    {liquidityBadge(applyItem.redemptionRule).label}
                  </span>
                  <span className="text-[10.5px] font-semibold text-(--sw-text-muted)">
                    Perfil recomendado: {applyItem.recommendedProfile}
                  </span>
                </div>
                <h2 className="text-[20px] font-bold text-(--sw-text)">{applyItem.productName}</h2>
                <p className="text-[12px] text-(--sw-text-secondary)">
                  Emissor: <strong>{applyItem.issuer}</strong> · Indexador: <strong>{applyItem.indexer}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setApplyItem(null)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer shrink-0"><X size={18} /></button>
            </div>

            {isProfileMismatch && (
              <div className="p-3.5 rounded-2xl sw-alert-warning text-[12px] flex items-start gap-2">
                <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                <span>
                  Este produto é indicado para perfil <strong>{applyItem.recommendedProfile}</strong>, acima do seu perfil atual (<strong>{portfolio?.investorProfile}</strong>). Avalie os riscos antes de confirmar.
                </span>
              </div>
            )}

            {/* Ficha Técnica Completa */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12px]">
              <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-2">
                <p className="font-bold text-(--sw-text) inline-flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-(--sw-blue)" /> Segurança e Risco
                </p>
                <p className="text-(--sw-text-secondary)">{applyItem.guarantee}</p>
                <div className="space-y-1 pt-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-(--sw-text-muted)">Grau de risco:</span>
                    <strong className="text-(--sw-text)">{applyItem.riskLevel} ({applyItem.riskScale}/5)</strong>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <span
                        key={n}
                        className={`h-2 rounded-full ${
                          n <= applyItem.riskScale
                            ? applyItem.riskScale <= 2
                              ? 'bg-(--sw-success)'
                              : applyItem.riskScale === 3
                              ? 'bg-(--sw-warning)'
                              : 'bg-(--sw-danger)'
                            : 'bg-(--sw-border)'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-1.5">
                <p className="font-bold text-(--sw-text) inline-flex items-center gap-1.5">
                  <Calendar size={14} className="text-(--sw-blue)" /> Regras de Resgate e Liquidez
                </p>
                <p className="text-(--sw-text-secondary)"><strong>Liquidez:</strong> {applyItem.liquidity}</p>
                <p className="text-(--sw-text-secondary)"><strong>Horário / Regra:</strong> {applyItem.cutoffTime}</p>
                <p className="text-(--sw-text-secondary) tabular-nums">
                  <strong>Resgate mínimo:</strong> {formatBRL(applyItem.minRedemption)}
                  {applyItem.maturityMonths > 0 ? ` · Prazo: ${applyItem.maturityMonths} meses` : ' · Prazo indeterminado'}
                </p>
              </div>
            </div>

            {/* Tributação & Taxas + Composição */}
            <div className="rounded-2xl border border-(--sw-border) p-4 space-y-2.5 text-[12px]">
              <p className="font-bold text-(--sw-text)">Custos, Taxas e Tributação (IR / IOF)</p>
              <p className="text-(--sw-text-secondary)"><strong>Taxas:</strong> {applyItem.adminFee}</p>
              <p className="text-(--sw-text-secondary)">{applyItem.taxDetails}</p>
              {applyItem.composition.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-(--sw-border)">
                  <p className="text-[11px] font-bold uppercase text-(--sw-text-muted)">Composição</p>
                  <div className="h-2.5 rounded-full overflow-hidden flex">
                    {applyItem.composition.map((sl, i) => (
                      <div key={i} style={{ width: `${sl.percent}%`, backgroundColor: sl.color }} />
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-(--sw-text-secondary)">
                    {applyItem.composition.map((sl, i) => (
                      <span key={i} className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: sl.color }} />
                        {sl.label} (<strong>{sl.percent}%</strong>)
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {applyItem.pastPerformanceDisclaimer && (
                <p className="text-[11px] text-(--sw-text-muted) italic pt-1">{applyItem.pastPerformanceDisclaimer}</p>
              )}
            </div>

            {applyErr && <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">{applyErr}</div>}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setApplyErr('');
                if (parsedApply < applyItem.minApplication) {
                  setApplyErr(`O valor mínimo é ${formatBRL(applyItem.minApplication)}.`);
                  return;
                }
                if (applyItem.assetClass === 'CDB_CREDIT_LIMIT' && !applyCardId) {
                  setApplyErr('Você precisa de um cartão físico do Banco Samsung para vincular este CDB.');
                  return;
                }
                setAuthErr('');
                setPendingAction({ type: 'apply' });
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-[12px] font-semibold text-(--sw-text-secondary) mb-1">
                  Quanto deseja aplicar? (mín. {formatBRL(applyItem.minApplication)})
                </label>
                <input type="number" step="0.01" min={applyItem.minApplication} required value={applyAmount} onChange={(e) => setApplyAmount(e.target.value)} className="w-full sw-input rounded-2xl px-4 py-3 text-[16px] font-bold tabular-nums" />
              </div>

              {/* Simulador 12 meses ao vivo */}
              {parsedApply > 0 && (
                <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-2 text-[12px] tabular-nums">
                  <p className="text-[11px] font-bold uppercase text-(--sw-text-muted)">
                    Simulação estimada em 12 meses ({(Number(applyItem.annualYieldRate) * 100).toFixed(2)}% a.a.)
                  </p>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <p className="text-[10.5px] text-(--sw-text-muted)">Valor bruto</p>
                      <p className="text-[14px] font-bold text-(--sw-text)">{formatBRL(simGross12m)}</p>
                    </div>
                    <div>
                      <p className="text-[10.5px] text-(--sw-text-muted)">IR estimado</p>
                      <p className="text-[14px] font-bold text-(--sw-text)">{applyItem.taxExempt ? 'Isento' : `- ${formatBRL(simIr12m)}`}</p>
                    </div>
                    <div>
                      <p className="text-[10.5px] text-(--sw-success)">Líquido estimado</p>
                      <p className="text-[15px] font-extrabold text-(--sw-success)">{formatBRL(simNet12m)}</p>
                    </div>
                  </div>
                </div>
              )}

              {applyItem.assetClass === 'CDB_CREDIT_LIMIT' && (
                <>
                  <div>
                    <label className="block text-[12px] font-semibold text-(--sw-text-secondary) mb-1">Cartão físico vinculado</label>
                    <select value={applyCardId} onChange={(e) => setApplyCardId(e.target.value)} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]">
                      {cards.map((c) => <option key={c.id} value={c.id}>{c.nickname || `${c.brand} ${c.tier}`} · {c.cardNumberMasked}</option>)}
                    </select>
                  </div>
                  <div className="rounded-2xl bg-(--sw-blue-soft) text-(--sw-blue) p-3.5 text-[12.5px] font-bold tabular-nums">
                    Limite adicionado ao cartão: {formatBRL(cdbPreviewLimit || parsedApply)}
                  </div>
                </>
              )}

              <button type="submit" className="w-full samsung-btn-blue py-3.5 text-[13.5px] font-semibold cursor-pointer">
                Confirmar aplicação
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL RESGATE INDIVIDUAL (PARCIAL OU TOTAL POR POSIÇÃO) */}
      {redeemPos && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]">
          <div className="samsung-card sw-modal-in w-full max-w-md p-7 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${liquidityBadge(redeemPos.redemptionRule).cls}`}>
                  {liquidityBadge(redeemPos.redemptionRule).label}
                </span>
                <h2 className="text-[18px] font-bold text-(--sw-text) mt-1">Resgatar investimento</h2>
                <p className="text-[12px] text-(--sw-text-muted)">{redeemPos.productName}</p>
              </div>
              <button type="button" onClick={() => setRedeemPos(null)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"><X size={18} /></button>
            </div>

            <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-1 text-[12px] tabular-nums">
              <div className="flex justify-between">
                <span className="text-(--sw-text-secondary)">Saldo bruto desta posição:</span>
                <strong className="text-(--sw-text)">{formatBRL(redeemPos.grossValue)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-(--sw-text-secondary)">Disponível para resgate:</span>
                <strong className="text-(--sw-blue)">{formatBRL(redeemPos.maxRedeemableAmount)}</strong>
              </div>
              <p className="text-[11px] text-(--sw-text-muted) pt-1">{redeemPos.liquidity}</p>
            </div>

            {!redeemPos.redemptionAllowed ? (
              <div className="space-y-3">
                <div className="p-4 rounded-2xl sw-alert-warning text-[12.5px] flex items-start gap-2">
                  <Lock size={16} className="shrink-0 mt-0.5" />
                  <span>{redeemPos.redemptionBlockedReason}</span>
                </div>
                <button type="button" onClick={() => setRedeemPos(null)} className="w-full samsung-btn-outline py-2.5 text-[13px] font-semibold cursor-pointer">
                  Entendi
                </button>
              </div>
            ) : (
              <form onSubmit={handlePrepareRedeem} className="space-y-3.5">
                {redeemErr && <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">{redeemErr}</div>}

                <div className="flex flex-wrap gap-2">
                  {[
                    { lbl: '25%', mult: 0.25 },
                    { lbl: '50%', mult: 0.5 },
                    { lbl: '75%', mult: 0.75 },
                    { lbl: 'Resgatar tudo', mult: 1 },
                  ].map((b) => (
                    <button
                      key={b.lbl}
                      type="button"
                      onClick={() => setRedeemAmountInput((redeemPos.maxRedeemableAmount * b.mult).toFixed(2))}
                      className="samsung-btn-outline px-3 py-1.5 text-[11px] font-semibold cursor-pointer"
                    >
                      {b.lbl}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-[12px] font-semibold text-(--sw-text-secondary) mb-1">
                    Valor bruto a resgatar desta posição (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={redeemPos.maxRedeemableAmount}
                    required
                    value={redeemAmountInput}
                    onChange={(e) => setRedeemAmountInput(e.target.value)}
                    className="w-full sw-input rounded-2xl px-4 py-3 text-[16px] font-bold tabular-nums"
                  />
                </div>

                {parsedRedeem > 0 && (
                  <div className="rounded-2xl border border-(--sw-border) p-3.5 space-y-1 text-[12px] tabular-nums">
                    <div className="flex justify-between text-(--sw-text-secondary)">
                      <span>IOF proporcional (dia {redeemPos.daysHeld}):</span>
                      <span>- {formatBRL(redeemIofEst)}</span>
                    </div>
                    <div className="flex justify-between text-(--sw-text-secondary)">
                      <span>IR proporcional ({redeemPos.irRatePercent}%):</span>
                      <span>- {formatBRL(redeemIrEst)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-(--sw-success) pt-1 border-t border-(--sw-border)">
                      <span>Líquido estimado em conta:</span>
                      <span>{formatBRL(redeemNetEst)}</span>
                    </div>
                    <div className="flex justify-between text-[11px] text-(--sw-text-muted)">
                      <span>Saldo que permanece aplicado:</span>
                      <span>{formatBRL(redeemRemainingEst)}</span>
                    </div>
                  </div>
                )}

                <button type="submit" className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer">
                  Confirmar resgate
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL QUESTIONÁRIO PERFIL DO INVESTIDOR */}
      {quizOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]">
          <div className="samsung-card sw-modal-in w-full max-w-xl p-7 space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[19px] font-bold text-(--sw-text)">Perfil do Investidor</h2>
                <p className="text-[12px] text-(--sw-text-muted)">Responda às 5 perguntas para identificar seu perfil de risco.</p>
              </div>
              <button type="button" onClick={() => setQuizOpen(false)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"><X size={18} /></button>
            </div>

            <form onSubmit={handleSaveQuiz} className="space-y-4">
              {SUITABILITY_QUESTIONS.map((item, qIdx) => (
                <div key={qIdx} className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-2">
                  <p className="text-[12.5px] font-bold text-(--sw-text)">{item.q}</p>
                  <div className="space-y-1.5">
                    {item.options.map((opt) => (
                      <label key={opt.score} className="flex items-center gap-2 text-[12px] text-(--sw-text-secondary) cursor-pointer">
                        <input
                          type="radio"
                          name={`q-${qIdx}`}
                          checked={answers[qIdx] === opt.score}
                          onChange={() => setAnswers((prev) => prev.map((v, i) => (i === qIdx ? opt.score : v)))}
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
              <button type="submit" disabled={quizBusy} className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer disabled:opacity-50">
                {quizBusy ? 'Salvando perfil...' : 'Salvar meu perfil'}
              </button>
            </form>
          </div>
        </div>
      )}

      <AuthStepUpModal
        open={pendingAction !== null}
        title={pendingAction?.type === 'apply' ? 'Autorizar aplicação' : 'Autorizar resgate'}
        busy={authBusy}
        error={authErr}
        onClose={() => { setPendingAction(null); setAuthErr(''); }}
        onConfirm={handleConfirmAuth}
      />
    </div>
  );
}
