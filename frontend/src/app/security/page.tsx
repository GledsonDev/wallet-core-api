'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLoader } from '@/components/SamsungLoader';

interface AuditItem {
  id: string;
  eventType: string;
  details: string;
  timestamp: string;
}

const AUDITOR_OPERATOR_CODE = 'AUDIT-999';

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

export default function HiddenAuditSecurityPage() {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);
  const [operatorId, setOperatorId] = useState('');
  const [pin, setPin] = useState('');
  const [gateErr, setGateErr] = useState('');

  const [logs, setLogs] = useState<AuditItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!localStorage.getItem('wallet_token')) {
      router.replace('/login');
      return;
    }
    if (sessionStorage.getItem('sw_audit_unlocked') === 'true') {
      setAuthorized(true);
      loadLogs();
    }
  }, [router]);

  async function loadLogs() {
    setLoading(true);
    setError('');
    try {
      const res = await api.get<AuditItem[]>('/security/audit-logs?limit=100');
      setLogs(Array.isArray(res.data) ? res.data : []);
    } catch (err: any) {
      if (err.response?.status === 401) router.replace('/login');
      else setError('Não foi possível consultar a trilha de auditoria.');
    } finally {
      setLoading(false);
    }
  }

  function handleAuditorLogin(e: React.FormEvent) {
    e.preventDefault();
    setGateErr('');
    if (operatorId.trim().toUpperCase() !== AUDITOR_OPERATOR_CODE || pin.trim() !== '999000') {
      setGateErr('Credenciais de auditoria inválidas. Use a matrícula de operador autorizada.');
      return;
    }
    sessionStorage.setItem('sw_audit_unlocked', 'true');
    setAuthorized(true);
    loadLogs();
  }

  function handleLock() {
    sessionStorage.removeItem('sw_audit_unlocked');
    setAuthorized(false);
    setOperatorId('');
    setPin('');
  }

  if (!authorized) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 sw-fade-in">
        <div className="samsung-card p-8 space-y-5">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center">
              <Lock size={20} />
            </span>
            <div>
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-(--sw-blue)">Acesso Restrito · Backoffice</p>
              <h1 className="text-[20px] font-bold text-(--sw-text)">Auditoria de Segurança</h1>
            </div>
          </div>

          <p className="text-[12.5px] text-(--sw-text-secondary)">
            Ambiente reservado para verificação de trilhas de auditoria e compliance. Informe as credenciais de operador para continuar.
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
                placeholder="Ex.: AUDIT-999"
                className="w-full sw-input rounded-2xl px-4 py-2.5 text-[13px] font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-semibold text-(--sw-text-secondary) mb-1">Chave de Auditoria</label>
              <div className="relative">
                <KeyRound size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-(--sw-text-muted)" />
                <input
                  type="password"
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="PIN de auditoria (999000)"
                  className="w-full sw-input rounded-2xl pl-9 pr-4 py-2.5 text-[13px] font-mono"
                />
              </div>
            </div>
            <button type="submit" className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer">
              Autenticar operador
            </button>
          </form>

          <Link href="/" className="block text-center text-[12px] font-semibold text-(--sw-text-muted) hover:text-(--sw-text)">
            Voltar para o Internet Banking
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-6 sw-fade-in">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Link href="/" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-(--sw-text-secondary) hover:text-(--sw-text)">
            <ArrowLeft size={15} /> Voltar ao início
          </Link>
          <div className="flex items-center gap-2">
            <ShieldCheck size={22} className="text-(--sw-blue)" />
            <h1 className="text-[28px] font-bold tracking-tight text-(--sw-text)">Trilha de Auditoria (Restrito)</h1>
          </div>
          <p className="text-[13px] text-(--sw-text-secondary)">
            Registros criptografados e ofuscados de eventos críticos de segurança e movimentações.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={loadLogs} className="inline-flex items-center gap-1.5 px-4 py-2.5 samsung-btn-outline text-[12.5px] font-semibold cursor-pointer">
            <RefreshCw size={14} /> Atualizar
          </button>
          <button type="button" onClick={handleLock} className="inline-flex items-center gap-1.5 px-4 py-2.5 samsung-btn-primary text-[12.5px] font-semibold cursor-pointer">
            <Lock size={14} /> Encerrar sessão de auditoria
          </button>
        </div>
      </header>

      {error && <div className="p-3.5 rounded-2xl sw-alert-danger text-[13px]">{error}</div>}

      {loading ? (
        <div className="samsung-card py-14"><SamsungLoader label="Consultando logs de auditoria..." /></div>
      ) : (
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
                {logs.map((l) => (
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
      )}
    </div>
  );
}
