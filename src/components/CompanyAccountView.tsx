import React, { useEffect, useMemo, useState } from 'react';
import { Download, TableChart, Add, Delete } from '@mui/icons-material';
import { Pagination } from './Pagination';
import type { CompanyAccountState, UserAccount } from '../types/crm';
import {
  downloadTextFile,
  escapeCsvCell,
  escapeHtml,
  formatINR,
  formatMonthLabel,
  getCurrentMonthStr,
  getTodayDateStr,
} from '../utils/crm';

type SubTab = 'expansion' | 'income' | 'investment' | 'purchase' | 'bike' | 'claim';

interface CompanyAccountViewProps {
  users: UserAccount[];
  account: CompanyAccountState;
  onAddEntry: (kind: SubTab, data: Record<string, unknown>) => Promise<void>;
  onPatchEntry: (kind: SubTab, id: string, patch: Record<string, unknown>) => Promise<void>;
  onDeleteEntry: (kind: SubTab, id: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

export const CompanyAccountView: React.FC<CompanyAccountViewProps> = ({
  users,
  account,
  onAddEntry,
  onPatchEntry,
  onDeleteEntry,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('expansion');
  const [filterMonth, setFilterMonth] = useState('');
  const [page, setPage] = useState(1);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  const staffOptions = useMemo(
    () => users.filter((u) => u.role !== 'Customer' && u.active),
    [users]
  );

  // Forms per sub-tab
  const today = getTodayDateStr();
  const [expForm, setExpForm] = useState({
    date: today,
    category: 'Office',
    description: '',
    amount: '',
    paymentMode: 'UPI',
    receiptNo: '',
    notes: '',
  });
  const [incForm, setIncForm] = useState({
    date: today,
    source: 'Client Project',
    client: '',
    description: '',
    amount: '',
    paymentMode: 'Bank Transfer',
    invoiceNo: '',
  });
  const [invForm, setInvForm] = useState({
    date: today,
    investorName: '',
    investmentType: 'Capital',
    description: '',
    amount: '',
    expectedReturn: '',
    returnDate: '',
    status: 'Active',
  });
  const [purForm, setPurForm] = useState({
    date: today,
    itemName: '',
    vendor: '',
    category: 'Hardware',
    quantity: '1',
    unitPrice: '',
    paymentMode: 'Bank Transfer',
    billNo: '',
    notes: '',
  });
  const [bikeForm, setBikeForm] = useState({
    date: today,
    employeeId: staffOptions[0]?.id || '',
    month: getCurrentMonthStr(),
    bikeNumber: '',
    totalKm: '',
    ratePerKm: '3',
    petrolBillAmount: '',
    status: 'Pending',
  });
  const [claimForm, setClaimForm] = useState({
    date: today,
    employeeId: staffOptions[0]?.id || '',
    claimType: 'Travel',
    description: '',
    amount: '',
    billNo: '',
    status: 'Pending',
  });

  const matchDate = (d: string) => {
    if (filterMonth && !d.startsWith(filterMonth)) return false;
    if (fromDate && d < fromDate) return false;
    if (toDate && d > toDate) return false;
    return true;
  };

  const filtered = useMemo(
    () => ({
      expansion: account.expansion.filter((e) => matchDate(e.date)),
      income: account.income.filter((e) => matchDate(e.date)),
      investment: account.investment.filter((e) => matchDate(e.date)),
      purchase: account.purchase.filter((e) => matchDate(e.date)),
      bike: account.bike.filter((e) => matchDate(e.date)),
      claim: account.claim.filter((e) => matchDate(e.date)),
    }),
    [account, filterMonth, fromDate, toDate]
  );

  useEffect(() => {
    setPage(1);
  }, [subTab, account, filterMonth, fromDate, toDate]);

  const totals = useMemo(() => {
    const income = filtered.income.reduce((s, r) => s + r.amount, 0);
    const investment = filtered.investment.reduce((s, r) => s + r.amount, 0);
    const purchase = filtered.purchase.reduce((s, r) => s + r.totalAmount, 0);
    const expansion = filtered.expansion.reduce((s, r) => s + r.amount, 0);
    const bike = filtered.bike.reduce((s, r) => s + r.totalAllowance, 0);
    const claim = filtered.claim.reduce((s, r) => s + r.amount, 0);
    const netBalance = income + investment - (purchase + expansion + bike + claim);
    return { income, investment, purchase, expansion, bike, claim, netBalance };
  }, [filtered]);

  const monthlyRollup = useMemo(() => {
    const months = new Set<string>();
    Object.values(account).forEach((arr) =>
      arr.forEach((row: { date?: string }) => {
        if (row.date) months.add(row.date.slice(0, 7));
      })
    );
    return Array.from(months)
      .sort((a, b) => b.localeCompare(a))
      .map((m) => {
        const inc = account.income
          .filter((r) => r.date.startsWith(m))
          .reduce((s, r) => s + r.amount, 0);
        const inv = account.investment
          .filter((r) => r.date.startsWith(m))
          .reduce((s, r) => s + r.amount, 0);
        const exp =
          account.expansion.filter((r) => r.date.startsWith(m)).reduce((s, r) => s + r.amount, 0) +
          account.purchase
            .filter((r) => r.date.startsWith(m))
            .reduce((s, r) => s + r.totalAmount, 0) +
          account.bike
            .filter((r) => r.date.startsWith(m))
            .reduce((s, r) => s + r.totalAllowance, 0) +
          account.claim.filter((r) => r.date.startsWith(m)).reduce((s, r) => s + r.amount, 0);
        return { month: m, income: inc + inv, expense: exp, net: inc + inv - exp };
      });
  }, [account]);

  const exportCsv = () => {
    const lines = [
      ['Section', 'Date', 'Title / Party', 'Category / Mode', 'Amount INR', 'Status / Ref'].map(
        escapeCsvCell
      ),
      ...filtered.expansion.map((r) =>
        ['Expansion', r.date, r.description, r.category, r.amount, r.receiptNo].map(escapeCsvCell)
      ),
      ...filtered.income.map((r) =>
        ['Income', r.date, r.client || r.description, r.source, r.amount, r.invoiceNo].map(
          escapeCsvCell
        )
      ),
      ...filtered.investment.map((r) =>
        ['Investment', r.date, r.investorName, r.investmentType, r.amount, r.status].map(
          escapeCsvCell
        )
      ),
      ...filtered.purchase.map((r) =>
        ['Purchase', r.date, `${r.itemName} (${r.vendor})`, r.category, r.totalAmount, r.billNo].map(
          escapeCsvCell
        )
      ),
      ...filtered.bike.map((r) =>
        [
          'Bike Allowance',
          r.date,
          r.employeeName,
          `${r.totalKm} KM @ ${r.ratePerKm}`,
          r.totalAllowance,
          r.status,
        ].map(escapeCsvCell)
      ),
      ...filtered.claim.map((r) =>
        ['Claim Bill', r.date, `${r.employeeName} - ${r.description}`, r.claimType, r.amount, r.status].map(
          escapeCsvCell
        )
      ),
    ];
    downloadTextFile(
      `nexprobyte-company-account-${getTodayDateStr()}.csv`,
      lines.map((row) => row.join(',')).join('\n'),
      'text/csv;charset=utf-8'
    );
    onNotify('Company Account CSV exported.');
  };

  const exportPdfHtml = () => {
    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><title>Nexprobyte Company Account Report</title>
<style>
  body { font-family: system-ui, sans-serif; padding: 28px; color: var(--ink); }
  h1 { color: var(--navy); margin: 0 0 6px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 18px 0; }
  .box { border: 1px solid var(--line); border-radius: 10px; padding: 12px; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; }
  th, td { border: 1px solid var(--line); padding: 8px 10px; font-size: 13px; text-align: left; }
  th { background: var(--navy); color: var(--surface); }
</style></head><body>
<h1>NEXPROBYTE TECHNOLOGIES — Company Account Summary</h1>
<p>Generated on ${escapeHtml(getTodayDateStr())}</p>
<div class="grid">
  <div class="box"><b>Total Income</b><div>${escapeHtml(formatINR(totals.income))}</div></div>
  <div class="box"><b>Investment</b><div>${escapeHtml(formatINR(totals.investment))}</div></div>
  <div class="box"><b>Total Outflow</b><div>${escapeHtml(formatINR(totals.expansion + totals.purchase + totals.bike + totals.claim))}</div></div>
  <div class="box"><b>Net Balance</b><div>${escapeHtml(formatINR(totals.netBalance))}</div></div>
</div>
<table>
  <tr><th>Section</th><th>Date</th><th>Details</th><th>Amount (₹)</th></tr>
  ${filtered.income.map((r) => `<tr><td>Income</td><td>${escapeHtml(r.date)}</td><td>${escapeHtml(r.client)} - ${escapeHtml(r.description)}</td><td>${escapeHtml(formatINR(r.amount))}</td></tr>`).join('')}
  ${filtered.expansion.map((r) => `<tr><td>Expansion</td><td>${escapeHtml(r.date)}</td><td>${escapeHtml(r.category)} - ${escapeHtml(r.description)}</td><td>${escapeHtml(formatINR(r.amount))}</td></tr>`).join('')}
  ${filtered.purchase.map((r) => `<tr><td>Purchase</td><td>${escapeHtml(r.date)}</td><td>${escapeHtml(r.itemName)} (${escapeHtml(r.vendor)})</td><td>${escapeHtml(formatINR(r.totalAmount))}</td></tr>`).join('')}
  ${filtered.bike.map((r) => `<tr><td>Bike Allowance</td><td>${escapeHtml(r.date)}</td><td>${escapeHtml(r.employeeName)} (${r.totalKm} KM)</td><td>${escapeHtml(formatINR(r.totalAllowance))}</td></tr>`).join('')}
  ${filtered.claim.map((r) => `<tr><td>Claim Bill</td><td>${escapeHtml(r.date)}</td><td>${escapeHtml(r.employeeName)} - ${escapeHtml(r.description)}</td><td>${escapeHtml(formatINR(r.amount))}</td></tr>`).join('')}
</table></body></html>`;
    downloadTextFile(
      `nexprobyte-company-account-${getTodayDateStr()}.html`,
      html,
      'text/html;charset=utf-8'
    );
    onNotify('Printable Company Account report downloaded.');
  };

  return (
    <section className="mt-5 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--orange)]">
            OWNER LEDGER &amp; ALLOWANCES
          </p>
          <h2 className="mt-1 text-[clamp(22px,3.5vw,30px)] font-black">Company Account</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={exportCsv} className="btn bg-[var(--navy)] text-white">
            <TableChart sx={{ fontSize: 16 }} /> Export Excel CSV
          </button>
          <button type="button" onClick={exportPdfHtml} className="btn bg-[var(--orange)] text-white">
            <Download sx={{ fontSize: 16 }} /> Export PDF Report
          </button>
        </div>
      </div>

      {/* Date Filters */}
      <div className="card p-4 grid gap-3 sm:grid-cols-4 items-end">
        <div>
          <label className="label">Filter by Month</label>
          <input
            type="month"
            className="input"
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
          />
        </div>
        <div>
          <label className="label">From Date</label>
          <input
            type="date"
            className="input"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
          />
        </div>
        <div>
          <label className="label">To Date</label>
          <input
            type="date"
            className="input"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setFilterMonth('');
            setFromDate('');
            setToDate('');
          }}
          className="btn bg-[var(--bg)]"
        >
          Clear Filters
        </button>
      </div>

      {/* 7 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-7">
        {[
          { label: 'Total Income', val: totals.income, color: 'var(--success)' },
          { label: 'Investment', val: totals.investment, color: 'var(--blue)' },
          { label: 'Purchase', val: totals.purchase, color: 'var(--navy)' },
          { label: 'Expansion', val: totals.expansion, color: 'var(--orange)' },
          { label: 'Bike Allowance', val: totals.bike, color: 'var(--purple)' },
          { label: 'Claim Bills', val: totals.claim, color: 'var(--danger)' },
          {
            label: 'Net Balance',
            val: totals.netBalance,
            color: totals.netBalance >= 0 ? 'var(--success)' : 'var(--danger)',
          },
        ].map((k) => (
          <div key={k.label} className="card p-4">
            <p className="label">{k.label}</p>
            <p className="text-xl font-black [overflow-wrap:anywhere]" style={{ color: k.color }}>
              {formatINR(k.val)}
            </p>
          </div>
        ))}
      </div>

      {/* Sub-tabs */}
      <div className="scrollbar flex gap-2 overflow-x-auto pb-1">
        {(
          [
            ['expansion', 'Expansion'],
            ['income', 'Profit / Income'],
            ['investment', 'Investment'],
            ['purchase', 'Purchase'],
            ['bike', 'Employee Bike Allowance'],
            ['claim', 'Claim Bills'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setSubTab(k)}
            className={`chip border px-4 py-2 cursor-pointer ${subTab === k ? 'tab-active' : ''}`}
            style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}
          >
            {label} ({filtered[k].length})
          </button>
        ))}
      </div>

      {/* Active Form */}
      {subTab === 'expansion' && (
        <div className="card p-5 space-y-4">
          <h3 className="font-black">Add Expansion Expense</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input type="date" className="input" value={expForm.date} onChange={(e) => setExpForm({ ...expForm, date: e.target.value })} />
            <input className="input" placeholder="Category (Office/Ads/Tools)" value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })} />
            <input className="input" placeholder="Description" value={expForm.description} onChange={(e) => setExpForm({ ...expForm, description: e.target.value })} />
            <input type="number" className="input" placeholder="Amount ₹" value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} />
            <input className="input" placeholder="Payment Mode" value={expForm.paymentMode} onChange={(e) => setExpForm({ ...expForm, paymentMode: e.target.value })} />
            <input className="input" placeholder="Receipt No" value={expForm.receiptNo} onChange={(e) => setExpForm({ ...expForm, receiptNo: e.target.value })} />
            <input className="input sm:col-span-2" placeholder="Notes" value={expForm.notes} onChange={(e) => setExpForm({ ...expForm, notes: e.target.value })} />
          </div>
          <button
            type="button"
            onClick={async () => {
              await onAddEntry('expansion', { ...expForm, amount: Number(expForm.amount) || 0 });
              setExpForm({ ...expForm, description: '', amount: '', receiptNo: '', notes: '' });
            }}
            className="btn bg-[var(--orange)] text-white"
          >
            <Add sx={{ fontSize: 16 }} /> Add Expansion Entry
          </button>

          <div className="space-y-2">
            {filtered.expansion.slice((page - 1) * 10, page * 10).map((row) => (
              <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg)] p-3 text-sm">
                <div>
                  <b>{row.category}</b> • {row.description || '—'} ({row.date})
                  <div className="text-xs text-[var(--muted)]">{row.paymentMode} • Ref: {row.receiptNo || '—'}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-black">{formatINR(row.amount)}</span>
                  {confirmDeleteKey === row.id ? (
                    <button type="button" onClick={() => onDeleteEntry('expansion', row.id)} className="btn bg-[var(--danger)] text-white !py-1.5 !px-2.5 !min-h-0 text-xs">Confirm</button>
                  ) : (
                    <button type="button" onClick={() => setConfirmDeleteKey(row.id)} className="btn bg-[var(--danger-soft)] text-[var(--danger)] !py-1.5 !px-2.5 !min-h-0 text-xs"><Delete sx={{ fontSize: 13 }} /></button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'income' && (
        <div className="card p-5 space-y-4">
          <h3 className="font-black">Add Profit / Income</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input type="date" className="input" value={incForm.date} onChange={(e) => setIncForm({ ...incForm, date: e.target.value })} />
            <input className="input" placeholder="Source" value={incForm.source} onChange={(e) => setIncForm({ ...incForm, source: e.target.value })} />
            <input className="input" placeholder="Client Name" value={incForm.client} onChange={(e) => setIncForm({ ...incForm, client: e.target.value })} />
            <input type="number" className="input" placeholder="Amount ₹" value={incForm.amount} onChange={(e) => setIncForm({ ...incForm, amount: e.target.value })} />
            <input className="input sm:col-span-2" placeholder="Description" value={incForm.description} onChange={(e) => setIncForm({ ...incForm, description: e.target.value })} />
            <input className="input" placeholder="Payment Mode" value={incForm.paymentMode} onChange={(e) => setIncForm({ ...incForm, paymentMode: e.target.value })} />
            <input className="input" placeholder="Invoice No" value={incForm.invoiceNo} onChange={(e) => setIncForm({ ...incForm, invoiceNo: e.target.value })} />
          </div>
          <button
            type="button"
            onClick={async () => {
              await onAddEntry('income', { ...incForm, amount: Number(incForm.amount) || 0 });
              setIncForm({ ...incForm, client: '', description: '', amount: '', invoiceNo: '' });
            }}
            className="btn bg-[var(--success)] text-white"
          >
            <Add sx={{ fontSize: 16 }} /> Add Income Entry
          </button>

          <div className="space-y-2">
            {filtered.income.slice((page - 1) * 10, page * 10).map((row) => (
              <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg)] p-3 text-sm">
                <div>
                  <b>{row.client || row.source}</b> • {row.description || '—'} ({row.date})
                  <div className="text-xs text-[var(--muted)]">{row.paymentMode} • Invoice: {row.invoiceNo || '—'}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-black text-[var(--success)]">{formatINR(row.amount)}</span>
                  {confirmDeleteKey === row.id ? (
                    <button type="button" onClick={() => onDeleteEntry('income', row.id)} className="btn bg-[var(--danger)] text-white !py-1.5 !px-2.5 !min-h-0 text-xs">Confirm</button>
                  ) : (
                    <button type="button" onClick={() => setConfirmDeleteKey(row.id)} className="btn bg-[var(--danger-soft)] text-[var(--danger)] !py-1.5 !px-2.5 !min-h-0 text-xs"><Delete sx={{ fontSize: 13 }} /></button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'investment' && (
        <div className="card p-5 space-y-4">
          <h3 className="font-black">Add Investment</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input type="date" className="input" value={invForm.date} onChange={(e) => setInvForm({ ...invForm, date: e.target.value })} />
            <input className="input" placeholder="Investor Name" value={invForm.investorName} onChange={(e) => setInvForm({ ...invForm, investorName: e.target.value })} />
            <input className="input" placeholder="Type (Capital / Equipment)" value={invForm.investmentType} onChange={(e) => setInvForm({ ...invForm, investmentType: e.target.value })} />
            <input type="number" className="input" placeholder="Amount ₹" value={invForm.amount} onChange={(e) => setInvForm({ ...invForm, amount: e.target.value })} />
            <input className="input sm:col-span-2" placeholder="Description" value={invForm.description} onChange={(e) => setInvForm({ ...invForm, description: e.target.value })} />
            <input type="number" className="input" placeholder="Expected Return ₹" value={invForm.expectedReturn} onChange={(e) => setInvForm({ ...invForm, expectedReturn: e.target.value })} />
            <input type="date" className="input" value={invForm.returnDate} onChange={(e) => setInvForm({ ...invForm, returnDate: e.target.value })} />
          </div>
          <button
            type="button"
            onClick={async () => {
              await onAddEntry('investment', {
                ...invForm,
                amount: Number(invForm.amount) || 0,
                expectedReturn: Number(invForm.expectedReturn) || 0,
              });
              setInvForm({ ...invForm, investorName: '', description: '', amount: '', expectedReturn: '' });
            }}
            className="btn bg-[var(--blue)] text-white"
          >
            <Add sx={{ fontSize: 16 }} /> Add Investment
          </button>

          <div className="space-y-2">
            {filtered.investment.slice((page - 1) * 10, page * 10).map((row) => (
              <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg)] p-3 text-sm">
                <div>
                  <b>{row.investorName}</b> • {row.investmentType} ({row.date})
                  <div className="text-xs text-[var(--muted)]">{row.description || '—'}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-black text-[var(--blue)]">{formatINR(row.amount)}</span>
                  {confirmDeleteKey === row.id ? (
                    <button type="button" onClick={() => onDeleteEntry('investment', row.id)} className="btn bg-[var(--danger)] text-white !py-1.5 !px-2.5 !min-h-0 text-xs">Confirm</button>
                  ) : (
                    <button type="button" onClick={() => setConfirmDeleteKey(row.id)} className="btn bg-[var(--danger-soft)] text-[var(--danger)] !py-1.5 !px-2.5 !min-h-0 text-xs"><Delete sx={{ fontSize: 13 }} /></button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'purchase' && (
        <div className="card p-5 space-y-4">
          <h3 className="font-black">Add Purchase</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input type="date" className="input" value={purForm.date} onChange={(e) => setPurForm({ ...purForm, date: e.target.value })} />
            <input className="input" placeholder="Item Name" value={purForm.itemName} onChange={(e) => setPurForm({ ...purForm, itemName: e.target.value })} />
            <input className="input" placeholder="Vendor" value={purForm.vendor} onChange={(e) => setPurForm({ ...purForm, vendor: e.target.value })} />
            <input className="input" placeholder="Category" value={purForm.category} onChange={(e) => setPurForm({ ...purForm, category: e.target.value })} />
            <input type="number" className="input" placeholder="Qty" value={purForm.quantity} onChange={(e) => setPurForm({ ...purForm, quantity: e.target.value })} />
            <input type="number" className="input" placeholder="Unit Price ₹" value={purForm.unitPrice} onChange={(e) => setPurForm({ ...purForm, unitPrice: e.target.value })} />
            <input className="input" placeholder="Bill No" value={purForm.billNo} onChange={(e) => setPurForm({ ...purForm, billNo: e.target.value })} />
            <input className="input" placeholder="Payment Mode" value={purForm.paymentMode} onChange={(e) => setPurForm({ ...purForm, paymentMode: e.target.value })} />
          </div>
          <button
            type="button"
            onClick={async () => {
              await onAddEntry('purchase', {
                ...purForm,
                quantity: Number(purForm.quantity) || 1,
                unitPrice: Number(purForm.unitPrice) || 0,
              });
              setPurForm({ ...purForm, itemName: '', vendor: '', unitPrice: '', billNo: '' });
            }}
            className="btn bg-[var(--navy)] text-white"
          >
            <Add sx={{ fontSize: 16 }} /> Add Purchase
          </button>

          <div className="space-y-2">
            {filtered.purchase.slice((page - 1) * 10, page * 10).map((row) => (
              <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg)] p-3 text-sm">
                <div>
                  <b>{row.itemName}</b> • {row.vendor} ({row.date})
                  <div className="text-xs text-[var(--muted)]">
                    Qty {row.quantity} × {formatINR(row.unitPrice)} • Bill: {row.billNo || '—'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-black">{formatINR(row.totalAmount)}</span>
                  {confirmDeleteKey === row.id ? (
                    <button type="button" onClick={() => onDeleteEntry('purchase', row.id)} className="btn bg-[var(--danger)] text-white !py-1.5 !px-2.5 !min-h-0 text-xs">Confirm</button>
                  ) : (
                    <button type="button" onClick={() => setConfirmDeleteKey(row.id)} className="btn bg-[var(--danger-soft)] text-[var(--danger)] !py-1.5 !px-2.5 !min-h-0 text-xs"><Delete sx={{ fontSize: 13 }} /></button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'bike' && (
        <div className="card p-5 space-y-4">
          <h3 className="font-black">Employee Bike Allowance (Auto KM × Rate/KM)</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input type="date" className="input" value={bikeForm.date} onChange={(e) => setBikeForm({ ...bikeForm, date: e.target.value })} />
            <select className="input" value={bikeForm.employeeId} onChange={(e) => setBikeForm({ ...bikeForm, employeeId: e.target.value })}>
              {staffOptions.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <input className="input" placeholder="Bike Number" value={bikeForm.bikeNumber} onChange={(e) => setBikeForm({ ...bikeForm, bikeNumber: e.target.value })} />
            <input type="number" className="input" placeholder="Total KM" value={bikeForm.totalKm} onChange={(e) => setBikeForm({ ...bikeForm, totalKm: e.target.value })} />
            <input type="number" className="input" placeholder="Rate per KM ₹ (default 3)" value={bikeForm.ratePerKm} onChange={(e) => setBikeForm({ ...bikeForm, ratePerKm: e.target.value })} />
            <input type="number" className="input" placeholder="Petrol Bill ₹" value={bikeForm.petrolBillAmount} onChange={(e) => setBikeForm({ ...bikeForm, petrolBillAmount: e.target.value })} />
            <div className="flex items-center font-black text-sm px-2">
              Calc: {formatINR(Math.round((Number(bikeForm.totalKm) || 0) * (Number(bikeForm.ratePerKm) || 0)))}
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              const emp = staffOptions.find((s) => s.id === bikeForm.employeeId);
              await onAddEntry('bike', {
                ...bikeForm,
                employeeName: emp?.name || 'Staff',
                totalKm: Number(bikeForm.totalKm) || 0,
                ratePerKm: Number(bikeForm.ratePerKm) || 3,
                petrolBillAmount: Number(bikeForm.petrolBillAmount) || 0,
              });
              setBikeForm({ ...bikeForm, bikeNumber: '', totalKm: '', petrolBillAmount: '' });
            }}
            className="btn bg-[var(--purple)] text-white"
          >
            <Add sx={{ fontSize: 16 }} /> Add Bike Allowance
          </button>

          <div className="space-y-2">
            {filtered.bike.slice((page - 1) * 10, page * 10).map((row) => (
              <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg)] p-3 text-sm">
                <div>
                  <b>{row.employeeName}</b> • {row.bikeNumber || 'No Plate'} ({row.date})
                  <div className="text-xs text-[var(--muted)]">{row.totalKm} KM × ₹{row.ratePerKm}/KM • {row.status}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-black">{formatINR(row.totalAllowance)}</span>
                  {row.status === 'Pending' && (
                    <button type="button" onClick={() => onPatchEntry('bike', row.id, { status: 'Approved' })} className="btn bg-[var(--blue)] text-white !py-1.5 !px-2.5 !min-h-0 text-xs">Approve</button>
                  )}
                  {row.status !== 'Paid' && (
                    <button type="button" onClick={() => onPatchEntry('bike', row.id, { status: 'Paid' })} className="btn bg-[var(--success)] text-white !py-1.5 !px-2.5 !min-h-0 text-xs">Mark Paid</button>
                  )}
                  {confirmDeleteKey === row.id ? (
                    <button type="button" onClick={() => onDeleteEntry('bike', row.id)} className="btn bg-[var(--danger)] text-white !py-1.5 !px-2.5 !min-h-0 text-xs">Confirm</button>
                  ) : (
                    <button type="button" onClick={() => setConfirmDeleteKey(row.id)} className="btn bg-[var(--danger-soft)] text-[var(--danger)] !py-1.5 !px-2.5 !min-h-0 text-xs"><Delete sx={{ fontSize: 13 }} /></button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'claim' && (
        <div className="card p-5 space-y-4">
          <h3 className="font-black">Employee Claim Bills</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input type="date" className="input" value={claimForm.date} onChange={(e) => setClaimForm({ ...claimForm, date: e.target.value })} />
            <select className="input" value={claimForm.employeeId} onChange={(e) => setClaimForm({ ...claimForm, employeeId: e.target.value })}>
              {staffOptions.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <input className="input" placeholder="Claim Type (Travel / Food / Hosting)" value={claimForm.claimType} onChange={(e) => setClaimForm({ ...claimForm, claimType: e.target.value })} />
            <input type="number" className="input" placeholder="Amount ₹" value={claimForm.amount} onChange={(e) => setClaimForm({ ...claimForm, amount: e.target.value })} />
            <input className="input sm:col-span-2" placeholder="Description" value={claimForm.description} onChange={(e) => setClaimForm({ ...claimForm, description: e.target.value })} />
            <input className="input" placeholder="Bill No" value={claimForm.billNo} onChange={(e) => setClaimForm({ ...claimForm, billNo: e.target.value })} />
          </div>
          <button
            type="button"
            onClick={async () => {
              const emp = staffOptions.find((s) => s.id === claimForm.employeeId);
              await onAddEntry('claim', {
                ...claimForm,
                employeeName: emp?.name || 'Staff',
                amount: Number(claimForm.amount) || 0,
              });
              setClaimForm({ ...claimForm, description: '', amount: '', billNo: '' });
            }}
            className="btn bg-[var(--orange)] text-white"
          >
            <Add sx={{ fontSize: 16 }} /> Add Claim Bill
          </button>

          <div className="space-y-2">
            {filtered.claim.slice((page - 1) * 10, page * 10).map((row) => (
              <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg)] p-3 text-sm">
                <div>
                  <b>{row.employeeName}</b> • {row.claimType} ({row.date})
                  <div className="text-xs text-[var(--muted)]">{row.description} • Bill: {row.billNo || '—'} • {row.status}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-black">{formatINR(row.amount)}</span>
                  {row.status === 'Pending' && (
                    <>
                      <button type="button" onClick={() => onPatchEntry('claim', row.id, { status: 'Approved' })} className="btn bg-[var(--blue)] text-white !py-1.5 !px-2.5 !min-h-0 text-xs">Approve</button>
                      <button type="button" onClick={() => onPatchEntry('claim', row.id, { status: 'Rejected' })} className="btn bg-[var(--danger-soft)] text-[var(--danger)] !py-1.5 !px-2.5 !min-h-0 text-xs">Reject</button>
                    </>
                  )}
                  {row.status !== 'Paid' && row.status !== 'Rejected' && (
                    <button type="button" onClick={() => onPatchEntry('claim', row.id, { status: 'Paid' })} className="btn bg-[var(--success)] text-white !py-1.5 !px-2.5 !min-h-0 text-xs">Mark Paid</button>
                  )}
                  {confirmDeleteKey === row.id ? (
                    <button type="button" onClick={() => onDeleteEntry('claim', row.id)} className="btn bg-[var(--danger)] text-white !py-1.5 !px-2.5 !min-h-0 text-xs">Confirm</button>
                  ) : (
                    <button type="button" onClick={() => setConfirmDeleteKey(row.id)} className="btn bg-[var(--danger-soft)] text-[var(--danger)] !py-1.5 !px-2.5 !min-h-0 text-xs"><Delete sx={{ fontSize: 13 }} /></button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {monthlyRollup.length > 0 && (
        <div className="card p-5">
          <h3 className="text-lg font-black">Monthly Ledger Rollup</h3>
          <div className="scrollbar mt-3 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead style={{ background: 'var(--navy)', color: 'white' }}>
                <tr>
                  <th className="px-4 py-3">Month</th>
                  <th className="px-4 py-3">Inflows (Income + Investment)</th>
                  <th className="px-4 py-3">Outflows (Expenses + Allowances)</th>
                  <th className="px-4 py-3">Net</th>
                </tr>
              </thead>
              <tbody>
                {monthlyRollup.map((m) => (
                  <tr key={m.month} className="border-t" style={{ borderColor: 'var(--line)' }}>
                    <td className="px-4 py-3 font-bold">{formatMonthLabel(m.month)}</td>
                    <td className="px-4 py-3 font-bold text-[var(--success)]">{formatINR(m.income)}</td>
                    <td className="px-4 py-3 font-bold text-[var(--danger)]">{formatINR(m.expense)}</td>
                    <td className="px-4 py-3 font-black">{formatINR(m.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <Pagination total={(filtered as any)[subTab]?.length ?? 0} page={page} onPageChange={setPage} />
    </section>
  );
};

