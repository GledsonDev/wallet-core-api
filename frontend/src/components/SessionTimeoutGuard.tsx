'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Clock, LogOut } from 'lucide-react';
import { api } from '@/lib/api';

const TIMEOUT_MS = 15 * 60 * 1000;      // 15 minutos
const WARNING_MS = 60 * 1000;           // Aviso nos últimos 60s
const REFRESH_INTERVAL_MS = 10 * 60 * 1000;

export function SessionTimeoutGuard() {
  const pathname = usePathname();
  const router = useRouter();
  const isAuthPage = pathname === '/login' || pathname === '/register';

  const lastActivityRef = useRef<number>(Date.now());
  const lastRefreshRef = useRef<number>(Date.now());
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  const forceLogout = useCallback(() => {
    localStorage.removeItem('wallet_token');
    setSecondsLeft(null);
    router.replace('/login?reason=timeout');
  }, [router]);

  const keepAlive = useCallback(async () => {
    lastActivityRef.current = Date.now();
    setSecondsLeft(null);
    try {
      const res = await api.post<{ token?: string }>('/auth/refresh');
      if (res.data?.token) {
        localStorage.setItem('wallet_token', res.data.token);
        lastRefreshRef.current = Date.now();
      }
    } catch {
      forceLogout();
    }
  }, [forceLogout]);

  useEffect(() => {
    if (isAuthPage) {
      setSecondsLeft(null);
      return;
    }

    const touch = () => {
      const now = Date.now();
      lastActivityRef.current = now;
      setSecondsLeft((prev) => (prev !== null ? null : prev));
      if (now - lastRefreshRef.current > REFRESH_INTERVAL_MS && localStorage.getItem('wallet_token')) {
        lastRefreshRef.current = now;
        api
          .post<{ token?: string }>('/auth/refresh')
          .then((res) => {
            if (res.data?.token) localStorage.setItem('wallet_token', res.data.token);
          })
          .catch(() => {});
      }
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'] as const;
    events.forEach((ev) => window.addEventListener(ev, touch, { passive: true }));

    const checker = setInterval(() => {
      if (!localStorage.getItem('wallet_token')) return;
      const idle = Date.now() - lastActivityRef.current;
      const remaining = TIMEOUT_MS - idle;
      if (remaining <= 0) {
        forceLogout();
      } else if (remaining <= WARNING_MS) {
        setSecondsLeft(Math.ceil(remaining / 1000));
      } else {
        setSecondsLeft(null);
      }
    }, 1000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, touch));
      clearInterval(checker);
    };
  }, [isAuthPage, forceLogout]);

  if (isAuthPage || secondsLeft === null) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]">
      <div className="samsung-card sw-modal-in w-full max-w-sm p-6 space-y-4 text-center">
        <span className="w-12 h-12 mx-auto rounded-full bg-[var(--sw-warning-bg)] text-[var(--sw-warning)] flex items-center justify-center">
          <Clock size={22} />
        </span>
        <div className="space-y-1">
          <h2 className="text-[17px] font-bold text-[var(--sw-text)]">
            Sessão prestes a expirar
          </h2>
          <p className="text-[12px] text-[var(--sw-text-secondary)]">
            Por segurança, sua sessão no Internet Banking será encerrada por inatividade em{' '}
            <strong className="text-[var(--sw-text)] tabular-nums">{secondsLeft}s</strong>.
          </p>
        </div>
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={forceLogout}
            className="flex-1 samsung-btn-outline py-2.5 text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut size={14} /> Sair
          </button>
          <button
            type="button"
            onClick={keepAlive}
            className="flex-1 samsung-btn-blue py-2.5 text-[12px] font-semibold cursor-pointer"
          >
            Continuar conectado
          </button>
        </div>
      </div>
    </div>
  );
}