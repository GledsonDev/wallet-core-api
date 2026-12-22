'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Download,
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
  createdAt?: string;
}

function formatCurrency(value: number) {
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
      if (err.response?.status !== 401) {
        setError(
          err.response?.data?.message ||
            (typeof err.response?.data === 'string' ? err.response.data : null) ||
            'Não foi possível carregar o livro-razão.'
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

      if (typeFilter !== 'ALL' && normalizedType !== typeFilter) {
        return false;
      }
      if (statusFilter !== 'ALL' && txStatus !== statusFilter) {
        return false;
      }
      if (query) {
        const haystack = [
          tx.id ?? '',
          tx.idempotencyKey ?? '',
          tx.type ?? '',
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
      const amount = Math.abs(Number(tx.amount ?? 0));
      const txType = (tx.type ?? '').toUpperCase();
      const isCredit = txType === 'CREDIT' || txType === 'DEPOSIT';
      const status = (tx.status ?? '').toUpperCase();

      if (status === 'FAILED') continue;
      if (isCredit) totalCredit += amount;
      else totalDebit += amount;
    }

    return {
      totalCredit,
      totalDebit,
      net: totalCredit - totalDebit,
    };
  }, [items]);

  function handleExportCsv() {
    const headers = ['ID', 'Tipo', 'Status', 'Valor', 'Idempotencia', 'Data'];
    const rows = filteredItems.map((tx) => [
      tx.id ?? '',
      tx.type ?? '',
      tx.status ?? '',
      Number(tx.amount ?? 0).toFixed(2),
      tx.idempotencyKey ?? '',
      tx.createdAt ?? '',
    ]);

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
    link.download = `livro-razao-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-10">
      <div className="max-w-5xl mx-auto space-y-8">
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors mb-2"
            >
              <ArrowLeft size={16} />
              Voltar ao Dashboard
            </Link>
            <h1 className="text-2xl font-bold text-white">Livro-Razão</h1>
            <p className="text-sm text-slate-400">
              Histórico contábil completo com filtros, chaves de idempotência e exportação CSV.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={loadExtract}
              disabled={loading}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-sm text-slate-300 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
              Atualizar
            </button>
            <button
              onClick={handleExportCsv}
              disabled={filteredItems.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-sm font-medium text-white transition-colors cursor-pointer"
            >
              <Download size={16} />
              Exportar CSV
            </button>
          </div>
        </header>

        {error && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm">
            {error}
          </div>
        )}

        {/* Resumo Contábil */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <p className="text-xs text-slate-400 uppercase tracking-wider">
              Entradas (válidas)
            </p>
            <p className="text-2xl font-bold text-emerald-400 mt-2">
              + {formatCurrency(summary.totalCredit)}
            </p>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <p className="text-xs text-slate-400 uppercase tracking-wider">
              Saídas (válidas)
            </p>
            <p className="text-2xl font-bold text-rose-400 mt-2">
              - {formatCurrency(summary.totalDebit)}
            </p>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <p className="text-xs text-slate-400 uppercase tracking-wider">
              Saldo líquido
            </p>
            <p className="text-2xl font-bold text-white mt-2">
              {formatCurrency(summary.net)}
            </p>
          </div>
        </section>

        {/* Filtros */}
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por ID ou chave de idempotência..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as 'ALL' | 'CREDIT' | 'DEBIT')
            }
            className="bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
          >
            <option value="ALL">Todos os tipos</option>
            <option value="CREDIT">Crédito / Depósito</option>
            <option value="DEBIT">Débito / Pix</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as 'ALL' | 'COMPLETED' | 'PENDING' | 'FAILED'
              )
            }
            className="bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
          >
            <option value="ALL">Todos os status</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="PENDING">PENDING</option>
            <option value="FAILED">FAILED</option>
          </select>
        </section>

        {/* Tabela de Lançamentos */}
        <section className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-14 rounded-xl bg-slate-950/70 border border-slate-800/60 animate-pulse"
                />
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Nenhum lançamento encontrado com os filtros atuais.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400 bg-slate-950/50">
                    <th className="py-3.5 px-5">Operação</th>
                    <th className="py-3.5 px-5">Status</th>
                    <th className="py-3.5 px-5">Idempotência</th>
                    <th className="py-3.5 px-5">Data</th>
                    <th className="py-3.5 px-5 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-sm">
                  {filteredItems.map((tx, idx) => {
                    const txType = (tx.type ?? '').toUpperCase();
                    const isCredit = txType === 'CREDIT' || txType === 'DEPOSIT';
                    const amount = Math.abs(Number(tx.amount ?? 0));
                    const status = (tx.status ?? '').toUpperCase();

                    return (
                      <tr key={tx.id ?? idx} className="hover:bg-slate-800/30">
                        <td className="py-4 px-5">
                          <div className="flex items-center gap-3">
                            <span
                              className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                                isCredit
                                  ? 'bg-emerald-500/10 text-emerald-400'
                                  : 'bg-rose-500/10 text-rose-400'
                              }`}
                            >
                              {isCredit ? (
                                <ArrowDownLeft size={16} />
                              ) : (
                                <ArrowUpRight size={16} />
                              )}
                            </span>
                            <div>
                              <p className="font-medium text-white">
                                {isCredit ? 'Crédito / Depósito' : 'Débito / Pix'}
                              </p>
                              {tx.id && (
                                <p className="text-[11px] font-mono text-slate-500">
                                  {tx.id}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-5">
                          <span
                            className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                              status === 'COMPLETED'
                                ? 'bg-emerald-500/10 text-emerald-400'
                                : status === 'FAILED'
                                ? 'bg-rose-500/10 text-rose-400'
                                : 'bg-amber-500/10 text-amber-400'
                            }`}
                          >
                            {status || '—'}
                          </span>
                        </td>
                        <td className="py-4 px-5 font-mono text-xs text-slate-400 max-w-[200px] truncate">
                          {tx.idempotencyKey || '—'}
                        </td>
                        <td className="py-4 px-5 text-slate-400 whitespace-nowrap">
                          {formatDate(tx.createdAt)}
                        </td>
                        <td
                          className={`py-4 px-5 text-right font-semibold whitespace-nowrap ${
                            isCredit ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {isCredit ? '+' : '-'} {formatCurrency(amount)}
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
    </div>
  );
}