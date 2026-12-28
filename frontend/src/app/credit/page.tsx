'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calendar,
  Car,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  Gauge,
  Info,
  Landmark,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLoader } from '@/components/SamsungLoader';
import { AuthStepUpModal } from '@/components/AuthStepUpModal';

interface CreditLineItem {
  code: string;
  name: string;
  status: string;
  preApprovedLimit: number;
  usedAmount: number;
  availableAmount: number;
  rateLabel: string;
  notes: string;
}

interface CreditContract {
  id: string;
  contractNumber?: string;
  productType: string;
  title: string;
  principalAmount: number;
  presentPrincipalBalance?: number;
  assetValue?: number | null;
  downPayment?: number | null;
  amortizationSystem?: string;
  proposalSummary?: string;
  analysisStage?: string;
  monthlyRate: number;
  iofAmount?: number;
  cetMonthly?: number;
  cetAnnual?: number;
  dueDay?: number;
  firstDueDate?: string;
  lastDueDate?: string;
  installments: number;
  paidInstallments: number;
  anticipatedInstallments?: number;
  installmentAmount: number;
  remainingBalance: number;
  totalInterestSaved?: number;
  status: string;
}

interface ScheduleRow {
  number: number;
  dueDate: string;
  installmentAmount: number;
  amortizationAmount: number;
  interestAmount: number;
  remainingPrincipal: number;
  status: 'PAID' | 'NEXT' | 'UPCOMING' | 'ANTICIPATED';
}

interface ContractDetail {
  id: string;
  contractNumber: string;
  productType: string;
  title: string;
  status: string;
  amortizationSystem: string;
  proposalSummary?: string;
  analysisStage?: string;
  contractedDate: string;
  dueDay: number;
  firstDueDate: string;
  nextDueDate?: string | null;
  lastDueDate: string;
  principalAmount: number;
  assetValue?: number | null;
  downPayment?: number | null;
  presentPrincipalBalance: number;
  remainingNominalTotal: number;
  payoffDiscountToday: number;
  totalInterestSaved: number;
  iofAmount: number;
  monthlyRate: number;
  annualRate: number;
  cetMonthly: number;
  cetAnnual: number;
  totalInstallments: number;
  paidInstallments: number;
  anticipatedInstallments: number;
  remainingInstallments: number;
  currentInstallmentAmount: number;
  schedule: ScheduleRow[];
}

interface PrepaymentSimulation {
  mode: 'INSTALLMENTS' | 'AMOUNT' | 'FULL_PAYOFF';
  strategy: string;
  originalNominalAmount: number;
  discountAmount: number;
  amountToPayNow: number;
  currentPresentBalance: number;
  newPresentBalance: number;
  currentRemainingInstallments: number;
  newRemainingInstallments: number;
  monthsReduced: number;
  currentInstallmentAmount: number;
  newInstallmentAmount: number;
  monthlyRelief: number;
  currentEndDate: string;
  newEndDate: string;
  totalInterestSaved: number;
  summary: string;
}

interface CreditOverview {
  daysOverdue: number;
  creditBlockedByDelinquency: boolean;
  creditScore: number;
  scoreBand: string;
  cpfStatus: string;
  scoreInsights: string[];
  overdraftEnabled: boolean;
  overdraftEligible: boolean;
  overdraftPreApproved: number;
  overdraftLimit: number;
  overdraftUsed: number;
  overdraftAvailable: number;
  overdraftMonthlyRate: number;
  overdraftAnnualRate: number;
  overdraftCetMonthly: number;
  overdraftCetAnnual: number;
  overdraftTransparencyNote: string;
  totalBankPreApproved: number;
  totalBankContracted: number;
  totalBankAvailable: number;
  totalDebtBalance: number;
  creditLines: CreditLineItem[];
  contracts: CreditContract[];
}

type PendingAction =
  | { type: 'configOverdraft'; enabled: boolean; limit: number }
  | { type: 'repayOverdraft' }
  | { type: 'contract' }
  | { type: 'payLoan'; id: string }
  | { type: 'prepay'; contractId: string };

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

function formatPct(r: number) {
  return `${(Number(r || 0) * 100).toFixed(2).replace('.', ',')}%`;
}

export default function CreditPage() {
  const router = useRouter();
  const [data, setData] = useState<CreditOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Cheque Especial
  const [desiredOdLimit, setDesiredOdLimit] = useState(1000);
  const [repayAmount, setRepayAmount] = useState('');

  // Simulação / Contratação de Crédito (com dia de vencimento e carência da 1ª parcela!)
  const [productType, setProductType] = useState<'PERSONAL_LOAN' | 'VEHICLE_FINANCING' | 'REAL_ESTATE'>('PERSONAL_LOAN');
  const [loanAmount, setLoanAmount] = useState('5000');
  const [assetValue, setAssetValue] = useState('80000');
  const [downPayment, setDownPayment] = useState('20000');
  const [fgtsAmount, setFgtsAmount] = useState('0');
  const [amortizationSystem, setAmortizationSystem] = useState<'PRICE' | 'SAC'>('SAC');
  const [loanInstallments, setLoanInstallments] = useState(12);
  const [dueDay, setDueDay] = useState(10);
  const [graceDays, setGraceDays] = useState(30);
  const [declaredIncome, setDeclaredIncome] = useState('6500');
  const [occupation, setOccupation] = useState('CLT / Assalariado');
  const [assetDescription, setAssetDescription] = useState('');
  const [purpose, setPurpose] = useState('Organização financeira');
  const [formErr, setFormErr] = useState('');

  // Modal Detalhes do Contrato + Simulador de Antecipação/Amortização
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [contractDetail, setContractDetail] = useState<ContractDetail | null>(null);
  const [detailTab, setDetailTab] = useState<'summary' | 'prepay' | 'schedule'>('summary');

  const [prepayMode, setPrepayMode] = useState<'INSTALLMENTS' | 'AMOUNT' | 'FULL_PAYOFF'>('INSTALLMENTS');
  const [prepayStrategy, setPrepayStrategy] = useState<string>('LAST_TO_FIRST');
  const [prepayCount, setPrepayCount] = useState(2);
  const [prepayAmount, setPrepayAmount] = useState('1000');
  const [prepaySim, setPrepaySim] = useState<PrepaymentSimulation | null>(null);
  const [prepaySimErr, setPrepaySimErr] = useState('');
  const [prepaySimBusy, setPrepaySimBusy] = useState(false);

  const [pending, setPending] = useState<PendingAction | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authErr, setAuthErr] = useState('');

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const res = await api.get<CreditOverview>('/credit');
      setData(res.data);
      const currentLim = res.data.overdraftEnabled
        ? Number(res.data.overdraftLimit || 1000)
        : Math.min(1000, Number(res.data.overdraftPreApproved || 1000));
      setDesiredOdLimit(Math.max(100, currentLim));
      if (res.data.overdraftUsed > 0) setRepayAmount(Number(res.data.overdraftUsed).toFixed(2));
    } catch (err: any) {
      if (err.response?.status === 401) router.replace('/login');
      else setError('Não foi possível carregar suas informações de crédito.');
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

  async function openContractDetail(contractId: string, initialTab: 'summary' | 'prepay' | 'schedule' = 'summary') {
    setDetailOpen(true);
    setDetailTab(initialTab);
    setDetailLoading(true);
    setPrepaySim(null);
    setPrepaySimErr('');
    try {
      const res = await api.get<ContractDetail>(`/credit/contracts/${contractId}`);
      setContractDetail(res.data);
      setPrepayCount(Math.min(2, Math.max(1, res.data.remainingInstallments)));
      setPrepayAmount(String(Math.min(1000, Math.round(res.data.presentPrincipalBalance * 0.25) || 200)));
    } catch (err: any) {
      setError(err.response?.data?.message || 'Não foi possível carregar os detalhes do contrato.');
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }

  // Simulação ao vivo de antecipação / amortização quando a aba 'prepay' está aberta
  useEffect(() => {
    if (!detailOpen || detailTab !== 'prepay' || !contractDetail || contractDetail.status !== 'ACTIVE') return;
    const timer = setTimeout(async () => {
      setPrepaySimBusy(true);
      setPrepaySimErr('');
      try {
        const res = await api.post<PrepaymentSimulation>(`/credit/contracts/${contractDetail.id}/prepay/simulate`, {
          mode: prepayMode,
          strategy: prepayStrategy,
          installmentsCount: prepayMode === 'INSTALLMENTS' ? prepayCount : null,
          amount: prepayMode === 'AMOUNT' ? Number(prepayAmount.replace(',', '.')) : null,
        });
        setPrepaySim(res.data);
      } catch (err: any) {
        setPrepaySim(null);
        setPrepaySimErr(err.response?.data?.message || 'Informe um valor ou quantidade válida para simular.');
      } finally {
        setPrepaySimBusy(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [detailOpen, detailTab, contractDetail, prepayMode, prepayStrategy, prepayCount, prepayAmount]);

  function handleSelectProduct(t: 'PERSONAL_LOAN' | 'VEHICLE_FINANCING' | 'REAL_ESTATE') {
    setProductType(t);
    setFormErr('');
    if (t === 'PERSONAL_LOAN') {
      setLoanInstallments(12);
    } else if (t === 'VEHICLE_FINANCING') {
      setAssetValue('75000');
      setDownPayment('18000');
      setLoanInstallments(48);
    } else {
      setAssetValue('380000');
      setDownPayment('80000');
      setFgtsAmount('20000');
      setLoanInstallments(240);
    }
  }

  function handlePrepareProposal(e: React.FormEvent) {
    e.preventDefault();
    setFormErr('');
    const inc = Number(declaredIncome.replace(',', '.'));
    if (!Number.isFinite(inc) || inc < 1000) {
      setFormErr('Informe sua renda mensal bruta (mínimo R$ 1.000,00).');
      return;
    }
    if (productType !== 'PERSONAL_LOAN' && !assetDescription.trim()) {
      setFormErr(productType === 'REAL_ESTATE' ? 'Informe o tipo e a cidade/UF do imóvel.' : 'Informe marca, modelo e ano do veículo.');
      return;
    }
    setAuthErr('');
    setPending({ type: 'contract' });
  }

  async function handleConfirmAuth(creds: { password: string; stoken: string }) {
    if (!pending) return;
    setAuthBusy(true);
    setAuthErr('');
    setNotice('');
    try {
      if (pending.type === 'configOverdraft') {
        const res = await api.put<{ message: string }>('/credit/overdraft/config', {
          enabled: pending.enabled,
          creditLimit: pending.limit,
          password: creds.password,
          stoken: creds.stoken,
        });
        setNotice(res.data?.message || 'Cheque Especial atualizado.');
      } else if (pending.type === 'repayOverdraft') {
        const res = await api.post<{ message: string }>('/credit/overdraft/repay', {
          amount: Number(repayAmount.replace(',', '.')),
          password: creds.password,
          stoken: creds.stoken,
        });
        setNotice(res.data?.message || 'Saldo coberto com sucesso.');
      } else if (pending.type === 'contract') {
        const res = await api.post<CreditContract>('/credit/contracts', {
          productType,
          amount: productType === 'PERSONAL_LOAN' ? Number(loanAmount.replace(',', '.')) : null,
          assetValue: productType !== 'PERSONAL_LOAN' ? Number(assetValue.replace(',', '.')) : null,
          downPayment: productType !== 'PERSONAL_LOAN' ? Number(downPayment.replace(',', '.')) : 0,
          fgtsAmount: productType === 'REAL_ESTATE' ? Number(fgtsAmount.replace(',', '.')) : 0,
          amortizationSystem: productType === 'REAL_ESTATE' ? amortizationSystem : 'PRICE',
          installments: loanInstallments,
          dueDay,
          graceDays,
          declaredIncome: Number(declaredIncome.replace(',', '.')),
          occupation,
          assetDescription: assetDescription.trim(),
          purpose,
          password: creds.password,
          stoken: creds.stoken,
        });
        setAssetDescription('');
        setNotice(
          res.data.status === 'UNDER_ANALYSIS'
            ? `Proposta ${res.data.contractNumber || ''} enviada para análise! Clique nela abaixo para acompanhar prazos e detalhes.`
            : `Contrato ${res.data.contractNumber || ''} liberado na sua conta! Clique nele abaixo para ver vencimentos e antecipações.`
        );
      } else if (pending.type === 'payLoan') {
        const res = await api.post<{ contract?: ContractDetail; message?: string }>(`/credit/contracts/${pending.id}/pay`, creds);
        setNotice(res.data?.message || 'Parcela paga com sucesso.');
        if (res.data?.contract && contractDetail?.id === pending.id) {
          setContractDetail(res.data.contract);
        }
      } else if (pending.type === 'prepay') {
        const res = await api.post<{ contract?: ContractDetail; message?: string }>(`/credit/contracts/${pending.contractId}/prepay`, {
          mode: prepayMode,
          strategy: prepayStrategy,
          installmentsCount: prepayMode === 'INSTALLMENTS' ? prepayCount : null,
          amount: prepayMode === 'AMOUNT' ? Number(prepayAmount.replace(',', '.')) : null,
          password: creds.password,
          stoken: creds.stoken,
        });
        setNotice(res.data?.message || 'Antecipação concluída com desconto de juros!');
        if (res.data?.contract) {
          setContractDetail(res.data.contract);
          setDetailTab('summary');
        }
      }
      setPending(null);
      await loadAll();
    } catch (err: any) {
      setAuthErr(err.response?.data?.message || 'Não foi possível concluir a operação.');
    } finally {
      setAuthBusy(false);
    }
  }

  const scorePct = data ? Math.min(100, Math.round((data.creditScore / 1000) * 100)) : 0;
  const maxOd = Math.max(100, Number(data?.overdraftPreApproved || 100));
  const minOd = Math.max(100, Math.ceil(Number(data?.overdraftUsed || 0)));

  // Prévia completa da contratação (incluindo IOF, CET, data da 1ª parcela e término)
  const pvNum =
    productType === 'PERSONAL_LOAN'
      ? Number(loanAmount.replace(',', '.')) || 0
      : Math.max(
          0,
          (Number(assetValue.replace(',', '.')) || 0) -
            (Number(downPayment.replace(',', '.')) || 0) -
            (productType === 'REAL_ESTATE' ? Number(fgtsAmount.replace(',', '.')) || 0 : 0)
        );
  const rate = productType === 'REAL_ESTATE' ? 0.0089 : productType === 'VEHICLE_FINANCING' ? 0.0159 : 0.0299;
  const annualRate = Math.pow(1 + rate, 12) - 1;
  const avgDaysSim = Math.min(365, Math.round(((loanInstallments + 1) / 2) * 30));
  const simIof = productType === 'REAL_ESTATE' ? 0 : pvNum * (0.0038 + 0.000082 * avgDaysSim);
  const baseFin = pvNum + simIof;
  const estPmt =
    baseFin > 0
      ? productType === 'REAL_ESTATE' && amortizationSystem === 'SAC'
        ? baseFin / loanInstallments + baseFin * rate
        : (baseFin * (rate * Math.pow(1 + rate, loanInstallments))) / (Math.pow(1 + rate, loanInstallments) - 1)
      : 0;
  const estTotalPay =
    productType === 'REAL_ESTATE' && amortizationSystem === 'SAC'
      ? baseFin + baseFin * rate * ((loanInstallments + 1) / 2)
      : estPmt * loanInstallments;
  const simCetMonthly = pvNum > 0 ? rate + simIof / pvNum / loanInstallments : rate;
  const simCetAnnual = Math.pow(1 + simCetMonthly, 12) - 1;
  const incomeNum = Number(declaredIncome.replace(',', '.')) || 0;
  const pctIncome = incomeNum > 0 ? Math.round((estPmt / incomeNum) * 100) : 0;

  return (
    <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-6 sw-fade-in">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Link href="/" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-(--sw-text-secondary) hover:text-(--sw-text)">
            <ArrowLeft size={15} /> Voltar ao início
          </Link>
          <h1 className="text-[28px] lg:text-[32px] font-bold tracking-tight text-(--sw-text)">Crédito</h1>
          <p className="text-[13px] text-(--sw-text-secondary)">
            Consulte seus limites, gerencie o Cheque Especial, simule empréstimos e acompanhe prazos e antecipações dos seus contratos.
          </p>
        </div>
        <button type="button" onClick={loadAll} disabled={loading} className="inline-flex items-center gap-2 px-4 py-2.5 samsung-btn-outline text-[13px] font-semibold cursor-pointer self-start">
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Atualizar
        </button>
      </header>

      {notice && <div className="p-3.5 rounded-2xl sw-alert-success text-[13px] flex items-center gap-2"><CheckCircle2 size={16} /> <span>{notice}</span></div>}
      {error && <div className="p-3.5 rounded-2xl sw-alert-danger text-[13px] flex items-center gap-2"><AlertCircle size={16} /> <span>{error}</span></div>}

      {loading || !data ? (
        <div className="samsung-card py-16"><SamsungLoader label="Consultando suas linhas de crédito..." /></div>
      ) : (
        <>
          {data.creditBlockedByDelinquency && (
            <div className="p-4 rounded-2xl sw-alert-danger text-[13px] flex items-center gap-2.5">
              <AlertTriangle size={18} className="shrink-0" />
              <span>Há pendências em aberto na sua conta. Novas contratações ficam suspensas até a regularização.</span>
            </div>
          )}

          {/* BLOCO 1: SEU MOMENTO + RESUMO DE LINHAS DE CRÉDITO */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-5 samsung-card sw-card-enter sw-stagger-1 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[15px] font-bold text-(--sw-text)">
                  <Gauge size={19} className="text-(--sw-blue)" /> Seu momento de crédito
                </span>
                <span className={`text-[11px] font-bold px-3 py-1 rounded-full ${data.creditScore >= 700 ? 'bg-(--sw-success-bg) text-(--sw-success)' : data.creditScore >= 450 ? 'bg-(--sw-warning-bg) text-(--sw-warning)' : 'bg-(--sw-danger-bg) text-(--sw-danger)'}`}>
                  {data.scoreBand}
                </span>
              </div>

              <div>
                <p className="text-[40px] font-extrabold leading-none text-(--sw-blue) tabular-nums">
                  {data.creditScore}<span className="text-[14px] font-semibold text-(--sw-text-muted)"> / 1000</span>
                </p>
                <p className="text-[12px] text-(--sw-text-secondary) mt-1">
                  Situação cadastral: <strong className="text-(--sw-text)">{data.cpfStatus}</strong>
                </p>
              </div>

              <div className="h-3 rounded-full bg-(--sw-surface-muted) overflow-hidden">
                <div className={`h-full rounded-full sw-bar-grow ${data.creditScore >= 700 ? 'bg-(--sw-success)' : data.creditScore >= 450 ? 'bg-(--sw-warning)' : 'bg-(--sw-danger)'}`} style={{ width: `${scorePct}%` }} />
              </div>

              <ul className="space-y-1.5 text-[12px] text-(--sw-text-secondary) pt-1">
                {data.scoreInsights.map((tip, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <ShieldCheck size={14} className="text-(--sw-blue) shrink-0 mt-0.5" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="xl:col-span-7 samsung-card sw-card-enter sw-stagger-2 p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
                <div className="rounded-2xl bg-(--sw-surface-muted) p-4">
                  <p className="text-[11px] uppercase font-semibold text-(--sw-text-muted)">Limites no banco</p>
                  <p className="text-[22px] font-bold text-(--sw-text) mt-1">{formatBRL(data.totalBankPreApproved)}</p>
                </div>
                <div className="rounded-2xl bg-(--sw-surface-muted) p-4">
                  <p className="text-[11px] uppercase font-semibold text-(--sw-text-muted)">Em utilização</p>
                  <p className="text-[22px] font-bold text-(--sw-blue) mt-1">{formatBRL(data.totalBankContracted)}</p>
                </div>
                <div className="rounded-2xl bg-(--sw-surface-muted) p-4">
                  <p className="text-[11px] uppercase font-semibold text-(--sw-text-muted)">Disponível</p>
                  <p className="text-[22px] font-bold text-(--sw-success) mt-1">{formatBRL(data.totalBankAvailable)}</p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-(--sw-border)">
                <table className="w-full text-left text-[12.5px] border-collapse">
                  <thead className="bg-(--sw-surface-muted) border-b border-(--sw-border) text-[10.5px] uppercase text-(--sw-text-muted)">
                    <tr>
                      <th className="py-3 px-4">Modalidade</th>
                      <th className="py-3 px-3">Situação</th>
                      <th className="py-3 px-3 text-right">Em uso</th>
                      <th className="py-3 px-4 text-right">Disponível</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-(--sw-border) tabular-nums">
                    {data.creditLines.map((line) => (
                      <tr key={line.code}>
                        <td className="py-3 px-4">
                          <p className="font-bold text-(--sw-text)">{line.name}</p>
                          <p className="text-[10.5px] text-(--sw-text-muted)">{line.rateLabel}</p>
                        </td>
                        <td className="py-3 px-3">
                          <span className="text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full bg-(--sw-surface-muted) text-(--sw-text-secondary) whitespace-nowrap">
                            {line.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-(--sw-text)">{formatBRL(line.usedAmount)}</td>
                        <td className={`py-3 px-4 text-right font-bold ${line.availableAmount < 0 ? 'text-(--sw-danger)' : 'text-(--sw-success)'}`}>
                          {formatBRL(line.availableAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* BLOCO 2: CHEQUE ESPECIAL */}
          <section className="samsung-card sw-card-enter sw-stagger-3 p-6 lg:p-7 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Wallet size={20} className="text-(--sw-blue)" />
                <div>
                  <h2 className="text-[18px] font-bold text-(--sw-text)">Cheque Especial</h2>
                  <p className="text-[12px] text-(--sw-text-secondary)">
                    Limite emergencial da conta com acionamento automático quando faltar saldo.
                  </p>
                </div>
              </div>
              <span className={`text-[11px] font-bold px-3 py-1 rounded-full self-start lg:self-auto ${
                data.overdraftEnabled
                  ? 'bg-(--sw-success-bg) text-(--sw-success)'
                  : data.overdraftEligible
                  ? 'bg-(--sw-blue-soft) text-(--sw-blue)'
                  : 'bg-(--sw-surface-muted) text-(--sw-text-muted)'
              }`}>
                {data.overdraftEnabled ? 'Ativo' : data.overdraftEligible ? 'Disponível' : 'Indisponível no momento'}
              </span>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              <div className="xl:col-span-6 rounded-2xl bg-(--sw-surface-muted) border border-(--sw-border) p-5 space-y-4">
                {!data.overdraftEnabled && !data.overdraftEligible ? (
                  <p className="text-[13px] text-(--sw-text-secondary) py-4">
                    No momento não há limite de Cheque Especial disponível para contratação nesta conta.
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-3 gap-3 tabular-nums">
                      <div>
                        <p className="text-[10.5px] uppercase font-semibold text-(--sw-text-muted)">Limite ativo</p>
                        <p className="text-[19px] font-bold text-(--sw-text)">{formatBRL(data.overdraftLimit)}</p>
                      </div>
                      <div>
                        <p className="text-[10.5px] uppercase font-semibold text-(--sw-text-muted)">Utilizado</p>
                        <p className="text-[19px] font-bold text-(--sw-danger)">{formatBRL(data.overdraftUsed)}</p>
                      </div>
                      <div>
                        <p className="text-[10.5px] uppercase font-semibold text-(--sw-text-muted)">Disponível</p>
                        <p className="text-[19px] font-bold text-(--sw-success)">{formatBRL(data.overdraftAvailable)}</p>
                      </div>
                    </div>

                    {data.overdraftEligible && (
                      <div className="space-y-2.5 pt-2 border-t border-(--sw-border)">
                        <div className="flex items-center justify-between text-[12px]">
                          <span className="font-semibold text-(--sw-text-secondary) inline-flex items-center gap-1.5">
                            <SlidersHorizontal size={13} /> Limite desejado
                          </span>
                          <span className="text-[18px] font-bold text-(--sw-blue) tabular-nums">{formatBRL(desiredOdLimit)}</span>
                        </div>
                        <input
                          type="range"
                          min={minOd}
                          max={maxOd}
                          step={50}
                          value={Math.min(maxOd, Math.max(minOd, desiredOdLimit))}
                          onChange={(e) => setDesiredOdLimit(Number(e.target.value))}
                          className="sw-slider"
                        />
                        <div className="flex justify-between text-[10.5px] text-(--sw-text-muted) tabular-nums">
                          <span>Mín: {formatBRL(minOd)}</span>
                          <span>Máx: {formatBRL(maxOd)}</span>
                        </div>

                        <div className="flex flex-wrap gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={() => { setAuthErr(''); setPending({ type: 'configOverdraft', enabled: true, limit: desiredOdLimit }); }}
                            className="samsung-btn-blue px-5 py-2.5 text-[12.5px] font-semibold cursor-pointer"
                          >
                            {data.overdraftEnabled ? 'Salvar novo limite' : 'Contratar Cheque Especial'}
                          </button>
                          {data.overdraftEnabled && (
                            <button
                              type="button"
                              disabled={data.overdraftUsed > 0}
                              onClick={() => { setAuthErr(''); setPending({ type: 'configOverdraft', enabled: false, limit: 0 }); }}
                              className="samsung-btn-outline px-4 py-2.5 text-[12.5px] font-semibold text-(--sw-danger) cursor-pointer disabled:opacity-40"
                            >
                              Cancelar Cheque Especial
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="xl:col-span-6 rounded-2xl border border-(--sw-border) p-5 space-y-3">
                <h3 className="text-[14px] font-bold text-(--sw-text) inline-flex items-center gap-1.5">
                  <Info size={16} className="text-(--sw-blue)" /> Encargos e condições de uso
                </h3>
                <p className="text-[12px] text-(--sw-text-secondary) leading-relaxed">{data.overdraftTransparencyNote}</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11.5px] tabular-nums pt-1">
                  <div className="rounded-xl bg-(--sw-surface-muted) p-3">
                    <p className="text-[10px] text-(--sw-text-muted)">Juros</p>
                    <p className="font-bold text-(--sw-text)">{formatPct(data.overdraftMonthlyRate)} a.m.</p>
                    <p className="text-[10px] text-(--sw-text-muted)">{formatPct(data.overdraftAnnualRate)} a.a.</p>
                  </div>
                  <div className="rounded-xl bg-(--sw-surface-muted) p-3">
                    <p className="text-[10px] text-(--sw-text-muted)">IOF</p>
                    <p className="font-bold text-(--sw-text)">0,38% fixo</p>
                    <p className="text-[10px] text-(--sw-text-muted)">+ 0,0082% a.d.</p>
                  </div>
                  <div className="rounded-xl bg-(--sw-surface-muted) p-3">
                    <p className="text-[10px] text-(--sw-text-muted)">CET estimado</p>
                    <p className="font-bold text-(--sw-blue)">{formatPct(data.overdraftCetMonthly)} a.m.</p>
                    <p className="text-[10px] text-(--sw-text-muted)">{formatPct(data.overdraftCetAnnual)} a.a.</p>
                  </div>
                  <div className="rounded-xl bg-(--sw-surface-muted) p-3">
                    <p className="text-[10px] text-(--sw-text-muted)">Tarifa limite</p>
                    <p className="font-bold text-(--sw-success)">R$ 0,00</p>
                    <p className="text-[10px] text-(--sw-text-muted)">Isento</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* BLOCO 3: SIMULAR EMPRÉSTIMO/FINANCIAMENTO + CONTRATOS CLICÁVEIS COM DETALHAMENTO COMPLETO */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-6 samsung-card sw-card-enter sw-stagger-4 p-6 space-y-4 self-start">
              <h2 className="text-[17px] font-bold text-(--sw-text)">Simular empréstimo ou financiamento</h2>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'PERSONAL_LOAN', label: 'Pessoal', rate: '2,99% a.m.', icon: Landmark },
                  { id: 'VEHICLE_FINANCING', label: 'Veículo', rate: '1,59% a.m.', icon: Car },
                  { id: 'REAL_ESTATE', label: 'Imobiliário', rate: '0,89% a.m.', icon: Building2 },
                ].map(({ id, label, rate: rLabel, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectProduct(id as any)}
                    className={`p-3 rounded-2xl border text-left cursor-pointer space-y-1 ${productType === id ? 'border-(--sw-blue) bg-(--sw-blue-soft)' : 'border-(--sw-border) bg-(--sw-surface-muted)'}`}
                  >
                    <Icon size={15} className="text-(--sw-blue)" />
                    <p className="text-[12px] font-bold text-(--sw-text)">{label}</p>
                    <p className="text-[10px] text-(--sw-text-muted)">{rLabel}</p>
                  </button>
                ))}
              </div>

              {formErr && <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">{formErr}</div>}

              <form onSubmit={handlePrepareProposal} className="space-y-3.5">
                {productType === 'PERSONAL_LOAN' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Valor desejado (R$)</label>
                      <input type="number" step="0.01" min="300" required value={loanAmount} onChange={(e) => setLoanAmount(e.target.value)} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[14px] font-bold tabular-nums" />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Finalidade</label>
                      <select value={purpose} onChange={(e) => setPurpose(e.target.value)} className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px]">
                        <option value="Organização financeira">Organização financeira</option>
                        <option value="Reforma ou projeto pessoal">Reforma ou projeto pessoal</option>
                        <option value="Educação ou saúde">Educação ou saúde</option>
                        <option value="Capital para atividade profissional">Capital para atividade profissional</option>
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 rounded-2xl bg-(--sw-surface-muted) p-4">
                    <p className="text-[12px] font-bold text-(--sw-text)">
                      {productType === 'REAL_ESTATE' ? 'Dados do imóvel e entrada (mín. 20%)' : 'Dados do veículo e entrada (mín. 20%)'}
                    </p>
                    <input
                      type="text"
                      required
                      value={assetDescription}
                      onChange={(e) => setAssetDescription(e.target.value)}
                      placeholder={productType === 'REAL_ESTATE' ? 'Ex.: Apartamento 75m² · São Paulo - SP' : 'Ex.: Sedan 2023 · Seminovo'}
                      className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]"
                    />
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[10.5px] font-semibold text-(--sw-text-secondary) mb-1">Valor do bem (R$)</label>
                        <input type="number" step="100" required value={assetValue} onChange={(e) => setAssetValue(e.target.value)} className="w-full sw-input rounded-2xl px-3 py-2 text-[13px] font-bold tabular-nums" />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-(--sw-text-secondary) mb-1">Entrada (R$)</label>
                        <input type="number" step="100" required value={downPayment} onChange={(e) => setDownPayment(e.target.value)} className="w-full sw-input rounded-2xl px-3 py-2 text-[13px] font-bold tabular-nums" />
                      </div>
                      {productType === 'REAL_ESTATE' && (
                        <div>
                          <label className="block text-[10.5px] font-semibold text-(--sw-text-secondary) mb-1">FGTS (opcional)</label>
                          <input type="number" step="100" min="0" value={fgtsAmount} onChange={(e) => setFgtsAmount(e.target.value)} className="w-full sw-input rounded-2xl px-3 py-2 text-[13px] tabular-nums" />
                        </div>
                      )}
                    </div>
                    {productType === 'REAL_ESTATE' && (
                      <div className="flex gap-2">
                        {(['SAC', 'PRICE'] as const).map((sys) => (
                          <button key={sys} type="button" onClick={() => setAmortizationSystem(sys)} className={`flex-1 py-2 text-[11.5px] font-semibold cursor-pointer ${amortizationSystem === sys ? 'samsung-btn-tab-active' : 'samsung-btn-tab'}`}>
                            {sys === 'SAC' ? 'SAC (parcelas decrescentes)' : 'Price (parcelas fixas)'}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Renda, Ocupação e Prazo */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Renda mensal bruta (R$)</label>
                    <input type="number" step="100" min="1000" required value={declaredIncome} onChange={(e) => setDeclaredIncome(e.target.value)} className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px] font-bold tabular-nums" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Ocupação / Vínculo</label>
                    <select value={occupation} onChange={(e) => setOccupation(e.target.value)} className="w-full sw-input rounded-2xl px-3 py-2.5 text-[12.5px]">
                      <option value="CLT / Assalariado">CLT / Assalariado</option>
                      <option value="Servidor Público">Servidor Público</option>
                      <option value="MEI / Empresário">MEI / Empresário</option>
                      <option value="Profissional Autônomo">Profissional Autônomo</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Prazo</label>
                    <select value={loanInstallments} onChange={(e) => setLoanInstallments(Number(e.target.value))} className="w-full sw-input rounded-2xl px-3 py-2.5 text-[13px]">
                      {(productType === 'REAL_ESTATE' ? [120, 180, 240, 300, 360] : productType === 'VEHICLE_FINANCING' ? [12, 24, 36, 48, 60] : [6, 12, 18, 24, 36, 48]).map((m) => (
                        <option key={m} value={m}>{m} meses</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Vencimento mensal + Carência para 1ª parcela */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Melhor dia de vencimento</label>
                    <select value={dueDay} onChange={(e) => setDueDay(Number(e.target.value))} className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px]">
                      {[5, 8, 10, 12, 15, 18, 20, 25].map((d) => (
                        <option key={d} value={d}>Todo dia {d}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Início do pagamento (1ª parcela)</label>
                    <select value={graceDays} onChange={(e) => setGraceDays(Number(e.target.value))} className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px]">
                      <option value={30}>Em até 30 dias</option>
                      <option value={45}>Em até 45 dias</option>
                      <option value={60}>Em até 60 dias</option>
                    </select>
                  </div>
                </div>

                {pvNum > 0 && (
                  <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-1.5 text-[12px] tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-(--sw-text-secondary)">Valor solicitado:</span>
                      <strong className="text-(--sw-text)">{formatBRL(pvNum)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-(--sw-text-secondary)">IOF estimado:</span>
                      <strong className="text-(--sw-text)">{productType === 'REAL_ESTATE' ? 'Isento (R$ 0,00)' : formatBRL(simIof)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-(--sw-text-secondary)">Taxa nominal / CET estimado:</span>
                      <strong className="text-(--sw-text)">
                        {formatPct(rate)} a.m. ({formatPct(annualRate)} a.a.) · CET {formatPct(simCetAnnual)} a.a.
                      </strong>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-(--sw-border)">
                      <span className="text-(--sw-text-secondary)">{productType === 'REAL_ESTATE' && amortizationSystem === 'SAC' ? '1ª parcela estimada:' : 'Parcela estimada:'}</span>
                      <strong className="text-(--sw-blue) text-[14px]">{loanInstallments}x de {formatBRL(estPmt)}</strong>
                    </div>
                    <div className="flex justify-between text-[11.5px]">
                      <span className="text-(--sw-text-muted)">Total estimado ao final do prazo:</span>
                      <strong className="text-(--sw-text)">{formatBRL(estTotalPay)}</strong>
                    </div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-(--sw-text-muted)">Comprometimento de renda (máx. 30%):</span>
                      <strong className={pctIncome > 30 ? 'text-(--sw-danger)' : 'text-(--sw-success)'}>{pctIncome}%</strong>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={data.creditBlockedByDelinquency}
                  className="w-full samsung-btn-blue py-3.5 text-[13.5px] font-semibold cursor-pointer disabled:opacity-40"
                >
                  {data.creditBlockedByDelinquency
                    ? 'Indisponível no momento'
                    : productType === 'PERSONAL_LOAN'
                    ? 'Contratar empréstimo'
                    : 'Enviar proposta para análise'}
                </button>
              </form>
            </div>

            {/* MEUS CONTRATOS CLICÁVEIS COM DETALHAMENTO, PRAZOS E ANTECIPAÇÃO */}
            <div className="xl:col-span-6 samsung-card sw-card-enter sw-stagger-5 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-bold text-(--sw-text)">Meus contratos ({data.contracts.length})</h2>
                <span className="text-[11.5px] text-(--sw-text-muted)">Clique em um contrato para detalhar ou antecipar</span>
              </div>

              {data.contracts.length === 0 ? (
                <p className="text-[13px] text-(--sw-text-muted) bg-(--sw-surface-muted) rounded-2xl p-8 text-center">
                  Nenhuma proposta ou contrato ativo no momento.
                </p>
              ) : (
                <div className="space-y-3">
                  {data.contracts.map((c) => {
                    const pctPaid = c.installments > 0 ? Math.min(100, Math.round((c.paidInstallments / c.installments) * 100)) : 0;
                    const remCount = Math.max(0, c.installments - c.paidInstallments);
                    return (
                      <div
                        key={c.id}
                        onClick={() => openContractDetail(c.id, 'summary')}
                        className="rounded-2xl border border-(--sw-border) bg-(--sw-surface-muted) hover:border-(--sw-blue)/50 p-4 cursor-pointer transition-all space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              {c.contractNumber && (
                                <span className="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-(--sw-blue-soft) text-(--sw-blue)">
                                  {c.contractNumber}
                                </span>
                              )}
                              <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                                c.status === 'ACTIVE'
                                  ? 'bg-(--sw-success-bg) text-(--sw-success)'
                                  : c.status === 'UNDER_ANALYSIS'
                                  ? 'bg-(--sw-warning-bg) text-(--sw-warning)'
                                  : c.status === 'REJECTED'
                                  ? 'bg-(--sw-danger-bg) text-(--sw-danger)'
                                  : 'bg-(--sw-surface) text-(--sw-text-muted)'
                              }`}>
                                {c.status === 'ACTIVE' ? 'Ativo' : c.status === 'UNDER_ANALYSIS' ? 'Em análise' : c.status === 'REJECTED' ? 'Não aprovado' : 'Quitado'}
                              </span>
                            </div>
                            <p className="text-[15px] font-bold text-(--sw-text)">{c.title}</p>
                            {c.proposalSummary && <p className="text-[11.5px] text-(--sw-text-secondary) truncate">{c.proposalSummary}</p>}
                          </div>

                          <div className="text-left sm:text-right shrink-0 tabular-nums">
                            <p className="text-[10.5px] text-(--sw-text-muted)">Saldo devedor hoje</p>
                            <p className="text-[17px] font-extrabold text-(--sw-blue)">
                              {formatBRL(Number(c.presentPrincipalBalance ?? c.remainingBalance ?? 0))}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-(--sw-text-secondary) tabular-nums">
                          <span>Taxa: <strong className="text-(--sw-text)">{formatPct(c.monthlyRate)} a.m.</strong></span>
                          <span>Parcela: <strong className="text-(--sw-text)">{formatBRL(c.installmentAmount)}</strong></span>
                          <span>Início: <strong className="text-(--sw-text)">{formatDate(c.firstDueDate)}</strong></span>
                          <span>Término: <strong className="text-(--sw-text)">{formatDate(c.lastDueDate)}</strong></span>
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px] text-(--sw-text-muted) tabular-nums">
                            <span>{c.paidInstallments} de {c.installments} pagas ({remCount} restantes)</span>
                            <span>{pctPaid}%</span>
                          </div>
                          <div className="h-2 rounded-full bg-(--sw-surface) overflow-hidden">
                            <div className="h-full rounded-full bg-(--sw-blue) sw-bar-grow" style={{ width: `${pctPaid}%` }} />
                          </div>
                        </div>

                        {c.status === 'UNDER_ANALYSIS' && c.analysisStage && (
                          <div className="rounded-xl bg-(--sw-warning-bg) text-(--sw-warning) px-3 py-2 text-[11.5px] flex items-center gap-2">
                            <Clock size={14} className="shrink-0" />
                            <span>Etapa: <strong>{c.analysisStage}</strong></span>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-(--sw-border)">
                          <span className="inline-flex items-center gap-1 text-[12px] font-bold text-(--sw-blue)">
                            Ver detalhes, vencimentos e cronograma <ChevronRight size={14} />
                          </span>

                          {c.status === 'ACTIVE' && (
                            <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => openContractDetail(c.id, 'prepay')}
                                className="samsung-btn-blue px-3.5 py-1.5 text-[11.5px] font-semibold cursor-pointer"
                              >
                                Antecipar / Quitar
                              </button>
                              <button
                                type="button"
                                onClick={() => { setAuthErr(''); setPending({ type: 'payLoan', id: c.id }); }}
                                className="samsung-btn-outline px-3.5 py-1.5 text-[11.5px] font-semibold cursor-pointer"
                              >
                                Pagar parcela
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </>
      )}

      {/* MODAL DETALHAMENTO COMPLETO DO CONTRATO + ANTECIPAÇÃO / AMORTIZAÇÃO + CRONOGRAMA */}
      {detailOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/55 backdrop-blur-[2px] p-4 flex items-start sm:items-center justify-center">
          <div className="samsung-card sw-modal-in w-full max-w-4xl p-6 sm:p-7 space-y-5 my-auto max-h-[92vh] overflow-y-auto">
            {detailLoading || !contractDetail ? (
              <div className="py-16"><SamsungLoader label="Carregando detalhes do contrato..." /></div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-(--sw-blue-soft) text-(--sw-blue)">
                        {contractDetail.contractNumber}
                      </span>
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-(--sw-surface-muted) text-(--sw-text-secondary)">
                        Sistema {contractDetail.amortizationSystem}
                      </span>
                      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                        contractDetail.status === 'ACTIVE'
                          ? 'bg-(--sw-success-bg) text-(--sw-success)'
                          : contractDetail.status === 'PAID_OFF'
                          ? 'bg-(--sw-blue-soft) text-(--sw-blue)'
                          : 'bg-(--sw-warning-bg) text-(--sw-warning)'
                      }`}>
                        {contractDetail.status === 'ACTIVE' ? 'Contrato Ativo' : contractDetail.status === 'PAID_OFF' ? 'Quitado' : 'Em Análise'}
                      </span>
                    </div>
                    <h2 className="text-[21px] font-bold text-(--sw-text)">{contractDetail.title}</h2>
                    {contractDetail.proposalSummary && (
                      <p className="text-[12px] text-(--sw-text-secondary)">{contractDetail.proposalSummary}</p>
                    )}
                  </div>
                  <button type="button" onClick={() => setDetailOpen(false)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer shrink-0">
                    <X size={18} />
                  </button>
                </div>

                {/* Abas Internas do Contrato */}
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setDetailTab('summary')} className={`inline-flex items-center gap-1.5 px-4 py-2 text-[12.5px] font-semibold cursor-pointer ${detailTab === 'summary' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'}`}>
                    <FileText size={14} /> Resumo e Prazos
                  </button>
                  {contractDetail.status === 'ACTIVE' && (
                    <button type="button" onClick={() => setDetailTab('prepay')} className={`inline-flex items-center gap-1.5 px-4 py-2 text-[12.5px] font-semibold cursor-pointer ${detailTab === 'prepay' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'}`}>
                      <Sparkles size={14} /> Simular Antecipação / Amortização
                    </button>
                  )}
                  <button type="button" onClick={() => setDetailTab('schedule')} className={`inline-flex items-center gap-1.5 px-4 py-2 text-[12.5px] font-semibold cursor-pointer ${detailTab === 'schedule' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'}`}>
                    <Calendar size={14} /> Cronograma de Parcelas ({contractDetail.totalInstallments})
                  </button>
                </div>

                {/* ABA 1: RESUMO FINANCEIRO, TAXAS, CET E DATAS DE VENCIMENTO */}
                {detailTab === 'summary' && (
                  <div className="space-y-4 sw-fade-in">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
                      <div className="rounded-2xl bg-(--sw-surface-muted) p-4">
                        <p className="text-[10.5px] uppercase text-(--sw-text-muted)">Saldo devedor hoje</p>
                        <p className="text-[19px] font-extrabold text-(--sw-blue) mt-0.5">{formatBRL(contractDetail.presentPrincipalBalance)}</p>
                        <p className="text-[10px] text-(--sw-text-muted)">Valor p/ quitação à vista</p>
                      </div>
                      <div className="rounded-2xl bg-(--sw-surface-muted) p-4">
                        <p className="text-[10.5px] uppercase text-(--sw-text-muted)">Parcelas restantes</p>
                        <p className="text-[19px] font-bold text-(--sw-text) mt-0.5">{formatBRL(contractDetail.remainingNominalTotal)}</p>
                        <p className="text-[10px] text-(--sw-text-muted)">{contractDetail.remainingInstallments} de {contractDetail.totalInstallments} parcelas</p>
                      </div>
                      <div className="rounded-2xl bg-(--sw-success-bg) p-4">
                        <p className="text-[10.5px] uppercase text-(--sw-success)">Desconto quitando hoje</p>
                        <p className="text-[19px] font-extrabold text-(--sw-success) mt-0.5">{formatBRL(contractDetail.payoffDiscountToday)}</p>
                        <p className="text-[10px] text-(--sw-success)">Abatimento de juros futuros</p>
                      </div>
                      <div className="rounded-2xl bg-(--sw-surface-muted) p-4">
                        <p className="text-[10.5px] uppercase text-(--sw-text-muted)">Economia já obtida</p>
                        <p className="text-[19px] font-bold text-(--sw-success) mt-0.5">{formatBRL(contractDetail.totalInterestSaved)}</p>
                        <p className="text-[10px] text-(--sw-text-muted)">{contractDetail.anticipatedInstallments} parcela(s) reduzida(s)</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[12.5px] tabular-nums">
                      <dl className="divide-y divide-(--sw-border) rounded-2xl border border-(--sw-border) px-4 py-1">
                        <div className="py-2.5 flex justify-between"><dt className="text-(--sw-text-muted)">Valor financiado original</dt><dd className="font-bold text-(--sw-text)">{formatBRL(contractDetail.principalAmount)}</dd></div>
                        <div className="py-2.5 flex justify-between"><dt className="text-(--sw-text-muted)">Parcela atual</dt><dd className="font-bold text-(--sw-text)">{formatBRL(contractDetail.currentInstallmentAmount)}</dd></div>
                        <div className="py-2.5 flex justify-between"><dt className="text-(--sw-text-muted)">Taxa de juros nominal</dt><dd className="font-bold text-(--sw-text)">{formatPct(contractDetail.monthlyRate)} a.m. ({formatPct(contractDetail.annualRate)} a.a.)</dd></div>
                        <div className="py-2.5 flex justify-between"><dt className="text-(--sw-text-muted)">CET (Custo Efetivo Total)</dt><dd className="font-bold text-(--sw-blue)">{formatPct(contractDetail.cetMonthly)} a.m. ({formatPct(contractDetail.cetAnnual)} a.a.)</dd></div>
                        <div className="py-2.5 flex justify-between"><dt className="text-(--sw-text-muted)">IOF da operação</dt><dd className="font-semibold text-(--sw-text)">{contractDetail.iofAmount > 0 ? formatBRL(contractDetail.iofAmount) : 'Isento'}</dd></div>
                      </dl>

                      <dl className="divide-y divide-(--sw-border) rounded-2xl border border-(--sw-border) px-4 py-1">
                        <div className="py-2.5 flex justify-between"><dt className="text-(--sw-text-muted)">Data da contratação</dt><dd className="font-semibold text-(--sw-text)">{formatDate(contractDetail.contractedDate)}</dd></div>
                        <div className="py-2.5 flex justify-between"><dt className="text-(--sw-text-muted)">Dia de vencimento mensal</dt><dd className="font-bold text-(--sw-text)">Todo dia {contractDetail.dueDay}</dd></div>
                        <div className="py-2.5 flex justify-between"><dt className="text-(--sw-text-muted)">Início do pagamento (1ª parcela)</dt><dd className="font-bold text-(--sw-text)">{formatDate(contractDetail.firstDueDate)}</dd></div>
                        <div className="py-2.5 flex justify-between"><dt className="text-(--sw-text-muted)">Próximo vencimento</dt><dd className="font-bold text-(--sw-blue)">{formatDate(contractDetail.nextDueDate)}</dd></div>
                        <div className="py-2.5 flex justify-between"><dt className="text-(--sw-text-muted)">Término previsto (última parcela)</dt><dd className="font-bold text-(--sw-text)">{formatDate(contractDetail.lastDueDate)}</dd></div>
                      </dl>
                    </div>

                    {contractDetail.status === 'ACTIVE' && (
                      <div className="flex flex-wrap gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => { setAuthErr(''); setPending({ type: 'payLoan', id: contractDetail.id }); }}
                          className="samsung-btn-blue px-5 py-2.5 text-[13px] font-semibold cursor-pointer"
                        >
                          Pagar próxima parcela ({formatBRL(contractDetail.currentInstallmentAmount)})
                        </button>
                        <button
                          type="button"
                          onClick={() => setDetailTab('prepay')}
                          className="samsung-btn-outline px-5 py-2.5 text-[13px] font-semibold cursor-pointer"
                        >
                          Simular antecipação ou quitação
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* ABA 2: SIMULADOR E EFETIVAÇÃO DE ANTECIPAÇÃO / AMORTIZAÇÃO (PARCELA, VALOR OU QUITAÇÃO) */}
                {detailTab === 'prepay' && contractDetail.status === 'ACTIVE' && (
                  <div className="space-y-5 sw-fade-in">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {[
                        { id: 'INSTALLMENTS', title: 'Por Parcelas', sub: 'Antecipe últimas ou próximas com desconto' },
                        { id: 'AMOUNT', title: 'Por Valor (Amortizar)', sub: 'Escolha reduzir prazo ou valor da parcela' },
                        { id: 'FULL_PAYOFF', title: 'Quitar Contrato Hoje', sub: '100% de desconto dos juros futuros' },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setPrepayMode(m.id as any);
                            if (m.id === 'INSTALLMENTS') setPrepayStrategy('LAST_TO_FIRST');
                            if (m.id === 'AMOUNT') setPrepayStrategy('REDUCE_TERM');
                            if (m.id === 'FULL_PAYOFF') setPrepayStrategy('FULL_PAYOFF');
                          }}
                          className={`p-3.5 rounded-2xl border text-left cursor-pointer space-y-0.5 ${
                            prepayMode === m.id ? 'border-(--sw-blue) bg-(--sw-blue-soft)' : 'border-(--sw-border) bg-(--sw-surface-muted)'
                          }`}
                        >
                          <p className="text-[13px] font-bold text-(--sw-text)">{m.title}</p>
                          <p className="text-[11px] text-(--sw-text-secondary)">{m.sub}</p>
                        </button>
                      ))}
                    </div>

                    {prepayMode === 'INSTALLMENTS' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl bg-(--sw-surface-muted) p-4">
                        <div>
                          <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">
                            Quantas parcelas deseja antecipar? (máx. {contractDetail.remainingInstallments})
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={contractDetail.remainingInstallments}
                            value={prepayCount}
                            onChange={(e) => setPrepayCount(Math.max(1, Math.min(contractDetail.remainingInstallments, Number(e.target.value) || 1)))}
                            className="w-full sw-input rounded-2xl px-4 py-2.5 text-[15px] font-bold tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Ordem das parcelas</label>
                          <select value={prepayStrategy} onChange={(e) => setPrepayStrategy(e.target.value)} className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px]">
                            <option value="LAST_TO_FIRST">Das últimas para as primeiras (maior desconto)</option>
                            <option value="NEXT_UPCOMING">Próximas parcelas a vencer</option>
                          </select>
                        </div>
                      </div>
                    )}

                    {prepayMode === 'AMOUNT' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl bg-(--sw-surface-muted) p-4">
                        <div>
                          <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">
                            Valor a amortizar hoje (R$) — saldo devedor {formatBRL(contractDetail.presentPrincipalBalance)}
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="10"
                            max={contractDetail.presentPrincipalBalance}
                            value={prepayAmount}
                            onChange={(e) => setPrepayAmount(e.target.value)}
                            className="w-full sw-input rounded-2xl px-4 py-2.5 text-[15px] font-bold tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Como aplicar a amortização?</label>
                          <select value={prepayStrategy} onChange={(e) => setPrepayStrategy(e.target.value)} className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px]">
                            <option value="REDUCE_TERM">Reduzir o prazo (termina antes, maior economia)</option>
                            <option value="REDUCE_INSTALLMENT">Reduzir o valor mensal das parcelas</option>
                          </select>
                        </div>
                      </div>
                    )}

                    {prepaySimErr && <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">{prepaySimErr}</div>}

                    {prepaySim && !prepaySimBusy && (
                      <div className="rounded-2xl border border-(--sw-blue)/30 bg-(--sw-surface-muted) p-5 space-y-4 tabular-nums">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="rounded-xl bg-(--sw-surface) p-3.5">
                            <p className="text-[10.5px] uppercase text-(--sw-text-muted)">Valor a pagar hoje</p>
                            <p className="text-[20px] font-extrabold text-(--sw-blue)">{formatBRL(prepaySim.amountToPayNow)}</p>
                          </div>
                          <div className="rounded-xl bg-(--sw-success-bg) p-3.5">
                            <p className="text-[10.5px] uppercase text-(--sw-success)">Economia em juros</p>
                            <p className="text-[20px] font-extrabold text-(--sw-success)">{formatBRL(prepaySim.totalInterestSaved)}</p>
                          </div>
                          <div className="rounded-xl bg-(--sw-surface) p-3.5">
                            <p className="text-[10.5px] uppercase text-(--sw-text-muted)">Novo saldo devedor</p>
                            <p className="text-[20px] font-bold text-(--sw-text)">{formatBRL(prepaySim.newPresentBalance)}</p>
                          </div>
                        </div>

                        {/* Comparativo Antes vs Depois */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12px]">
                          <div className="rounded-xl border border-(--sw-border) p-3">
                            <p className="text-[10.5px] text-(--sw-text-muted)">Parcelas restantes</p>
                            <p className="font-bold text-(--sw-text)">
                              {prepaySim.currentRemainingInstallments}x → <span className="text-(--sw-blue)">{prepaySim.newRemainingInstallments}x</span>
                              {prepaySim.monthsReduced > 0 && <span className="text-(--sw-success)"> (-{prepaySim.monthsReduced} meses)</span>}
                            </p>
                          </div>
                          <div className="rounded-xl border border-(--sw-border) p-3">
                            <p className="text-[10.5px] text-(--sw-text-muted)">Valor da parcela</p>
                            <p className="font-bold text-(--sw-text)">
                              {formatBRL(prepaySim.currentInstallmentAmount)} → <span className="text-(--sw-blue)">{formatBRL(prepaySim.newInstallmentAmount)}</span>
                            </p>
                          </div>
                          <div className="rounded-xl border border-(--sw-border) p-3">
                            <p className="text-[10.5px] text-(--sw-text-muted)">Data de término</p>
                            <p className="font-bold text-(--sw-text)">
                              {formatDate(prepaySim.currentEndDate)} → <span className="text-(--sw-success)">{formatDate(prepaySim.newEndDate)}</span>
                            </p>
                          </div>
                        </div>

                        <p className="text-[12px] text-(--sw-text-secondary)">{prepaySim.summary}</p>

                        <button
                          type="button"
                          onClick={() => {
                            setAuthErr('');
                            setPending({ type: 'prepay', contractId: contractDetail.id });
                          }}
                          className="w-full samsung-btn-blue py-3.5 text-[13.5px] font-semibold cursor-pointer"
                        >
                          {prepayMode === 'FULL_PAYOFF'
                            ? `Quitar contrato hoje (${formatBRL(prepaySim.amountToPayNow)})`
                            : `Confirmar antecipação (${formatBRL(prepaySim.amountToPayNow)})`}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* ABA 3: CRONOGRAMA COMPLETO DE PARCELAS */}
                {detailTab === 'schedule' && (
                  <div className="overflow-x-auto rounded-2xl border border-(--sw-border) max-h-[420px] overflow-y-auto sw-fade-in">
                    <table className="w-full text-left text-[12px] border-collapse">
                      <thead className="sticky top-0 bg-(--sw-surface-muted) border-b border-(--sw-border) text-[10.5px] uppercase text-(--sw-text-muted)">
                        <tr>
                          <th className="py-2.5 px-3">#</th>
                          <th className="py-2.5 px-3">Vencimento</th>
                          <th className="py-2.5 px-3 text-right">Parcela</th>
                          <th className="py-2.5 px-3 text-right">Amortização</th>
                          <th className="py-2.5 px-3 text-right">Juros</th>
                          <th className="py-2.5 px-3 text-right">Saldo Devedor</th>
                          <th className="py-2.5 px-3 text-right">Situação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-(--sw-border) tabular-nums">
                        {contractDetail.schedule.map((row) => (
                          <tr key={row.number} className={row.status === 'NEXT' ? 'bg-(--sw-blue-soft)/45' : ''}>
                            <td className="py-2.5 px-3 font-bold text-(--sw-text)">{row.number}/{contractDetail.totalInstallments}</td>
                            <td className="py-2.5 px-3 text-(--sw-text-secondary)">{formatDate(row.dueDate)}</td>
                            <td className="py-2.5 px-3 text-right font-bold text-(--sw-text)">{formatBRL(row.installmentAmount)}</td>
                            <td className="py-2.5 px-3 text-right text-(--sw-text-secondary)">{row.amortizationAmount > 0 ? formatBRL(row.amortizationAmount) : '—'}</td>
                            <td className="py-2.5 px-3 text-right text-(--sw-text-secondary)">{row.interestAmount > 0 ? formatBRL(row.interestAmount) : '—'}</td>
                            <td className="py-2.5 px-3 text-right text-(--sw-text-secondary)">{formatBRL(row.remainingPrincipal)}</td>
                            <td className="py-2.5 px-3 text-right">
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                row.status === 'PAID'
                                  ? 'bg-(--sw-success-bg) text-(--sw-success)'
                                  : row.status === 'NEXT'
                                  ? 'bg-(--sw-blue-soft) text-(--sw-blue)'
                                  : 'bg-(--sw-surface-muted) text-(--sw-text-muted)'
                              }`}>
                                {row.status === 'PAID' ? 'Paga' : row.status === 'NEXT' ? 'Próxima' : 'A vencer'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      <AuthStepUpModal
        open={pending !== null}
        title="Confirmar operação"
        busy={authBusy}
        error={authErr}
        onClose={() => { setPending(null); setAuthErr(''); }}
        onConfirm={handleConfirmAuth}
      />
    </div>
  );
}
