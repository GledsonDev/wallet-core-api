'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  CreditCard,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Send,
  ShieldCheck,
  Sun,
  UserCircle2,
  X,
} from 'lucide-react';
import { SamsungLogo } from '@/components/SamsungLogo';
import { useTheme } from '@/components/ThemeProvider';
import { DEFAULT_INSTITUTION, InstitutionInfo } from '@/lib/institution';

const navItems = [
  { label: 'Início', href: '/', icon: LayoutDashboard },
  { label: 'Carteira', href: '/cards', icon: CreditCard },
  { label: 'Pix', href: '/pix', icon: Send },
  { label: 'Boletos & Crédito', href: '/services', icon: FileSpreadsheet },
  { label: 'Extrato', href: '/extract', icon: History },
  { label: 'Segurança', href: '/security', icon: ShieldCheck },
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

  if (pathname === '/login' || pathname === '/register') {
    return null;
  }

  function handleLogout() {
    localStorage.removeItem('wallet_token');
    setMobileOpen(false);
    router.push('/login');
  }

  const firstName = ownerName?.trim().split(/\s+/)[0] || 'Minha Conta';

  return (
    <header className="no-print sticky top-0 z-40 border-b border-[var(--sw-border)] fluid-glass">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 shrink-0">
          <Link href="/" className="flex items-center gap-2.5">
            <SamsungLogo className="h-[14px] w-auto" />
            <span className="h-4 w-px bg-[var(--sw-border)]" />
            <span className="text-[16px] font-bold tracking-tight text-[var(--sw-text)]">
              Wallet
            </span>
          </Link>
          <span className="hidden xl:inline-block text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--sw-surface-muted)] text-[var(--sw-text-secondary)] border border-[var(--sw-border)]">
            Sandbox
          </span>
        </div>

        <nav className="hidden lg:flex items-center gap-1">
          {navItems.map(({ label, href }) => {
            const isActive =
              href === '/' ? pathname === '/' : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`px-3.5 py-2 text-[13px] font-semibold ${
                  isActive ? 'samsung-btn-tab-active' : 'text-[var(--sw-text-secondary)] hover:text-[var(--sw-text)] hover:bg-[var(--sw-surface-muted)] rounded-full transition-colors'
                }`}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo noturno'}
            title={theme === 'dark' ? 'Modo Claro' : 'Modo Noturno'}
            className="p-2.5 rounded-full bg-[var(--sw-surface-muted)] hover:bg-[var(--sw-surface-hover)] text-[var(--sw-text)] transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          <Link
            href="/profile"
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-[12px] font-semibold transition-colors ${
              pathname.startsWith('/profile')
                ? 'samsung-btn-primary'
                : 'samsung-btn-outline'
            }`}
          >
            <UserCircle2 size={16} className="text-[var(--sw-blue)] shrink-0" />
            <span className="max-w-[110px] truncate">{firstName}</span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            title="Sair da conta"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[12px] font-semibold text-[var(--sw-text-secondary)] hover:text-[var(--sw-danger)] hover:bg-[var(--sw-danger-bg)] transition-colors cursor-pointer"
          >
            <LogOut size={15} />
            <span className="hidden md:inline">Sair</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Menu"
            className="lg:hidden p-2 rounded-full bg-[var(--sw-surface-muted)] hover:bg-[var(--sw-surface-hover)] text-[var(--sw-text)] cursor-pointer"
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-[var(--sw-border)] bg-[var(--sw-surface)] px-4 py-4 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {navItems.map(({ label, href, icon: Icon }) => {
              const isActive =
                href === '/' ? pathname === '/' : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 px-4 py-2.5 rounded-2xl text-[13px] font-semibold ${
                    isActive
                      ? 'bg-[var(--sw-btn-bg)] text-[var(--sw-btn-text)]'
                      : 'bg-[var(--sw-surface-muted)] text-[var(--sw-text)]'
                  }`}
                >
                  <Icon size={16} />
                  <span>{label}</span>
                </Link>
              );
            })}
          </div>
          <div className="pt-2 border-t border-[var(--sw-border)] flex items-center justify-between text-[11px] text-[var(--sw-text-muted)]">
            <span>
              {institution.compeCode} - {institution.legalName}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="font-semibold text-[var(--sw-danger)] cursor-pointer"
            >
              Sair da conta
            </button>
          </div>
        </div>
      )}
    </header>
  );
}