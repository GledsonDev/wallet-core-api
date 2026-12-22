'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  Gauge,
  KeyRound,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { api } from '@/lib/api';

interface AuditLogItem {
  id?: string;
  accountId?: string;
  action?: string;
  details?: string;
  createdAt?: string;
  timestamp?: string;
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
    second: '2-digit',
  }).format(date);
}

const controls = [
  {
    title: 'Autenticação JWT',
    detail: 'Bearer Token com RBAC (@RolesAllowed("USER")) e validação de titularidade.',
    badge: 'ATIVO',
    icon: KeyRound,
  },
  {
    title: 'Criptografia AES-256',
    detail: 'CPF, chaves Pix e CVVs armazenados cifrados via CryptoUtils.',
    badge: 'ATIVO',
    icon: Lock,
  },
  {
    title: 'Rate Limiting (Bucket4j)',
    detail: 'Limite por IP com bypass de preflight OPTIONS e resposta HTTP 429.',
    badge: '100 REQ/MIN',
    icon: Gauge,
  },
  {
    title: 'Idempotência + RabbitMQ',
    detail: 'Deduplicação via Redis e processamento assíncrono de créditos.',
    badge: 'ATIVO',
    icon: Activity,
  },
];

export default function SecurityPage() {
  const router = useRouter();
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  async function loadLogs() {
    setLoading(true);
    setError('');
    try {
      const response = await api.get<AuditLogItem[]>('/security/audit-logs?limit=100');
      setLogs(Array.isArray(response.data) ? response.data : []);
    } catch (err: any) {
      if (err.response?.status !== 401) {
        setError(
          err.response?.data?.message ||
            (typeof err.response?.data === 'string' ? err.response.data : null) ||
            'Não foi possível carregar os logs de auditoria.'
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
    loadLogs();
  }, [router]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((item) =>
      [item.action ?? '', item.details ?? '', item.id ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [logs, search]);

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
            <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
              <ShieldCheck className="text-emerald-400" size={26} />
              Segurança &amp; Anti-Fraude
            </h1>
            <p className="text-sm text-slate-400">
              Controles ativos da plataforma e trilha de auditoria da conta.
            </p>
          </div>

          <button
            onClick={loadLogs}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-sm text-slate-300 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Atualizar
          </button>
        </header>

        {/* Controles Ativos */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {controls.map(({ title, detail, badge, icon: Icon }) => (
            <div
              key={title}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex items-start gap-4"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
                <Icon size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-white">{title}</h2>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 shrink-0">
                    {badge}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">{detail}</p>
              </div>
            </div>
          ))}
        </section>

        {/* Filtro */}
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="relative">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar por ação (PIX_KEY_REGISTERED, CARD_BLOCKED...) ou detalhes..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>
        </section>

        {error && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm">
            {error}
          </div>
        )}

        {/* Trilha de Auditoria */}
        <section className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">
              Trilha de Auditoria (AuditLog)
            </h2>
            <span className="text-xs text-slate-400">
              {filteredLogs.length} {filteredLogs.length === 1 ? 'evento' : 'eventos'}
            </span>
          </div>

          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-14 rounded-xl bg-slate-950/70 border border-slate-800/60 animate-pulse"
                />
              ))}
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Nenhum registro de auditoria encontrado.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400 bg-slate-950/50">
                    <th className="py-3.5 px-5">Ação</th>
                    <th className="py-3.5 px-5">Detalhes</th>
                    <th className="py-3.5 px-5">Data/Hora</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-sm">
                  {filteredLogs.map((log, idx) => (
                    <tr key={log.id ?? idx} className="hover:bg-slate-800/30">
                      <td className="py-3.5 px-5 font-mono text-xs text-indigo-300 whitespace-nowrap">
                        {log.action || '—'}
                      </td>
                      <td className="py-3.5 px-5 text-slate-300">
                        {log.details || '—'}
                      </td>
                      <td className="py-3.5 px-5 text-slate-400 whitespace-nowrap">
                        {formatDate(log.createdAt ?? log.timestamp)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}