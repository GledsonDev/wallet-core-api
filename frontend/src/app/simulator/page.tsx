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
  Landmark,
  Package,
  RefreshCw,
  Send,
  ShieldAlert,
  Store,
  TrendingDown,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLoader } from '@/components/SamsungLoader';
import { AuthStepUpModal } from '@/components/AuthStepUpModal';

const SANDBOX_ENABLED = process.env.NEXT_PUBLIC_SANDBOX_MODE !== 'false';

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

interface DisputeItem {
  id: string;
  protocolCode: string;
  title: string;
  amount: number;
  status: string;
}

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

export default function SimulatorPage() {
  const router = useRouter();
  const [cards, setCards] = useState<CardItem[]>([]);
  const [virtuals, setVirtuals] = useState<CardItem[]>([]);
  const [closable, setClosable] = useState<ClosableInvoice[]>([]);
  const [pixKeys, setPixKeys] = useState<PixKeyItem[]>([]);
  const [pendingContracts, setPendingContracts] = useState<CreditContractItem[]>([]);
  const [disputes, setDisputes] = useState<DisputeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Cartão alvo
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

  // Fechar fatura específica
  const [closeMonth, setCloseMonth] = useState('');
  const [simulatePastDue, setSimulatePastDue] = useState(false);

  // Reduzir limite
  const [reduceLimitValue, setReduceLimitValue] = useState('500');
  const [reduceReason, setReduceReason] = useState('Revisão periódica de crédito');

  // Webhook Pix recebido (movido da tela /pix para o Simulador!)
  const [whKey, setWhKey] = useState('');
  const [whAmount, setWhAmount] = useState('1500');
  const [whPayer, setWhPayer] = useState('Remetente Teste S.A.');

  // Atraso
  const [overdueDays, setOverdueDays] = useState(0);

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

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [cRes, kRes, crRes, dRes] = await Promise.all([
        api.get<CardItem[]>('/cards'),
        api.get<PixKeyItem[]>('/pix/keys').catch(() => ({ data: [] })),
        api.get<{ contracts: CreditContractItem[] }>('/credit').catch(() => ({ data: { contracts: [] } })),
        api.get<DisputeItem[]>('/disputes'),
      ]);
      const samsungCards = (Array.isArray(cRes.data) ? cRes.data : []).filter((c) => !c.external);
      setCards(samsungCards);
      const keys = Array.isArray(kRes.data) ? kRes.data : [];
      setPixKeys(keys);
      if (keys.length > 0 && !whKey) setWhKey(keys[0].keyValue);

      setPendingContracts((crRes.data?.contracts || []).filter((c) => c.status === 'UNDER_ANALYSIS'));
      setDisputes(Array.isArray(dRes.data) ? dRes.data : []);

      const target = selectedPhysicalId && samsungCards.some((c) => c.id === selectedPhysicalId)
        ? selectedPhysicalId
        : samsungCards[0]?.id || '';
      setSelectedPhysicalId(target);
      if (target) await loadCardExtras(target);
    } catch (err: any) {
      if (err.response?.status === 401) router.replace('/login');
      else setError('Erro ao carregar ambiente de simulação.');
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

  if (!SANDBOX_ENABLED) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-16 text-center space-y-3">
        <h1 className="text-[22px] font-bold text-(--sw-text)">Simulador desativado em produção</h1>
        <Link href="/" className="samsung-btn-blue inline-block px-5 py-2.5 text-[13px] font-semibold">Voltar ao início</Link>
      </div>
    );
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
      setNotice('Compra simulada com sucesso!');
      await loadAll();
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
      await loadAll();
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
      await loadAll();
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
      setNotice(`Recebimento Pix de R$ ${whAmount} creditado via Webhook!`);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Cadastre uma chave Pix em /pix antes de simular recebimento.');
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
      setNotice(`Limite ajustado pelo banco (disponível agora: ${formatBRL(Number(res.data.availableLimit ?? 0))}).`);
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao reduzir limite.');
    }
  }

  async function handleDecideContract(id: string, approve: boolean) {
    setError('');
    setNotice('');
    try {
      await api.post(`/credit/sandbox/contracts/${id}/decide`, { approve });
      setNotice(approve ? 'Proposta de crédito aprovada!' : 'Proposta de crédito reprovada.');
      await loadAll();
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
      setNotice(res.data?.message || 'Status de atraso atualizado.');
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao simular atraso.');
    }
  }

  async function handleResolveDispute(id: string, approve: boolean) {
    setError('');
    setNotice('');
    try {
      await api.post(`/disputes/${id}/sandbox/resolve`, { approve });
      setNotice(approve ? 'Contestação aprovada!' : 'Contestação rejeitada.');
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao resolver contestação.');
    }
  }

  return (
    <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-6 sw-fade-in">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Link href="/" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-(--sw-text-secondary) hover:text-(--sw-text)">
            <ArrowLeft size={15} /> Voltar ao início
          </Link>
          <div className="flex items-center gap-2.5">
            <FlaskConical size={24} className="text-(--sw-blue)" />
            <h1 className="text-[28px] lg:text-[32px] font-bold tracking-tight text-(--sw-text)">Simulador de Testes</h1>
          </div>
          <p className="text-[13px] text-(--sw-text-secondary)">
            Central isolada para testes operacionais (Webhook Pix, compras, fechamento de fatura, logística de entrega, análise de crédito e disputas).
          </p>
        </div>
        <button type="button" onClick={loadAll} className="inline-flex items-center gap-2 px-4 py-2.5 samsung-btn-outline text-[13px] font-semibold cursor-pointer self-start">
          <RefreshCw size={15} /> Atualizar
        </button>
      </header>

      {notice && <div className="p-3.5 rounded-2xl sw-alert-success text-[13px] flex items-center gap-2"><CheckCircle2 size={16} /> <span>{notice}</span></div>}
      {error && <div className="p-3.5 rounded-2xl sw-alert-danger text-[13px] flex items-center gap-2"><AlertCircle size={16} /> <span>{error}</span></div>}

      {loading ? (
        <div className="samsung-card py-14"><SamsungLoader label="Carregando controles de teste..." /></div>
      ) : (
        <>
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
            {/* 1. SIMULAR COMPRA */}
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

            {/* 2. FECHAR FATURA ESPECÍFICA */}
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

            {/* 3. SIMULAR RECEBIMENTO PIX (WEBHOOK MOVIDO DE /pix) */}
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

            {/* 4. AVANÇAR ENTREGA DO CARTÃO FÍSICO */}
            <section className="samsung-card p-6 space-y-3">
              <div className="flex items-center gap-2"><Package size={18} className="text-(--sw-blue)" /><h2 className="text-[16px] font-bold text-(--sw-text)">4. Logística de entrega do cartão</h2></div>
              <p className="text-[12px] text-(--sw-text-secondary)">
                Avança uma etapa do rastreamento do cartão físico selecionado: Produção → Enviado → Saiu para entrega → Entregue (libera desbloqueio por CVV).
              </p>
              <button type="button" disabled={!selectedPhysicalId} onClick={handleAdvanceDelivery} className="w-full samsung-btn-outline py-2.5 text-[12.5px] font-semibold cursor-pointer disabled:opacity-40">
                Avançar etapa de entrega
              </button>
            </section>

            {/* 5. REDUÇÃO DE LIMITE PELO BANCO */}
            <section className="samsung-card p-6 space-y-3">
              <div className="flex items-center gap-2"><TrendingDown size={18} className="text-(--sw-danger)" /><h2 className="text-[16px] font-bold text-(--sw-text)">5. Redução de limite pelo banco</h2></div>
              <form onSubmit={handleBankReduceLimit} className="space-y-2.5">
                <input type="number" step="0.01" min="50" required value={reduceLimitValue} onChange={(e) => setReduceLimitValue(e.target.value)} placeholder="Novo limite R$" className="w-full sw-input rounded-2xl px-4 py-2 text-[13px] tabular-nums" />
                <input type="text" value={reduceReason} onChange={(e) => setReduceReason(e.target.value)} placeholder="Motivo" className="w-full sw-input rounded-2xl px-4 py-2 text-[13px]" />
                <button type="submit" disabled={!selectedPhysicalId} className="w-full samsung-btn-outline py-2 text-[12.5px] font-semibold cursor-pointer">Aplicar redução</button>
              </form>
            </section>

            {/* 6. ATRASO / INADIMPLÊNCIA */}
            <section className="samsung-card p-6 space-y-3">
              <div className="flex items-center gap-2"><ShieldAlert size={18} className="text-(--sw-warning)" /><h2 className="text-[16px] font-bold text-(--sw-text)">6. Simular atraso na conta</h2></div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => handleSetOverdue(0)} className={`px-3.5 py-2 text-[12px] font-semibold cursor-pointer ${overdueDays === 0 ? 'samsung-btn-blue' : 'samsung-btn-outline'}`}>0 dias (Em dia)</button>
                <button type="button" onClick={() => handleSetOverdue(15)} className={`px-3.5 py-2 text-[12px] font-semibold cursor-pointer ${overdueDays === 15 ? 'samsung-btn-blue' : 'samsung-btn-outline'}`}>15 dias</button>
                <button type="button" onClick={() => handleSetOverdue(95)} className={`px-3.5 py-2 text-[12px] font-semibold cursor-pointer ${overdueDays === 95 ? 'samsung-btn-blue' : 'samsung-btn-outline'}`}>95 dias (≥ 90d)</button>
              </div>
            </section>

            {/* 7. APROVAR / REPROVAR PROPOSTAS DE CRÉDITO EM ANÁLISE */}
            <section className="samsung-card p-6 space-y-3 lg:col-span-2">
              <div className="flex items-center gap-2"><Landmark size={18} className="text-(--sw-blue)" /><h2 className="text-[16px] font-bold text-(--sw-text)">7. Mesa de Crédito · Propostas em análise ({pendingContracts.length})</h2></div>
              {pendingContracts.length === 0 ? (
                <p className="text-[12.5px] text-(--sw-text-muted)">Nenhuma proposta de empréstimo ou financiamento aguardando decisão.</p>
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

            {/* 8. RESOLVER CONTESTAÇÕES */}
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
          </div>
        </>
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
