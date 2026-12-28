'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  CalendarClock,
  CreditCard,
  FileText,
  Landmark,
  RefreshCw,
  Search,
  Send,
  Shield,
  TrendingUp,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLoader } from '@/components/SamsungLoader';

interface StatementItem {
  id: string;
  amount: number;
  type: 'CREDIT' | 'DEBIT' | string;
  status?: string;
  counterpartyName?: string | null;
  counterpartyDocumentMasked?: string | null;
  counterpartyBranch?: string | null;
  counterpartyAccount?: string | null;
  pixKeyType?: string | null;
  infoPagador?: string | null;
  endToEndId?: string | null;
  createdAt?: string;
}

interface FutureEntryItem {
  id: string;
  source: string;
  type: 'CREDIT' | 'DEBIT';
  category: string;
  description: string;
  amount: number;
  expectedDate: string;
  status: string;
}

interface OverdraftSummary {
  inUse: boolean;
  enabled: boolean;
  limit: number;
  used: number;
  available: number;
  daysUsed: number;
  monthlyRate: number;
  dailyRate: number;
  accruedInterest: number;
  accruedIof: number;
  totalAccruedCharges: number;
  nextChargeDate: string;
}

interface EnrichedStatement {
  balance: number;
  blockedBalance: number;
  overdraft: OverdraftSummary;
  futureEntries: FutureEntryItem[];
  futureCreditsTotal: number;
  futureDebitsTotal: number;
  projectedBalance: number;
}

type MainTab = 'posted' | 'future';
type TypeFilter = 'ALL' | 'CREDIT' | 'DEBIT';
type CategoryFilter = 'ALL' | 'PIX' | 'CARD' | 'INVEST' | 'CREDIT' | 'INSURANCE' | 'OTHER';

function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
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
      }).format(d);
}

function formatShortDate(raw?: string) {
  if (!raw) return '—';
  const d = new Date(raw.length === 10 ? `${raw}T12:00:00` : raw);
  return Number.isNaN(d.getTime())
    ? raw
    : new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

function classifyTransaction(tx: StatementItem): { code: CategoryFilter; label: string } {
  const txt = `${tx.infoPagador || ''} ${tx.endToEndId || ''}`.toLowerCase();
  if (txt.includes('seguro') || txt.includes('apólice') || txt.includes('apolice')) {
    return { code: 'INSURANCE', label: 'Seguros' };
  }
  if (txt.includes('fatura') || txt.includes('cashback') || txt.includes('cartão')) {
    return { code: 'CARD', label: 'Cartão' };
  }
  if (txt.includes('aplicação') || txt.includes('resgate') || txt.includes('investback') || txt.includes('cdb') || txt.includes('tesouro')) {
    return { code: 'INVEST', label: 'Investimentos' };
  }
  if (txt.includes('empréstimo') || txt.includes('financiamento') || txt.includes('parcela') || txt.includes('cheque especial') || txt.includes('adiantamento')) {
    return { code: 'CREDIT', label: 'Crédito' };
  }
  if (tx.endToEndId || txt.includes('pix') || txt.includes('ted')) {
    return { code: 'PIX', label: txt.includes('ted') ? 'TED' : 'Pix' };
  }
  return { code: 'OTHER', label: 'Conta' };
}

function futureCategoryLabel(cat: string) {
  switch (cat) {
    case 'SALARIO': return 'Salário';
    case 'JUROS': return 'Juros';
    case 'IOF': return 'IOF';
    case 'TARIFA': return 'Tarifa';
    case 'CREDITO_FUTURO': return 'Crédito futuro';
    case 'DEBITO_AUTOMATICO': return 'Débito programado';
    default: return cat;
  }
}

function categoryIcon(code: CategoryFilter) {
  switch (code) {
    case 'PIX': return Send;
    case 'CARD': return CreditCard;
    case 'INVEST': return TrendingUp;
    case 'CREDIT': return Landmark;
    case 'INSURANCE': return Shield;
    default: return FileText;
  }
}

export default function ExtractPage() {
  const router = useRouter();
  const [mainTab, setMainTab] = useState<MainTab>('posted');
  const [items, setItems] = useState<StatementItem[]>([]);
  const [enriched, setEnriched] = useState<EnrichedStatement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [query, setQuery] = useState('');

  async function loadStatement() {
    setLoading(true);
    setError('');
    try {
      const [sRes, eRes] = await Promise.all([
        api.get<StatementItem[] | { transactions?: StatementItem[]; items?: StatementItem[] }>('/accounts/statement'),
        api.get<EnrichedStatement>('/statement/enriched').catch(() => ({ data: null })),
      ]);
      const raw = sRes.data;
      const list = Array.isArray(raw)
        ? raw
        : Array.isArray(raw?.transactions)
        ? raw.transactions
        : Array.isArray(raw?.items)
        ? raw.items
        : [];
      setItems(list);
      if (eRes.data) setEnriched(eRes.data);
    } catch (err: any) {
      if (err.response?.status === 401) router.replace('/login');
      else setError('Não foi possível carregar o extrato da conta.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!localStorage.getItem('wallet_token')) {
      router.replace('/login');
      return;
    }
    loadStatement();
  }, [router]);

  const totalCredits = useMemo(
    () =>
      items
        .filter((i) => (i.type || '').toUpperCase() === 'CREDIT')
        .reduce((acc, i) => acc + Number(i.amount || 0), 0),
    [items]
  );

  const totalDebits = useMemo(
    () =>
      items
        .filter((i) => (i.type || '').toUpperCase() === 'DEBIT')
        .reduce((acc, i) => acc + Number(i.amount || 0), 0),
    [items]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (typeFilter !== 'ALL' && (item.type || '').toUpperCase() !== typeFilter) return false;
      if (categoryFilter !== 'ALL' && classifyTransaction(item).code !== categoryFilter) return false;
      if (!q) return true;
      return (
        (item.counterpartyName || '').toLowerCase().includes(q) ||
        (item.infoPagador || '').toLowerCase().includes(q) ||
        (item.endToEndId || '').toLowerCase().includes(q) ||
        (item.counterpartyDocumentMasked || '').toLowerCase().includes(q)
      );
    });
  }, [items, typeFilter, categoryFilter, query]);

  const futureEntries = enriched?.futureEntries || [];
  const od = enriched?.overdraft;
  const currentBalance = Number(enriched?.balance ?? 0);

  return (
    <div className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-6 sw-fade-in">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Link href="/" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-(--sw-text-secondary) hover:text-(--sw-text)">
            <ArrowLeft size={15} /> Voltar ao início
          </Link>
          <h1 className="text-[28px] lg:text-[32px] font-bold tracking-tight text-(--sw-text)">Extrato</h1>
          <p className="text-[13px] text-(--sw-text-secondary)">
            Movimentações efetivadas, lançamentos futuros em tempo real e acompanhamento diário de Cheque Especial.
          </p>
        </div>

        <button
          type="button"
          onClick={loadStatement}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2.5 samsung-btn-outline text-[13px] font-semibold cursor-pointer self-start disabled:opacity-50"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Atualizar
        </button>
      </header>

      {/* PAINEL DE USO DO CHEQUE ESPECIAL NO EXTRATO (QUANDO EM USO / SALDO NEGATIVO) */}
      {od?.inUse && (
        <section className="samsung-card sw-card-enter p-6 border border-(--sw-danger)/40 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-full bg-(--sw-danger-bg) text-(--sw-danger) flex items-center justify-center shrink-0">
                <AlertTriangle size={19} />
              </span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-(--sw-danger)">
                  Cheque Especial em utilização · Acompanhamento diário
                </p>
                <h2 className="text-[16px] font-bold text-(--sw-text)">
                  Saldo devedor de {formatBRL(od.used)} · {od.daysUsed} dia(s) utilizado(s)
                </h2>
                <p className="text-[12px] text-(--sw-text-secondary)">
                  Os juros (7,99% a.m.) e IOF (0,38% + 0,0082% a.d.) acumulam diariamente e constam em <strong>Lançamentos Futuros</strong> para débito em{' '}
                  <strong>{formatShortDate(od.nextChargeDate)}</strong>.
                </p>
              </div>
            </div>
            <Link href="/credit" className="samsung-btn-outline px-4 py-2 text-[12px] font-semibold self-start lg:self-center shrink-0">
              Gerenciar Cheque Especial
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 tabular-nums text-[12px]">
            <div className="rounded-2xl bg-(--sw-surface-muted) p-3.5">
              <p className="text-[10px] uppercase font-semibold text-(--sw-text-muted)">Em uso</p>
              <p className="text-[16px] font-extrabold text-(--sw-danger) mt-0.5">{formatBRL(od.used)}</p>
            </div>
            <div className="rounded-2xl bg-(--sw-surface-muted) p-3.5">
              <p className="text-[10px] uppercase font-semibold text-(--sw-text-muted)">Dias utilizados</p>
              <p className="text-[16px] font-extrabold text-(--sw-text) mt-0.5">{od.daysUsed} dia(s)</p>
            </div>
            <div className="rounded-2xl bg-(--sw-surface-muted) p-3.5">
              <p className="text-[10px] uppercase font-semibold text-(--sw-text-muted)">Juros acumulados</p>
              <p className="text-[16px] font-extrabold text-(--sw-warning) mt-0.5">{formatBRL(od.accruedInterest)}</p>
            </div>
            <div className="rounded-2xl bg-(--sw-surface-muted) p-3.5">
              <p className="text-[10px] uppercase font-semibold text-(--sw-text-muted)">IOF acumulado</p>
              <p className="text-[16px] font-extrabold text-(--sw-warning) mt-0.5">{formatBRL(od.accruedIof)}</p>
            </div>
            <div className="rounded-2xl bg-(--sw-danger-bg) p-3.5 col-span-2 sm:col-span-1">
              <p className="text-[10px] uppercase font-semibold text-(--sw-danger)">Total encargos hoje</p>
              <p className="text-[16px] font-extrabold text-(--sw-danger) mt-0.5">{formatBRL(od.totalAccruedCharges)}</p>
            </div>
          </div>
        </section>
      )}

      {/* Resumo Financeiro em 4 Cards (Saldo Atual REAL + Saldo Projetado + Entradas + Saídas) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="samsung-card sw-card-enter sw-stagger-1 p-5">
          <p className="text-[11px] font-semibold uppercase text-(--sw-text-muted)">Saldo atual em conta</p>
          <p className={`text-[22px] font-extrabold mt-1 ${currentBalance < 0 ? 'text-(--sw-danger)' : 'text-(--sw-blue)'}`}>
            {formatBRL(currentBalance)}
          </p>
        </div>
        <div className="samsung-card sw-card-enter sw-stagger-2 p-5">
          <p className="text-[11px] font-semibold uppercase text-(--sw-text-muted)">Saldo projetado (c/ futuros)</p>
          <p className={`text-[22px] font-bold mt-1 ${Number(enriched?.projectedBalance ?? currentBalance) < 0 ? 'text-(--sw-danger)' : 'text-(--sw-text)'}`}>
            {formatBRL(Number(enriched?.projectedBalance ?? currentBalance))}
          </p>
        </div>
        <div className="samsung-card sw-card-enter sw-stagger-3 p-5">
          <p className="text-[11px] font-semibold uppercase text-(--sw-text-muted)">Entradas no extrato</p>
          <p className="text-[22px] font-bold text-(--sw-success) mt-1">+ {formatBRL(totalCredits)}</p>
        </div>
        <div className="samsung-card sw-card-enter sw-stagger-4 p-5">
          <p className="text-[11px] font-semibold uppercase text-(--sw-text-muted)">Saídas no extrato</p>
          <p className="text-[22px] font-bold text-(--sw-text) mt-1">- {formatBRL(totalDebits)}</p>
        </div>
      </section>

      {/* Abas Principais: Movimentações Efetivadas vs Lançamentos Futuros */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setMainTab('posted')}
          className={`inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-semibold cursor-pointer ${
            mainTab === 'posted' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'
          }`}
        >
          <FileText size={15} /> Movimentações ({items.length})
        </button>
        <button
          type="button"
          onClick={() => setMainTab('future')}
          className={`inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-semibold cursor-pointer ${
            mainTab === 'future' ? 'samsung-btn-tab-active' : 'samsung-btn-tab'
          }`}
        >
          <CalendarClock size={15} /> Lançamentos futuros ({futureEntries.length})
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl sw-alert-danger text-[13px] flex items-center gap-2">
          <AlertCircle size={16} /> <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="samsung-card py-16">
          <SamsungLoader label="Carregando extrato..." />
        </div>
      ) : mainTab === 'future' ? (
        /* === ABA LANÇAMENTOS FUTUROS EM TEMPO REAL === */
        <section className="space-y-4 sw-fade-in">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 tabular-nums">
            <div className="samsung-card p-5 flex items-center justify-between">
              <span className="text-[12.5px] font-semibold text-(--sw-text-secondary)">Créditos futuros previstos (salário, resgates)</span>
              <strong className="text-[18px] text-(--sw-success)">+ {formatBRL(Number(enriched?.futureCreditsTotal ?? 0))}</strong>
            </div>
            <div className="samsung-card p-5 flex items-center justify-between">
              <span className="text-[12.5px] font-semibold text-(--sw-text-secondary)">Débitos futuros previstos (juros, IOF, tarifas, parcelas)</span>
              <strong className="text-[18px] text-(--sw-danger)">- {formatBRL(Number(enriched?.futureDebitsTotal ?? 0))}</strong>
            </div>
          </div>

          {futureEntries.length === 0 ? (
            <div className="samsung-card p-12 text-center space-y-2">
              <CalendarClock size={28} className="mx-auto text-(--sw-text-muted)" />
              <p className="text-[14px] font-semibold text-(--sw-text)">Nenhum lançamento futuro agendado ou provisionado.</p>
              <p className="text-[12.5px] text-(--sw-text-muted)">
                Provisões de juros/IOF do Cheque Especial, resgates D+1/D+2, parcelas de crédito e salários futuros aparecem aqui automaticamente em tempo real.
              </p>
            </div>
          ) : (
            <div className="samsung-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead className="bg-(--sw-surface-muted) border-b border-(--sw-border) text-[11px] uppercase tracking-wider text-(--sw-text-muted)">
                    <tr>
                      <th className="py-3.5 px-5">Data prevista</th>
                      <th className="py-3.5 px-3">Categoria</th>
                      <th className="py-3.5 px-4">Descrição</th>
                      <th className="py-3.5 px-3">Situação</th>
                      <th className="py-3.5 px-5 text-right">Valor previsto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-(--sw-border)">
                    {futureEntries.map((fe) => {
                      const isCredit = fe.type === 'CREDIT';
                      return (
                        <tr key={fe.id} className="hover:bg-(--sw-surface-muted)/50 transition-colors">
                          <td className="py-3.5 px-5 font-semibold tabular-nums text-(--sw-text) whitespace-nowrap">
                            {formatShortDate(fe.expectedDate)}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                              isCredit ? 'bg-(--sw-success-bg) text-(--sw-success)' : 'bg-(--sw-warning-bg) text-(--sw-warning)'
                            }`}>
                              {futureCategoryLabel(fe.category)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-(--sw-text)">{fe.description}</td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span className="text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full bg-(--sw-blue-soft) text-(--sw-blue)">
                              {fe.status === 'PROVISIONED' ? 'Em provisão (tempo real)' : 'Agendado'}
                            </span>
                          </td>
                          <td className={`py-3.5 px-5 text-right font-extrabold tabular-nums whitespace-nowrap text-[14.5px] ${
                            isCredit ? 'text-(--sw-success)' : 'text-(--sw-danger)'
                          }`}>
                            {isCredit ? '+' : '-'} {formatBRL(Number(fe.amount || 0))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      ) : (
        /* === ABA MOVIMENTAÇÕES EFETIVADAS === */
        <section className="space-y-4 sw-fade-in">
          <div className="samsung-card p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {([
                { id: 'ALL', label: 'Todas' },
                { id: 'CREDIT', label: 'Entradas' },
                { id: 'DEBIT', label: 'Saídas' },
              ] as const).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTypeFilter(f.id)}
                  className={`px-3.5 py-2 text-[12px] font-semibold cursor-pointer ${
                    typeFilter === f.id ? 'samsung-btn-tab-active' : 'samsung-btn-tab'
                  }`}
                >
                  {f.label}
                </button>
              ))}

              <span className="hidden sm:inline-block h-5 w-px bg-(--sw-border) mx-1" />

              {([
                { id: 'ALL', label: 'Todas categorias' },
                { id: 'PIX', label: 'Pix / TED' },
                { id: 'CARD', label: 'Cartão' },
                { id: 'INVEST', label: 'Investimentos' },
                { id: 'CREDIT', label: 'Crédito' },
                { id: 'INSURANCE', label: 'Seguros' },
              ] as const).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategoryFilter(c.id)}
                  className={`px-3 py-1.5 rounded-full text-[11.5px] font-semibold cursor-pointer border transition-colors ${
                    categoryFilter === c.id
                      ? 'border-(--sw-blue) bg-(--sw-blue-soft) text-(--sw-blue)'
                      : 'border-(--sw-border) bg-(--sw-surface-muted) text-(--sw-text-secondary)'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="relative w-full xl:w-96 shrink-0">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-(--sw-text-muted)" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por descrição, favorecido, CPF ou E2E..."
                className="w-full sw-input rounded-2xl pl-9 pr-4 py-2 text-[13px]"
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="samsung-card p-12 text-center text-[13px] text-(--sw-text-muted)">
              Nenhuma movimentação encontrada para os filtros selecionados.
            </div>
          ) : (
            <div className="samsung-card overflow-hidden">
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead className="bg-(--sw-surface-muted) border-b border-(--sw-border) text-[11px] uppercase tracking-wider text-(--sw-text-muted)">
                    <tr>
                      <th className="py-3.5 px-5">Data e hora</th>
                      <th className="py-3.5 px-3">Categoria</th>
                      <th className="py-3.5 px-4">Descrição e detalhes</th>
                      <th className="py-3.5 px-4">Contraparte / Dados</th>
                      <th className="py-3.5 px-3">Identificação (E2E)</th>
                      <th className="py-3.5 px-3">Status</th>
                      <th className="py-3.5 px-4 text-right">Valor</th>
                      <th className="py-3.5 px-5 text-right">Comprovante</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-(--sw-border)">
                    {filtered.map((tx) => {
                      const isCredit = (tx.type || '').toUpperCase() === 'CREDIT';
                      const cat = classifyTransaction(tx);
                      const CatIcon = categoryIcon(cat.code);
                      const mainTitle =
                        tx.infoPagador?.trim() ||
                        (tx.counterpartyName
                          ? isCredit
                            ? `Pix recebido de ${tx.counterpartyName}`
                            : `Pix enviado para ${tx.counterpartyName}`
                          : isCredit
                          ? 'Crédito em conta'
                          : 'Débito em conta');

                      return (
                        <tr key={tx.id} className="hover:bg-(--sw-surface-muted)/55 transition-colors">
                          <td className="py-3.5 px-5 tabular-nums text-[12px] text-(--sw-text-secondary) whitespace-nowrap">
                            {formatDateTime(tx.createdAt)}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-(--sw-surface-muted) text-(--sw-text)">
                              <CatIcon size={12} className="text-(--sw-blue)" /> {cat.label}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 max-w-md">
                            <p className="font-semibold text-(--sw-text) leading-snug">{mainTitle}</p>
                            {tx.pixKeyType && (
                              <span className="text-[10.5px] text-(--sw-text-muted)">Chave: {tx.pixKeyType}</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-[12px] text-(--sw-text-secondary) whitespace-nowrap">
                            {tx.counterpartyName ? (
                              <div>
                                <p className="font-semibold text-(--sw-text)">{tx.counterpartyName}</p>
                                <p className="text-[10.5px] font-mono text-(--sw-text-muted)">
                                  {tx.counterpartyDocumentMasked || ''}
                                  {tx.counterpartyBranch && tx.counterpartyAccount
                                    ? ` · Ag. ${tx.counterpartyBranch} Cc. ${tx.counterpartyAccount}`
                                    : ''}
                                </p>
                              </div>
                            ) : (
                              <span className="text-(--sw-text-muted)">Banco Samsung</span>
                            )}
                          </td>
                          <td className="py-3.5 px-3 font-mono text-[11px] text-(--sw-text-muted) max-w-[190px] truncate" title={tx.endToEndId || ''}>
                            {tx.endToEndId || '—'}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full bg-(--sw-success-bg) text-(--sw-success)">
                              {tx.status === 'COMPLETED' || !tx.status ? 'Efetivada' : tx.status}
                            </span>
                          </td>
                          <td className={`py-3.5 px-4 text-right font-extrabold tabular-nums whitespace-nowrap text-[14.5px] ${isCredit ? 'text-(--sw-success)' : 'text-(--sw-text)'}`}>
                            {isCredit ? '+' : '-'} {formatBRL(Number(tx.amount || 0))}
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <Link href={`/extract/${tx.id}`} className="samsung-btn-outline inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-semibold">
                              <FileText size={12} /> Abrir
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="lg:hidden divide-y divide-(--sw-border)">
                {filtered.map((tx) => {
                  const isCredit = (tx.type || '').toUpperCase() === 'CREDIT';
                  const cat = classifyTransaction(tx);
                  const mainTitle =
                    tx.infoPagador?.trim() ||
                    (tx.counterpartyName
                      ? isCredit
                        ? `Pix recebido de ${tx.counterpartyName}`
                        : `Pix enviado para ${tx.counterpartyName}`
                      : isCredit
                      ? 'Crédito em conta'
                      : 'Débito em conta');

                  return (
                    <Link
                      key={tx.id}
                      href={`/extract/${tx.id}`}
                      className="p-4 flex items-center justify-between gap-3 hover:bg-(--sw-surface-muted)/60 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${isCredit ? 'bg-(--sw-success-bg) text-(--sw-success)' : 'bg-(--sw-surface-muted) text-(--sw-text-secondary)'}`}>
                          {isCredit ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <span className="text-[10px] font-bold uppercase text-(--sw-blue)">{cat.label}</span>
                          <p className="text-[13.5px] font-bold text-(--sw-text) leading-snug">{mainTitle}</p>
                          <p className="text-[11px] text-(--sw-text-muted) tabular-nums">{formatDateTime(tx.createdAt)}</p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className={`text-[15px] font-extrabold tabular-nums ${isCredit ? 'text-(--sw-success)' : 'text-(--sw-text)'}`}>
                          {isCredit ? '+' : '-'} {formatBRL(Number(tx.amount || 0))}
                        </p>
                        <span className="text-[11px] font-semibold text-(--sw-blue)">Ver recibo</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
