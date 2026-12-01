import React, { useEffect, useMemo, useState } from 'react';
import { ContentCopy, VpnKey, Add, Search, Shield, Delete } from '@mui/icons-material';
import { Pagination } from './Pagination';
import { DEFAULT_ROLES, EMPTY_PERMISSIONS } from '../constants/branding';
import type { CustomRole, RolePermissions, UserAccount } from '../types/crm';

interface TeamCredentialsViewProps {
  users: UserAccount[];
  customRoles: CustomRole[];
  onCreateUser: (input: {
    name: string;
    email: string;
    password: string;
    role: string;
    phone: string;
    active: boolean;
  }) => Promise<void>;
  onToggleUser: (userId: string) => Promise<void>;
  onResetPassword: (userId: string, password: string) => Promise<void>;
  onDeleteUser: (userId: string) => Promise<void>;
  onSaveRole: (role: {
    id?: string;
    name: string;
    description: string;
    permissions: RolePermissions;
  }) => Promise<void>;
  onDeleteRole: (roleId: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

export const TeamCredentialsView: React.FC<TeamCredentialsViewProps> = ({
  users,
  customRoles,
  onCreateUser,
  onToggleUser,
  onResetPassword,
  onDeleteUser,
  onSaveRole,
  onDeleteRole,
  onNotify,
}) => {
  const allRoleOptions = useMemo(
    () => [...DEFAULT_ROLES, ...customRoles.map((r) => r.name)],
    [customRoles]
  );

  // User form state
  const [userForm, setUserForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'Sales Executive',
    phone: '',
    active: true,
  });

  // Issued credential reveal banner (shown once right after create or password reset)
  const [recentCredential, setRecentCredential] = useState<{
    name: string;
    email: string;
    role: string;
    password: string;
  } | null>(null);

  // Filters & inline actions
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // Custom role modal/form state
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [rolePerms, setRolePerms] = useState<RolePermissions>({ ...EMPTY_PERMISSIONS });
  const [confirmDeleteRoleId, setConfirmDeleteRoleId] = useState<string | null>(null);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter(
      (u) =>
        (roleFilter === 'All' || u.role === roleFilter) &&
        (!q || `${u.name} ${u.email} ${u.phone} ${u.role}`.toLowerCase().includes(q))
    );
  }, [users, search, roleFilter]);

  useEffect(() => {
    setPage(1);
  }, [users, search, roleFilter]);

  const pagedUsers = filteredUsers.slice((page - 1) * 10, page * 10);

  const handleCreateUser = async () => {
    if (!userForm.name.trim() || !userForm.email.trim() || userForm.password.trim().length < 4) {
      onNotify('Name, Email, and Password (min 4 chars) are required.');
      return;
    }
    const createdSnapshot = { ...userForm };
    await onCreateUser(userForm);
    setRecentCredential({
      name: createdSnapshot.name.trim(),
      email: createdSnapshot.email.trim(),
      role: createdSnapshot.role,
      password: createdSnapshot.password,
    });
    setUserForm({
      name: '',
      email: '',
      password: '',
      role: 'Sales Executive',
      phone: '',
      active: true,
    });
  };

  const handleResetConfirm = async (u: UserAccount) => {
    if (resetPasswordInput.trim().length < 4) {
      onNotify('New password must be at least 4 characters.');
      return;
    }
    const newPass = resetPasswordInput.trim();
    await onResetPassword(u.id, newPass);
    setRecentCredential({
      name: u.name,
      email: u.email,
      role: u.role,
      password: newPass,
    });
    setResetUserId(null);
    setResetPasswordInput('');
  };

  const handleSaveRole = async () => {
    if (!roleName.trim()) {
      onNotify('Role name is required.');
      return;
    }
    await onSaveRole({
      id: editingRoleId || undefined,
      name: roleName.trim(),
      description: roleDesc.trim(),
      permissions: rolePerms,
    });
    setEditingRoleId(null);
    setRoleName('');
    setRoleDesc('');
    setRolePerms({ ...EMPTY_PERMISSIONS });
  };

  const startEditRole = (role: CustomRole) => {
    setEditingRoleId(role.id);
    setRoleName(role.name);
    setRoleDesc(role.description);
    setRolePerms({ ...role.permissions });
  };

  return (
    <section className="mt-5 space-y-5">
      <div>
        <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--orange)]">
          OWNER ACCESS CONTROL
        </p>
        <h2 className="mt-1 text-[clamp(22px,3.5vw,30px)] font-black">Team &amp; Credentials</h2>
      </div>

      {recentCredential && (
        <div
          className="card border-2 p-4"
          style={{ borderColor: 'var(--success)', background: 'var(--mint)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-extrabold uppercase text-[var(--success)]">
                One-Time Credential Preview — Share Securely
              </p>
              <p className="mt-1 text-sm font-bold">
                {recentCredential.name} ({recentCredential.role}) • {recentCredential.email} • Password:{' '}
                <code className="rounded bg-white/80 px-2 py-0.5 text-[var(--navy)]">
                  {recentCredential.password}
                </code>
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(
                    `Nexprobyte CRM Login\nEmail: ${recentCredential.email}\nPassword: ${recentCredential.password}\nRole: ${recentCredential.role}`
                  );
                  onNotify('Credentials copied to clipboard.');
                }}
                className="btn bg-[var(--navy)] text-white !py-2 !min-h-0 text-xs"
              >
                <ContentCopy sx={{ fontSize: 14 }} /> ContentCopy Login Info
              </button>
              <button
                type="button"
                onClick={() => setRecentCredential(null)}
                className="btn bg-white text-[var(--navy)] !py-2 !min-h-0 text-xs"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Roles CRUD */}
      <div className="card p-5">
        <div className="flex items-center gap-2">
          <Shield sx={{ fontSize: 20 }} style={{ color: 'var(--navy)' }} />
          <h3 className="text-lg font-black">
            {editingRoleId ? 'Edit Custom Role' : 'Create Custom Role (Unlimited Roles)'}
          </h3>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="label">Role Name *</label>
            <input
              className="input"
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
              placeholder="e.g. Project Manager"
            />
          </div>
          <div>
            <label className="label">Description</label>
            <input
              className="input"
              value={roleDesc}
              onChange={(e) => setRoleDesc(e.target.value)}
              placeholder="Role summary"
            />
          </div>
          <div>
            <label className="label">Attendance Scope</label>
            <select
              className="input"
              value={rolePerms.attendance}
              onChange={(e) =>
                setRolePerms({
                  ...rolePerms,
                  attendance: e.target.value as RolePermissions['attendance'],
                })
              }
            >
              <option value="None">None</option>
              <option value="Own">Own</option>
              <option value="All">All</option>
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-4 text-sm font-bold">
          {(
            [
              ['viewLeads', 'View Leads'],
              ['addLeads', 'Add Leads'],
              ['viewPayments', 'View Payments'],
              ['viewDevBoard', 'View Dev Board'],
              ['viewLeadsDb', 'View Leads DB'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={rolePerms[key]}
                onChange={(e) => setRolePerms({ ...rolePerms, [key]: e.target.checked })}
                className="accent-[var(--orange)]"
              />
              {label}
            </label>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={handleSaveRole} className="btn bg-[var(--navy)] text-white">
            <Add sx={{ fontSize: 16 }} /> {editingRoleId ? 'Update Role' : 'Save Custom Role'}
          </button>
          {editingRoleId && (
            <button
              type="button"
              onClick={() => {
                setEditingRoleId(null);
                setRoleName('');
                setRoleDesc('');
                setRolePerms({ ...EMPTY_PERMISSIONS });
              }}
              className="btn bg-[var(--bg)]"
            >
              Cancel Edit
            </button>
          )}
        </div>

        {customRoles.length > 0 && (
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {customRoles.map((role) => (
              <div
                key={role.id}
                className="rounded-2xl border p-3.5"
                style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-black">{role.name}</p>
                    <p className="text-xs text-[var(--muted)]">{role.description || 'Custom Role'}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEditRole(role)}
                      className="chip bg-[var(--soft)] text-[var(--navy)] cursor-pointer"
                    >
                      Edit
                    </button>
                    {confirmDeleteRoleId === role.id ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteRole(role.id);
                          setConfirmDeleteRoleId(null);
                        }}
                        className="chip bg-[var(--danger)] text-white cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteRoleId(role.id)}
                        className="chip bg-[var(--danger-soft)] text-[var(--danger)] cursor-pointer"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-2 text-[11px] font-bold text-[var(--muted)]">
                  Attendance: {role.permissions.attendance} •{' '}
                  {[
                    role.permissions.viewLeads && 'Leads',
                    role.permissions.addLeads && 'Add',
                    role.permissions.viewPayments && 'Payments',
                    role.permissions.viewDevBoard && 'Dev',
                    role.permissions.viewLeadsDb && 'DB',
                  ]
                    .filter(Boolean)
                    .join(', ') || 'Basic'}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create User */}
      <div className="card p-5">
        <h3 className="text-lg font-black">Create Team User</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="label">Full Name *</label>
            <input
              className="input"
              value={userForm.name}
              onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
              placeholder="Employee name"
            />
          </div>
          <div>
            <label className="label">Email *</label>
            <input
              className="input"
              value={userForm.email}
              onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
              placeholder="name@nexprobyte.com"
            />
          </div>
          <div>
            <label className="label">Password *</label>
            <input
              className="input"
              type="password"
              value={userForm.password}
              onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
              placeholder="Min 4 chars"
            />
          </div>
          <div>
            <label className="label">Role</label>
            <select
              className="input"
              value={userForm.role}
              onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
            >
              {allRoleOptions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Phone</label>
            <input
              className="input"
              value={userForm.phone}
              onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
              placeholder="10-digit mobile"
            />
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <button type="button" onClick={handleCreateUser} className="btn bg-[var(--orange)] text-white">
            <Add sx={{ fontSize: 17 }} /> Create User Account
          </button>
        </div>
      </div>

      {/* People Table */}
      <div className="grid gap-2 md:grid-cols-[1fr_200px]">
        <label className="relative block">
          <Search className="absolute left-3 top-3 text-[var(--muted)]" sx={{ fontSize: 18 }} />
          <input
            className="input !pl-10"
            placeholder="Search team member by name, email, phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select className="input" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
          <option value="All">All Roles</option>
          {allRoleOptions.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>

      <div
        className="overflow-hidden rounded-[20px] border"
        style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}
      >
        <div className="scrollbar overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead style={{ background: 'var(--navy)', color: 'white' }}>
              <tr>
                <th className="px-4 py-3">Name &amp; Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pagedUsers.map((u) => {
                const isOwnerAccount = u.id === 'USR-OWNER';
                return (
                  <tr key={u.id} className="border-t" style={{ borderColor: 'var(--line)' }}>
                    <td className="px-4 py-3">
                      <b>{u.name}</b>
                      <div className="text-xs text-[var(--muted)]">{u.email}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="chip bg-[var(--soft)] text-[var(--navy)]">{u.role}</span>
                    </td>
                    <td className="px-4 py-3">{u.phone || '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className="chip"
                        style={{
                          background: u.active ? 'var(--mint)' : 'var(--danger-soft)',
                          color: u.active ? 'var(--success)' : 'var(--danger)',
                        }}
                      >
                        {u.active ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {resetUserId === u.id ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="password"
                              className="input !py-1.5 !px-2.5 text-xs w-32"
                              placeholder="New password"
                              value={resetPasswordInput}
                              onChange={(e) => setResetPasswordInput(e.target.value)}
                            />
                            <button
                              type="button"
                              onClick={() => handleResetConfirm(u)}
                              className="btn bg-[var(--success)] text-white !py-1.5 !px-2.5 !min-h-0 text-xs"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setResetUserId(null);
                                setResetPasswordInput('');
                              }}
                              className="btn bg-[var(--bg)] !py-1.5 !px-2.5 !min-h-0 text-xs"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setResetUserId(u.id);
                              setResetPasswordInput('');
                            }}
                            className="btn bg-[var(--bg)] !py-2 !px-3 !min-h-0 text-xs"
                          >
                            <VpnKey sx={{ fontSize: 13 }} /> Reset Password
                          </button>
                        )}

                        {!isOwnerAccount && (
                          <>
                            <button
                              type="button"
                              onClick={() => onToggleUser(u.id)}
                              className="btn bg-[var(--amber)] text-[var(--warning)] !py-2 !px-3 !min-h-0 text-xs"
                            >
                              {u.active ? 'Deactivate' : 'Activate'}
                            </button>
                            {confirmDeleteUserId === u.id ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteUser(u.id);
                                  setConfirmDeleteUserId(null);
                                }}
                                className="btn bg-[var(--danger)] text-white !py-2 !px-3 !min-h-0 text-xs"
                              >
                                Confirm Delete
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUserId(u.id)}
                                className="btn bg-[var(--danger-soft)] text-[var(--danger)] !py-2 !px-3 !min-h-0 text-xs"
                              >
                                <Delete sx={{ fontSize: 13 }} /> Delete
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <Pagination total={filteredUsers.length} page={page} onPageChange={setPage} />
    </section>
  );
};

