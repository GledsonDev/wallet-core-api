'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  CalendarX2,
  CheckCircle2,
  CreditCard,
  FlaskConical,
  Globe,
  KeyRound,
  Landmark,
  Lock,
  Package,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Store,
  TrendingDown,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLoader } from '@/components/SamsungLoader';
import { AuthStepUpModal } from '@/components/AuthStepUpModal';

interface AuditItem {
  id: string;
  eventType: string;
  details: string;
  timestamp: string;
}

interface CardItem {
  id: string;
  nickname?: string;
  brand?: string;
  tier?: string;
  cardNumberMasked?: string;
  availableLimit?: number;
  external?: boolean;
}

interface ClosableInvoice {
  referenceMonth: string;
  status: string;
  totalAmount: number;
}

interface PixKeyItem {
  id: string;
  keyType: string;
  keyValue: string;
}

interface CreditContractItem {
  id: string;
  title: string;
  principalAmount: number;
  proposalSummary?: string;
  status: string;
}

interface PendingRedemptionItem {
  id: string;
  productName: string;
  netAmount: number;
  liquidityLabel: string;
  expectedSettlementDate: string;
}

interface DisputeItem {
  id: string;
  protocolCode: string;
  title: string;
  amount: number;
  status: string;
}

const AUDITOR_OPERATOR_CODE = 'AUDIT-999';

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

function formatMonth(ym: string) {
  if (!ym || !ym.includes('-')) return ym;
  const [y, m] = ym.split('-');
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(
    new Date(Number(y), Number(m) - 1, 1)
  );
}

function formatDateTime(raw?: string) {
  if (!raw) return '—';
  const d = new Date(raw);
  return Number.isNaN(d.getTime())
    ? raw
    : new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(d);
}

export default function HiddenAuditAndSimulatorPage() {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);
  const [operatorId, setOperatorId] = useState('');
  const [pin, setPin] = useState('');
  const [gateErr, setGateErr] = useState('');

  const [tab, setTab] = useState<'audit' | 'simulator'>('audit');
  const [logs, setLogs] = useState<AuditItem[]>([]);
  const [logFilter, setLogFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Estado da Central de Simulação integrada
  const [cards, setCards] = useState<CardItem[]>([]);
  const [virtuals, setVirtuals] = useState<CardItem[]>([]);
  const [closable, setClosable] = useState<ClosableInvoice[]>([]);
  const [pixKeys, setPixKeys] = useState<PixKeyItem[]>([]);
  const [pendingContracts, setPendingContracts] = useState<CreditContractItem[]>([]);
  const [disputes, setDisputes] = useState<DisputeItem[]>([]);
  const [pendingRedemptions, setPendingRedemptions] = useState<PendingRedemptionItem[]>([]);

  const [selectedPhysicalId, setSelectedPhysicalId] = useState('');
  const [selectedCardId, setSelectedCardId] = useState('');
  const [channel, setChannel] = useState<'PHYSICAL' | 'ONLINE'>('PHYSICAL');
  const [merchant, setMerchant] = useState('Loja Exemplo Shopping');
  const [category, setCategory] = useState('ELETRONICOS');
  const [amount, setAmount] = useState('450');
  const [installments, setInstallments] = useState(3);
  const [authOpen, setAuthOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authErr, setAuthErr] = useState('');

  const [closeMonth, setCloseMonth] = useState('');
  const [simulatePastDue, setSimulatePastDue] = useState(false);
  const [reduceLimitValue, setReduceLimitValue] = useState('500');
  const [reduceReason, setReduceReason] = useState('Revisão periódica de crédito');
  const [whKey, setWhKey] = useState('');
  const [whAmount, setWhAmount] = useState('1500');
  const [whPayer, setWhPayer] = useState('Remetente Teste S.A.');
  const [overdueDays, setOverdueDays] = useState(0);
  const [schedType, setSchedType] = useState<'CREDIT' | 'DEBIT'>('CREDIT');
  const [schedCat, setSchedCat] = useState('SALARIO');
  const [schedDesc, setSchedDesc] = useState('Salário Mensal · Empresa S.A.');
  const [schedAmount, setSchedAmount] = useState('5500');
  const [schedDate, setSchedDate] = useState('');
  const [odSimDays, setOdSimDays] = useState(10);

  async function loadCardExtras(physicalId: string) {
    if (!physicalId) return;
    try {
      const res = await api.get<{ virtualCards: CardItem[]; closableInvoices: ClosableInvoice[] }>(`/cards/${physicalId}`);
      setVirtuals(res.data?.virtualCards || []);
      const opts = res.data?.closableInvoices || [];
      setClosable(opts);
      setCloseMonth(opts[0]?.referenceMonth || '');
      setSelectedCardId(physicalId);
    } catch {
      setVirtuals([]);
      setClosable([]);
      setCloseMonth('');
    }
  }

  async function loadBackofficeData() {
    setLoading(true);
    setError('');
    try {
      const [lRes, cRes, kRes, crRes, dRes, iRes] = await Promise.all([
        api.get<AuditItem[]>('/security/audit-logs?limit=150'),
        api.get<CardItem[]>('/cards').catch(() => ({ data: [] })),
        api.get<PixKeyItem[]>('/pix/keys').catch(() => ({ data: [] })),
        api.get<{ contracts: CreditContractItem[] }>('/credit').catch(() => ({ data: { contracts: [] } })),
        api.get<DisputeItem[]>('/disputes').catch(() => ({ data: [] })),
        api.get<{ pendingRedemptions?: PendingRedemptionItem[] }>('/investments').catch(() => ({ data: { pendingRedemptions: [] } })),
      ]);

      setLogs(Array.isArray(lRes.data) ? lRes.data : []);
      const samsungCards = (Array.isArray(cRes.data) ? cRes.data : []).filter((c) => !c.external);
      setCards(samsungCards);
      const keys = Array.isArray(kRes.data) ? kRes.data : [];
      setPixKeys(keys);
      if (keys.length > 0 && !whKey) setWhKey(keys[0].keyValue);

      setPendingContracts((crRes.data?.contracts || []).filter((c) => c.status === 'UNDER_ANALYSIS'));
      setDisputes(Array.isArray(dRes.data) ? dRes.data : []);
      setPendingRedemptions(Array.isArray(iRes.data?.pendingRedemptions) ? iRes.data.pendingRedemptions : []);

      const target = selectedPhysicalId && samsungCards.some((c) => c.id === selectedPhysicalId)
        ? selectedPhysicalId
        : samsungCards[0]?.id || '';
      setSelectedPhysicalId(target);
      if (target) await loadCardExtras(target);
    } catch (err: any) {
      if (err.response?.status === 401) router.replace('/login');
      else setError('Não foi possível sincronizar o painel interno.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setSchedDate((prev) => prev || new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10));
    if (!localStorage.getItem('wallet_token')) {
      router.replace('/login');
      return;
    }
    if (sessionStorage.getItem('sw_audit_unlocked') === 'true') {
      setAuthorized(true);
      loadBackofficeData();
    }
  }, [router]);

  function handleAuditorLogin(e: React.FormEvent) {
    e.preventDefault();
    setGateErr('');
    if (operatorId.trim().toUpperCase() !== AUDITOR_OPERATOR_CODE || pin.trim() !== '999000') {
      setGateErr('Credenciais de operador inválidas.');
      return;
    }
    sessionStorage.setItem('sw_audit_unlocked', 'true');
    setAuthorized(true);
    loadBackofficeData();
  }

  function handleLock() {
    sessionStorage.removeItem('sw_audit_unlocked');
    setAuthorized(false);
    setOperatorId('');
    setPin('');
  }

  async function handleConfirmPurchase(creds: { password: string; stoken: string }) {
    setAuthBusy(true);
    setAuthErr('');
    setNotice('');
    try {
      await api.post(`/cards/${selectedCardId || selectedPhysicalId}/purchases`, {
        merchantName: merchant.trim(),
        category,
        channel,
        totalAmount: Number(amount.replace(',', '.')),
        installments,
        password: creds.password,
        stoken: creds.stoken,
      });
      setAuthOpen(false);
      setNotice('Compra simulada com sucesso.');
      await loadBackofficeData();
    } catch (err: any) {
      setAuthErr(err.response?.data?.message || 'Erro ao lançar compra.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleCloseInvoice(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPhysicalId) return;
    setError('');
    setNotice('');
    try {
      const res = await api.post<{ message: string }>(`/cards/${selectedPhysicalId}/sandbox/close-invoice`, {
        referenceMonth: closeMonth || undefined,
        simulatePastDue,
      });
      setNotice(res.data?.message || 'Fatura fechada.');
      await loadBackofficeData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao fechar fatura.');
    }
  }

  async function handleAdvanceDelivery() {
    if (!selectedPhysicalId) return;
    setError('');
    setNotice('');
    try {
      const res = await api.post<{ message: string }>(`/cards/${selectedPhysicalId}/sandbox/advance-delivery`);
      setNotice(res.data?.message || 'Etapa de entrega avançada.');
      await loadBackofficeData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao avançar entrega.');
    }
  }

  async function handleSimulatePixWebhook(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.post('/pix/webhook/simulate', {
        key: whKey.trim(),
        amount: Number(whAmount.replace(',', '.')),
        payerName: whPayer.trim() || 'Remetente Externo',
      });
      setNotice(`Recebimento Pix de R$ ${whAmount} creditado via Webhook.`);
      await loadBackofficeData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Cadastre uma chave Pix em /pix antes de simular.');
    }
  }

  async function handleBankReduceLimit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPhysicalId) return;
    setError('');
    setNotice('');
    try {
      const res = await api.post<CardItem>(`/cards/${selectedPhysicalId}/sandbox/bank-reduce-limit`, {
        newLimit: Number(reduceLimitValue.replace(',', '.')),
        reason: reduceReason.trim(),
      });
      setNotice(`Limite reduzido pelo banco (disponível: ${formatBRL(Number(res.data.availableLimit ?? 0))}).`);
      await loadBackofficeData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao reduzir limite.');
    }
  }

  async function handleDecideContract(id: string, approve: boolean) {
    setError('');
    setNotice('');
    try {
      await api.post(`/credit/sandbox/contracts/${id}/decide`, { approve });
      setNotice(approve ? 'Proposta aprovada!' : 'Proposta reprovada.');
      await loadBackofficeData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao decidir proposta.');
    }
  }

  async function handleSetOverdue(days: number) {
    setOverdueDays(days);
    setError('');
    setNotice('');
    try {
      const res = await api.post<{ message: string }>('/credit/sandbox/delinquency', { daysOverdue: days });
      setNotice(res.data?.message || 'Atraso atualizado.');
      await loadBackofficeData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao simular atraso.');
    }
  }

  async function handleSettleRedemption(id: string) {
    setError('');
    setNotice('');
    try {
      const res = await api.post<{ message: string }>(`/investments/sandbox/redemptions/${id}/settle`);
      setNotice(res.data?.message || 'Resgate liquidado!');
      await loadBackofficeData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao liquidar resgate.');
    }
  }

  async function handleCreateScheduled(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.post('/statement/sandbox/scheduled', {
        type: schedType,
        category: schedCat,
        description: schedDesc.trim(),
        amount: Number(schedAmount.replace(',', '.')),
        expectedDate: schedDate,
      });
      setNotice('Lançamento futuro adicionado! Veja em tempo real em Extrato → Lançamentos futuros.');
      await loadBackofficeData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao agendar lançamento futuro.');
    }
  }

  async function handleSimulateOdDays() {
    setError('');
    setNotice('');
    try {
      const res = await api.post<{ message: string }>('/statement/sandbox/overdraft-days', { extraDays: Math.max(0, odSimDays - 1) });
      setNotice(res.data?.message || 'Dias de uso do Cheque Especial atualizados.');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao simular dias de Cheque Especial.');
    }
  }

  async function handleResolveDispute(id: string, approve: boolean) {
    setError('');
    setNotice('');
    try {
      await api.post(`/disputes/${id}/sandbox/resolve`, { approve });
      setNotice(approve ? 'Contestação aprovada!' : 'Contestação rejeitada.');
      await loadBackofficeData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao resolver contestação.');
    }
  }

  if (!authorized) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 sw-fade-in">
        <div className="samsung-card sw-pop-in p-8 space-y-5">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center">
              <Lock size={20} />
            </span>
            <div>
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-(--sw-blue)">Acesso Restrito · Backoffice</p>
              <h1 className="text-[20px] font-bold text-(--sw-text)">Auditoria &amp; Simulação</h1>
            </div>
          </div>

          <p className="text-[12.5px] text-(--sw-text-secondary)">
            Ambiente interno reservado para consulta de auditoria e ferramentas de simulação operacional. Autentique-se como operador para continuar.
          </p>

          {gateErr && (
            <div className="p-3 rounded-2xl sw-alert-danger text-[12px] flex items-center gap-2">
              <AlertCircle size={15} /> <span>{gateErr}</span>
            </div>
          )}

          <form onSubmit={handleAuditorLogin} className="space-y-3.5">
            <div>
              <label className="block text-[11.5px] font-semibold text-(--sw-text-secondary) mb-1">Matrícula do Operador</label>
              <input
                type="text"
                required
                value={operatorId}
                onChange={(e) => setOperatorId(e.target.value)}
                placeholder="AUDIT-999"
                className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-semibold text-(--sw-text-secondary) mb-1">Chave de Operador</label>
              <div className="relative">
                <KeyRound size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-(--sw-text-muted)" />
                <input
                  type="password"
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="PIN de operador"
                  className="w-full sw-input rounded-2xl pl-9 pr-4 py-2.5 text-[13px] font-mono"
                />
              </div>
            </div>
            <button type="submit" className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer">
              Entrar no Backoffice
            </button>
          </form>

          <Link href="/" className="block text-center text-[12px] font-semibold text-(--sw-text-muted) hover:text-(--sw-text)">
            Voltar para a conta
          </Link>
        </div>
      </div>
    );
  }

  const filteredLogs = logFilter.trim()
    ? logs.filter(
        (l) =>
          l.eventType.toLowerCase().includes(logFilter.toLowerCase()) ||
          l.details.toLowerCase().includes(logFilter.toLowerCase())
      )
    : logs;

  return (
    <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-6 sw-fade-in">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Link href="/" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-(--sw-text-secondary) hover:text-(--sw-text)">
            <ArrowLeft size={15} /> Voltar ao início
          </Link>
          <div className="flex items-center gap-2">
            <ShieldCheck size={22} className="text-(--sw-blue)" />
            <h1 className="text-[28px] font-bold tracking-tight text-(--sw-text)">Backoffice · Auditoria &amp; Simulação</h1>
          </div>
          <p className="text-[13px] text-(--sw-text-secondary)">
            Ambiente interno protegido para trilha de auditoria e simulação de eventos bancários.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={loadBackofficeData} className="inline-flex items-center gap-1.5 px-4 py-2.5 samsung-btn-outline text-[12.5px] font-semibold cursor-pointer">
            <RefreshCw size={14} /> Atualizar
          </button>
          <button type="button" onClick={handleLock} className="inline-flex items-center gap-1.5 px-4 py-2.5 samsung-btn-primary text-[12.5px] font-semibold cursor-pointer">
            <Lock size={14} /> Bloquear Backoffice
          </button>
        </div>
      </header>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setTab('audit')} className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer ${tab === 'audit' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'}`}>
          <ShieldCheck size={15} /> Trilha de Auditoria ({logs.length})
        </button>
        <button type="button" onClick={() => setTab('simulator')} className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold cursor-pointer ${tab === 'simulator' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'}`}>
          <FlaskConical size={15} /> Central de Simulação
        </button>
      </div>

      {notice && <div className="p-3.5 rounded-2xl sw-alert-success text-[13px] flex items-center gap-2"><CheckCircle2 size={16} /> <span>{notice}</span></div>}
      {error && <div className="p-3.5 rounded-2xl sw-alert-danger text-[13px] flex items-center gap-2"><AlertCircle size={16} /> <span>{error}</span></div>}

      {loading ? (
        <div className="samsung-card py-14"><SamsungLoader label="Sincronizando backoffice..." /></div>
      ) : tab === 'audit' ? (
        <div className="space-y-4 sw-fade-in">
          <input
            type="text"
            value={logFilter}
            onChange={(e) => setLogFilter(e.target.value)}
            placeholder="Filtrar eventos ou detalhes (ex.: LOGIN, PIX, CARD, PASSWORD, DEVICE)..."
            className="w-full max-w-lg sw-input rounded-2xl px-4 py-2.5 text-[13px]"
          />
          <div className="samsung-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12.5px] border-collapse">
                <thead className="bg-(--sw-surface-muted) border-b border-(--sw-border) text-[10.5px] uppercase text-(--sw-text-muted)">
                  <tr>
                    <th className="py-3.5 px-5">Data / Hora</th>
                    <th className="py-3.5 px-4">Evento</th>
                    <th className="py-3.5 px-5">Detalhamento</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-(--sw-border)">
                  {filteredLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-3 px-5 font-mono text-[11.5px] text-(--sw-text-muted) whitespace-nowrap">{formatDateTime(l.timestamp)}</td>
                      <td className="py-3 px-4">
                        <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-(--sw-blue-soft) text-(--sw-blue)">
                          {l.eventType}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-(--sw-text)">{l.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6 sw-fade-in">
          {cards.length > 0 && (
            <div className="samsung-card p-5 flex flex-col md:flex-row md:items-center gap-4">
              <label className="text-[13px] font-bold text-(--sw-text) shrink-0">Cartão Banco Samsung alvo:</label>
              <select
                value={selectedPhysicalId}
                onChange={(e) => {
                  setSelectedPhysicalId(e.target.value);
                  loadCardExtras(e.target.value);
                }}
                className="flex-1 sw-input rounded-2xl px-4 py-2.5 text-[13.5px] font-semibold"
              >
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nickname || `${c.brand} ${c.tier}`} · {c.cardNumberMasked} (Disp.: {formatBRL(Number(c.availableLimit ?? 0))})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
            <section className="samsung-card p-6 space-y-4">
              <div className="flex items-center gap-2"><CreditCard size={18} className="text-(--sw-blue)" /><h2 className="text-[16px] font-bold text-(--sw-text)">1. Simular compra no cartão</h2></div>
              {cards.length === 0 ? (
                <p className="text-[12.5px] text-(--sw-text-muted)">Peça um cartão Banco Samsung em /cards.</p>
              ) : (
                <form onSubmit={(e) => { e.preventDefault(); setAuthErr(''); setAuthOpen(true); }} className="space-y-3">
                  <select value={selectedCardId} onChange={(e) => { setSelectedCardId(e.target.value); if (e.target.value !== selectedPhysicalId) setChannel('ONLINE'); }} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]">
                    <option value={selectedPhysicalId}>Cartão Físico Principal</option>
                    {virtuals.map((v) => <option key={v.id} value={v.id}>Virtual ({v.nickname}) · {v.cardNumberMasked}</option>)}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setChannel('PHYSICAL')} className={`py-2 text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${channel === 'PHYSICAL' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'}`}><Store size={14} /> Loja física</button>
                    <button type="button" onClick={() => setChannel('ONLINE')} className={`py-2 text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${channel === 'ONLINE' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'}`}><Globe size={14} /> Online</button>
                  </div>
                  <input type="text" required value={merchant} onChange={(e) => setMerchant(e.target.value)} placeholder="Estabelecimento" className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]" />
                  <div className="grid grid-cols-3 gap-2">
                    <select value={category} onChange={(e) => setCategory(e.target.value)} className="sw-input rounded-2xl px-2 py-2.5 text-[12px]">
                      <option value="ELETRONICOS">Eletrônicos</option><option value="MERCADO">Mercado</option><option value="VIAGEM">Viagem</option><option value="RESTAURANTE">Restaurante</option><option value="SERVICOS">Serviços</option>
                    </select>
                    <input type="number" step="0.01" min="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} className="sw-input rounded-2xl px-3 py-2.5 text-[13px] tabular-nums" />
                    <select value={installments} onChange={(e) => setInstallments(Number(e.target.value))} className="sw-input rounded-2xl px-2 py-2.5 text-[13px]">
                      {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => <option key={n} value={n}>{n}x</option>)}
                    </select>
                  </div>
                  <button type="submit" className="w-full samsung-btn-blue py-2.5 text-[13px] font-semibold cursor-pointer">Lançar compra</button>
                </form>
              )}
            </section>

            <section className="samsung-card p-6 space-y-4">
              <div className="flex items-center gap-2"><CalendarX2 size={18} className="text-(--sw-blue)" /><h2 className="text-[16px] font-bold text-(--sw-text)">2. Fechar fatura específica</h2></div>
              <form onSubmit={handleCloseInvoice} className="space-y-3">
                <select value={closeMonth} onChange={(e) => setCloseMonth(e.target.value)} disabled={closable.length === 0} className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px]">
                  {closable.length === 0 ? <option value="">Nenhuma fatura disponível</option> : closable.map((opt) => (
                    <option key={opt.referenceMonth} value={opt.referenceMonth}>{formatMonth(opt.referenceMonth)} ({opt.status}) · {formatBRL(opt.totalAmount)}</option>
                  ))}
                </select>
                <label className="flex items-start gap-2 text-[12px] text-(--sw-text) cursor-pointer rounded-xl bg-(--sw-surface-muted) p-3">
                  <input type="checkbox" checked={simulatePastDue} onChange={(e) => setSimulatePastDue(e.target.checked)} className="mt-0.5" />
                  <span><strong>Marcar vencimento ultrapassado</strong> (testa rotativo/atraso)</span>
                </label>
                <button type="submit" disabled={!selectedPhysicalId || closable.length === 0} className="w-full samsung-btn-primary py-2.5 text-[13px] font-semibold cursor-pointer disabled:opacity-40">Fechar fatura selecionada</button>
              </form>
            </section>

            <section className="samsung-card p-6 space-y-4">
              <div className="flex items-center gap-2"><Send size={18} className="text-(--sw-blue)" /><h2 className="text-[16px] font-bold text-(--sw-text)">3. Webhook · Receber Pix</h2></div>
              <form onSubmit={handleSimulatePixWebhook} className="space-y-3">
                <select value={whKey} onChange={(e) => setWhKey(e.target.value)} className="w-full sw-input rounded-2xl px-3.5 py-2.5 text-[12.5px] font-mono">
                  {pixKeys.length === 0 ? <option value="">Cadastre uma chave Pix em /pix</option> : pixKeys.map((k) => (
                    <option key={k.id} value={k.keyValue}>{k.keyType}: {k.keyValue}</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2.5">
                  <input type="number" step="0.01" min="0.01" required value={whAmount} onChange={(e) => setWhAmount(e.target.value)} placeholder="Valor R$" className="sw-input rounded-2xl px-3.5 py-2.5 text-[13px] tabular-nums" />
                  <input type="text" value={whPayer} onChange={(e) => setWhPayer(e.target.value)} placeholder="Pagador" className="sw-input rounded-2xl px-3.5 py-2.5 text-[13px]" />
                </div>
                <button type="submit" disabled={!whKey} className="w-full samsung-btn-blue py-2.5 text-[13px] font-semibold cursor-pointer disabled:opacity-40">Simular crédito Pix</button>
              </form>
            </section>

            <section className="samsung-card p-6 space-y-3">
              <div className="flex items-center gap-2"><Package size={18} className="text-(--sw-blue)" /><h2 className="text-[16px] font-bold text-(--sw-text)">4. Logística de entrega do cartão</h2></div>
              <p className="text-[12px] text-(--sw-text-secondary)">
                Avança uma etapa do rastreamento do cartão físico: Produção → Enviado → Saiu para entrega → Entregue.
              </p>
              <button type="button" disabled={!selectedPhysicalId} onClick={handleAdvanceDelivery} className="w-full samsung-btn-outline py-2.5 text-[12.5px] font-semibold cursor-pointer disabled:opacity-40">
                Avançar etapa de entrega
              </button>
            </section>

            <section className="samsung-card p-6 space-y-3">
              <div className="flex items-center gap-2"><TrendingDown size={18} className="text-(--sw-danger)" /><h2 className="text-[16px] font-bold text-(--sw-text)">5. Redução de limite pelo banco</h2></div>
              <form onSubmit={handleBankReduceLimit} className="space-y-2.5">
                <input type="number" step="0.01" min="50" required value={reduceLimitValue} onChange={(e) => setReduceLimitValue(e.target.value)} placeholder="Novo limite R$" className="w-full sw-input rounded-2xl px-4 py-2 text-[13px] tabular-nums" />
                <input type="text" value={reduceReason} onChange={(e) => setReduceReason(e.target.value)} placeholder="Motivo" className="w-full sw-input rounded-2xl px-4 py-2 text-[13px]" />
                <button type="submit" disabled={!selectedPhysicalId} className="w-full samsung-btn-outline py-2 text-[12.5px] font-semibold cursor-pointer">Aplicar redução</button>
              </form>
            </section>

            <section className="samsung-card p-6 space-y-3">
              <div className="flex items-center gap-2"><ShieldAlert size={18} className="text-(--sw-warning)" /><h2 className="text-[16px] font-bold text-(--sw-text)">6. Simular atraso na conta</h2></div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => handleSetOverdue(0)} className={`px-3.5 py-2 text-[12px] font-semibold cursor-pointer ${overdueDays === 0 ? 'samsung-btn-blue' : 'samsung-btn-outline'}`}>0 dias (Em dia)</button>
                <button type="button" onClick={() => handleSetOverdue(15)} className={`px-3.5 py-2 text-[12px] font-semibold cursor-pointer ${overdueDays === 15 ? 'samsung-btn-blue' : 'samsung-btn-outline'}`}>15 dias</button>
                <button type="button" onClick={() => handleSetOverdue(95)} className={`px-3.5 py-2 text-[12px] font-semibold cursor-pointer ${overdueDays === 95 ? 'samsung-btn-blue' : 'samsung-btn-outline'}`}>95 dias (≥ 90d)</button>
              </div>
            </section>

            <section className="samsung-card p-6 space-y-3 lg:col-span-2">
              <div className="flex items-center gap-2"><Landmark size={18} className="text-(--sw-blue)" /><h2 className="text-[16px] font-bold text-(--sw-text)">7. Mesa de Crédito · Propostas em análise ({pendingContracts.length})</h2></div>
              {pendingContracts.length === 0 ? (
                <p className="text-[12.5px] text-(--sw-text-muted)">Nenhuma proposta aguardando decisão.</p>
              ) : (
                <ul className="divide-y divide-(--sw-border)">
                  {pendingContracts.map((c) => (
                    <li key={c.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="text-[13.5px] font-bold text-(--sw-text)">{c.title} · {formatBRL(c.principalAmount)}</p>
                        <p className="text-[11.5px] text-(--sw-text-muted)">{c.proposalSummary}</p>
                      </div>
                      <div className="flex gap-2 shrink-0">
                        <button type="button" onClick={() => handleDecideContract(c.id, true)} className="samsung-btn-blue px-3.5 py-1.5 text-[11.5px] font-semibold cursor-pointer">Aprovar</button>
                        <button type="button" onClick={() => handleDecideContract(c.id, false)} className="samsung-btn-outline px-3.5 py-1.5 text-[11.5px] font-semibold cursor-pointer">Reprovar</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="samsung-card p-6 space-y-3">
              <h2 className="text-[16px] font-bold text-(--sw-text)">8. Resolver contestações</h2>
              {disputes.filter((d) => d.status === 'UNDER_REVIEW').length === 0 ? (
                <p className="text-[12.5px] text-(--sw-text-muted)">Nenhuma contestação pendente.</p>
              ) : (
                <ul className="divide-y divide-(--sw-border)">
                  {disputes.filter((d) => d.status === 'UNDER_REVIEW').map((d) => (
                    <li key={d.id} className="py-3 space-y-2">
                      <div>
                        <p className="text-[13px] font-bold text-(--sw-text)">{d.title}</p>
                        <p className="text-[11px] text-(--sw-text-muted)">{d.protocolCode} · {formatBRL(d.amount)}</p>
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => handleResolveDispute(d.id, true)} className="samsung-btn-blue px-3 py-1.5 text-[11px] font-semibold cursor-pointer">Aprovar</button>
                        <button type="button" onClick={() => handleResolveDispute(d.id, false)} className="samsung-btn-outline px-3 py-1.5 text-[11px] font-semibold cursor-pointer">Rejeitar</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="samsung-card p-6 space-y-3 lg:col-span-3">
              <h2 className="text-[16px] font-bold text-(--sw-text)">9. Liquidar resgates de investimentos pendentes ({pendingRedemptions.length})</h2>
              {pendingRedemptions.length === 0 ? (
                <p className="text-[12.5px] text-(--sw-text-muted)">Nenhum resgate D+1 ou D+2 aguardando liquidação.</p>
              ) : (
                <ul className="divide-y divide-(--sw-border)">
                  {pendingRedemptions.map((r) => (
                    <li key={r.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="text-[13.5px] font-bold text-(--sw-text)">{r.productName} · {formatBRL(r.netAmount)}</p>
                        <p className="text-[11.5px] text-(--sw-text-muted)">{r.liquidityLabel} · Previsto: {r.expectedSettlementDate}</p>
                      </div>
                      <button type="button" onClick={() => handleSettleRedemption(r.id)} className="samsung-btn-blue px-4 py-1.5 text-[11.5px] font-semibold cursor-pointer self-start sm:self-center">
                        Liquidar agora na conta
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="samsung-card p-6 space-y-4 lg:col-span-2">
              <h2 className="text-[16px] font-bold text-(--sw-text)">10. Agendar lançamento futuro no extrato (Salário, Tarifa, Crédito)</h2>
              <form onSubmit={handleCreateScheduled} className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
                <select value={schedType} onChange={(e) => { setSchedType(e.target.value as any); setSchedCat(e.target.value === 'CREDIT' ? 'SALARIO' : 'TARIFA'); }} className="sw-input rounded-2xl px-3 py-2 text-[12.5px]">
                  <option value="CREDIT">Crédito (+)</option>
                  <option value="DEBIT">Débito (-)</option>
                </select>
                <select value={schedCat} onChange={(e) => setSchedCat(e.target.value)} className="sw-input rounded-2xl px-3 py-2 text-[12.5px]">
                  <option value="SALARIO">Salário</option>
                  <option value="CREDITO_FUTURO">Crédito futuro</option>
                  <option value="TARIFA">Tarifa</option>
                  <option value="JUROS">Juros</option>
                  <option value="IOF">IOF</option>
                </select>
                <input type="text" required value={schedDesc} onChange={(e) => setSchedDesc(e.target.value)} placeholder="Descrição" className="sm:col-span-2 sw-input rounded-2xl px-3.5 py-2 text-[12.5px]" />
                <input type="number" step="0.01" min="0.01" required value={schedAmount} onChange={(e) => setSchedAmount(e.target.value)} placeholder="Valor R$" className="sw-input rounded-2xl px-3 py-2 text-[12.5px] tabular-nums" />
                <input type="date" required value={schedDate} onChange={(e) => setSchedDate(e.target.value)} className="sw-input rounded-2xl px-3 py-2 text-[12px]" />
                <button type="submit" className="sm:col-span-6 samsung-btn-blue py-2.5 text-[12.5px] font-semibold cursor-pointer">
                  Adicionar aos Lançamentos Futuros
                </button>
              </form>
            </section>

            <section className="samsung-card p-6 space-y-3">
              <h2 className="text-[16px] font-bold text-(--sw-text)">11. Simular dias no Cheque Especial</h2>
              <p className="text-[12px] text-(--sw-text-secondary)">
                Avança os dias de uso do saldo negativo para testar juros e IOF acumulados em tempo real no extrato.
              </p>
              <div className="flex gap-2">
                <input type="number" min={1} max={90} value={odSimDays} onChange={(e) => setOdSimDays(Number(e.target.value))} className="w-24 sw-input rounded-2xl px-3 py-2 text-[13px] font-bold tabular-nums" />
                <button type="button" onClick={handleSimulateOdDays} className="flex-1 samsung-btn-outline py-2 text-[12px] font-semibold cursor-pointer">
                  Aplicar dias de uso
                </button>
              </div>
            </section>
          </div>
        </div>
      )}

      <AuthStepUpModal
        open={authOpen}
        title="Autorizar compra simulada"
        busy={authBusy}
        error={authErr}
        onClose={() => { setAuthOpen(false); setAuthErr(''); }}
        onConfirm={handleConfirmPurchase}
      />
    </div>
  );
}
