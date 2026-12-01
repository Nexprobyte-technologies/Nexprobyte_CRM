import React, { useEffect, useMemo, useState } from 'react';
import { Check, AccessTime, Edit, Close, FilterList } from '@mui/icons-material';
import { Pagination } from './Pagination';
import { PUNCH_ORDER, PUNCH_WINDOWS } from '../constants/branding';
import type {
  AttendanceRecord,
  PendingApproval,
  PunchField,
  UserAccount,
} from '../types/crm';
import {
  calcDailyHours,
  formatMinutes,
  formatTime12,
  getAttendanceDelta,
  getAttendanceStatus,
  getCurrentMonthStr,
  getCurrentTimeStr,
  getTodayDateStr,
} from '../utils/crm';

interface AttendanceViewProps {
  user: UserAccount;
  users: UserAccount[];
  attendance: AttendanceRecord[];
  pendingApprovals: PendingApproval[];
  onPunch: (field: PunchField, reason?: string) => Promise<{ status: string; message?: string }>;
  onDecideApproval: (id: string, decision: 'approve' | 'reject') => Promise<void>;
  onOwnerEdit: (input: {
    userId: string;
    date: string;
    times: Partial<Record<PunchField, string>>;
    statusOverride: string;
    reason: string;
  }) => Promise<void>;
  onMarkAbsent: (userId: string, date: string, reason: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  user,
  users,
  attendance,
  pendingApprovals,
  onPunch,
  onDecideApproval,
  onOwnerEdit,
  onMarkAbsent,
  onNotify,
}) => {
  const isOwner = user.role === 'Owner' || user.role === 'Super Admin';
  const today = getTodayDateStr();
  const todayRec = attendance.find((a) => a.userId === user.id && a.date === today);

  // Out-of-window reason prompt
  const [reasonField, setReasonField] = useState<PunchField | null>(null);
  const [reasonText, setReasonText] = useState('');

  // History Filters
  const [dateFilter, setDateFilter] = useState('');
  const [empFilter, setEmpFilter] = useState('All');
  const [roleFilter, setRoleFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [showAdvFilter, setShowAdvFilter] = useState(false);
  const [summaryMonth, setSummaryMonth] = useState(getCurrentMonthStr());

  // Owner Edit Modal/Panel
  const [editingTarget, setEditingTarget] = useState<{
    userId: string;
    employeeName: string;
    date: string;
    times: Partial<Record<PunchField, string>>;
    statusOverride: string;
  } | null>(null);
  const [editReason, setEditReason] = useState('');

  const activeStaff = useMemo(
    () =>
      (isOwner ? users : users.filter((u) => u.id === user.id)).filter(
        (u) => u.role !== 'Customer' && u.active
      ),
    [users, isOwner, user.id]
  );

  const filteredHistory = useMemo(
    () =>
      attendance
        .filter(
          (rec) =>
            (isOwner || rec.userId === user.id) &&
            (!dateFilter || rec.date === dateFilter) &&
            (empFilter === 'All' || rec.userId === empFilter) &&
            (roleFilter === 'All' || rec.role === roleFilter) &&
            (statusFilter === 'All' || getAttendanceStatus(rec) === statusFilter)
        )
        .sort((a, b) => b.date.localeCompare(a.date) || a.employeeName.localeCompare(b.employeeName)),
    [attendance, dateFilter, empFilter, roleFilter, statusFilter]
  );

  useEffect(() => {
    setPage(1);
  }, [attendance, dateFilter, empFilter, roleFilter, statusFilter]);

  const pagedHistory = filteredHistory.slice((page - 1) * 10, page * 10);

  const monthlySummary = useMemo(
    () =>
      activeStaff.map((staff) => {
        const rows = attendance.filter(
          (r) => r.userId === staff.id && r.date.startsWith(summaryMonth)
        );
        const present = rows.filter((r) => getAttendanceStatus(r) !== 'Absent').length;
        const late = rows.filter((r) => getAttendanceStatus(r) === 'Late').length;
        const totalMins = rows.reduce((s, r) => s + calcDailyHours(r).total, 0);
        const breakMins = rows.reduce((s, r) => s + calcDailyHours(r).brk, 0);
        return { staff, present, late, totalMins, breakMins, records: rows.length };
      }),
    [activeStaff, attendance, summaryMonth]
  );

  const handlePunchClick = async (field: PunchField) => {
    const win = PUNCH_WINDOWS[field];
    const now = getCurrentTimeStr();
    const inWindow = now >= win.start && now <= win.end;
    if (!inWindow) {
      setReasonField(field);
      setReasonText('');
      return;
    }
    try {
      const res = await onPunch(field);
      if (res.message) onNotify(res.message);
    } catch (err) {
      const e = err as Error & { code?: string };
      if (e.code === 'OUT_OF_WINDOW') {
        setReasonField(field);
        setReasonText('');
      } else {
        onNotify(e.message);
      }
    }
  };

  const handleSubmitOutOfWindow = async () => {
    if (!reasonField) return;
    if (!reasonText.trim()) {
      onNotify('Please enter a reason for the out-of-window punch.');
      return;
    }
    const res = await onPunch(reasonField, reasonText.trim());
    if (res.message) onNotify(res.message);
    setReasonField(null);
    setReasonText('');
  };

  const openOwnerEdit = (rec: AttendanceRecord) => {
    setEditingTarget({
      userId: rec.userId,
      employeeName: rec.employeeName,
      date: rec.date,
      times: {
        checkIn: rec.checkIn || '',
        tea1Start: rec.tea1Start || '',
        tea1End: rec.tea1End || '',
        lunchStart: rec.lunchStart || '',
        lunchEnd: rec.lunchEnd || '',
        tea2Start: rec.tea2Start || '',
        tea2End: rec.tea2End || '',
        checkOut: rec.checkOut || '',
      },
      statusOverride: rec.statusOverride || '',
    });
    setEditReason('');
  };

  const handleSaveOwnerEdit = async () => {
    if (!editingTarget) return;
    if (!editReason.trim()) {
      onNotify('Mandatory reason is required for Owner attendance edits.');
      return;
    }
    await onOwnerEdit({
      userId: editingTarget.userId,
      date: editingTarget.date,
      times: editingTarget.times,
      statusOverride: editingTarget.statusOverride,
      reason: editReason.trim(),
    });
    setEditingTarget(null);
    setEditReason('');
    onNotify('Attendance updated and logged to audit history.');
  };

  const todayStats = todayRec ? calcDailyHours(todayRec) : { total: 0, brk: 0, net: 0 };

  return (
    <section className="mt-5 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--orange)]">
            DAILY SCHEDULE &amp; BREAK TRACKER
          </p>
          <h2 className="mt-1 text-[clamp(22px,3.5vw,30px)] font-black">Attendance</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="chip bg-[var(--soft)] text-[var(--navy)]">Today: {today}</span>
          <span className="chip bg-[var(--mint)] text-[var(--success)]">
            Net Worked: {formatMinutes(todayStats.net)}
          </span>
        </div>
      </div>

      {/* Fixed Punch Schedule */}
      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-black">Today&apos;s Punch Console</h3>
            <p className="text-xs text-[var(--muted)]">
              In-window punches auto-approve. Outside-window punches require a reason and Owner approval.
            </p>
          </div>
          {todayRec && (
            <span className="chip bg-[var(--amber)] text-[var(--warning)]">
              Status: {getAttendanceStatus(todayRec)}
            </span>
          )}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PUNCH_ORDER.map((field) => {
            const win = PUNCH_WINDOWS[field];
            const val = todayRec?.[field];
            const flag = todayRec?.approvalFlags?.[field];
            const isPending = pendingApprovals.some(
              (p) => p.userId === user.id && p.date === today && p.field === field
            );

            return (
              <div
                key={field}
                className="rounded-2xl border p-3.5"
                style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase text-[var(--muted)]">
                    {win.label}
                  </span>
                  <span className="text-[11px] font-bold text-[var(--blue)]">{win.windowLabel}</span>
                </div>
                <p className="mt-2 text-lg font-black">
                  {val ? formatTime12(val) : isPending ? 'Pending Approval' : 'Not punched'}
                </p>
                {val && (
                  <p className="text-[11px] font-semibold text-[var(--muted)]">
                    {flag || 'Recorded'} • {getAttendanceDelta(val, win.scheduled)}
                  </p>
                )}
                {!val && !isPending && (
                  <button
                    type="button"
                    onClick={() => handlePunchClick(field)}
                    className="btn mt-3 w-full bg-[var(--navy)] text-white !py-2 !min-h-0 text-xs"
                  >
                    <AccessTime sx={{ fontSize: 14 }} /> Punch {win.label}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {reasonField && (
          <div
            className="mt-4 rounded-2xl border-2 p-4"
            style={{ borderColor: 'var(--orange)', background: 'var(--amber)' }}
          >
            <p className="font-black text-[var(--warning)]">
              Outside Window — {PUNCH_WINDOWS[reasonField].label} ({PUNCH_WINDOWS[reasonField].windowLabel})
            </p>
            <p className="mt-1 text-xs font-semibold text-[var(--warning)]">
              Provide a reason to send this punch for Owner approval:
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                className="input flex-1"
                value={reasonText}
                onChange={(e) => setReasonText(e.target.value)}
                placeholder="Reason (e.g. Client call overrun / traffic)"
              />
              <button
                type="button"
                onClick={handleSubmitOutOfWindow}
                className="btn bg-[var(--orange)] text-white"
              >
                Submit Request
              </button>
              <button
                type="button"
                onClick={() => setReasonField(null)}
                className="btn bg-[var(--surface)]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Pending Approvals (Owner) */}
      {isOwner && pendingApprovals.length > 0 && (
        <div className="card p-5">
          <h3 className="text-lg font-black">Pending Out-of-Window Approvals ({pendingApprovals.length})</h3>
          <div className="mt-3 space-y-2">
            {pendingApprovals.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5"
                style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
              >
                <div>
                  <p className="font-black">
                    {req.employeeName} ({req.role}) • {PUNCH_WINDOWS[req.field].label}
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    Date: {req.date} • Requested: {formatTime12(req.requestedTime)} (Scheduled:{' '}
                    {formatTime12(req.scheduledTime)})
                  </p>
                  <p className="mt-1 text-xs font-bold text-[var(--warning)]">Reason: {req.reason}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onDecideApproval(req.id, 'approve')}
                    className="btn bg-[var(--success)] text-white !py-2 !px-3 !min-h-0 text-xs"
                  >
                    <Check sx={{ fontSize: 14 }} /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => onDecideApproval(req.id, 'reject')}
                    className="btn bg-[var(--danger)] text-white !py-2 !px-3 !min-h-0 text-xs"
                  >
                    <Close sx={{ fontSize: 14 }} /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Owner Edit Panel */}
      {isOwner && editingTarget && (
        <div className="card border-2 p-5" style={{ borderColor: 'var(--blue)' }}>
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-black">
              Edit Attendance — {editingTarget.employeeName} ({editingTarget.date})
            </h3>
            <button
              type="button"
              onClick={() => setEditingTarget(null)}
              className="rounded-lg border p-1.5 cursor-pointer"
              style={{ borderColor: 'var(--line)' }}
            >
              <Close sx={{ fontSize: 16 }} />
            </button>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PUNCH_ORDER.map((field) => (
              <div key={field}>
                <label className="label">{PUNCH_WINDOWS[field].label}</label>
                <input
                  type="time"
                  className="input"
                  value={editingTarget.times[field] || ''}
                  onChange={(e) =>
                    setEditingTarget({
                      ...editingTarget,
                      times: { ...editingTarget.times, [field]: e.target.value },
                    })
                  }
                />
              </div>
            ))}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Status Override</label>
              <select
                className="input"
                value={editingTarget.statusOverride}
                onChange={(e) =>
                  setEditingTarget({ ...editingTarget, statusOverride: e.target.value })
                }
              >
                <option value="">Auto Compute</option>
                <option value="Present">Present</option>
                <option value="Late">Late</option>
                <option value="Half Day">Half Day</option>
                <option value="Absent">Absent</option>
              </select>
            </div>
            <div>
              <label className="label">Mandatory Edit Reason *</label>
              <input
                className="input"
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="Reason for edit audit log"
              />
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={handleSaveOwnerEdit}
              className="btn bg-[var(--navy)] text-white"
            >
              Save Attendance Edit
            </button>
            <button
              type="button"
              onClick={async () => {
                await onMarkAbsent(
                  editingTarget.userId,
                  editingTarget.date,
                  editReason.trim() || 'Marked Absent by Owner'
                );
                setEditingTarget(null);
              }}
              className="btn bg-[var(--danger)] text-white"
            >
              Mark Absent
            </button>
          </div>
        </div>
      )}

      {/* Monthly Summary */}
      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-black">Monthly Attendance Summary</h3>
          <input
            type="month"
            className="input w-auto"
            value={summaryMonth}
            onChange={(e) => setSummaryMonth(e.target.value)}
          />
        </div>
        <div className="scrollbar mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead style={{ background: 'var(--navy)', color: 'white' }}>
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Present Days</th>
                <th className="px-4 py-3">Late Days</th>
                <th className="px-4 py-3">Total Span</th>
                <th className="px-4 py-3">Break Time</th>
              </tr>
            </thead>
            <tbody>
              {monthlySummary.map((row) => (
                <tr key={row.staff.id} className="border-t" style={{ borderColor: 'var(--line)' }}>
                  <td className="px-4 py-3 font-bold">{row.staff.name}</td>
                  <td className="px-4 py-3">{row.staff.role}</td>
                  <td className="px-4 py-3 font-black text-[var(--success)]">{row.present}</td>
                  <td className="px-4 py-3 font-black text-[var(--orange)]">{row.late}</td>
                  <td className="px-4 py-3">{formatMinutes(row.totalMins)}</td>
                  <td className="px-4 py-3">{formatMinutes(row.breakMins)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Leave Report */}
      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-black">Leave Report</h3>
          <input
            type="month"
            className="input w-auto"
            value={summaryMonth}
            onChange={(e) => setSummaryMonth(e.target.value)}
          />
        </div>
        <div className="scrollbar mt-4 overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead style={{ background: 'var(--navy)', color: 'white' }}>
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Absent Days</th>
                <th className="px-4 py-3">Half Days</th>
                <th className="px-4 py-3">Late Days</th>
              </tr>
            </thead>
            <tbody>
              {monthlySummary.map((row) => {
                const rows = attendance.filter(
                  (r) => r.userId === row.staff.id && r.date.startsWith(summaryMonth)
                );
                const absent = rows.filter((r) => getAttendanceStatus(r) === 'Absent').length;
                const halfDay = rows.filter((r) => getAttendanceStatus(r) === 'Half Day').length;
                return (
                  <tr key={row.staff.id} className="border-t" style={{ borderColor: 'var(--line)' }}>
                    <td className="px-4 py-3 font-bold">{row.staff.name}</td>
                    <td className="px-4 py-3">{row.staff.role}</td>
                    <td className="px-4 py-3 font-black text-[var(--danger)]">{absent}</td>
                    <td className="px-4 py-3 font-black text-[var(--orange)]">{halfDay}</td>
                    <td className="px-4 py-3 font-black text-[var(--orange)]">{row.late}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Attendance History */}
      <div className="card p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-black">Attendance History</h3>
          <button type="button" onClick={() => setShowAdvFilter(true)} className="btn bg-[var(--navy)] text-white">
            <FilterList sx={{ fontSize: 17 }} /> Advanced Filter
          </button>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="date"
            className="input"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
          />
          <select className="input" value={empFilter} onChange={(e) => setEmpFilter(e.target.value)}>
            <option value="All">All Employees</option>
            {activeStaff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select className="input" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="All">All Roles</option>
            {Array.from(new Set(activeStaff.map((s) => s.role))).map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <select
            className="input"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="All">All Statuses</option>
            <option value="Present">Present</option>
            <option value="Late">Late</option>
            <option value="Half Day">Half Day</option>
            <option value="Absent">Absent</option>
          </select>
        </div>

        <div className="scrollbar mt-4 overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead style={{ background: 'var(--navy)', color: 'white' }}>
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Check-In / Out</th>
                <th className="px-4 py-3">Net Hours</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Notes</th>
                {isOwner && <th className="px-4 py-3">Owner</th>}
              </tr>
            </thead>
            <tbody>
              {pagedHistory.map((rec) => {
                const hrs = calcDailyHours(rec);
                const status = getAttendanceStatus(rec);
                return (
                  <tr key={rec.id} className="border-t" style={{ borderColor: 'var(--line)' }}>
                    <td className="px-4 py-3 font-bold">{rec.date}</td>
                    <td className="px-4 py-3">
                      <b>{rec.employeeName}</b>
                      <div className="text-xs text-[var(--muted)]">{rec.role}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      In: {rec.checkIn ? formatTime12(rec.checkIn) : '—'} • Out:{' '}
                      {rec.checkOut ? formatTime12(rec.checkOut) : '—'}
                    </td>
                    <td className="px-4 py-3 font-bold">{formatMinutes(hrs.net)}</td>
                    <td className="px-4 py-3">
                      <span
                        className="chip"
                        style={{
                          background:
                            status === 'Present'
                              ? 'var(--mint)'
                              : status === 'Absent'
                                ? 'var(--danger-soft)'
                                : 'var(--amber)',
                          color:
                            status === 'Present'
                              ? 'var(--success)'
                              : status === 'Absent'
                                ? 'var(--danger)'
                                : 'var(--warning)',
                        }}
                      >
                        {status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--muted)]">
                      {rec.editHistory?.[0] || rec.editReason || '—'}
                    </td>
                    {isOwner && (
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => openOwnerEdit(rec)}
                          className="btn bg-[var(--bg)] !py-1.5 !px-2.5 !min-h-0 text-xs"
                        >
                          <Edit sx={{ fontSize: 13 }} /> Edit
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
              {filteredHistory.length === 0 && (
                <tr>
                  <td colSpan={isOwner ? 7 : 6} className="px-4 py-8 text-center text-sm text-[var(--muted)]">
                    No attendance records match your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {showAdvFilter && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-2xl border p-5 shadow-2xl" style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black">Advanced Filter</h3>
              <button type="button" onClick={() => setShowAdvFilter(false)} className="rounded-lg border p-1.5 cursor-pointer" style={{ borderColor: 'var(--line)' }}>
                <Close sx={{ fontSize: 16 }} />
              </button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div><label className="label">Date</label><input type="date" className="input" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} /></div>
              <div>
                <label className="label">Employee</label>
                <select className="input" value={empFilter} onChange={(e) => setEmpFilter(e.target.value)}>
                  <option value="All">All Employees</option>
                  {activeStaff.map((s) => (<option key={s.id} value={s.id}>{s.name}</option>))}
                </select>
              </div>
              <div>
                <label className="label">Role</label>
                <select className="input" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                  <option value="All">All Roles</option>
                  {Array.from(new Set(activeStaff.map((s) => s.role))).map((r) => (<option key={r} value={r}>{r}</option>))}
                </select>
              </div>
              <div>
                <label className="label">Status</label>
                <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="All">All Statuses</option>
                  <option value="Present">Present</option>
                  <option value="Late">Late</option>
                  <option value="Half Day">Half Day</option>
                  <option value="Absent">Absent</option>
                </select>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => { setDateFilter(''); setEmpFilter('All'); setRoleFilter('All'); setStatusFilter('All'); }} className="btn bg-[var(--surface)] border" style={{ borderColor: 'var(--line)' }}>Clear</button>
              <button type="button" onClick={() => setShowAdvFilter(false)} className="btn bg-[var(--orange)] text-white">Apply Filters</button>
            </div>
          </div>
        </div>
      )}

      <Pagination total={filteredHistory.length} page={page} onPageChange={setPage} />
    </section>
  );
};

