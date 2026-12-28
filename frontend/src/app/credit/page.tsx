'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Building2,
  Car,
  CheckCircle2,
  Clock,
  Gauge,
  Info,
  Landmark,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Wallet,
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
  productType: string;
  title: string;
  principalAmount: number;
  assetValue?: number | null;
  downPayment?: number | null;
  amortizationSystem?: string;
  proposalSummary?: string;
  analysisStage?: string;
  monthlyRate: number;
  installments: number;
  paidInstallments: number;
  installmentAmount: number;
  remainingBalance: number;
  status: string;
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
  | { type: 'payLoan'; id: string };

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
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

  // Proposta realista de crédito
  const [productType, setProductType] = useState<'PERSONAL_LOAN' | 'VEHICLE_FINANCING' | 'REAL_ESTATE'>('PERSONAL_LOAN');
  const [loanAmount, setLoanAmount] = useState('5000');
  const [assetValue, setAssetValue] = useState('80000');
  const [downPayment, setDownPayment] = useState('20000');
  const [fgtsAmount, setFgtsAmount] = useState('0');
  const [amortizationSystem, setAmortizationSystem] = useState<'PRICE' | 'SAC'>('SAC');
  const [loanInstallments, setLoanInstallments] = useState(12);
  const [declaredIncome, setDeclaredIncome] = useState('6500');
  const [occupation, setOccupation] = useState('CLT / Assalariado');
  const [assetDescription, setAssetDescription] = useState('');
  const [purpose, setPurpose] = useState('Organização financeira');
  const [formErr, setFormErr] = useState('');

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
            ? 'Proposta enviada para análise de crédito e documentação! Acompanhe o andamento abaixo.'
            : 'Empréstimo contratado e valor liberado na sua conta.'
        );
      } else if (pending.type === 'payLoan') {
        await api.post(`/credit/contracts/${pending.id}/pay`, creds);
        setNotice('Parcela paga com sucesso.');
      }
      setPending(null);
      await loadAll();
    } catch (err: any) {
      setAuthErr(err.response?.data?.message || 'Não foi possível concluir a solicitação.');
    } finally {
      setAuthBusy(false);
    }
  }

  const scorePct = data ? Math.min(100, Math.round((data.creditScore / 1000) * 100)) : 0;
  const maxOd = Math.max(100, Number(data?.overdraftPreApproved || 100));
  const minOd = Math.max(100, Math.ceil(Number(data?.overdraftUsed || 0)));

  // Cálculo estimado da 1ª parcela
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
  const estPmt =
    pvNum > 0
      ? productType === 'REAL_ESTATE' && amortizationSystem === 'SAC'
        ? pvNum / loanInstallments + pvNum * rate
        : (pvNum * (rate * Math.pow(1 + rate, loanInstallments))) / (Math.pow(1 + rate, loanInstallments) - 1)
      : 0;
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
            Consulte seus limites no Banco Samsung, gerencie o Cheque Especial e simule empréstimos ou financiamentos.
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
            <div className="xl:col-span-5 samsung-card p-6 space-y-4">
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
                <div className={`h-full rounded-full ${data.creditScore >= 700 ? 'bg-(--sw-success)' : data.creditScore >= 450 ? 'bg-(--sw-warning)' : 'bg-(--sw-danger)'}`} style={{ width: `${scorePct}%` }} />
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

            <div className="xl:col-span-7 samsung-card p-6 space-y-5">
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

          {/* BLOCO 2: CHEQUE ESPECIAL — OCULTA BOTÃO DE CONTRATAR SE INDISPONÍVEL! */}
          <section className="samsung-card p-6 lg:p-7 space-y-5">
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

                    {data.overdraftUsed > 0 && (
                      <div className="pt-3 border-t border-(--sw-border) flex flex-col sm:flex-row gap-2.5">
                        <input type="number" step="0.01" min="0.01" max={data.overdraftUsed} value={repayAmount} onChange={(e) => setRepayAmount(e.target.value)} className="flex-1 sw-input rounded-2xl px-4 py-2 text-[13px] font-bold tabular-nums" />
                        <button type="button" onClick={() => { setAuthErr(''); setPending({ type: 'repayOverdraft' }); }} className="samsung-btn-primary px-4 py-2 text-[12px] font-semibold cursor-pointer">
                          Cobrir saldo utilizado
                        </button>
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
                    <p className="font-bold text-(--sw-text)">{(data.overdraftMonthlyRate * 100).toFixed(2)}% a.m.</p>
                    <p className="text-[10px] text-(--sw-text-muted)">{(data.overdraftAnnualRate * 100).toFixed(1)}% a.a.</p>
                  </div>
                  <div className="rounded-xl bg-(--sw-surface-muted) p-3">
                    <p className="text-[10px] text-(--sw-text-muted)">IOF</p>
                    <p className="font-bold text-(--sw-text)">0,38% fixo</p>
                    <p className="text-[10px] text-(--sw-text-muted)">+ 0,0082% a.d.</p>
                  </div>
                  <div className="rounded-xl bg-(--sw-surface-muted) p-3">
                    <p className="text-[10px] text-(--sw-text-muted)">CET estimado</p>
                    <p className="font-bold text-(--sw-blue)">{(data.overdraftCetMonthly * 100).toFixed(2)}% a.m.</p>
                    <p className="text-[10px] text-(--sw-text-muted)">{(data.overdraftCetAnnual * 100).toFixed(1)}% a.a.</p>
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

          {/* BLOCO 3: SIMULAR E SOLICITAR EMPRÉSTIMO OU FINANCIAMENTO (DADOS REAIS) */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-6 samsung-card p-6 space-y-4 self-start">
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
                      placeholder={productType === 'REAL_ESTATE' ? 'Ex.: Apartamento usado 75m² · São Paulo - SP' : 'Ex.: Honda Civic EXL 2023 · Seminovo'}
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

                {/* Dados Financeiros do Solicitante (obrigatórios como nos bancos reais) */}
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

                {pvNum > 0 && (
                  <div className="rounded-2xl bg-(--sw-surface-muted) p-4 space-y-1 text-[12px] tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-(--sw-text-secondary)">Valor financiado:</span>
                      <strong className="text-(--sw-text)">{formatBRL(pvNum)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-(--sw-text-secondary)">{productType === 'REAL_ESTATE' && amortizationSystem === 'SAC' ? '1ª parcela estimada:' : 'Parcela estimada:'}</span>
                      <strong className="text-(--sw-blue)">{loanInstallments}x de {formatBRL(estPmt)}</strong>
                    </div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-(--sw-text-muted)">Comprometimento de renda (máx. 30%):</span>
                      <strong className={pctIncome > 30 ? 'text-(--sw-danger)' : 'text-(--sw-success)'}>{pctIncome}%</strong>
                    </div>
                    {productType !== 'PERSONAL_LOAN' && (
                      <p className="text-[11px] text-(--sw-text-muted) pt-1 border-t border-(--sw-border)">
                        Sujeito à análise de crédito, envio de comprovante de renda e avaliação do bem antes da liberação.
                      </p>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={data.creditBlockedByDelinquency}
                  className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer disabled:opacity-40"
                >
                  {data.creditBlockedByDelinquency
                    ? 'Indisponível no momento'
                    : productType === 'PERSONAL_LOAN'
                    ? 'Enviar solicitação (senha e SToken)'
                    : 'Enviar proposta para análise'}
                </button>
              </form>
            </div>

            {/* CONTRATOS E PROPOSTAS EM ANÁLISE */}
            <div className="xl:col-span-6 samsung-card p-6 space-y-4">
              <h2 className="text-[17px] font-bold text-(--sw-text)">Propostas e contratos ({data.contracts.length})</h2>
              {data.contracts.length === 0 ? (
                <p className="text-[13px] text-(--sw-text-muted) bg-(--sw-surface-muted) rounded-2xl p-8 text-center">
                  Nenhuma proposta ou contrato ativo no momento.
                </p>
              ) : (
                <div className="divide-y divide-(--sw-border)">
                  {data.contracts.map((c) => (
                    <div key={c.id} className="py-4 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-[14.5px] font-bold text-(--sw-text)">{c.title}</p>
                            <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                              c.status === 'ACTIVE'
                                ? 'bg-(--sw-success-bg) text-(--sw-success)'
                                : c.status === 'UNDER_ANALYSIS'
                                ? 'bg-(--sw-warning-bg) text-(--sw-warning)'
                                : c.status === 'REJECTED'
                                ? 'bg-(--sw-danger-bg) text-(--sw-danger)'
                                : 'bg-(--sw-surface-muted) text-(--sw-text-muted)'
                            }`}>
                              {c.status === 'ACTIVE' ? 'Ativo' : c.status === 'UNDER_ANALYSIS' ? 'Em análise' : c.status === 'REJECTED' ? 'Não aprovado' : 'Quitado'}
                            </span>
                          </div>
                          {c.proposalSummary && <p className="text-[11.5px] text-(--sw-text-secondary) mt-0.5">{c.proposalSummary}</p>}
                          <p className="text-[12px] text-(--sw-text-secondary) tabular-nums mt-0.5">
                            Financiado: <strong>{formatBRL(c.principalAmount)}</strong> · Parcela: <strong>{formatBRL(c.installmentAmount)}</strong> ({c.paidInstallments}/{c.installments})
                          </p>
                        </div>

                        {c.status === 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => { setAuthErr(''); setPending({ type: 'payLoan', id: c.id }); }}
                            className="samsung-btn-outline px-4 py-2 text-[12px] font-semibold cursor-pointer shrink-0 self-start"
                          >
                            Pagar parcela
                          </button>
                        )}
                      </div>

                      {c.status === 'UNDER_ANALYSIS' && c.analysisStage && (
                        <div className="rounded-xl bg-(--sw-warning-bg) text-(--sw-warning) px-3.5 py-2 text-[11.5px] flex items-center gap-2">
                          <Clock size={14} className="shrink-0" />
                          <span>Etapa atual: <strong>{c.analysisStage}</strong></span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </>
      )}

      <AuthStepUpModal
        open={pending !== null}
        title="Confirmar solicitação"
        busy={authBusy}
        error={authErr}
        onClose={() => { setPending(null); setAuthErr(''); }}
        onConfirm={handleConfirmAuth}
      />
    </div>
  );
}
