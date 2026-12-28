'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  CreditCard,
  FileText,
  Flag,
  HeartPulse,
  Home,
  PhoneCall,
  RefreshCw,
  Shield,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLoader } from '@/components/SamsungLoader';
import { AuthStepUpModal } from '@/components/AuthStepUpModal';
import { lookupCep } from '@/lib/viacep';

interface PlanOption {
  planCode: string;
  policyType: 'HOME' | 'GALAXY_CARE' | 'LIFE' | 'CARD_PROTECTION';
  planTier: string;
  title: string;
  monthlyPremium: number;
  coverageAmount: number;
  deductibleInfo: string;
  gracePeriodDays: number;
  susepProcess: string;
  assistancePhone: string;
  summary: string;
  coverages: string[];
  exclusions: string[];
  claimSteps: string[];
}

interface PolicyItem {
  id: string;
  policyType: string;
  planTier?: string;
  policyNumber?: string;
  susepProcess?: string;
  insurerName?: string;
  title: string;
  monthlyPremium: number;
  coverageAmount: number;
  deductibleInfo?: string;
  gracePeriodDays?: number;
  insuredSummary?: string;
  coveragesText?: string;
  assistancePhone?: string;
  startDate?: string;
  endDate?: string;
  status: string;
}

interface ClaimItem {
  id: string;
  policyId: string;
  policyNumber?: string;
  protocolNumber: string;
  incidentType: string;
  incidentDate?: string;
  description: string;
  requiredDocuments?: string;
  status: string;
  createdAt?: string;
}

interface DisputeItem {
  id: string;
  protocolCode: string;
  disputeType: string;
  title: string;
  reason: string;
  amount: number;
  status: string;
}

type MainSection = 'insurance' | 'disputes';
type InsuranceCat = 'HOME' | 'GALAXY_CARE' | 'LIFE' | 'CARD_PROTECTION';

type PendingAuth =
  | { type: 'subscribe' }
  | { type: 'claim' };

const EXTRA_HOME_COVERAGES = [
  'Alagamento e danos por água',
  'Bicicleta (roubo/furto)',
  'Equipamentos Home Office / MEI',
  'Assistência Pet 24h',
];

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

function formatDate(raw?: string) {
  if (!raw) return '—';
  const d = new Date(raw.length === 10 ? `${raw}T12:00:00` : raw);
  return Number.isNaN(d.getTime())
    ? raw
    : new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

export default function ServicesInsurancePage() {
  const router = useRouter();
  const [section, setSection] = useState<MainSection>('insurance');
  const [cat, setCat] = useState<InsuranceCat>('HOME');

  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [policies, setPolicies] = useState<PolicyItem[]>([]);
  const [claims, setClaims] = useState<ClaimItem[]>([]);
  const [disputes, setDisputes] = useState<DisputeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Modal de Contratação Detalhada
  const [selectedPlan, setSelectedPlan] = useState<PlanOption | null>(null);
  const [formErr, setFormErr] = useState('');
  // Residencial
  const [propertyType, setPropertyType] = useState('Apartamento');
  const [occupancyRole, setOccupancyRole] = useState('Proprietário');
  const [cep, setCep] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [cityState, setCityState] = useState('São Paulo - SP');
  const [cepLoading, setCepLoading] = useState(false);
  const [extraCovs, setExtraCovs] = useState<string[]>([]);
  // Galaxy Care+
  const [deviceModel, setDeviceModel] = useState('Samsung Galaxy S25');
  const [deviceImei, setDeviceImei] = useState('');
  const [invoiceValue, setInvoiceValue] = useState('5999.00');
  // Vida
  const [beneficiaryName, setBeneficiaryName] = useState('');
  const [beneficiaryRelation, setBeneficiaryRelation] = useState('Mãe / Pai');
  // Cartão & Pix
  const [protectedScope, setProtectedScope] = useState('Conta corrente, Pix e todos os cartões ativos');
  const [acceptTerms, setAcceptTerms] = useState(false);

  // Modal Detalhes da Apólice
  const [inspectPolicy, setInspectPolicy] = useState<PolicyItem | null>(null);

  // Modal Acionar Sinistro
  const [claimPolicy, setClaimPolicy] = useState<PolicyItem | null>(null);
  const [incidentType, setIncidentType] = useState('');
  const [incidentDate, setIncidentDate] = useState('');
  const [incidentDesc, setIncidentDesc] = useState('');
  const [claimErr, setClaimErr] = useState('');

  // Step-up
  const [pendingAuth, setPendingAuth] = useState<PendingAuth | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authErr, setAuthErr] = useState('');

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [iRes, dRes] = await Promise.all([
        api.get<{ policies: PolicyItem[]; plans: PlanOption[]; claims: ClaimItem[] }>('/insurances'),
        api.get<DisputeItem[]>('/disputes'),
      ]);
      setPlans(iRes.data?.plans || []);
      setPolicies(iRes.data?.policies || []);
      setClaims(iRes.data?.claims || []);
      setDisputes(Array.isArray(dRes.data) ? dRes.data : []);
    } catch (err: any) {
      if (err.response?.status === 401) router.replace('/login');
      else setError('Não foi possível carregar seguros e contestações.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setIncidentDate((prev) => prev || new Date().toISOString().slice(0, 10));
    if (!localStorage.getItem('wallet_token')) {
      router.replace('/login');
      return;
    }
    const qs = new URLSearchParams(window.location.search);
    if (qs.get('tab') === 'disputes') setSection('disputes');
    loadAll();
  }, [router]);

  const activePolicies = useMemo(() => policies.filter((p) => p.status === 'ACTIVE'), [policies]);
  const visiblePlans = useMemo(() => plans.filter((p) => p.policyType === cat), [plans, cat]);

  function openContractModal(plan: PlanOption) {
    setSelectedPlan(plan);
    setFormErr('');
    setAcceptTerms(false);
    setExtraCovs([]);
  }

  function handleValidateSubscribe(e: React.FormEvent) {
    e.preventDefault();
    setFormErr('');
    if (!selectedPlan) return;
    if (!acceptTerms) {
      setFormErr('Confirme que leu as condições gerais, franquia, carência e exclusões do plano.');
      return;
    }
    if (selectedPlan.policyType === 'HOME') {
      if (cep.replace(/\D/g, '').length < 8 || !streetAddress.trim() || !cityState.trim()) {
        setFormErr('Preencha o CEP (8 dígitos), logradouro/número e cidade/UF do imóvel segurado.');
        return;
      }
    } else if (selectedPlan.policyType === 'GALAXY_CARE') {
      if (!deviceModel.trim() || deviceImei.replace(/\D/g, '').length !== 15) {
        setFormErr('Informe o modelo do aparelho Galaxy e o número IMEI com 15 dígitos.');
        return;
      }
    } else if (selectedPlan.policyType === 'LIFE') {
      if (!beneficiaryName.trim()) {
        setFormErr('Informe o nome completo do beneficiário principal.');
        return;
      }
    }
    setAuthErr('');
    setPendingAuth({ type: 'subscribe' });
  }

  function handleValidateClaim(e: React.FormEvent) {
    e.preventDefault();
    setClaimErr('');
    if (!incidentType.trim() || !incidentDesc.trim()) {
      setClaimErr('Informe o tipo da ocorrência e a descrição detalhada.');
      return;
    }
    setAuthErr('');
    setPendingAuth({ type: 'claim' });
  }

  async function handleConfirmAuth(creds: { password: string; stoken: string }) {
    if (!pendingAuth) return;
    setAuthBusy(true);
    setAuthErr('');
    setNotice('');
    try {
      if (pendingAuth.type === 'subscribe' && selectedPlan) {
        const res = await api.post<PolicyItem>('/insurances', {
          planCode: selectedPlan.planCode,
          propertyType,
          occupancyRole,
          cep,
          streetAddress,
          cityState,
          extraCoverages: extraCovs,
          deviceModel,
          deviceImei,
          invoiceValue,
          beneficiaryName,
          beneficiaryRelation,
          protectedScope,
          password: creds.password,
          stoken: creds.stoken,
        });
        setPendingAuth(null);
        setSelectedPlan(null);
        setNotice(`Apólice ${res.data.policyNumber} emitida com sucesso! Veja todos os detalhes abaixo.`);
        await loadAll();
      } else if (pendingAuth.type === 'claim' && claimPolicy) {
        const res = await api.post<ClaimItem>(`/insurances/${claimPolicy.id}/claims`, {
          incidentType,
          incidentDate,
          description: incidentDesc,
          password: creds.password,
          stoken: creds.stoken,
        });
        setPendingAuth(null);
        setClaimPolicy(null);
        setIncidentType('');
        setIncidentDesc('');
        setNotice(`Sinistro aberto! Protocolo ${res.data.protocolNumber} registrado para análise.`);
        await loadAll();
      }
    } catch (err: any) {
      setAuthErr(err.response?.data?.message || 'Erro ao autorizar operação.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleCancelPolicy(id: string) {
    try {
      await api.delete(`/insurances/${id}`);
      setInspectPolicy(null);
      setNotice('Apólice cancelada com sucesso.');
      await loadAll();
    } catch {}
  }

  return (
    <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-6 sw-fade-in">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Link href="/" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-(--sw-text-secondary) hover:text-(--sw-text)">
            <ArrowLeft size={15} /> Voltar ao início
          </Link>
          <h1 className="text-[28px] lg:text-[32px] font-bold tracking-tight text-(--sw-text)">
            Seguros
          </h1>
          <p className="text-[13px] text-(--sw-text-secondary)">
            Planos completos no padrão SUSEP com apólice numerada, franquia, carência, assistência 24h, acionamento de sinistros e disputas MED.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/disputes" className="samsung-btn-outline px-4 py-2.5 text-[13px] font-semibold">
            Ver Contestações
          </Link>
          <button type="button" onClick={loadAll} className="inline-flex items-center gap-2 px-4 py-2.5 samsung-btn-outline text-[13px] font-semibold cursor-pointer">
            <RefreshCw size={15} /> Atualizar
          </button>
        </div>
      </header>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setSection('insurance')} className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer ${section === 'insurance' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'}`}>
          <Shield size={15} /> Seguros &amp; Apólices ({activePolicies.length})
        </button>
        <button type="button" onClick={() => setSection('disputes')} className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer ${section === 'disputes' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'}`}>
          <Flag size={15} /> Contestações MED &amp; Cartão ({disputes.length})
        </button>
      </div>

      {notice && <div className="p-3.5 rounded-2xl sw-alert-success text-[13px] flex items-center gap-2"><CheckCircle2 size={16} /> <span>{notice}</span></div>}
      {error && <div className="p-3.5 rounded-2xl sw-alert-danger text-[13px] flex items-center gap-2"><AlertCircle size={16} /> <span>{error}</span></div>}

      {loading ? (
        <div className="samsung-card py-16"><SamsungLoader label="Carregando seguros e proteções..." /></div>
      ) : section === 'insurance' ? (
        <div className="space-y-6">
          {/* MINHAS APÓLICES ATIVAS COM NÚMERO, DETALHES E ACIONAMENTO DE SINISTRO */}
          {activePolicies.length > 0 && (
            <section className="samsung-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-bold text-(--sw-text)">
                  Minhas apólices ativas ({activePolicies.length})
                </h2>
                <span className="text-[11.5px] text-(--sw-text-muted)">
                  Central 24h Sinistros e Assistência: <strong>0800 999 2424</strong>
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4">
                {activePolicies.map((p) => (
                  <div key={p.id} className="rounded-2xl border border-(--sw-border) bg-(--sw-surface-muted) p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-(--sw-blue-soft) text-(--sw-blue)">
                          {p.policyNumber || 'APOL-999'}
                        </span>
                        <span className="text-[10.5px] font-bold text-(--sw-success)">ATIVA</span>
                      </div>
                      <h3 className="text-[15px] font-bold text-(--sw-text)">{p.title}</h3>
                      <p className="text-[11.5px] text-(--sw-text-secondary)">{p.insuredSummary}</p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-(--sw-text-muted) tabular-nums pt-1">
                        <span>LMI: <strong className="text-(--sw-text)">{formatBRL(p.coverageAmount)}</strong></span>
                        <span>Prêmio: <strong className="text-(--sw-text)">{formatBRL(p.monthlyPremium)}/mês</strong></span>
                        <span>Vigência: {formatDate(p.startDate)} a {formatDate(p.endDate)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2 border-t border-(--sw-border)">
                      <button
                        type="button"
                        onClick={() => setInspectPolicy(p)}
                        className="flex-1 samsung-btn-outline py-2 text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <FileText size={13} /> Detalhes da apólice
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setClaimErr('');
                          setIncidentType('');
                          setIncidentDesc('');
                          setClaimPolicy(p);
                        }}
                        className="flex-1 samsung-btn-blue py-2 text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <PhoneCall size={13} /> Acionar sinistro
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* SINISTROS ABERTOS */}
          {claims.length > 0 && (
            <section className="samsung-card p-6 space-y-3">
              <h2 className="text-[16px] font-bold text-(--sw-text)">Sinistros acionados ({claims.length})</h2>
              <div className="divide-y divide-(--sw-border)">
                {claims.map((c) => (
                  <div key={c.id} className="py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                    <div>
                      <p className="text-[13.5px] font-bold text-(--sw-text)">
                        {c.protocolNumber} · {c.incidentType} ({c.policyNumber})
                      </p>
                      <p className="text-[12px] text-(--sw-text-secondary)">{c.description}</p>
                      {c.requiredDocuments && (
                        <p className="text-[11px] text-(--sw-text-muted) mt-0.5">
                          <strong>Documentos necessários:</strong> {c.requiredDocuments}
                        </p>
                      )}
                    </div>
                    <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-(--sw-warning-bg) text-(--sw-warning) self-start lg:self-center shrink-0">
                      Em análise · {formatDate(c.incidentDate)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* CATÁLOGO DE SEGUROS POR CATEGORIA (3 PLANOS POR PRODUTO) */}
          <section className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'HOME', label: 'Seguro Residencial', icon: Home },
                { id: 'GALAXY_CARE', label: 'Samsung Care+ (Galaxy)', icon: Smartphone },
                { id: 'LIFE', label: 'Seguro de Vida', icon: HeartPulse },
                { id: 'CARD_PROTECTION', label: 'Cartão & Pix Protegido', icon: CreditCard },
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCat(id as InsuranceCat)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-[12.5px] font-semibold cursor-pointer ${
                    cat === id ? 'samsung-btn-tab-active' : 'samsung-btn-tab'
                  }`}
                >
                  <Icon size={15} /> {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {visiblePlans.map((plan) => (
                <div key={plan.planCode} className="samsung-card sw-card-lift p-6 flex flex-col justify-between gap-5">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-(--sw-blue-soft) text-(--sw-blue)">
                        Plano {plan.planTier}
                      </span>
                      <span className="text-[11px] font-semibold text-(--sw-success) tabular-nums">
                        LMI até {formatBRL(plan.coverageAmount)}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-[17px] font-bold text-(--sw-text)">{plan.title}</h3>
                      <p className="text-[12px] text-(--sw-text-secondary) mt-1 leading-relaxed">{plan.summary}</p>
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-(--sw-border)">
                      <p className="text-[11px] font-bold uppercase text-(--sw-text-muted)">Coberturas incluídas</p>
                      <ul className="space-y-1.5 text-[12px] text-(--sw-text)">
                        {plan.coverages.map((cov, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <Check size={14} className="text-(--sw-success) shrink-0 mt-0.5" />
                            <span>{cov}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-2xl bg-(--sw-surface-muted) p-3.5 text-[11px] text-(--sw-text-secondary) space-y-1">
                      <p><strong>Franquia:</strong> {plan.deductibleInfo}</p>
                      <p><strong>Carência:</strong> {plan.gracePeriodDays === 0 ? 'Sem carência (vigência imediata)' : `${plan.gracePeriodDays} dias (zero para acidentes)`}</p>
                      <p><strong>Processo SUSEP:</strong> <span className="font-mono">{plan.susepProcess}</span></p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-(--sw-border)">
                    <div>
                      <p className="text-[10px] uppercase text-(--sw-text-muted)">Mensalidade</p>
                      <p className="text-[22px] font-extrabold text-(--sw-text) tabular-nums">
                        {formatBRL(plan.monthlyPremium)}
                        <span className="text-[11px] font-normal text-(--sw-text-muted)">/mês</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openContractModal(plan)}
                      className="samsung-btn-blue px-5 py-2.5 text-[12.5px] font-semibold cursor-pointer"
                    >
                      Simular e contratar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : (
        /* ABA CONTESTAÇÕES (MED & CARTÃO) */
        <section className="samsung-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[17px] font-bold text-(--sw-text)">Acompanhamento de contestações (MED &amp; Cartão)</h2>
            <Link href="/extract" className="samsung-btn-outline px-4 py-2 text-[12px] font-semibold">
              Contestar Pix no extrato
            </Link>
          </div>
          {disputes.length === 0 ? (
            <p className="text-[13px] text-(--sw-text-muted)">
              Nenhuma contestação aberta. Conteste compras em <strong>Carteira → Detalhes do Cartão → Compras</strong> ou Pix no comprovante do extrato.
            </p>
          ) : (
            <div className="divide-y divide-(--sw-border)">
              {disputes.map((d) => (
                <div key={d.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-[14px] font-bold text-(--sw-text)">{d.title}</p>
                    <p className="text-[12px] text-(--sw-text-secondary)">{d.reason}</p>
                    <p className="text-[10.5px] font-mono text-(--sw-text-muted)">Protocolo {d.protocolCode} · {d.disputeType}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-(--sw-text) tabular-nums">{formatBRL(d.amount)}</span>
                    <span className={`text-[10.5px] font-bold px-2.5 py-1 rounded-full ${
                      d.status === 'APPROVED_REFUNDED'
                        ? 'bg-(--sw-success-bg) text-(--sw-success)'
                        : d.status === 'REJECTED'
                        ? 'bg-(--sw-danger-bg) text-(--sw-danger)'
                        : 'bg-(--sw-warning-bg) text-(--sw-warning)'
                    }`}>
                      {d.status === 'APPROVED_REFUNDED' ? 'Estornado' : d.status === 'REJECTED' ? 'Improcedente' : 'Em análise'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* MODAL DE CONTRATAÇÃO CONTEXTUAL (ENDEREÇO, IMEI, BENEFICIÁRIO, EXCLUSÕES, ACEITE) */}
      {selectedPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]">
          <div className="samsung-card sw-modal-in w-full max-w-2xl p-7 space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10.5px] font-bold uppercase text-(--sw-blue)">
                  Contratação · Processo SUSEP {selectedPlan.susepProcess}
                </span>
                <h2 className="text-[20px] font-bold text-(--sw-text)">{selectedPlan.title}</h2>
                <p className="text-[12px] text-(--sw-text-muted) tabular-nums">
                  Prêmio mensal: <strong>{formatBRL(selectedPlan.monthlyPremium)}</strong> · Cobertura até <strong>{formatBRL(selectedPlan.coverageAmount)}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setSelectedPlan(null)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"><X size={18} /></button>
            </div>

            {formErr && <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">{formErr}</div>}

            <form onSubmit={handleValidateSubscribe} className="space-y-4">
              {selectedPlan.policyType === 'HOME' && (
                <div className="space-y-3 rounded-2xl bg-(--sw-surface-muted) p-4">
                  <p className="text-[12px] font-bold text-(--sw-text)">Dados obrigatórios do imóvel segurado</p>
                  <div className="grid grid-cols-2 gap-3">
                    <select value={propertyType} onChange={(e) => setPropertyType(e.target.value)} className="sw-input rounded-2xl px-3.5 py-2.5 text-[13px]">
                      <option value="Apartamento">Apartamento</option>
                      <option value="Casa">Casa</option>
                      <option value="Casa em Condomínio">Casa em Condomínio</option>
                    </select>
                    <select value={occupancyRole} onChange={(e) => setOccupancyRole(e.target.value)} className="sw-input rounded-2xl px-3.5 py-2.5 text-[13px]">
                      <option value="Proprietário">Proprietário</option>
                      <option value="Inquilino">Inquilino</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      value={cep}
                      onChange={async (e) => {
                        const d = e.target.value.replace(/\D/g, '').slice(0, 8);
                        setCep(d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d);
                        if (d.length === 8) {
                          setCepLoading(true);
                          const addr = await lookupCep(d);
                          setCepLoading(false);
                          if (addr) {
                            setStreetAddress([addr.street, addr.neighborhood].filter(Boolean).join(', '));
                            setCityState(`${addr.city} - ${addr.stateCode}`);
                          }
                        }
                      }}
                      placeholder={cepLoading ? 'Buscando CEP...' : 'CEP (ex.: 01310-100)'}
                      className="sw-input rounded-2xl px-3.5 py-2.5 text-[13px] font-mono"
                    />
                    <input type="text" required value={cityState} onChange={(e) => setCityState(e.target.value)} placeholder="Cidade - UF" className="sm:col-span-2 sw-input rounded-2xl px-3.5 py-2.5 text-[13px]" />
                  </div>
                  <input type="text" required value={streetAddress} onChange={(e) => setStreetAddress(e.target.value)} placeholder="Logradouro, número, complemento e bairro" className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[13px]" />

                  <div className="space-y-1.5 pt-1">
                    <p className="text-[11px] font-semibold text-(--sw-text-secondary)">Coberturas adicionais opcionais (incluir na apólice):</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {EXTRA_HOME_COVERAGES.map((ec) => {
                        const checked = extraCovs.includes(ec);
                        return (
                          <label key={ec} className="flex items-center gap-2 text-[12px] text-(--sw-text) cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setExtraCovs((prev) => (checked ? prev.filter((x) => x !== ec) : [...prev, ec]))
                              }
                            />
                            <span>{ec}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {selectedPlan.policyType === 'GALAXY_CARE' && (
                <div className="space-y-3 rounded-2xl bg-(--sw-surface-muted) p-4">
                  <p className="text-[12px] font-bold text-(--sw-text)">Identificação do aparelho Galaxy</p>
                  <input type="text" required value={deviceModel} onChange={(e) => setDeviceModel(e.target.value)} placeholder="Modelo (ex.: Galaxy S25 256GB)" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input type="text" required maxLength={15} value={deviceImei} onChange={(e) => setDeviceImei(e.target.value.replace(/\D/g, ''))} placeholder="IMEI (15 dígitos — digite *#06#)" className="sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono" />
                    <input type="text" value={invoiceValue} onChange={(e) => setInvoiceValue(e.target.value)} placeholder="Valor da Nota Fiscal (R$)" className="sw-input rounded-2xl px-4 py-2.5 text-[13px] tabular-nums" />
                  </div>
                </div>
              )}

              {selectedPlan.policyType === 'LIFE' && (
                <div className="space-y-3 rounded-2xl bg-(--sw-surface-muted) p-4">
                  <p className="text-[12px] font-bold text-(--sw-text)">Designação de beneficiário (100%)</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input type="text" required value={beneficiaryName} onChange={(e) => setBeneficiaryName(e.target.value)} placeholder="Nome completo do beneficiário" className="sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
                    <select value={beneficiaryRelation} onChange={(e) => setBeneficiaryRelation(e.target.value)} className="sw-input rounded-2xl px-4 py-2.5 text-[13px]">
                      <option value="Mãe / Pai">Mãe / Pai</option>
                      <option value="Cônjuge / Companheiro(a)">Cônjuge / Companheiro(a)</option>
                      <option value="Filho(a)">Filho(a)</option>
                      <option value="Irmão / Irmã">Irmão / Irmã</option>
                      <option value="Outro">Outro</option>
                    </select>
                  </div>
                </div>
              )}

              {selectedPlan.policyType === 'CARD_PROTECTION' && (
                <div className="space-y-2 rounded-2xl bg-(--sw-surface-muted) p-4">
                  <p className="text-[12px] font-bold text-(--sw-text)">Escopo da proteção</p>
                  <select value={protectedScope} onChange={(e) => setProtectedScope(e.target.value)} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]">
                    <option value="Conta corrente, Pix e todos os cartões ativos">Conta corrente, Pix e todos os cartões ativos</option>
                    <option value="Somente cartões Visa Banco Samsung">Somente cartões Visa Banco Samsung</option>
                  </select>
                </div>
              )}

              {/* Condições, Riscos Excluídos e Como Acionar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11.5px]">
                <div className="rounded-2xl border border-(--sw-border) p-3.5 space-y-1">
                  <p className="font-bold text-(--sw-danger) flex items-center gap-1">
                    <AlertTriangle size={13} /> Principais riscos excluídos
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5 text-(--sw-text-secondary)">
                    {selectedPlan.exclusions.map((ex, i) => <li key={i}>{ex}</li>)}
                  </ul>
                </div>
                <div className="rounded-2xl border border-(--sw-border) p-3.5 space-y-1">
                  <p className="font-bold text-(--sw-blue) flex items-center gap-1">
                    <ShieldCheck size={13} /> Como acionar em caso de sinistro
                  </p>
                  <ol className="list-decimal pl-4 space-y-0.5 text-(--sw-text-secondary)">
                    {selectedPlan.claimSteps.map((st, i) => <li key={i}>{st}</li>)}
                  </ol>
                </div>
              </div>

              <label className="flex items-start gap-2.5 text-[12px] text-(--sw-text) cursor-pointer">
                <input type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} className="mt-1" />
                <span>
                  Li e concordo com as Condições Gerais (Processo SUSEP {selectedPlan.susepProcess}), franquia ({selectedPlan.deductibleInfo}), carência e autorização de débito mensal de {formatBRL(selectedPlan.monthlyPremium)}.
                </span>
              </label>

              <button type="submit" className="w-full samsung-btn-blue py-3.5 text-[13.5px] font-semibold cursor-pointer">
                Contratar seguro
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DETALHES DA APÓLICE CONTRATADA */}
      {inspectPolicy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]">
          <div className="samsung-card sw-modal-in w-full max-w-xl p-7 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[11px] font-bold text-(--sw-blue)">Apólice {inspectPolicy.policyNumber}</p>
                <h2 className="text-[19px] font-bold text-(--sw-text)">{inspectPolicy.title}</h2>
                <p className="text-[11px] text-(--sw-text-muted)">{inspectPolicy.insurerName}</p>
              </div>
              <button type="button" onClick={() => setInspectPolicy(null)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"><X size={18} /></button>
            </div>

            <dl className="divide-y divide-(--sw-border) text-[12.5px]">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-(--sw-text-muted)">Processo SUSEP</dt>
                <dd className="font-mono font-semibold text-(--sw-text)">{inspectPolicy.susepProcess}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-(--sw-text-muted)">Vigência (12 meses)</dt>
                <dd className="font-semibold text-(--sw-text) tabular-nums">
                  {formatDate(inspectPolicy.startDate)} até {formatDate(inspectPolicy.endDate)}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-(--sw-text-muted)">Limite Máx. de Indenização (LMI)</dt>
                <dd className="font-bold text-(--sw-success) tabular-nums">{formatBRL(inspectPolicy.coverageAmount)}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-(--sw-text-muted)">Prêmio Mensal</dt>
                <dd className="font-bold text-(--sw-text) tabular-nums">{formatBRL(inspectPolicy.monthlyPremium)}/mês</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-(--sw-text-muted)">Franquia</dt>
                <dd className="text-right text-(--sw-text)">{inspectPolicy.deductibleInfo}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-(--sw-text-muted)">Carência</dt>
                <dd className="text-(--sw-text)">{inspectPolicy.gracePeriodDays ? `${inspectPolicy.gracePeriodDays} dias` : 'Sem carência'}</dd>
              </div>
              <div className="py-2.5 space-y-1">
                <dt className="text-(--sw-text-muted)">Objeto segurado / Dados cadastrados</dt>
                <dd className="font-semibold text-(--sw-text)">{inspectPolicy.insuredSummary}</dd>
              </div>
              {inspectPolicy.coveragesText && (
                <div className="py-2.5 space-y-1">
                  <dt className="text-(--sw-text-muted)">Coberturas contratadas</dt>
                  <dd className="space-y-1">
                    {inspectPolicy.coveragesText.split(' | ').map((c, idx) => (
                      <p key={idx} className="text-[12px] text-(--sw-text)">• {c}</p>
                    ))}
                  </dd>
                </div>
              )}
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-(--sw-text-muted)">Assistência 24h / Sinistros</dt>
                <dd className="font-bold text-(--sw-blue)">{inspectPolicy.assistancePhone}</dd>
              </div>
            </dl>

            <div className="flex flex-wrap gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  const p = inspectPolicy;
                  setInspectPolicy(null);
                  setClaimPolicy(p);
                }}
                className="flex-1 samsung-btn-blue py-2.5 text-[12.5px] font-semibold cursor-pointer"
              >
                Acionar sinistro agora
              </button>
              <button
                type="button"
                onClick={() => handleCancelPolicy(inspectPolicy.id)}
                className="samsung-btn-outline px-4 py-2.5 text-[12.5px] font-semibold text-(--sw-danger) cursor-pointer"
              >
                Cancelar apólice
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL ACIONAR SINISTRO */}
      {claimPolicy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]">
          <div className="samsung-card sw-modal-in w-full max-w-md p-7 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-mono text-[11px] text-(--sw-blue)">{claimPolicy.policyNumber}</p>
                <h2 className="text-[18px] font-bold text-(--sw-text)">Acionar Sinistro / Assistência</h2>
                <p className="text-[12px] text-(--sw-text-muted)">{claimPolicy.title}</p>
              </div>
              <button type="button" onClick={() => setClaimPolicy(null)} className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"><X size={18} /></button>
            </div>

            {claimErr && <div className="p-3 rounded-2xl sw-alert-danger text-[12px]">{claimErr}</div>}

            <form onSubmit={handleValidateClaim} className="space-y-3.5">
              <input type="text" required value={incidentType} onChange={(e) => setIncidentType(e.target.value)} placeholder="Tipo de ocorrência (ex.: Dano elétrico, Chaveiro 24h, Quebra de tela)" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
              <div>
                <label className="block text-[11px] font-semibold text-(--sw-text-secondary) mb-1">Data da ocorrência</label>
                <input type="date" required value={incidentDate} onChange={(e) => setIncidentDate(e.target.value)} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
              </div>
              <textarea rows={3} required value={incidentDesc} onChange={(e) => setIncidentDesc(e.target.value)} placeholder="Descreva o ocorrido e informe se já há Boletim de Ocorrência ou fotos..." className="w-full sw-input rounded-2xl p-3.5 text-[13px]" />
              <p className="text-[11px] text-(--sw-text-muted)">
                Em emergências imediatas (incêndio, chaveiro, socorro), ligue também para <strong>{claimPolicy.assistancePhone}</strong>.
              </p>
              <button type="submit" className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer">
                Abrir sinistro
              </button>
            </form>
          </div>
        </div>
      )}

      <AuthStepUpModal
        open={pendingAuth !== null}
        title={pendingAuth?.type === 'subscribe' ? 'Autorizar contratação do seguro' : 'Autorizar abertura de sinistro'}
        busy={authBusy}
        error={authErr}
        onClose={() => { setPendingAuth(null); setAuthErr(''); }}
        onConfirm={handleConfirmAuth}
      />
    </div>
  );
}
