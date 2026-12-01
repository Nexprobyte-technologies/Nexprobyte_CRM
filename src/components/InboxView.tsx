import React, { useMemo, useState } from 'react';
import { Chat, Mail, FilterList, Close } from '@mui/icons-material';
import type { LeadRecord } from '../types/crm';
import { formatINR } from '../utils/crm';
import { Pagination } from './Pagination';

interface InboxViewProps {
  leads: LeadRecord[];
}

export const InboxView: React.FC<InboxViewProps> = ({ leads }) => {
  const [showAdvFilter, setShowAdvFilter] = useState(false);
  const [page, setPage] = useState(1);
  const [advFilter, setAdvFilter] = useState({
    name: '',
    company: '',
    status: 'All',
    executive: '',
    requirement: 'All',
    source: 'All',
    minAmount: '',
    maxAmount: '',
    dateFrom: '',
    dateTo: '',
  });

  const filteredLeads = useMemo(() => {
    const a = advFilter;
    return leads.filter((l) => {
      if (a.name.trim() && !l.name.toLowerCase().includes(a.name.trim().toLowerCase())) return false;
      if (a.company.trim() && !l.company.toLowerCase().includes(a.company.trim().toLowerCase()))
        return false;
      if (a.status !== 'All' && l.status !== a.status) return false;
      if (a.executive.trim() && l.executive !== a.executive.trim()) return false;
      if (a.requirement !== 'All' && l.requirement !== a.requirement) return false;
      if (a.source !== 'All' && l.source !== a.source) return false;
      if (a.minAmount.trim() && !(l.amount >= (Number(a.minAmount) || 0))) return false;
      if (a.maxAmount.trim() && !(l.amount <= (Number(a.maxAmount) || Infinity))) return false;
      if (a.dateFrom.trim() || a.dateTo.trim()) {
        const dates = [(l.eta || ''), ...(l.remarks || []).map((r) => r.at || '')].filter(Boolean);
        const ok = dates.some((d) => {
          const val = d.slice(0, 10);
          if (a.dateFrom.trim() && val < a.dateFrom.trim()) return false;
          if (a.dateTo.trim() && val > a.dateTo.trim()) return false;
          return true;
        });
        if (!ok) return false;
      }
      return true;
    });
  }, [leads, advFilter]);

  const allItems = filteredLeads.map((l) => ({
    id: l.id,
    title: `${l.company} — ${l.status}`,
    body: `${l.name} • ${l.requirement} • ${formatINR(l.amount)} • Exec: ${l.executive}`,
    at: l.remarks?.length ? l.remarks[l.remarks.length - 1].at : '—',
  }));
  const items = allItems.slice((page - 1) * 10, page * 10);

  return (
    <section className="mt-5 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--orange)]">INBOX</p>
          <h2 className="mt-1 text-[clamp(22px,3.5vw,30px)] font-black">Inbox &amp; Notifications</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Recent lead and payment updates across your workspace.</p>
        </div>
        <button type="button" onClick={() => setShowAdvFilter(true)} className="btn bg-[var(--navy)] text-white">
          <FilterList sx={{ fontSize: 17 }} /> Advanced Filter
        </button>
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
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div><label className="label">Name</label><input className="input" value={advFilter.name} onChange={(e) => setAdvFilter({ ...advFilter, name: e.target.value })} /></div>
              <div><label className="label">Company</label><input className="input" value={advFilter.company} onChange={(e) => setAdvFilter({ ...advFilter, company: e.target.value })} /></div>
              <div>
                <label className="label">Status</label>
                <select className="input" value={advFilter.status} onChange={(e) => setAdvFilter({ ...advFilter, status: e.target.value })}>
                  <option value="All">All</option>
                  {['New Lead', 'In Discussion', 'Follow-up', 'Quotation Sent', 'Client Approved', 'Payment', 'Handed to Development', 'Development', 'Testing', 'Delivered'].map((s) => (<option key={s} value={s}>{s}</option>))}
                </select>
              </div>
              <div><label className="label">Executive</label><input className="input" value={advFilter.executive} onChange={(e) => setAdvFilter({ ...advFilter, executive: e.target.value })} /></div>
              <div>
                <label className="label">Requirement</label>
                <select className="input" value={advFilter.requirement} onChange={(e) => setAdvFilter({ ...advFilter, requirement: e.target.value })}>
                  <option value="All">All</option>
                  {['Website', 'App', 'Billing Software', 'CRM', 'Logo', 'Digital Marketing'].map((r) => (<option key={r} value={r}>{r}</option>))}
                </select>
              </div>
              <div>
                <label className="label">Source</label>
                <select className="input" value={advFilter.source} onChange={(e) => setAdvFilter({ ...advFilter, source: e.target.value })}>
                  <option value="All">All</option>
                  {['WhatsApp', 'Instagram', 'Referral', 'Google', 'Walk-in'].map((s) => (<option key={s} value={s}>{s}</option>))}
                </select>
              </div>
              <div><label className="label">Min Amount ₹</label><input type="number" className="input" value={advFilter.minAmount} onChange={(e) => setAdvFilter({ ...advFilter, minAmount: e.target.value })} /></div>
              <div><label className="label">Max Amount ₹</label><input type="number" className="input" value={advFilter.maxAmount} onChange={(e) => setAdvFilter({ ...advFilter, maxAmount: e.target.value })} /></div>
              <div><label className="label">Date From</label><input type="date" className="input" value={advFilter.dateFrom} onChange={(e) => setAdvFilter({ ...advFilter, dateFrom: e.target.value })} /></div>
              <div><label className="label">Date To</label><input type="date" className="input" value={advFilter.dateTo} onChange={(e) => setAdvFilter({ ...advFilter, dateTo: e.target.value })} /></div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setAdvFilter({ name: '', company: '', status: 'All', executive: '', requirement: 'All', source: 'All', minAmount: '', maxAmount: '', dateFrom: '', dateTo: '' })} className="btn bg-[var(--surface)] border" style={{ borderColor: 'var(--line)' }}>Clear</button>
              <button type="button" onClick={() => setShowAdvFilter(false)} className="btn bg-[var(--orange)] text-white">Apply Filters</button>
            </div>
          </div>
        </div>
      )}

      <div className="card p-5">
        {items.length === 0 ? (
          <div className="rounded-2xl bg-[var(--bg)] p-6 text-center text-sm text-[var(--muted)]">
            No new messages.
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((it) => (
              <div key={it.id} className="flex items-start gap-3 rounded-2xl border p-4" style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--soft)] text-[var(--navy)]">
                  <Mail sx={{ fontSize: 20 }} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-black [overflow-wrap:anywhere]">{it.title}</p>
                  <p className="text-xs text-[var(--muted)] [overflow-wrap:anywhere]">{it.body}</p>
                  <p className="mt-1 text-[11px] font-semibold text-[var(--muted)]">{it.at}</p>
                </div>
                <Chat sx={{ fontSize: 16 }} style={{ color: 'var(--muted)' }} />
              </div>
            ))}
          </div>
        )}
      </div>
      <Pagination total={allItems.length} page={page} onPageChange={setPage} />
    </section>
  );
};