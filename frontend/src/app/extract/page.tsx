'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Download,
  FileText,
  RefreshCw,
  Search,
} from 'lucide-react';
import { api } from '@/lib/api';

interface StatementItem {
  id?: string;
  accountId?: string;
  type?: string;
  amount?: number;
  status?: string;
  idempotencyKey?: string;
  endToEndId?: string;
  txid?: string;
  infoPagador?: string;
  pixKeyType?: string;
  counterpartyName?: string;
  counterpartyDocumentMasked?: string;
  createdAt?: string;
}

function formatBRL(value: number) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

function formatDate(raw?: string) {
  if (!raw) return '—';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function statusPill(status: string) {
  switch (status) {
    case 'COMPLETED':
      return 'bg-[var(--sw-success-bg)] text-[var(--sw-success)]';
    case 'FAILED':
      return 'bg-[var(--sw-danger-bg)] text-[var(--sw-danger)]';
    default:
      return 'bg-[var(--sw-warning-bg)] text-[var(--sw-warning)]';
  }
}

export default function ExtractPage() {
  const router = useRouter();
  const [items, setItems] = useState<StatementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [typeFilter, setTypeFilter] = useState<'ALL' | 'CREDIT' | 'DEBIT'>('ALL');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'COMPLETED' | 'PENDING' | 'FAILED'
  >('ALL');
  const [search, setSearch] = useState('');

  async function loadExtract() {
    setLoading(true);
    setError('');
    try {
      const response = await api.get<StatementItem[]>('/accounts/statement');
      const list = Array.isArray(response.data) ? response.data : [];
      list.sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return timeB - timeA;
      });
      setItems(list);
    } catch (err: any) {
      if (err.response?.status === 401) {
        router.replace('/login');
      } else {
        setError(
          err.response?.data?.message ||
            (typeof err.response?.data === 'string' ? err.response.data : null) ||
            'Não foi possível carregar o extrato.'
        );
      }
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
    loadExtract();
  }, [router]);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((tx) => {
      const txType = (tx.type ?? '').toUpperCase();
      const isCredit = txType === 'CREDIT' || txType === 'DEPOSIT';
      const normalizedType = isCredit ? 'CREDIT' : 'DEBIT';
      const txStatus = (tx.status ?? '').toUpperCase();

      if (typeFilter !== 'ALL' && normalizedType !== typeFilter) return false;
      if (statusFilter !== 'ALL' && txStatus !== statusFilter) return false;

      if (query) {
        const haystack = [
          tx.id ?? '',
          tx.endToEndId ?? '',
          tx.txid ?? '',
          tx.counterpartyName ?? '',
          tx.infoPagador ?? '',
          tx.idempotencyKey ?? '',
          tx.status ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [items, typeFilter, statusFilter, search]);

  const summary = useMemo(() => {
    let totalCredit = 0;
    let totalDebit = 0;
    for (const tx of items) {
      const status = (tx.status ?? '').toUpperCase();
      if (status === 'FAILED') continue;
      const amount = Math.abs(Number(tx.amount ?? 0));
      const txType = (tx.type ?? '').toUpperCase();
      if (txType === 'CREDIT' || txType === 'DEPOSIT') totalCredit += amount;
      else totalDebit += amount;
    }
    return { totalCredit, totalDebit, net: totalCredit - totalDebit };
  }, [items]);

  function handleExportCsv() {
    const headers = [
      'ID',
      'Tipo',
      'Operacao',
      'Contraparte',
      'DocumentoMascarado',
      'EndToEndId',
      'Txid',
      'InfoPagador',
      'Status',
      'Valor',
      'Idempotencia',
      'Data',
    ];
    const rows = filteredItems.map((tx) => {
      const isCredit =
        (tx.type ?? '').toUpperCase() === 'CREDIT' ||
        (tx.type ?? '').toUpperCase() === 'DEPOSIT';
      const label = tx.counterpartyName
        ? isCredit
          ? 'Pix Recebido'
          : 'Pix Enviado'
        : isCredit
        ? 'Deposito'
        : 'Debito';
      return [
        tx.id ?? '',
        tx.type ?? '',
        label,
        tx.counterpartyName ?? '',
        tx.counterpartyDocumentMasked ?? '',
        tx.endToEndId ?? '',
        tx.txid ?? '',
        tx.infoPagador ?? '',
        tx.status ?? '',
        Number(tx.amount ?? 0).toFixed(2),
        tx.idempotencyKey ?? '',
        tx.createdAt ?? '',
      ];
    });

    const csv = [headers, ...rows]
      .map((row) =>
        row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(';')
      )
      .join('\n');

    const blob = new Blob(['\uFEFF' + csv], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `extrato-samsung-wallet-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--sw-text-secondary)] hover:text-[var(--sw-text)] transition-colors"
          >
            <ArrowLeft size={15} />
            Voltar ao início
          </Link>
          <h1 className="text-[28px] font-bold tracking-tight text-[var(--sw-text)]">
            Extrato &amp; Livro-Razão
          </h1>
          <p className="text-[13px] text-[var(--sw-text-secondary)]">
            Consulte lançamentos, identifique pagador/recebedor e emita comprovantes em PDF.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadExtract}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 samsung-btn-outline text-[13px] font-semibold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Atualizar
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredItems.length === 0}
            className="samsung-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-semibold disabled:opacity-40 cursor-pointer"
          >
            <Download size={15} />
            Exportar CSV
          </button>
        </div>
      </header>

      {error && (
        <div className="p-4 rounded-2xl sw-alert-danger text-[13px]">
          {error}
        </div>
      )}

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="samsung-card p-6">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sw-text-muted)]">
            Entradas válidas
          </p>
          <p className="text-[24px] font-bold text-[var(--sw-success)] tabular-nums mt-1.5">
            + {formatBRL(summary.totalCredit)}
          </p>
        </div>
        <div className="samsung-card p-6">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sw-text-muted)]">
            Saídas válidas
          </p>
          <p className="text-[24px] font-bold text-[var(--sw-text)] tabular-nums mt-1.5">
            - {formatBRL(summary.totalDebit)}
          </p>
        </div>
        <div className="samsung-card p-6">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sw-text-muted)]">
            Saldo líquido
          </p>
          <p className="text-[24px] font-bold text-[var(--sw-blue)] tabular-nums mt-1.5">
            {formatBRL(summary.net)}
          </p>
        </div>
      </section>

      <section className="samsung-card p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            size={16}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--sw-text-muted)]"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, EndToEndId, txid, mensagem ou idempotência..."
            className="w-full sw-input rounded-full pl-11 pr-4 py-2.5 text-[13px]"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) =>
            setTypeFilter(e.target.value as 'ALL' | 'CREDIT' | 'DEBIT')
          }
          className="sw-input rounded-full px-4 py-2.5 text-[13px] font-medium"
        >
          <option value="ALL">Todos os tipos</option>
          <option value="CREDIT">Entradas / Crédito</option>
          <option value="DEBIT">Saídas / Débito</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(
              e.target.value as 'ALL' | 'COMPLETED' | 'PENDING' | 'FAILED'
            )
          }
          className="sw-input rounded-full px-4 py-2.5 text-[13px] font-medium"
        >
          <option value="ALL">Todos os status</option>
          <option value="COMPLETED">COMPLETED</option>
          <option value="PENDING">PENDING</option>
          <option value="FAILED">FAILED</option>
        </select>
      </section>

      <section className="samsung-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--sw-border)] flex items-center justify-between">
          <h2 className="text-[15px] font-bold text-[var(--sw-text)]">Lançamentos</h2>
          <span className="text-[12px] text-[var(--sw-text-muted)] tabular-nums">
            {filteredItems.length} {filteredItems.length === 1 ? 'registro' : 'registros'}
          </span>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-14 rounded-2xl bg-[var(--sw-surface-muted)] animate-pulse"
              />
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-12 text-center text-[13px] text-[var(--sw-text-muted)]">
            Nenhum lançamento encontrado com os filtros aplicados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--sw-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--sw-text-muted)] bg-[var(--sw-surface-muted)]">
                  <th className="py-3.5 px-6">Operação / Contraparte</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">EndToEndId / Ref.</th>
                  <th className="py-3.5 px-4">Data</th>
                  <th className="py-3.5 px-4 text-right">Valor</th>
                  <th className="py-3.5 px-6 text-right">Comprovante</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sw-border)] text-[13px]">
                {filteredItems.map((tx, idx) => {
                  const txType = (tx.type ?? '').toUpperCase();
                  const isCredit = txType === 'CREDIT' || txType === 'DEPOSIT';
                  const amount = Math.abs(Number(tx.amount ?? 0));
                  const status = (tx.status ?? '').toUpperCase();

                  return (
                    <tr
                      key={tx.id ?? idx}
                      className="hover:bg-[var(--sw-surface-muted)] transition-colors"
                    >
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-3">
                          <span
                            className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                              isCredit
                                ? 'bg-[var(--sw-success-bg)] text-[var(--sw-success)]'
                                : 'bg-[var(--sw-surface-muted)] text-[var(--sw-text)]'
                            }`}
                          >
                            {isCredit ? (
                              <ArrowDownLeft size={16} />
                            ) : (
                              <ArrowUpRight size={16} />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-[var(--sw-text)] truncate">
                              {tx.counterpartyName
                                ? `${isCredit ? 'De' : 'Para'} ${tx.counterpartyName}`
                                : isCredit
                                ? 'Depósito em conta'
                                : 'Débito em conta'}
                            </p>
                            <p className="text-[11px] text-[var(--sw-text-muted)] truncate tabular-nums">
                              {tx.counterpartyDocumentMasked
                                ? `${tx.counterpartyDocumentMasked}`
                                : tx.infoPagador || (isCredit ? 'Crédito assíncrono' : 'Liquidação interna')}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap">
                        <span
                          className={`text-[10px] px-2.5 py-1 rounded-full font-semibold ${statusPill(
                            status
                          )}`}
                        >
                          {status || '—'}
                        </span>
                      </td>

                      <td className="py-4 px-4 font-mono text-[11px] text-[var(--sw-text-secondary)] max-w-[190px] truncate">
                        {tx.endToEndId || tx.idempotencyKey || '—'}
                      </td>

                      <td className="py-4 px-4 text-[var(--sw-text-secondary)] whitespace-nowrap tabular-nums text-[12px]">
                        {formatDate(tx.createdAt)}
                      </td>

                      <td
                        className={`py-4 px-4 text-right font-bold whitespace-nowrap tabular-nums ${
                          isCredit ? 'text-[var(--sw-success)]' : 'text-[var(--sw-text)]'
                        }`}
                      >
                        {isCredit ? '+' : '-'} {formatBRL(amount)}
                      </td>

                      <td className="py-4 px-6 text-right whitespace-nowrap">
                        {tx.id ? (
                          <Link
                            href={`/extract/${tx.id}`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 samsung-btn-outline text-[11px] font-semibold"
                          >
                            <FileText size={13} />
                            Abrir
                          </Link>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}