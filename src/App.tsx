import React, { useEffect, useMemo, useState } from 'react';
import { BarChart, Work, CheckCircle, AccessTime, Code, CreditCard, Storage, CurrencyRupee, Dashboard, Chat, Settings, HowToReg, People, Mail, Notifications } from '@mui/icons-material';
import { apiDelete, apiGet, apiPatch, apiPost, apiPut, setAuthToken } from './api/client';
import { AttendanceView } from './components/AttendanceView';
import { CompanyAccountView } from './components/CompanyAccountView';
import { CustomerTrackingView } from './components/CustomerTrackingView';
import { DashboardView } from './components/DashboardView';
import { DeveloperBoardView } from './components/DeveloperBoardView';
import { HeaderNav, type NavTabItem } from './components/HeaderNav';
import { InboxView } from './components/InboxView';
import { LeadDetailModal } from './components/LeadDetailModal';
import { LeadsDatabaseView } from './components/LeadsDatabaseView';
import { LeadsView } from './components/LeadsView';
import { LoginView } from './components/LoginView';
import { PaymentsWhatsAppView } from './components/PaymentsWhatsAppView';
import { ReportsView } from './components/ReportsView';
import { SalaryPayslipView } from './components/SalaryPayslipView';
import { SettingsView } from './components/SettingsView';
import { TeamCredentialsView } from './components/TeamCredentialsView';
import { DEFAULT_ROLES, getDefaultRolePermissions } from './constants/branding';
import type {
  CrmBootstrapPayload,
  DbLeadRow,
  LeadRecord,
  PayslipRecord,
  PunchField,
  RolePermissions,
} from './types/crm';
import { getCurrentTimeStr, getTodayDateStr } from './utils/crm';

export default function App() {
  const [authStatus, setAuthStatus] = useState<{
    loaded: boolean;
    ownerClaimed: boolean;
    hasEnvPasscode: boolean;
    roles: string[];
  }>({
    loaded: false,
    ownerClaimed: false,
    hasEnvPasscode: false,
    roles: [...DEFAULT_ROLES],
  });

  const [crm, setCrm] = useState<CrmBootstrapPayload | null>(null);
  const [activeTab, setActiveTab] = useState('Dashboard');
  const [showAddLeadForm, setShowAddLeadForm] = useState(false);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-popup-root]')) {
        setNotifOpen(false);
        setSettingsOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 4500);
  };

  const refreshAuthStatus = async () => {
    try {
      const res = await apiGet<{
        ownerClaimed: boolean;
        hasEnvPasscode: boolean;
        roles: string[];
      }>('/api/auth/status');
      setAuthStatus({
        loaded: true,
        ownerClaimed: res.ownerClaimed,
        hasEnvPasscode: res.hasEnvPasscode,
        roles: res.roles?.length ? res.roles : [...DEFAULT_ROLES],
      });
    } catch {
      setAuthStatus((prev) => ({ ...prev, loaded: true }));
    }
  };

  useEffect(() => {
    refreshAuthStatus();
  }, []);

  const currentRolePerms = useMemo<RolePermissions>(() => {
    if (!crm) return getDefaultRolePermissions('Customer');
    if (crm.user.role === 'Owner') return getDefaultRolePermissions('Owner');
    const custom = crm.customRoles.find((r) => r.name === crm.user.role);
    return custom ? custom.permissions : getDefaultRolePermissions(crm.user.role);
  }, [crm]);

  const navTabs = useMemo<NavTabItem[]>(() => {
    if (!crm) return [];
    const role = crm.user.role;
    const isOwner = role === 'Owner';
    const isCustomer = role === 'Customer';

    if (isCustomer) {
      return [
        { key: 'Customer Tracking', label: 'Customer Tracking', icon: <HowToReg sx={{ fontSize: 16 }} /> },
      ];
    }

    const items: NavTabItem[] = [
      { key: 'Dashboard', label: 'Dashboard', icon: <Dashboard sx={{ fontSize: 16 }} /> },
      { key: 'Inbox', label: 'Inbox', icon: <Mail sx={{ fontSize: 16 }} /> },
    ];

    if (isOwner || currentRolePerms.viewLeads || currentRolePerms.addLeads) {
      items.push({ key: 'Leads', label: 'Leads', icon: <People sx={{ fontSize: 16 }} /> });
    }
    if (isOwner || currentRolePerms.viewLeadsDb) {
      items.push({ key: 'Leads Storage', label: 'Leads Storage', icon: <Storage sx={{ fontSize: 16 }} /> });
    }
    if (isOwner) {
      items.push({
        key: 'Team & Credentials',
        label: 'Team & Credentials',
        icon: <HowToReg sx={{ fontSize: 16 }} />,
      });
      items.push({
        key: 'Admin Panel',
        label: 'Admin Panel',
        icon: <Settings sx={{ fontSize: 16 }} />,
      });
    }
    if (isOwner || currentRolePerms.viewPayments) {
      items.push({
        key: 'Payments & WhatsApp',
        label: 'Payments & WhatsApp',
        icon: <Chat sx={{ fontSize: 16 }} />,
      });
    }
    if (isOwner || currentRolePerms.viewDevBoard) {
      items.push({ key: 'Developer Board', label: 'Developer Board', icon: <Code sx={{ fontSize: 16 }} /> });
    }
    if (isOwner) {
      items.push({ key: 'Reports', label: 'Reports', icon: <BarChart sx={{ fontSize: 16 }} /> });
    }
    if (isOwner || currentRolePerms.attendance !== 'None') {
      items.push({ key: 'Attendance', label: 'Attendance', icon: <AccessTime sx={{ fontSize: 16 }} /> });
      items.push({
        key: 'Salary & Payslip',
        label: 'Salary & Payslip',
        icon: <CurrencyRupee sx={{ fontSize: 16 }} />,
      });
    }
    if (isOwner) {
      items.push({ key: 'Company Account', label: 'Company Account', icon: <Work sx={{ fontSize: 16 }} /> });
    }
    items.push({ key: 'Settings', label: 'Settings', icon: <Settings sx={{ fontSize: 16 }} /> });
    return items;
  }, [crm, currentRolePerms]);

  useEffect(() => {
    if (!crm || !navTabs.length) return;
    if (!navTabs.some((t) => t.key === activeTab)) {
      setActiveTab(navTabs[0].key);
    }
  }, [crm, navTabs, activeTab]);

  const handleAuthenticated = (payload: CrmBootstrapPayload) => {
    setCrm(payload);
    setActiveTab(payload.user.role === 'Customer' ? 'Customer Tracking' : 'Dashboard');
  };

  const handleLogout = () => {
    setAuthToken(null);
    setCrm(null);
    setSelectedLeadId(null);
    setShowAddLeadForm(false);
    refreshAuthStatus();
  };

  const runMutation = async <T extends { bootstrap: CrmBootstrapPayload }>(
    fn: () => Promise<T>,
    okMsg?: string
  ): Promise<T> => {
    try {
      const res = await fn();
      setCrm(res.bootstrap);
      if (okMsg) notify(okMsg);
      return res;
    } catch (err) {
      notify((err as Error).message || 'Action failed.');
      throw err;
    }
  };

  const selectedLead = useMemo(
    () => (crm && selectedLeadId ? crm.leads.find((l) => l.id === selectedLeadId) || null : null),
    [crm, selectedLeadId]
  );

  const assignableUsers = useMemo(
    () =>
      crm
        ? crm.users.filter((u) => {
            if (!u.active || u.role === 'Customer') return false;
            if (u.role === 'Owner' || u.role === 'Sales Executive') return true;
            const custom = crm.customRoles.find((r) => r.name === u.role);
            return Boolean(custom?.permissions.addLeads || custom?.permissions.viewLeads);
          })
        : [],
    [crm]
  );

  if (!authStatus.loaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-sm font-bold text-[var(--muted)]">
        Loading Nexprobyte CRM...
      </div>
    );
  }

  if (!crm) {
    return (
      <LoginView
        availableRoles={authStatus.roles}
        ownerClaimed={authStatus.ownerClaimed}
        hasEnvPasscode={authStatus.hasEnvPasscode}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const isOwner = crm.user.role === 'Owner' || crm.user.role === 'Super Admin';
  const canAddLead = isOwner || currentRolePerms.addLeads;

  const customerLead =
    crm.user.role === 'Customer'
      ? crm.leads.find(
          (l) =>
            l.phone.replace(/\s+/g, '') === crm.user.phone.replace(/\s+/g, '') ||
            l.id.toLowerCase() === crm.user.email.toLowerCase()
        ) ||
        crm.leads[0] ||
        null
      : null;

  return (
    <div
      className="min-h-screen flex flex-col lg:flex-row"
      style={{ background: 'var(--bg)', paddingTop: 'var(--safe-area-inset-top, 0px)' }}
    >
      <HeaderNav
        user={crm.user}
        company={crm.company}
        tabs={navTabs}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onLogout={handleLogout}
      />

      <main className="flex-1 min-w-0 px-3 sm:px-6 lg:px-8 pb-16 pt-2 lg:pt-4">
        <div className="mx-auto max-w-[1280px]">
          {/* Persistent top bar */}
          <div data-popup-root className="sticky top-0 z-20 mb-3 flex items-center justify-end gap-2 rounded-2xl border px-3 py-2 backdrop-blur" style={{ borderColor: 'var(--line)', background: 'color-mix(in srgb, var(--surface) 85%, transparent)' }}>
            <div className="relative">
              <button
                type="button"
                onClick={() => { setNotifOpen((p) => !p); setSettingsOpen(false); }}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border cursor-pointer"
                style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
                aria-label="Notifications"
              >
                <Notifications sx={{ fontSize: 20 }} />
                {crm.leads.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--orange)] px-1 text-[10px] font-black text-white">
                    {Math.min(99, crm.leads.length)}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-12 z-30 w-80 rounded-2xl border p-3 shadow-xl" style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}>
                  <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--muted)]">Notifications</p>
                  <div className="mt-2 space-y-2">
                    {crm.leads.slice(0, 5).map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => { setSelectedLeadId(l.id); setNotifOpen(false); }}
                        className="block w-full rounded-xl border p-2.5 text-left cursor-pointer hover:bg-[var(--bg)]"
                        style={{ borderColor: 'var(--line)' }}
                      >
                        <p className="text-sm font-bold [overflow-wrap:anywhere]">{l.company}</p>
                        <p className="text-xs text-[var(--muted)]">{l.status} • {l.requirement}</p>
                      </button>
                    ))}
                    {crm.leads.length === 0 && (
                      <p className="text-sm text-[var(--muted)]">No new notifications.</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => { setActiveTab('Inbox'); setNotifOpen(false); }}
                    className="mt-3 w-full rounded-xl bg-[var(--navy)] px-3 py-2 text-xs font-extrabold text-white cursor-pointer"
                  >
                    See all
                  </button>
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => { setSettingsOpen((p) => !p); setNotifOpen(false); }}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border cursor-pointer"
                style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
                aria-label="Settings"
              >
                <Settings sx={{ fontSize: 20 }} />
              </button>
              {settingsOpen && (
                <div className="absolute right-0 top-12 z-30 w-72 rounded-2xl border p-3 shadow-xl" style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}>
                  <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--muted)]">Account</p>
                  <div className="mt-2 space-y-1 text-sm">
                    <p className="font-bold">{crm.user.name}</p>
                    <p className="text-xs text-[var(--muted)]">{crm.user.role} • {crm.user.email}</p>
                    <p className="text-xs text-[var(--muted)]">ID: {crm.user.id}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setActiveTab('Settings'); setSettingsOpen(false); }}
                    className="mt-3 w-full rounded-xl bg-[var(--navy)] px-3 py-2 text-xs font-extrabold text-white cursor-pointer"
                  >
                    Open full settings
                  </button>
                </div>
              )}
            </div>
          </div>
        {toast && (
          <div
            className="mt-4 flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-bold"
            style={{ background: 'var(--mint)', color: 'var(--success)' }}
          >
            <CheckCircle sx={{ fontSize: 18 }} />
            <span className="[overflow-wrap:anywhere]">{toast}</span>
          </div>
        )}

        {activeTab === 'Dashboard' && (
          <DashboardView
            user={crm.user}
            allLeads={crm.leads}
            allLeadsForRevenue={crm.leads}
            onNavigateTab={setActiveTab}
            onOpenAddLead={() => {
              setShowAddLeadForm(true);
              setActiveTab('Leads');
            }}
            onSelectLead={(lead) => setSelectedLeadId(lead.id)}
          />
        )}

        {activeTab === 'Inbox' && <InboxView leads={crm.leads} />}

        {activeTab === 'Leads' && (
          <LeadsView
            leads={crm.leads}
            allLeadsCount={crm.leads.length}
            assignableUsers={assignableUsers}
            canAddLead={canAddLead}
            showAddForm={showAddLeadForm}
            setShowAddForm={setShowAddLeadForm}
            onAddManualLead={async (input) => {
              const res = await runMutation(
                () => apiPost<{ lead: LeadRecord; bootstrap: CrmBootstrapPayload }>('/api/crm/leads', input)
              );
              notify(`Lead added. Deal ID: ${res.lead.id}`);
            }}
            onImportToDb={async (rows: DbLeadRow[], originLabel: string) => {
              await runMutation(
                () => apiPost('/api/crm/db-leads/import', { rows, mode: 'prepend' }),
                `${rows.length} ${originLabel} row(s) added to Leads Storage.`
              );
            }}
            onChangeLeadStage={async (leadId, nextStatus) => {
              await runMutation(
                () => apiPatch(`/api/crm/leads/${leadId}`, { status: nextStatus }),
                `Stage updated to ${nextStatus}.`
              );
            }}
            onDeleteLead={async (leadId) => {
              await runMutation(() => apiDelete(`/api/crm/leads/${leadId}`), 'Lead deleted.');
            }}
            onBulkDeleteLeads={async (ids) => {
              await runMutation(
                () => apiPost('/api/crm/leads/bulk-delete', { ids }),
                `${ids.length} lead(s) deleted.`
              );
            }}
            onSelectLead={(lead) => setSelectedLeadId(lead.id)}
            onNotify={notify}
          />
        )}

        {activeTab === 'Leads Storage' && (
          <LeadsDatabaseView
            dbLeads={crm.dbLeads}
            dbFileName={crm.dbFileName}
            dbTotal={crm.dbTotal}
            convertedDb={crm.convertedDb}
            onImportCsvRows={async (rows, fileName, total) => {
              const chunkSize = 2000;
              for (let i = 0; i < rows.length; i += chunkSize) {
                const slice = rows.slice(i, i + chunkSize);
                const mode = i === 0 ? 'replace' : 'append';
                const res = await apiPost<{ bootstrap: CrmBootstrapPayload }>(
                  '/api/crm/db-leads/import',
                  { rows: slice, mode, fileName, total }
                );
                setCrm(res.bootstrap);
              }
            }}
            onConvertRow={async (idx) => {
              const res = await runMutation(
                () => apiPost<{ lead: LeadRecord; bootstrap: CrmBootstrapPayload }>('/api/crm/db-leads/convert', { idx })
              );
              notify(`${res.lead.company} converted to CRM lead (${res.lead.id}).`);
            }}
            onBulkDeleteDbLeads={async (indices) => {
              await runMutation(
                () => apiPost('/api/crm/db-leads/bulk-delete', { indices }),
                `${indices.length} row(s) deleted.`
              );
            }}
            onNotify={notify}
          />
        )}

        {activeTab === 'Team & Credentials' && isOwner && (
          <TeamCredentialsView
            users={crm.users}
            customRoles={crm.customRoles}
            onCreateUser={async (input) => {
              await runMutation(() => apiPost('/api/crm/users', input), `User ${input.name} created.`);
            }}
            onToggleUser={async (userId) => {
              await runMutation(() => apiPatch(`/api/crm/users/${userId}/toggle`), 'User status updated.');
            }}
            onResetPassword={async (userId, password) => {
              await runMutation(
                () => apiPatch(`/api/crm/users/${userId}/reset-password`, { password }),
                'User password updated.'
              );
            }}
            onDeleteUser={async (userId) => {
              await runMutation(() => apiDelete(`/api/crm/users/${userId}`), 'User deleted.');
            }}
            onSaveRole={async (roleInput) => {
              if (roleInput.id) {
                await runMutation(
                  () => apiPatch(`/api/crm/roles/${roleInput.id}`, roleInput),
                  'Custom role updated.'
                );
              } else {
                await runMutation(
                  () => apiPost('/api/crm/roles', roleInput),
                  'Custom role created.'
                );
              }
              await refreshAuthStatus();
            }}
            onDeleteRole={async (roleId) => {
              await runMutation(() => apiDelete(`/api/crm/roles/${roleId}`), 'Custom role removed.');
              await refreshAuthStatus();
            }}
            onNotify={notify}
          />
        )}

        {activeTab === 'Admin Panel' && isOwner && (
          <TeamCredentialsView
            users={crm.users}
            customRoles={crm.customRoles}
            onCreateUser={async (input) => {
              await runMutation(() => apiPost('/api/crm/users', input), `User ${input.name} created.`);
            }}
            onToggleUser={async (userId) => {
              await runMutation(() => apiPatch(`/api/crm/users/${userId}/toggle`), 'User status updated.');
            }}
            onResetPassword={async (userId, password) => {
              await runMutation(
                () => apiPatch(`/api/crm/users/${userId}/reset-password`, { password }),
                'User password updated.'
              );
            }}
            onDeleteUser={async (userId) => {
              await runMutation(() => apiDelete(`/api/crm/users/${userId}`), 'User deleted.');
            }}
            onSaveRole={async (roleInput) => {
              if (roleInput.id) {
                await runMutation(
                  () => apiPatch(`/api/crm/roles/${roleInput.id}`, roleInput),
                  'Custom role updated.'
                );
              } else {
                await runMutation(
                  () => apiPost('/api/crm/roles', roleInput),
                  'Custom role created.'
                );
              }
              await refreshAuthStatus();
            }}
            onDeleteRole={async (roleId) => {
              await runMutation(() => apiDelete(`/api/crm/roles/${roleId}`), 'Custom role removed.');
              await refreshAuthStatus();
            }}
            onNotify={notify}
          />
        )}

        {activeTab === 'Payments & WhatsApp' && (
          <PaymentsWhatsAppView
            leads={crm.leads}
            onUpdateLead={async (leadId, patch) => {
              await runMutation(() => apiPatch(`/api/crm/leads/${leadId}`, patch), 'Payment status updated.');
            }}
            onNotify={notify}
          />
        )}

        {activeTab === 'Developer Board' && (
          <DeveloperBoardView
            leads={crm.leads}
            onAdvanceDevStage={async (lead, nextStage) => {
              const nextStatus =
                nextStage === 'Delivered'
                  ? 'Delivered'
                  : nextStage === 'Testing'
                    ? 'Testing'
                    : 'Development';
              const nextProgress =
                nextStage === 'Delivered' ? 100 : nextStage === 'Testing' ? 85 : Math.max(lead.progress, 50);
              await runMutation(
                () =>
                  apiPatch(`/api/crm/leads/${lead.id}`, {
                    devStage: nextStage,
                    status: nextStatus,
                    progress: nextProgress,
                  }),
                `${lead.company} moved to ${nextStage}.`
              );
            }}
            onSelectLead={(lead) => setSelectedLeadId(lead.id)}
          />
        )}

        {activeTab === 'Reports' && isOwner && <ReportsView leads={crm.leads} />}

        {activeTab === 'Attendance' && (
          <AttendanceView
            user={crm.user}
            users={crm.users}
            attendance={crm.attendance}
            pendingApprovals={crm.pendingApprovals}
            onPunch={async (field: PunchField, reason?: string) => {
              const res = await apiPost<{
                status: string;
                message?: string;
                bootstrap: CrmBootstrapPayload;
              }>('/api/crm/attendance/punch', {
                field,
                reason,
                date: getTodayDateStr(),
                time: getCurrentTimeStr(),
              });
              setCrm(res.bootstrap);
              return { status: res.status, message: res.message };
            }}
            onDecideApproval={async (id, decision) => {
              await runMutation(
                () => apiPost(`/api/crm/attendance/approvals/${id}/decide`, { decision }),
                decision === 'approve' ? 'Attendance request approved.' : 'Attendance request rejected.'
              );
            }}
            onOwnerEdit={async (input) => {
              await runMutation(() => apiPost('/api/crm/attendance/owner-edit', input));
            }}
            onMarkAbsent={async (userId, date, reason) => {
              await runMutation(
                () => apiPost('/api/crm/attendance/mark-absent', { userId, date, reason }),
                'Marked Absent.'
              );
            }}
            onNotify={notify}
          />
        )}

        {activeTab === 'Salary & Payslip' && (
          <SalaryPayslipView
            user={crm.user}
            users={crm.users}
            attendance={crm.attendance}
            salarySettings={crm.salarySettings}
            salaryStatusMap={crm.salaryStatusMap}
            payslips={crm.payslips}
            company={crm.company}
            onSaveSalarySetting={async (userId, monthlySalary, lateDeduction) => {
              await runMutation(() =>
                apiPut('/api/crm/salary/setting', { userId, monthlySalary, lateDeduction })
              );
            }}
            onSetSalaryStatus={async (userId, month, status) => {
              await runMutation(
                () => apiPut('/api/crm/salary/status', { userId, month, status }),
                `Salary marked ${status}.`
              );
            }}
            onRecordPayslip={async (input) => {
              const res = await runMutation(() =>
                apiPost<{ payslip: PayslipRecord; bootstrap: CrmBootstrapPayload }>(
                  '/api/crm/salary/payslip',
                  input
                )
              );
              return res.payslip;
            }}
            onNotify={notify}
          />
        )}

        {activeTab === 'Company Account' && isOwner && (
          <CompanyAccountView
            users={crm.users}
            account={crm.companyAccount}
            onAddEntry={async (kind, data) => {
              await runMutation(
                () => apiPost(`/api/crm/company-account/${kind}`, data),
                'Ledger entry added.'
              );
            }}
            onPatchEntry={async (kind, id, patch) => {
              await runMutation(
                () => apiPatch(`/api/crm/company-account/${kind}/${id}`, patch),
                'Ledger entry updated.'
              );
            }}
            onDeleteEntry={async (kind, id) => {
              await runMutation(
                () => apiDelete(`/api/crm/company-account/${kind}/${id}`),
                'Entry deleted.'
              );
            }}
            onNotify={notify}
          />
        )}

        {activeTab === 'Settings' && (
          <SettingsView
            user={crm.user}
            company={crm.company}
            onUpdateCompany={async (details) => {
              await runMutation(
                () => apiPut('/api/crm/settings/company', details),
                'Company details saved.'
              );
            }}
            onChangePassword={async (currentPassword, newPassword) => {
              await runMutation(
                () => apiPost('/api/crm/settings/change-password', { currentPassword, newPassword }),
                'Password updated successfully.'
              );
            }}
            onExportBackup={() => apiGet<Record<string, unknown>>('/api/crm/settings/backup')}
            onRestoreBackup={async (json) => {
              await runMutation(
                () => apiPost('/api/crm/settings/restore', json),
                'Workspace restored from backup.'
              );
            }}
            onClearAllData={async () => {
              await runMutation(
                () => apiPost('/api/crm/settings/clear-all'),
                'All workspace data cleared.'
              );
            }}
            onNotify={notify}
          />
        )}

        {activeTab === 'Customer Tracking' && (
          <CustomerTrackingView lead={customerLead} supportPhone={crm.company.phone} />
        )}
        </div>
      </main>

      <LeadDetailModal
        lead={selectedLead}
        onClose={() => setSelectedLeadId(null)}
        onUpdateLead={async (leadId, patch) => {
          await runMutation(() => apiPatch(`/api/crm/leads/${leadId}`, patch));
        }}
        onAddRemark={async (leadId, input) => {
          await runMutation(() => apiPost(`/api/crm/leads/${leadId}/remarks`, input));
        }}
        onNotify={notify}
      />
    </div>
  );
}
