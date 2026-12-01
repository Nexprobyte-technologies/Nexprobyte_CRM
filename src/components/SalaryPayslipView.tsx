import React, { useEffect, useMemo, useState } from 'react';
import { Download, FilterList, Close } from '@mui/icons-material';
import { Pagination } from './Pagination';
import type {
  AttendanceRecord,
  CompanyDetails,
  PayslipRecord,
  SalarySetting,
  UserAccount,
} from '../types/crm';
import {
  calcDailyHours,
  downloadTextFile,
  escapeHtml,
  formatINR,
  formatMinutes,
  formatMonthLabel,
  getAttendanceStatus,
  getCurrentMonthStr,
  numberToIndianWords,
} from '../utils/crm';

interface SalaryPayslipViewProps {
  user: UserAccount;
  users: UserAccount[];
  attendance: AttendanceRecord[];
  salarySettings: Record<string, SalarySetting>;
  salaryStatusMap: Record<string, string>;
  payslips: PayslipRecord[];
  company: CompanyDetails;
  onSaveSalarySetting: (userId: string, monthlySalary: number, lateDeduction: number) => Promise<void>;
  onSetSalaryStatus: (userId: string, month: string, status: 'Pending' | 'Paid') => Promise<void>;
  onRecordPayslip: (input: {
    userId: string;
    employeeName: string;
    month: string;
    gross: number;
    lateDeduction: number;
    net: number;
  }) => Promise<PayslipRecord>;
  onNotify: (msg: string) => void;
}

export const SalaryPayslipView: React.FC<SalaryPayslipViewProps> = ({
  user,
  users,
  attendance,
  salarySettings,
  salaryStatusMap,
  payslips,
  company,
  onSaveSalarySetting,
  onSetSalaryStatus,
  onRecordPayslip,
  onNotify,
}) => {
  const isOwner = user.role === 'Owner';
  const [month, setMonth] = useState(getCurrentMonthStr());
  const [page, setPage] = useState(1);
  const [showAdvFilter, setShowAdvFilter] = useState(false);
  const [advFilter, setAdvFilter] = useState({ name: '', role: 'All' });
  const [draftSettings, setDraftSettings] = useState<
    Record<string, { monthlySalary: string; lateDeduction: string }>
  >({});

  const employees = useMemo(() => {
    const active = users.filter((u) => u.role !== 'Customer' && u.active);
    return isOwner ? active : active.filter((u) => u.id === user.id);
  }, [users, isOwner, user.id]);

  const payrollRows = useMemo(
    () =>
      employees.map((emp) => {
        const setting = salarySettings[emp.id] || { monthlySalary: 0, lateDeduction: 0 };
        const records = attendance.filter(
          (a) => a.userId === emp.id && a.date.startsWith(month)
        );
        let present = 0;
        let late = 0;
        let absent = 0;
        let halfDay = 0;
        let totalMins = 0;
        let breakMins = 0;
        let netMins = 0;

        for (const r of records) {
          const status = getAttendanceStatus(r);
          if (status === 'Present') present++;
          else if (status === 'Late') late++;
          else if (status === 'Half Day') halfDay++;
          else absent++;

          const hrs = calcDailyHours(r);
          totalMins += hrs.total;
          breakMins += hrs.brk;
          netMins += hrs.net;
        }

        const paidDays = present + late + halfDay * 0.5;
        const perDay = setting.monthlySalary / 26;
        const perHour = perDay / 7.5;
        const gross = Math.round(paidDays * perDay);
        const lateDeduction = Math.round(late * setting.lateDeduction);
        const net = Math.max(0, gross - lateDeduction);
        const payStatus = salaryStatusMap[`${emp.id}_${month}`] || 'Pending';

        return {
          emp,
          setting,
          present,
          late,
          absent,
          halfDay,
          paidDays,
          perDay,
          perHour,
          totalMins,
          breakMins,
          netMins,
          gross,
          lateDeduction,
          net,
          payStatus,
        };
      }),
    [employees, salarySettings, attendance, month, salaryStatusMap]
  );

  useEffect(() => {
    setPage(1);
  }, [month]);

  const filteredPayroll = useMemo(() => {
    const a = advFilter;
    return payrollRows.filter((r) => {
      if (a.name.trim() && !r.emp.name.toLowerCase().includes(a.name.trim().toLowerCase())) return false;
      if (a.role !== 'All' && r.emp.role !== a.role) return false;
      return true;
    });
  }, [payrollRows, advFilter]);

  const pagedPayroll = filteredPayroll.slice((page - 1) * 10, page * 10);

  const handleDownloadPayslip = async (row: (typeof payrollRows)[number]) => {
    const saved = await onRecordPayslip({
      userId: row.emp.id,
      employeeName: row.emp.name,
      month,
      gross: row.gross,
      lateDeduction: row.lateDeduction,
      net: row.net,
    });

    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Payslip ${escapeHtml(saved.id)}</title>
<style>
  body { font-family: "Inter", "Segoe UI", system-ui, sans-serif; color: #0B1A33; margin: 32px; }
  .sheet { max-width: 780px; margin: 0 auto; border: 1px solid #DCE6F2; border-radius: 14px; padding: 28px; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #FF7A00; padding-bottom: 16px; }
  .brand { font-size: 24px; font-weight: 900; color: #0A2A5E; }
  table { width: 100%; border-collapse: collapse; margin-top: 18px; }
  th, td { border: 1px solid #DCE6F2; padding: 10px 12px; text-align: left; font-size: 14px; }
  th { background: #0A2A5E; color: #fff; }
  .total { background: #E7F7EF; font-weight: 800; color: #16794D; }
  .sig { display: flex; justify-content: space-between; margin-top: 48px; font-size: 13px; font-weight: 700; }
</style>
</head>
<body>
  <div class="sheet">
    <div class="head">
      <div>
        <div class="brand">NEXPROBYTE TECHNOLOGIES</div>
        <div>${escapeHtml(company.website)} • ${escapeHtml(company.email)} • ${escapeHtml(company.phone)}</div>
      </div>
      <div style="text-align:right">
        <div><strong>Payslip ID:</strong> ${escapeHtml(saved.id)}</div>
        <div><strong>Month:</strong> ${escapeHtml(formatMonthLabel(month))}</div>
        <div><strong>Status:</strong> ${escapeHtml(row.payStatus)}</div>
      </div>
    </div>

    <table>
      <tr><th>Employee</th><td>${escapeHtml(row.emp.name)} (${escapeHtml(row.emp.role)})</td><th>Employee ID</th><td>${escapeHtml(row.emp.id)}</td></tr>
      <tr><th>Base Monthly Salary</th><td>${escapeHtml(formatINR(row.setting.monthlySalary))}</td><th>Per Day / Per Hour</th><td>${escapeHtml(formatINR(Math.round(row.perDay)))} / ${escapeHtml(formatINR(Math.round(row.perHour)))}</td></tr>
      <tr><th>Attendance</th><td>Present: ${row.present} • Late: ${row.late} • Half Day: ${row.halfDay} • Absent: ${row.absent}</td><th>Paid Days</th><td>${row.paidDays}</td></tr>
      <tr><th>Worked Hours</th><td>Gross: ${escapeHtml(formatMinutes(row.totalMins))} • Break: ${escapeHtml(formatMinutes(row.breakMins))}</td><th>Net Worked</th><td>${escapeHtml(formatMinutes(row.netMins))}</td></tr>
    </table>

    <table>
      <tr><th>Earnings / Deductions</th><th style="text-align:right">Amount (₹)</th></tr>
      <tr><td>Earned Salary (${row.paidDays} paid days)</td><td style="text-align:right">${escapeHtml(formatINR(row.gross))}</td></tr>
      <tr><td>Late Deduction (${row.late} late day(s) × ${escapeHtml(formatINR(row.setting.lateDeduction))})</td><td style="text-align:right">-${escapeHtml(formatINR(row.lateDeduction))}</td></tr>
      <tr class="total"><td>Net Payable Salary</td><td style="text-align:right">${escapeHtml(formatINR(row.net))}</td></tr>
    </table>

    <p style="margin-top:16px;font-weight:700;">Amount in Words: Rupees ${escapeHtml(numberToIndianWords(row.net))} Only</p>

    <div class="sig">
      <div>Employee Signature</div>
      <div>Authorized Signatory (NEXPROBYTE Technologies)</div>
    </div>
  </div>
</body>
</html>`;

    downloadTextFile(`Payslip-${saved.id}.html`, html, 'text/html;charset=utf-8');
    onNotify(`Payslip ${saved.id} downloaded.`);
  };

  return (
    <section className="mt-5 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--orange)]">
            PAYROLL &amp; PAYSLIPS
          </p>
          <h2 className="mt-1 text-[clamp(22px,3.5vw,30px)] font-black">Salary &amp; Payslip</h2>
        </div>
        <input
          type="month"
          className="input w-auto"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        />
        <button type="button" onClick={() => setShowAdvFilter(true)} className="btn bg-[var(--navy)] text-white">
          <FilterList sx={{ fontSize: 17 }} /> Advanced Filter
        </button>
      </div>

      {isOwner && (
        <div className="card p-5">
          <h3 className="text-lg font-black">Configure Monthly Salary &amp; Late Deduction</h3>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Per Day = Monthly Salary / 26 • Per Hour = Per Day / 7.5
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {employees.map((emp) => {
              const current = salarySettings[emp.id] || { monthlySalary: 0, lateDeduction: 0 };
              const draft = draftSettings[emp.id] || {
                monthlySalary: String(current.monthlySalary || ''),
                lateDeduction: String(current.lateDeduction || ''),
              };
              return (
                <div
                  key={emp.id}
                  className="rounded-2xl border p-3.5"
                  style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
                >
                  <p className="font-black">{emp.name}</p>
                  <p className="text-xs text-[var(--muted)]">{emp.role}</p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <div>
                      <label className="label">Monthly ₹</label>
                      <input
                        type="number"
                        className="input !py-2"
                        value={draft.monthlySalary}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            [emp.id]: { ...draft, monthlySalary: e.target.value },
                          })
                        }
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <label className="label">Late / Day ₹</label>
                      <input
                        type="number"
                        className="input !py-2"
                        value={draft.lateDeduction}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            [emp.id]: { ...draft, lateDeduction: e.target.value },
                          })
                        }
                        placeholder="0"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await onSaveSalarySetting(
                        emp.id,
                        Number(draft.monthlySalary) || 0,
                        Number(draft.lateDeduction) || 0
                      );
                      onNotify(`Salary settings saved for ${emp.name}.`);
                    }}
                    className="btn mt-3 w-full bg-[var(--navy)] text-white !py-2 !min-h-0 text-xs"
                  >
                    Save Salary Setting
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div
        className="overflow-hidden rounded-[20px] border"
        style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}
      >
        <div className="scrollbar overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead style={{ background: 'var(--navy)', color: 'white' }}>
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Present / Late / Absent / Half</th>
                <th className="px-4 py-3">Paid Days</th>
                <th className="px-4 py-3">Gross Salary</th>
                <th className="px-4 py-3">Late Deduction</th>
                <th className="px-4 py-3">Net Salary</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Payslip</th>
              </tr>
            </thead>
            <tbody>
              {pagedPayroll.map((row) => (
                <tr key={row.emp.id} className="border-t" style={{ borderColor: 'var(--line)' }}>
                  <td className="px-4 py-3">
                    <b>{row.emp.name}</b>
                    <div className="text-xs text-[var(--muted)]">
                      {row.emp.role} • Base {formatINR(row.setting.monthlySalary)}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs font-bold">
                    {row.present}P / {row.late}L / {row.absent}A / {row.halfDay}H
                  </td>
                  <td className="px-4 py-3 font-black">{row.paidDays}</td>
                  <td className="px-4 py-3 font-bold">{formatINR(row.gross)}</td>
                  <td className="px-4 py-3 text-[var(--danger)] font-bold">
                    -{formatINR(row.lateDeduction)}
                  </td>
                  <td className="px-4 py-3 font-black text-[var(--success)]">{formatINR(row.net)}</td>
                  <td className="px-4 py-3">
                    {isOwner ? (
                      <button
                        type="button"
                        onClick={() =>
                          onSetSalaryStatus(
                            row.emp.id,
                            month,
                            row.payStatus === 'Paid' ? 'Pending' : 'Paid'
                          )
                        }
                        className="chip cursor-pointer"
                        style={{
                          background: row.payStatus === 'Paid' ? 'var(--mint)' : 'var(--amber)',
                          color: row.payStatus === 'Paid' ? 'var(--success)' : 'var(--warning)',
                        }}
                      >
                        {row.payStatus}
                      </button>
                    ) : (
                      <span
                        className="chip"
                        style={{
                          background: row.payStatus === 'Paid' ? 'var(--mint)' : 'var(--amber)',
                          color: row.payStatus === 'Paid' ? 'var(--success)' : 'var(--warning)',
                        }}
                      >
                        {row.payStatus}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleDownloadPayslip(row)}
                      className="btn bg-[var(--orange)] text-white !py-2 !px-3 !min-h-0 text-xs"
                    >
                      <Download sx={{ fontSize: 14 }} /> Download Payslip
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <Pagination total={filteredPayroll.length} page={page} onPageChange={setPage} />

      {payslips.length > 0 && (
        <div className="card p-5">
          <h3 className="text-lg font-black">Generated Payslip Log</h3>
          <div className="mt-3 space-y-2">
            {payslips.slice(0, 10).map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg)] px-4 py-2.5 text-sm"
              >
                <span>
                  <b>{p.id}</b> • {p.employeeName} ({formatMonthLabel(p.month)})
                </span>
                <span className="font-black text-[var(--success)]">Net: {formatINR(p.net)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {showAdvFilter && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-2xl border p-5 shadow-2xl" style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black">Advanced Filter</h3>
              <button type="button" onClick={() => setShowAdvFilter(false)} className="rounded-lg border p-1.5 cursor-pointer" style={{ borderColor: 'var(--line)' }}>
                <Close sx={{ fontSize: 16 }} />
              </button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div><label className="label">Employee Name</label><input className="input" value={advFilter.name} onChange={(e) => setAdvFilter({ ...advFilter, name: e.target.value })} /></div>
              <div>
                <label className="label">Role</label>
                <select className="input" value={advFilter.role} onChange={(e) => setAdvFilter({ ...advFilter, role: e.target.value })}>
                  <option value="All">All</option>
                  {Array.from(new Set(payrollRows.map((r) => r.emp.role))).map((r) => (<option key={r} value={r}>{r}</option>))}
                </select>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setAdvFilter({ name: '', role: 'All' })} className="btn bg-[var(--surface)] border" style={{ borderColor: 'var(--line)' }}>Clear</button>
              <button type="button" onClick={() => setShowAdvFilter(false)} className="btn bg-[var(--orange)] text-white">Apply Filters</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

