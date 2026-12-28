'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, KeyRound, ShieldCheck, X } from 'lucide-react';
import { api } from '@/lib/api';

interface AuthStepUpModalProps {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  busy?: boolean;
  error?: string;
  onClose: () => void;
  onConfirm: (creds: { password: string; stoken: string }) => void;
}

export function AuthStepUpModal({
  open,
  title,
  description = 'Para sua segurança, informe sua senha e o SToken atual de 6 dígitos.',
  confirmLabel = 'Autorizar',
  busy = false,
  error = '',
  onClose,
  onConfirm,
}: AuthStepUpModalProps) {
  const [password, setPassword] = useState('');
  const [stoken, setStoken] = useState('');
  const [liveCode, setLiveCode] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (!open) {
      setPassword('');
      setStoken('');
      return;
    }

    let cancelled = false;
    async function fetchToken() {
      try {
        const res = await api.get<{ token: string; expiresInSeconds: number }>(
          '/security/stoken'
        );
        if (!cancelled && res.data?.token) {
          setLiveCode(res.data.token);
          setSecondsLeft(res.data.expiresInSeconds);
        }
      } catch {
        // segue manual se falhar
      }
    }

    fetchToken();
    const tick = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          fetchToken();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      cancelled = true;
      clearInterval(tick);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]">
      <div className="samsung-card sw-modal-in w-full max-w-md p-7 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-(--sw-blue-soft) text-(--sw-blue) flex items-center justify-center shrink-0">
              <ShieldCheck size={18} />
            </span>
            <div>
              <h2 className="text-[17px] font-bold text-(--sw-text)">
                {title}
              </h2>
              <p className="text-[12px] text-(--sw-text-muted)">
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer"
          >
            <X size={17} />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-2xl sw-alert-danger text-[12px] flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {liveCode && (
          <div className="rounded-2xl bg-(--sw-surface-muted) border border-(--sw-border) p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-(--sw-text-muted)">
                SToken ativo (Sandbox · {secondsLeft}s)
              </p>
              <p className="font-mono text-[20px] font-bold tracking-[0.22em] text-(--sw-blue) tabular-nums">
                {liveCode}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStoken(liveCode)}
              className="samsung-btn-outline px-3 py-1.5 text-[11px] font-semibold cursor-pointer"
            >
              Usar código
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onConfirm({ password, stoken: stoken.replace(/\D/g, '') });
          }}
          className="space-y-3"
        >
          <div>
            <label className="block text-[12px] font-semibold text-(--sw-text-secondary) mb-1">
              Senha da conta
            </label>
            <div className="relative">
              <KeyRound
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-(--sw-text-muted)"
              />
              <input
                type="password"
                required
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Digite sua senha"
                className="w-full sw-input rounded-2xl pl-10 pr-4 py-2.5 text-[13px]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-(--sw-text-secondary) mb-1">
              Chave de segurança (SToken · 6 dígitos)
            </label>
            <input
              type="text"
              required
              maxLength={6}
              value={stoken}
              onChange={(e) => setStoken(e.target.value.replace(/\D/g, ''))}
              placeholder="000000"
              className="w-full sw-input rounded-2xl px-4 py-2.5 text-[15px] font-mono tracking-[0.2em] tabular-nums"
            />
          </div>

          <button
            type="submit"
            disabled={busy || !password || stoken.length !== 6}
            className="w-full samsung-btn-blue py-3 text-[13px] font-semibold cursor-pointer disabled:opacity-40"
          >
            {busy ? 'Validando...' : confirmLabel}
          </button>
        </form>
      </div>
    </div>
  );
}