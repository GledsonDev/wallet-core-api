'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Compass,
  CreditCard,
  Info,
  PieChart,
  RefreshCw,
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
  assetClass: string;
  recommendedProfile: string;
  riskLevel: string;
  liquidity: string;
  adminFee: string;
  taxRegime: string;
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
  riskLevel: string;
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

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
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

export default function InvestmentsPage() {
  const router = useRouter();
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [cards, setCards] = useState<CardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Gráfico da posição selecionada (Diária / Mensal / Anual)
  const [selectedPosId, setSelectedPosId] = useState<string | null>(null);
  const [chartPeriod, setChartPeriod] = useState<'daily' | 'monthly' | 'annual'>('monthly');

  // Questionário Perfil do Investidor
  const [quizOpen, setQuizOpen] = useState(false);
  const [answers, setAnswers] = useState<number[]>([1, 1, 1, 1, 1]);
  const [quizBusy, setQuizBusy] = useState(false);

  // Modal Detalhes do Produto / Aplicar
  const [applyItem, setApplyItem] = useState<CatalogItem | null>(null);
  const [applyAmount, setApplyAmount] = useState('1000');
  const [applyCardId, setApplyCardId] = useState('');
  const [cdbPreviewLimit, setCdbPreviewLimit] = useState<number>(0);
  const [applyErr, setApplyErr] = useState('');

  const [pendingAction, setPendingAction] = useState<{ type: 'apply' } | { type: 'redeem'; posId: string } | null>(null);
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
      if (pRes.data.positions?.length > 0 && !selectedPosId) {
        setSelectedPosId(pRes.data.positions[0].id);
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

  // Busca prévia do limite CDB diretamente do backend (sem expor nenhuma regra de negócio na UI!)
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
      setError(err.response?.data?.message || 'Erro ao salvar perfil de investidor.');
    } finally {
      setQuizBusy(false);
    }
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
      } else if (pendingAction.type === 'redeem') {
        const res = await api.post<{ message: string }>(`/investments/${pendingAction.posId}/redeem`, creds);
        setPendingAction(null);
        setNotice(res.data?.message || 'Resgate creditado em conta.');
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
  const activeSeries =
    focusedPos
      ? chartPeriod === 'daily'
        ? focusedPos.dailySeries
        : chartPeriod === 'annual'
        ? focusedPos.annualSeries
        : focusedPos.monthlySeries
      : [];

  return (
    <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-6 sw-fade-in">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Link href="/" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-(--sw-text-secondary) hover:text-(--sw-text)">
            <ArrowLeft size={15} /> Voltar ao início
          </Link>
          <h1 className="text-[28px] lg:text-[32px] font-bold tracking-tight text-(--sw-text)">Investimentos</h1>
          <p className="text-[13px] text-(--sw-text-secondary)">
            Acompanhe rentabilidade bruta e líquida, tributação (IR e IOF), composição dos fundos e seu perfil de investidor.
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
          {/* BANNER PERFIL DO INVESTIDOR (SUITABILITY / API) */}
          <section className="samsung-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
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

            <button
              type="button"
              onClick={() => setQuizOpen(true)}
              className="samsung-btn-outline px-4 py-2.5 text-[12.5px] font-semibold cursor-pointer shrink-0 self-start md:self-center"
            >
              {portfolio.investorProfile ? 'Refazer questionário' : 'Descobrir meu perfil'}
            </button>
          </section>

          {/* RESUMO PATRIMONIAL (BRUTO vs LÍQUIDO) */}
          <section className="grid grid-cols-2 lg:grid-cols-6 gap-4 tabular-nums">
            <div className="samsung-card p-5">
              <p className="text-[10.5px] font-semibold uppercase text-(--sw-text-muted)">Saldo bruto</p>
              <p className="text-[20px] font-bold text-(--sw-blue) mt-1">{formatBRL(portfolio.totalCurrentValue)}</p>
            </div>
            <div className="samsung-card p-5">
              <p className="text-[10.5px] font-semibold uppercase text-(--sw-text-muted)">Líquido estimado</p>
              <p className="text-[20px] font-bold text-(--sw-success) mt-1">{formatBRL(portfolio.totalNetValue)}</p>
            </div>
            <div className="samsung-card p-5">
              <p className="text-[10.5px] font-semibold uppercase text-(--sw-text-muted)">Renda Fixa</p>
              <p className="text-[18px] font-bold text-(--sw-text) mt-1">{formatBRL(portfolio.fixedIncomeTotal)}</p>
            </div>
            <div className="samsung-card p-5">
              <p className="text-[10.5px] font-semibold uppercase text-(--sw-text-muted)">Renda Variável</p>
              <p className="text-[18px] font-bold text-(--sw-text) mt-1">{formatBRL(portfolio.variableIncomeTotal)}</p>
            </div>
            <div className="samsung-card p-5">
              <p className="text-[10.5px] font-semibold uppercase text-(--sw-text-muted)">Multimercado</p>
              <p className="text-[18px] font-bold text-(--sw-text) mt-1">{formatBRL(portfolio.investbackTotal)}</p>
            </div>
            <div className="samsung-card p-5">
              <p className="text-[10.5px] font-semibold uppercase text-(--sw-text-muted)">CDB Mais Limite</p>
              <p className="text-[18px] font-bold text-(--sw-text) mt-1">{formatBRL(portfolio.cdbLimitTotal)}</p>
            </div>
          </section>

          {/* MINHAS POSIÇÕES + GRÁFICO DETALHADO (DIÁRIO / MENSAL / ANUAL) + TRIBUTAÇÃO IR/IOF + COMPOSIÇÃO */}
          {portfolio.positions.length > 0 && focusedPos && (
            <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              {/* Lista de Posições */}
              <div className="xl:col-span-5 samsung-card p-6 space-y-3">
                <h2 className="text-[16px] font-bold text-(--sw-text)">Minhas posições ({portfolio.positions.length})</h2>
                <div className="space-y-2.5">
                  {portfolio.positions.map((pos) => {
                    const selected = pos.id === focusedPos.id;
                    return (
                      <div
                        key={pos.id}
                        onClick={() => setSelectedPosId(pos.id)}
                        className={`rounded-2xl border p-4 cursor-pointer transition-all space-y-2 ${
                          selected ? 'border-(--sw-blue) bg-(--sw-blue-soft)/40' : 'border-(--sw-border) bg-(--sw-surface-muted)'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold uppercase text-(--sw-blue)">{classLabel(pos.assetClass)}</span>
                            <p className="text-[14px] font-bold text-(--sw-text) truncate">{pos.productName}</p>
                            <p className="text-[11px] text-(--sw-text-muted)">{pos.issuer} · Risco {pos.riskLevel}</p>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <p className="text-[15px] font-bold text-(--sw-text)">{formatBRL(pos.grossValue)}</p>
                            <p className="text-[10.5px] text-(--sw-success)">Líq.: {formatBRL(pos.netValue)}</p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-(--sw-text-secondary) pt-1 border-t border-(--sw-border)">
                          <span>{pos.daysHeld} dia(s) · {pos.adminFee}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setAuthErr('');
                              setPendingAction({ type: 'redeem', posId: pos.id });
                            }}
                            className="font-bold text-(--sw-blue) hover:underline cursor-pointer"
                          >
                            Resgatar líquido
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Painel de Análise da Posição Selecionada */}
              <div className="xl:col-span-7 samsung-card p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase text-(--sw-text-muted)">{focusedPos.issuer}</p>
                    <h2 className="text-[18px] font-bold text-(--sw-text)">{focusedPos.productName}</h2>
                  </div>
                  <div className="inline-flex gap-1 bg-(--sw-surface-muted) p-1 rounded-full self-start">
                    {(
                      [
                        { id: 'daily', label: 'Diária' },
                        { id: 'monthly', label: 'Mensal' },
                        { id: 'annual', label: 'Anual / Total' },
                      ] as const
                    ).map((p) => (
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
                </div>

                <MiniAreaChart points={activeSeries} height={150} />

                {/* Detalhamento Bruto vs Impostos (IOF regressivo < 30 dias + IR regressivo) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11.5px] tabular-nums">
                  <div className="rounded-xl bg-(--sw-surface-muted) p-3">
                    <p className="text-[10px] text-(--sw-text-muted)">Aplicado / Bruto</p>
                    <p className="font-bold text-(--sw-text)">{formatBRL(focusedPos.investedAmount)}</p>
                    <p className="text-[10.5px] text-(--sw-blue)">Bruto: {formatBRL(focusedPos.grossValue)}</p>
                  </div>
                  <div className="rounded-xl bg-(--sw-surface-muted) p-3">
                    <p className="text-[10px] text-(--sw-text-muted)">IOF (até 29 dias)</p>
                    <p className="font-bold text-(--sw-text)">{formatBRL(focusedPos.iofAmount)}</p>
                    <p className="text-[10px] text-(--sw-text-muted)">Alíquota dia {focusedPos.daysHeld}: {focusedPos.iofRatePercent}%</p>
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

                {/* Composição da Carteira (Multimercado / Renda Variável / RF) */}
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
              {portfolio.catalog.map((item) => (
                <div key={item.productCode} className="samsung-card sw-card-lift p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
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
                    <p className="text-[12px] text-(--sw-text-secondary) leading-relaxed">{item.description}</p>

                    {item.composition.length > 1 && (
                      <div className="space-y-1">
                        <div className="h-2 rounded-full overflow-hidden flex">
                          {item.composition.map((sl, i) => (
                            <div key={i} style={{ width: `${sl.percent}%`, backgroundColor: sl.color }} />
                          ))}
                        </div>
                        <p className="text-[10px] text-(--sw-text-muted)">
                          {item.composition.map((s) => `${s.label} (${s.percent}%)`).join(' · ')}
                        </p>
                      </div>
                    )}

                    <div className="rounded-xl bg-(--sw-surface-muted) p-3 text-[10.5px] text-(--sw-text-secondary) space-y-0.5 tabular-nums">
                      <p><strong>Mínimo:</strong> {formatBRL(item.minApplication)} · <strong>Risco:</strong> {item.riskLevel}</p>
                      <p><strong>Liquidez:</strong> {item.liquidity}</p>
                      <p><strong>Taxas:</strong> {item.adminFee}</p>
                      <p><strong>Impostos:</strong> {item.taxRegime}</p>
                    </div>

                    {item.pastPerformanceDisclaimer && (
                      <p className="text-[10px] text-(--sw-text-muted) italic">{item.pastPerformanceDisclaimer}</p>
                    )}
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
                    Investir
                  </button>
                </div>
              ))}
            </div>
          </section>
        </>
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
                {quizBusy ? 'Salvando perfil...' : 'Salvar meu perfil de investidor'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL APLICAR */}
      {applyItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]">
          <div className="samsung-card sw-modal-in w-full max-w-md p-7 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10.5px] text-(--sw-text-muted)">{applyItem.issuer}</p>
                <h2 className="text-[18px] font-bold text-(--sw-text)">{applyItem.productName}</h2>
              </div>
              <button type="button" onClick={() => setApplyItem(null)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"><X size={18} /></button>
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
              className="space-y-3.5"
            >
              <div>
                <label className="block text-[12px] font-semibold text-(--sw-text-secondary) mb-1">Valor da aplicação (R$)</label>
                <input type="number" step="0.01" min={applyItem.minApplication} required value={applyAmount} onChange={(e) => setApplyAmount(e.target.value)} className="w-full sw-input rounded-2xl px-4 py-3 text-[15px] font-bold tabular-nums" />
              </div>

              <div className="rounded-2xl bg-(--sw-surface-muted) p-3.5 text-[11.5px] text-(--sw-text-secondary) space-y-1">
                <p><strong>Taxas:</strong> {applyItem.adminFee}</p>
                <p><strong>Tributação:</strong> {applyItem.taxRegime}</p>
                <p><strong>Liquidez:</strong> {applyItem.liquidity}</p>
              </div>

              {applyItem.assetClass === 'CDB_CREDIT_LIMIT' && (
                <>
                  <div>
                    <label className="block text-[12px] font-semibold text-(--sw-text-secondary) mb-1">Cartão vinculado</label>
                    <select value={applyCardId} onChange={(e) => setApplyCardId(e.target.value)} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]">
                      {cards.map((c) => <option key={c.id} value={c.id}>{c.nickname || `${c.brand} ${c.tier}`} · {c.cardNumberMasked}</option>)}
                    </select>
                  </div>
                  <div className="rounded-2xl bg-(--sw-blue-soft) text-(--sw-blue) p-3.5 text-[12.5px] font-bold tabular-nums">
                    Limite adicionado ao cartão: {formatBRL(cdbPreviewLimit || parsedApply)}
                  </div>
                </>
              )}

              <button type="submit" className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer">
                Confirmar com senha e SToken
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
