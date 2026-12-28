'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Check,
  Copy,
  CreditCard,
  Flag,
  FlaskConical,
  History,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Send,
  Shield,
  Sun,
  TrendingUp,
  UserCircle2,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { SamsungLogo } from '@/components/SamsungLogo';
import { useTheme } from '@/components/ThemeProvider';
import { DEFAULT_INSTITUTION, InstitutionInfo } from '@/lib/institution';

const SANDBOX_ENABLED = process.env.NEXT_PUBLIC_SANDBOX_MODE !== 'false';

const navItems = [
  { label: 'Início', href: '/', icon: LayoutDashboard },
  { label: 'Carteira', href: '/cards', icon: CreditCard },
  { label: 'Transferir', href: '/transfers', icon: Send },
  { label: 'Crédito', href: '/credit', icon: Landmark },
  { label: 'Investimentos', href: '/investments', icon: TrendingUp },
  { label: 'Seguros', href: '/services', icon: Shield },
  { label: 'Contestações', href: '/disputes', icon: Flag },
  { label: 'Extrato', href: '/extract', icon: History },
];

interface TopNavbarProps {
  institution?: InstitutionInfo;
  ownerName?: string;
}

export function TopNavbar({
  institution = DEFAULT_INSTITUTION,
  ownerName,
}: TopNavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const [stokenOpen, setStokenOpen] = useState(false);
  const [stoken, setStoken] = useState('');
  const [stokenSec, setStokenSec] = useState(0);
  const [copiedStoken, setCopiedStoken] = useState(false);

  // Acesso oculto ao Painel de Auditoria (/security): 5 cliques rápidos no logo Samsung ou Ctrl+Shift+A
  const secretClicksRef = useRef<{ count: number; last: number }>({ count: 0, last: 0 });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        router.push('/security');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [router]);

  useEffect(() => {
    if (!stokenOpen) return;
    let active = true;

    async function loadSToken() {
      try {
        const res = await api.get<{ token: string; expiresInSeconds: number }>('/security/stoken');
        if (active && res.data?.token) {
          setStoken(res.data.token);
          setStokenSec(res.data.expiresInSeconds);
        }
      } catch {}
    }

    loadSToken();
    const timer = setInterval(() => {
      setStokenSec((prev) => {
        if (prev <= 1) {
          loadSToken();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [stokenOpen]);

  if (pathname === '/login' || pathname === '/register') return null;

  function handleLogoClick(e: React.MouseEvent) {
    const now = Date.now();
    if (now - secretClicksRef.current.last > 2200) {
      secretClicksRef.current = { count: 1, last: now };
    } else {
      secretClicksRef.current = { count: secretClicksRef.current.count + 1, last: now };
    }
    if (secretClicksRef.current.count >= 5) {
      e.preventDefault();
      secretClicksRef.current = { count: 0, last: 0 };
      router.push('/security');
    }
  }

  function handleLogout() {
    localStorage.removeItem('wallet_token');
    setMobileOpen(false);
    setStokenOpen(false);
    router.push('/login');
  }

  const firstName = ownerName?.trim().split(/\s+/)[0] || 'Minha Conta';

  return (
    <header className="no-print sticky top-0 z-40 border-b border-(--sw-border) fluid-glass">
      <div className="max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 shrink-0">
          <Link href="/" onClick={handleLogoClick} className="flex items-center gap-2 select-none">
            <SamsungLogo className="h-3.5 w-auto" />
            <span className="h-4 w-px bg-(--sw-border)" />
            <span className="text-[15px] font-bold tracking-tight text-(--sw-text)">Wallet</span>
          </Link>
        </div>

        <nav className="hidden xl:flex items-center gap-0.5">
          {navItems.map(({ label, href }) => {
            const isActive = href === '/' ? pathname === '/' : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`px-3 py-2 text-[12.5px] font-semibold ${
                  isActive
                    ? 'samsung-btn-tab-active'
                    : 'text-(--sw-text-secondary) hover:text-(--sw-text) hover:bg-(--sw-surface-muted) rounded-full transition-colors'
                }`}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 relative">
          {SANDBOX_ENABLED && (
            <Link
              href="/simulator"
              title="Central de Simulação"
              className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-colors ${
                pathname.startsWith('/simulator')
                  ? 'border-(--sw-blue) bg-(--sw-blue-soft) text-(--sw-blue)'
                  : 'border-(--sw-border) bg-(--sw-surface-muted) text-(--sw-text-secondary) hover:text-(--sw-text)'
              }`}
            >
              <FlaskConical size={13} />
              Simulador
            </Link>
          )}

          <button
            type="button"
            onClick={() => setStokenOpen((v) => !v)}
            title="Chave SToken"
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
              stokenOpen
                ? 'samsung-btn-blue'
                : 'bg-(--sw-surface-muted) hover:bg-(--sw-surface-hover) text-(--sw-text)'
            }`}
          >
            <KeyRound size={14} />
            <span className="hidden sm:inline">SToken</span>
          </button>

          {stokenOpen && (
            <div className="samsung-card sw-modal-in absolute right-0 top-12 w-72 p-4 space-y-3 z-50">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-(--sw-text-muted)">
                  SToken · Uso Único (30s)
                </span>
                <button type="button" onClick={() => setStokenOpen(false)} className="p-1 rounded-full hover:bg-(--sw-surface-muted) cursor-pointer">
                  <X size={14} />
                </button>
              </div>
              <div className="flex items-center justify-between bg-(--sw-surface-muted) rounded-2xl px-4 py-3">
                <span className="font-mono text-[22px] font-bold tracking-[0.22em] text-(--sw-blue) tabular-nums">
                  {stoken || '••••••'}
                </span>
                <button
                  type="button"
                  disabled={!stoken}
                  onClick={() => {
                    navigator.clipboard.writeText(stoken);
                    setCopiedStoken(true);
                    setTimeout(() => setCopiedStoken(false), 1500);
                  }}
                  className="p-2 rounded-full hover:bg-(--sw-surface-hover) text-(--sw-text) cursor-pointer"
                >
                  {copiedStoken ? <Check size={15} /> : <Copy size={15} />}
                </button>
              </div>
              <div className="space-y-1">
                <div className="h-1.5 rounded-full bg-(--sw-surface-muted) overflow-hidden">
                  <div className="h-full rounded-full bg-(--sw-blue) transition-all duration-700" style={{ width: `${Math.min(100, (stokenSec / 30) * 100)}%` }} />
                </div>
                <p className="text-[11px] text-(--sw-text-muted) tabular-nums">
                  Expira em <strong>{stokenSec}s</strong> · Código inválido após expiração ou 1º uso.
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo noturno'}
            className="p-2.5 rounded-full bg-(--sw-surface-muted) hover:bg-(--sw-surface-hover) text-(--sw-text) transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          <Link
            href="/profile"
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-full text-[12px] font-semibold transition-colors ${
              pathname.startsWith('/profile') ? 'samsung-btn-primary' : 'samsung-btn-outline'
            }`}
          >
            <UserCircle2 size={16} className="text-(--sw-blue) shrink-0" />
            <span className="max-w-24 truncate">{firstName}</span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            title="Sair da conta"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-full text-[12px] font-semibold text-(--sw-text-secondary) hover:text-(--sw-danger) hover:bg-(--sw-danger-bg) transition-colors cursor-pointer"
          >
            <LogOut size={15} />
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Menu"
            className="xl:hidden p-2 rounded-full bg-(--sw-surface-muted) hover:bg-(--sw-surface-hover) text-(--sw-text) cursor-pointer"
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="xl:hidden border-t border-(--sw-border) bg-(--sw-surface) px-4 py-4 space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {navItems.map(({ label, href, icon: Icon }) => {
              const isActive = href === '/' ? pathname === '/' : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 px-4 py-2.5 rounded-2xl text-[13px] font-semibold ${
                    isActive ? 'bg-(--sw-btn-bg) text-(--sw-btn-text)' : 'bg-(--sw-surface-muted) text-(--sw-text)'
                  }`}
                >
                  <Icon size={16} />
                  <span>{label}</span>
                </Link>
              );
            })}
            {SANDBOX_ENABLED && (
              <Link
                href="/simulator"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl text-[13px] font-semibold bg-(--sw-blue-soft) text-(--sw-blue)"
              >
                <FlaskConical size={16} />
                <span>Simulador</span>
              </Link>
            )}
          </div>
          <div className="pt-2 border-t border-(--sw-border) flex items-center justify-between text-[11px] text-(--sw-text-muted)">
            <span>{institution.compeCode} - {institution.legalName}</span>
            <button type="button" onClick={handleLogout} className="font-semibold text-(--sw-danger) cursor-pointer">
              Sair da conta
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
