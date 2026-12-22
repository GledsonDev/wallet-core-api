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

function actionBadge(action: string) {
  if (action.startsWith('PIX_')) return 'bg-[var(--sw-blue-soft)] text-[var(--sw-blue)]';
  if (action.startsWith('CARD_')) return 'bg-[var(--sw-surface-muted)] text-[var(--sw-text)] border border-[var(--sw-border)]';
  if (action === 'LOGIN') return 'bg-[var(--sw-success-bg)] text-[var(--sw-success)]';
  return 'bg-[var(--sw-warning-bg)] text-[var(--sw-warning)]';
}

const controls = [
  {
    title: 'Autenticação JWT & RBAC',
    detail:
      'Bearer Token assinado com validação de titularidade por accountId em todas as rotas privadas.',
    badge: 'ATIVO',
    icon: KeyRound,
  },
  {
    title: 'Criptografia AES-256 & LGPD',
    detail:
      'CPF, chaves Pix e CVV cifrados via CryptoUtils; comprovantes e DICT exibem documentos mascarados.',
    badge: 'ATIVO',
    icon: Lock,
  },
  {
    title: 'Rate Limiting & HMAC-SHA256',
    detail:
      'Bucket4j (100 req/min por IP) e assinatura HMAC em tempo constante no Webhook Pix e nos comprovantes.',
    badge: 'ATIVO',
    icon: Gauge,
  },
  {
    title: 'Idempotência + RabbitMQ',
    detail:
      'Deduplicação via Redis por idempotencyKey/EndToEndId e processamento assíncrono de créditos.',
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
      const response = await api.get<AuditLogItem[]>(
        '/security/audit-logs?limit=100'
      );
      setLogs(Array.isArray(response.data) ? response.data : []);
    } catch (err: any) {
      if (err.response?.status === 401) {
        router.replace('/login');
      } else {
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
          <h1 className="text-[28px] font-bold tracking-tight text-[var(--sw-text)] flex items-center gap-2.5">
            <ShieldCheck className="text-[var(--sw-blue)]" size={26} />
            Segurança &amp; Auditoria
          </h1>
          <p className="text-[13px] text-[var(--sw-text-secondary)]">
            Controles ativos da plataforma e trilha completa de eventos da conta.
          </p>
        </div>

        <button
          type="button"
          onClick={loadLogs}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2.5 samsung-btn-outline text-[13px] font-semibold cursor-pointer disabled:opacity-50"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          Atualizar
        </button>
      </header>

      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {controls.map(({ title, detail, badge, icon: Icon }) => (
          <div key={title} className="samsung-card p-6 flex items-start gap-4">
            <div className="w-10 h-10 rounded-full bg-[var(--sw-surface-muted)] border border-[var(--sw-border)] text-[var(--sw-blue)] flex items-center justify-center shrink-0">
              <Icon size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[14px] font-bold text-[var(--sw-text)]">{title}</h2>
                <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--sw-success-bg)] text-[var(--sw-success)] shrink-0">
                  {badge}
                </span>
              </div>
              <p className="text-[12px] text-[var(--sw-text-secondary)] mt-1 leading-relaxed">
                {detail}
              </p>
            </div>
          </div>
        ))}
      </section>

      <section className="samsung-card p-4">
        <div className="relative">
          <Search
            size={16}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--sw-text-muted)]"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar por ação (PIX_WEBHOOK_RECEIVED, CARD_BLOCKED...) ou EndToEndId..."
            className="w-full sw-input rounded-full pl-11 pr-4 py-2.5 text-[13px]"
          />
        </div>
      </section>

      {error && (
        <div className="p-4 rounded-2xl sw-alert-danger text-[13px]">
          {error}
        </div>
      )}

      <section className="samsung-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--sw-border)] flex items-center justify-between">
          <h2 className="text-[15px] font-bold text-[var(--sw-text)]">
            Trilha de Auditoria (AuditLog)
          </h2>
          <span className="text-[12px] text-[var(--sw-text-muted)] tabular-nums">
            {filteredLogs.length}{' '}
            {filteredLogs.length === 1 ? 'evento' : 'eventos'}
          </span>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-14 rounded-2xl bg-[var(--sw-surface-muted)] animate-pulse"
              />
            ))}
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-12 text-center text-[13px] text-[var(--sw-text-muted)]">
            Nenhum registro de auditoria encontrado.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--sw-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--sw-text-muted)] bg-[var(--sw-surface-muted)]">
                  <th className="py-3.5 px-6">Ação</th>
                  <th className="py-3.5 px-4">Detalhes</th>
                  <th className="py-3.5 px-6 text-right">Data / Hora</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sw-border)] text-[13px]">
                {filteredLogs.map((log, idx) => {
                  const action = log.action || 'EVENT';
                  return (
                    <tr
                      key={log.id ?? idx}
                      className="hover:bg-[var(--sw-surface-muted)] transition-colors"
                    >
                      <td className="py-3.5 px-6 whitespace-nowrap">
                        <span
                          className={`inline-block font-mono text-[11px] font-semibold px-2.5 py-1 rounded-full ${actionBadge(
                            action
                          )}`}
                        >
                          {action}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-[var(--sw-text-secondary)] break-words">
                        {log.details || '—'}
                      </td>
                      <td className="py-3.5 px-6 text-right text-[var(--sw-text-secondary)] whitespace-nowrap tabular-nums text-[12px]">
                        {formatDate(log.timestamp ?? log.createdAt)}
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