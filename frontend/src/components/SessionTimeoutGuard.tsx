'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Clock, LogOut, RefreshCw } from 'lucide-react';
import { api } from '@/lib/api';

const IDLE_TIMEOUT_MS = 15 * 60 * 1000;
const WARNING_THRESHOLD_MS = 2 * 60 * 1000;
const REFRESH_INTERVAL_MS = 4 * 60 * 1000;

export function SessionTimeoutGuard() {
  const router = useRouter();
  const pathname = usePathname();
  const isAuthPage = pathname === '/login' || pathname === '/register' || pathname === '/seguranca' || pathname === '/privacidade' || pathname === '/termos';

  // Inicializa com 0 no render/prerender (Next.js 16 proíbe Date.now() fora de useEffect/event handler)
  const lastActivityRef = useRef<number>(0);
  const lastRefreshRef = useRef<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const performLogout = useCallback(() => {
    localStorage.removeItem('wallet_token');
    sessionStorage.removeItem('sw_audit_unlocked');
    setSecondsLeft(null);
    router.replace('/login');
  }, [router]);

  const refreshJwt = useCallback(async () => {
    if (!localStorage.getItem('wallet_token')) return;
    setRefreshing(true);
    try {
      const res = await api.post<{ token?: string }>('/auth/refresh');
      if (res.data?.token) {
        localStorage.setItem('wallet_token', res.data.token);
      }
      const now = Date.now();
      lastActivityRef.current = now;
      lastRefreshRef.current = now;
      setSecondsLeft(null);
    } catch (err: any) {
      if (err?.response?.status === 401) performLogout();
    } finally {
      setRefreshing(false);
    }
  }, [performLogout]);

  useEffect(() => {
    if (isAuthPage) {
      setSecondsLeft(null);
      return;
    }

    const nowInit = Date.now();
    lastActivityRef.current = nowInit;
    lastRefreshRef.current = nowInit;

    const markActivity = () => {
      const now = Date.now();
      lastActivityRef.current = now;
      setSecondsLeft(null);
      if (now - lastRefreshRef.current >= REFRESH_INTERVAL_MS && localStorage.getItem('wallet_token')) {
        lastRefreshRef.current = now;
        api
          .post<{ token?: string }>('/auth/refresh')
          .then((res) => {
            if (res.data?.token) localStorage.setItem('wallet_token', res.data.token);
          })
          .catch(() => {});
      }
    };

    const events: (keyof WindowEventMap)[] = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, markActivity, { passive: true }));

    const interval = setInterval(() => {
      if (!localStorage.getItem('wallet_token')) return;
      const elapsed = Date.now() - lastActivityRef.current;
      const remaining = IDLE_TIMEOUT_MS - elapsed;
      if (remaining <= 0) {
        performLogout();
      } else if (remaining <= WARNING_THRESHOLD_MS) {
        setSecondsLeft(Math.ceil(remaining / 1000));
      } else {
        setSecondsLeft(null);
      }
    }, 1000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActivity));
      clearInterval(interval);
    };
  }, [isAuthPage, performLogout]);

  if (isAuthPage || secondsLeft === null) return null;

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]">
      <div className="samsung-card sw-modal-in w-full max-w-md p-7 space-y-4">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-full bg-(--sw-warning-bg) text-(--sw-warning) flex items-center justify-center shrink-0">
            <Clock size={20} />
          </span>
          <div>
            <h2 className="text-[18px] font-bold text-(--sw-text)">Sessão prestes a expirar</h2>
            <p className="text-[12.5px] text-(--sw-text-secondary)">
              Por segurança, você será desconectado em{' '}
              <strong className="font-mono text-(--sw-text) tabular-nums">
                {mins}:{secs}
              </strong>
              .
            </p>
          </div>
        </div>

        <div className="flex gap-2.5 pt-2">
          <button
            type="button"
            disabled={refreshing}
            onClick={refreshJwt}
            className="flex-1 samsung-btn-blue py-2.5 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            Continuar conectado
          </button>
          <button
            type="button"
            onClick={performLogout}
            className="samsung-btn-outline px-4 py-2.5 text-[13px] font-semibold text-(--sw-danger) inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut size={14} /> Sair
          </button>
        </div>
      </div>
    </div>
  );
}
