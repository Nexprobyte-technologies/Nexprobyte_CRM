import React, { useRef, useState } from 'react';
import { Download, VpnKey, Lock, Delete, Upload } from '@mui/icons-material';
import type { CompanyDetails, UserAccount } from '../types/crm';
import { downloadTextFile, getTodayDateStr } from '../utils/crm';

interface SettingsViewProps {
  user: UserAccount;
  company: CompanyDetails;
  onUpdateCompany: (details: CompanyDetails) => Promise<void>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onExportBackup: () => Promise<Record<string, unknown>>;
  onRestoreBackup: (json: Record<string, unknown>) => Promise<void>;
  onClearAllData: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  company,
  onUpdateCompany,
  onChangePassword,
  onExportBackup,
  onRestoreBackup,
  onClearAllData,
  onNotify,
}) => {
  const isOwner = user.role === 'Owner';
  const restoreRef = useRef<HTMLInputElement>(null);

  const [compForm, setCompForm] = useState<CompanyDetails>({ ...company });
  const [passForm, setPassForm] = useState({ current: '', next: '', confirm: '' });
  const [confirmClear, setConfirmClear] = useState(false);
  const [avatar, setAvatar] = useState<string>(() => localStorage.getItem(`avatar_${user.id}`) || '');

  const handlePasswordSubmit = async () => {
    if (!passForm.current || passForm.next.trim().length < 6) {
      onNotify('Enter current password and a new password (min 6 chars).');
      return;
    }
    if (passForm.next !== passForm.confirm) {
      onNotify('New password and confirmation do not match.');
      return;
    }
    await onChangePassword(passForm.current, passForm.next.trim());
    setPassForm({ current: '', next: '', confirm: '' });
  };

  const handleExport = async () => {
    const data = await onExportBackup();
    downloadTextFile(
      `nexprobyte-crm-backup-${getTodayDateStr()}.json`,
      JSON.stringify(data, null, 2),
      'application/json'
    );
    onNotify('Backup JSON downloaded.');
  };

  const handleRestorePick = async (file?: File) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as Record<string, unknown>;
      await onRestoreBackup(parsed);
      onNotify('Backup restored successfully.');
    } catch {
      onNotify('Invalid backup JSON file.');
    }
  };

  return (
    <section className="mt-5 space-y-5">
      <div>
        <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--orange)]">
          SYSTEM PREFERENCES
        </p>
        <h2 className="mt-1 text-[clamp(22px,3.5vw,30px)] font-black">Settings</h2>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Upload sx={{ fontSize: 18 }} style={{ color: 'var(--navy)' }} />
            <h3 className="text-lg font-black">Employee Profile</h3>
          </div>
          <div className="flex items-center gap-4">
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border" style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}>
              {avatar ? (
                <img src={avatar} alt="Profile" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-2xl font-black text-[var(--muted)]">
                  {(user.name || 'U')[0].toUpperCase()}
                </div>
              )}
            </div>
            <div className="space-y-2">
              <label className="btn bg-[var(--navy)] text-white !py-2 !px-3 !min-h-0 text-xs cursor-pointer">
                <Upload sx={{ fontSize: 14 }} /> Upload Photo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      const result = String(reader.result || '');
                      setAvatar(result);
                      localStorage.setItem(`avatar_${user.id}`, result);
                      onNotify('Profile photo updated.');
                    };
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
              {avatar && (
                <button
                  type="button"
                  onClick={() => {
                    setAvatar('');
                    localStorage.removeItem(`avatar_${user.id}`);
                    onNotify('Profile photo removed.');
                  }}
                  className="btn bg-[var(--danger)] text-white !py-2 !px-3 !min-h-0 text-xs"
                >
                  <Delete sx={{ fontSize: 14 }} /> Remove
                </button>
              )}
            </div>
          </div>
          <div className="space-y-1 text-sm">
            <p><b>Employee ID:</b> {user.id}</p>
            <p><b>Name:</b> {user.name}</p>
            <p><b>Role:</b> {user.role}</p>
            <p><b>Email:</b> {user.email}</p>
            <p><b>Phone:</b> {user.phone}</p>
          </div>
        </div>

        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <VpnKey sx={{ fontSize: 18 }} style={{ color: 'var(--navy)' }} />
            <h3 className="text-lg font-black">Change Password</h3>
          </div>
          <div>
            <label className="label">Current Password</label>
            <input
              type="password"
              className="input"
              value={passForm.current}
              onChange={(e) => setPassForm({ ...passForm, current: e.target.value })}
            />
          </div>
          <div>
            <label className="label">New Password</label>
            <input
              type="password"
              className="input"
              value={passForm.next}
              onChange={(e) => setPassForm({ ...passForm, next: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Confirm New Password</label>
            <input
              type="password"
              className="input"
              value={passForm.confirm}
              onChange={(e) => setPassForm({ ...passForm, confirm: e.target.value })}
            />
          </div>
          <button
            type="button"
            onClick={handlePasswordSubmit}
            className="btn bg-[var(--navy)] text-white"
          >
            Update Password
          </button>
        </div>

        <div className="card p-5 space-y-4">
          <h3 className="text-lg font-black">Company Details</h3>
          <div>
            <label className="label">Website</label>
            <input
              className="input"
              value={compForm.website}
              onChange={(e) => setCompForm({ ...compForm, website: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Contact Email</label>
            <input
              className="input"
              value={compForm.email}
              onChange={(e) => setCompForm({ ...compForm, email: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Support Phone</label>
            <input
              className="input"
              value={compForm.phone}
              onChange={(e) => setCompForm({ ...compForm, phone: e.target.value })}
            />
          </div>
          <button
            type="button"
            onClick={() => onUpdateCompany(compForm)}
            className="btn bg-[var(--orange)] text-white"
          >
            Save Company Details
          </button>
        </div>
      </div>

      {isOwner && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="card p-5">
            <span className="chip bg-[var(--amber)] text-[var(--orange)]">OWNER VIEW ONLY</span>
            <h3 className="mt-3 text-lg font-black">Registered Bank Account</h3>
            <p className="mt-3 text-sm leading-6">
              <b>Slice Small Finance Bank</b>
              <br />
              Koramangala, Bangalore
              <br />
              A/c <b>****0824</b> • IFSC: <b>NESF0000333</b>
            </p>
          </div>

          <div className="card p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Lock sx={{ fontSize: 18 }} style={{ color: 'var(--navy)' }} />
              <h3 className="text-lg font-black">Backup &amp; Workspace Data</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleExport} className="btn bg-[var(--navy)] text-white">
                <Download sx={{ fontSize: 16 }} /> Export Backup JSON
              </button>
              <input
                ref={restoreRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  handleRestorePick(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => restoreRef.current?.click()}
                className="btn bg-[var(--bg)]"
              >
                <Upload sx={{ fontSize: 16 }} /> Import Backup JSON
              </button>
            </div>

            <div className="pt-2 border-t" style={{ borderColor: 'var(--line)' }}>
              {confirmClear ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold text-[var(--danger)]">
                    Reset all leads, attendance &amp; ledger data?
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await onClearAllData();
                      setConfirmClear(false);
                    }}
                    className="btn bg-[var(--danger)] text-white !py-2 !px-3 !min-h-0 text-xs"
                  >
                    Yes, Clear All Data
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="btn bg-[var(--bg)] !py-2 !px-3 !min-h-0 text-xs"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="btn bg-[var(--danger-soft)] text-[var(--danger)]"
                >
                  <Delete sx={{ fontSize: 16 }} /> Clear All Data
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

