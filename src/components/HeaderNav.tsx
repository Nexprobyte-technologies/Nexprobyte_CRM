import React, { useState } from 'react';
import { Logout, Menu, Close } from '@mui/icons-material';
import { NEXPROBYTE_LOGO } from '../constants/logo';
import type { CompanyDetails, UserAccount } from '../types/crm';

export interface NavTabItem {
  key: string;
  label: string;
  icon: React.ReactNode;
}

interface HeaderNavProps {
  user: UserAccount;
  company: CompanyDetails;
  tabs: NavTabItem[];
  activeTab: string;
  onSelectTab: (tabKey: string) => void;
  onLogout: () => void;
}

export const HeaderNav: React.FC<HeaderNavProps> = ({
  user,
  company,
  tabs,
  activeTab,
  onSelectTab,
  onLogout,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const cleanDigits = (company.phone || '9500042426').replace(/\D/g, '');
  const formattedPhone =
    cleanDigits.length === 10
      ? `${cleanDigits.slice(0, 5)} ${cleanDigits.slice(5)}`
      : company.phone;

  const handleNavClick = (tabKey: string) => {
    onSelectTab(tabKey);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="gold-line shrink-0" />
      <div className="flex flex-1 flex-col overflow-y-auto scrollbar p-4 gap-4">
        {/* Brand Block */}
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="h-[44px] w-[44px] shrink-0 overflow-hidden rounded-2xl border-2"
            style={{ borderColor: 'var(--gold)' }}
          >
            <img
              src={NEXPROBYTE_LOGO}
              alt="NEXPROBYTE Technologies logo"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h1
                className="text-xl font-black leading-none tracking-tight"
                style={{ color: 'var(--navy)' }}
              >
                NEXPROBYTE
              </h1>
              <span
                className="chip !py-0.5 !px-2 !text-[10px]"
                style={{ background: 'var(--amber)', color: 'var(--orange)' }}
              >
                TECHNOLOGIES
              </span>
            </div>
            <p className="mt-1 text-xs font-bold text-[var(--muted)] [overflow-wrap:anywhere]">
              Premium Sales CRM • Your growth partner
            </p>
          </div>
        </div>

        {/* User + Logout Card */}
        <div
          className="flex items-center justify-between gap-2 rounded-2xl border p-2.5"
          style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--navy)] text-white text-sm font-black shrink-0">
              {(user.name || 'U')[0].toUpperCase()}
            </span>
            <div className="min-w-0 text-left leading-tight">
              <b className="block truncate text-sm [overflow-wrap:anywhere]">{user.name}</b>
              <span className="block text-[11px] font-semibold text-[var(--muted)]">
                {user.role}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[var(--orange)] px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer"
          >
            <Logout sx={{ fontSize: 13 }} /> Logout
          </button>
        </div>

        {/* Company Contact Info */}
        <div
          className="rounded-xl border px-3 py-2 text-[11px] leading-5"
          style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
        >
          <a
            className="font-extrabold"
            style={{ color: 'var(--blue)' }}
            href={
              company.website.startsWith('http')
                ? company.website
                : `https://${company.website}`
            }
            target="_blank"
            rel="noopener noreferrer"
          >
            {company.website}
          </a>
          {' • '}
          <a
            href={`mailto:${company.email}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold [overflow-wrap:anywhere]"
          >
            {company.email}
          </a>
          {' • '}
          <a href={`tel:${cleanDigits}`} className="font-extrabold whitespace-nowrap">
            {formattedPhone}
          </a>
        </div>

        {/* Vertical Navigation Links */}
        <nav className="flex flex-1 flex-col gap-1.5" aria-label="CRM Navigation">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleNavClick(tab.key)}
                className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-[13px] font-bold cursor-pointer transition-colors ${
                  isActive ? 'tab-active' : 'hover:bg-[var(--bg)]'
                }`}
                style={{
                  borderColor: isActive ? 'var(--navy)' : 'transparent',
                  background: isActive ? 'var(--navy)' : 'transparent',
                }}
              >
                <span className="shrink-0">{tab.icon}</span>
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Header Bar (< lg) */}
      <div className="lg:hidden sticky top-0 z-30 border-b" style={{ background: 'var(--surface)', borderColor: 'var(--line)' }}>
        <div className="gold-line" />
        <div className="flex items-center justify-between gap-3 px-3 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="rounded-xl border p-2 cursor-pointer"
              style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <Close sx={{ fontSize: 18 }} /> : <Menu sx={{ fontSize: 18 }} />}
            </button>
            <div
              className="h-8 w-8 shrink-0 overflow-hidden rounded-xl border"
              style={{ borderColor: 'var(--gold)' }}
            >
              <img
                src={NEXPROBYTE_LOGO}
                alt="NEXPROBYTE Technologies logo"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-black" style={{ color: 'var(--navy)' }}>
                NEXPROBYTE
              </p>
              <p className="truncate text-[11px] font-bold text-[var(--muted)]">{activeTab}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--orange)] px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer shrink-0"
          >
            <Logout sx={{ fontSize: 13 }} /> Logout
          </button>
        </div>
      </div>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside
            className="relative z-50 w-[250px] max-w-[85vw] h-full border-r shadow-2xl"
            style={{ background: 'var(--surface)', borderColor: 'var(--line)' }}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Desktop Left Sidebar (>= lg) */}
      <aside
        className="hidden lg:block w-[240px] xl:w-[255px] shrink-0 border-r lg:sticky lg:top-0 lg:h-screen"
        style={{ background: 'var(--surface)', borderColor: 'var(--line)' }}
      >
        {sidebarContent}
      </aside>
    </>
  );
};

