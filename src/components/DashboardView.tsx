import React, { useMemo, useState } from 'react';
import { ArrowForward, CheckCircle, Code, CreditCard, CurrencyRupee, Lock, Chat, Add, TrendingUp, People, FilterList, Close } from '@mui/icons-material';
import type { LeadRecord, UserAccount } from '../types/crm';
import { formatINR, stageColor } from '../utils/crm';

interface DashboardViewProps {
  user: UserAccount;
  allLeads: LeadRecord[];
  allLeadsForRevenue: LeadRecord[];
  onNavigateTab: (tab: string) => void;
  onOpenAddLead: () => void;
  onSelectLead: (lead: LeadRecord) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  allLeads,
  allLeadsForRevenue,
  onNavigateTab,
  onOpenAddLead,
  onSelectLead,
}) => {
  const isOwner = user.role === 'Owner';
  const isSalesExec = user.role === 'Sales Executive';
  const isDeveloper = user.role === 'Developer';

  const [showAdvFilter, setShowAdvFilter] = useState(false);
  const [advFilter, setAdvFilter] = useState({
    name: '',
    company: '',
    status: 'All',
    executive: '',
    requirement: 'All',
    source: 'All',
    minAmount: '',
    maxAmount: '',
    date: '',
  });

  const filteredLeads = useMemo(() => {
    const a = advFilter;
    return allLeads.filter((l) => {
      if (a.name.trim() && !l.name.toLowerCase().includes(a.name.trim().toLowerCase())) return false;
      if (a.company.trim() && !l.company.toLowerCase().includes(a.company.trim().toLowerCase())) return false;
      if (a.status !== 'All' && l.status !== a.status) return false;
      if (a.executive.trim() && l.executive !== a.executive.trim()) return false;
      if (a.requirement !== 'All' && l.requirement !== a.requirement) return false;
      if (a.source !== 'All' && l.source !== a.source) return false;
      if (a.minAmount.trim() && !(l.amount >= (Number(a.minAmount) || 0))) return false;
      if (a.maxAmount.trim() && !(l.amount <= (Number(a.maxAmount) || Infinity))) return false;
      if (a.date.trim()) {
        const d = a.date.trim().toLowerCase();
        if (!(l.eta || '').toLowerCase().includes(d) && !(l.remarks || []).some((r) => (r.at || '').toLowerCase().includes(d)))
          return false;
      }
      return true;
    });
  }, [allLeads, advFilter]);

  const totalRevenue = filteredLeads
    .filter((l) => l.paymentStatus === 'Paid' || l.paymentStatus === 'Partial')
    .reduce((acc, l) => acc + (l.paymentStatus === 'Paid' ? l.amount : Math.round(l.amount * 0.5)), 0);

  const kpis = [
    {
      label: 'Total Leads',
      value: filteredLeads.length,
      sub: isSalesExec ? 'Leads assigned to you' : 'All leads in the pipeline',
      icon: <People sx={{ fontSize: 20 }} />,
      color: 'var(--blue)',
    },
    {
      label: 'In Progress',
      value: filteredLeads.filter((l) => !['Delivered', 'New Lead'].includes(l.status)).length,
      sub: 'Active conversations',
      icon: <TrendingUp sx={{ fontSize: 20 }} />,
      color: 'var(--orange)',
    },
    {
      label: 'Deal Closed',
      value: filteredLeads.filter((l) =>
        ['Client Approved', 'Payment', 'Handed to Development', 'Development', 'Testing', 'Delivered'].includes(
          l.status
        )
      ).length,
      sub: 'Approved deals',
      icon: <CheckCircle sx={{ fontSize: 20 }} />,
      color: 'var(--success)',
    },
    {
      label: 'Payment Received',
      value: filteredLeads.filter((l) => l.paymentStatus === 'Paid').length,
      sub: 'Paid deals',
      icon: <CreditCard sx={{ fontSize: 20 }} />,
      color: 'var(--navy)',
    },
    {
      label: 'With Development',
      value: filteredLeads.filter((l) => ['Handed to Development', 'Development', 'Testing'].includes(l.status)).length,
      sub: 'Build in progress',
      icon: <Code sx={{ fontSize: 20 }} />,
      color: 'var(--purple)',
    },
    {
      label: 'Total Revenue ₹',
      value: isOwner ? formatINR(totalRevenue) : '—',
      sub: isOwner ? 'Paid + Partial estimate' : 'Owner view only',
      icon: <CurrencyRupee sx={{ fontSize: 20 }} />,
      color: 'var(--gold-dark)',
    },
  ];

  return (
    <>
      <section
        className="mt-5 overflow-hidden rounded-[24px] p-5 sm:p-8 text-white relative"
        style={{ background: 'linear-gradient(118deg, var(--navy) 0%, var(--navy-light) 58%, var(--blue) 100%)' }}
      >
        <div className="absolute right-0 top-0 h-40 w-40 rounded-full bg-[var(--orange)]/25 blur-2xl" />
        <div className="relative max-w-3xl">
          <span className="chip bg-white/15 text-[var(--gold-soft)]">
            WELCOME, {user.role.toUpperCase()} • {user.name}
          </span>
          <h2 className="mt-4 text-[clamp(24px,4vw,34px)] font-black leading-[.95]">
            Manage sales with clarity.
            <br />
            <span className="text-[var(--gold-bright)]">Close deals with confidence.</span>
          </h2>
          <p className="mt-4 max-w-xl text-white/80 text-sm sm:text-base">
            From the first enquiry through payment and developer handover, every stage is organised in one
            place. Customers can also track their project progress in real time.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            {!isDeveloper && (
              <button type="button" onClick={onOpenAddLead} className="btn bg-[var(--orange)] text-white">
                <Add sx={{ fontSize: 18 }} /> Add New Lead
              </button>
            )}
            <button type="button" onClick={() => setShowAdvFilter(true)} className="btn bg-white text-[var(--navy)]">
              <FilterList sx={{ fontSize: 18 }} /> Advanced Filter
            </button>
            {isOwner && (
              <button
                type="button"
                onClick={() => onNavigateTab('Team & Credentials')}
                className="btn bg-white text-[var(--navy)]"
              >
                Manage Team &amp; Credentials <ArrowForward sx={{ fontSize: 17 }} />
              </button>
            )}
            {isDeveloper && (
              <button
                type="button"
                onClick={() => onNavigateTab('Developer Board')}
                className="btn bg-white text-[var(--navy)]"
              >
                View Developer Board <ArrowForward sx={{ fontSize: 17 }} />
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        {kpis.map((item) => (
          <article key={item.label} className="card p-5">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
              style={{ background: item.color }}
            >
              {item.icon}
            </div>
            <p className="mt-4 text-[11px] font-extrabold uppercase tracking-wide text-[var(--muted)]">
              {item.label}
            </p>
            <p className="mt-1 text-[clamp(22px,3vw,30px)] font-black leading-none [overflow-wrap:anywhere]">
              {item.value}
            </p>
            <p className="mt-2 text-xs font-semibold text-[var(--muted)]">{item.sub}</p>
          </article>
        ))}
      </section>

      {/* Charts */}
      <section className="mt-6 grid gap-5 lg:grid-cols-2">
        <div className="card p-5 sm:p-6">
          <h3 className="text-lg font-black">Leads by Stage</h3>
          <p className="mt-1 text-xs text-[var(--muted)]">Distribution of filteredLeads across pipeline stages.</p>
          <div className="mt-5 space-y-3">
            {(() => {
              const stages = ['New Lead', 'In Discussion', 'Follow-up', 'Quotation Sent', 'Client Approved', 'Payment', 'Development', 'Testing', 'Delivered'];
              const counts = stages.map((s) => filteredLeads.filter((l) => l.status === s).length);
              const max = Math.max(1, ...counts);
              return stages.map((s, i) => (
                <div key={s} className="flex items-center gap-3">
                  <span className="w-32 truncate text-xs font-bold text-[var(--muted)]">{s}</span>
                  <div className="flex-1 h-3 rounded-full bg-[var(--line)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${(counts[i] / max) * 100}%`,
                        background: 'linear-gradient(90deg, var(--blue), var(--orange))',
                      }}
                    />
                  </div>
                  <span className="w-6 text-right text-xs font-black">{counts[i]}</span>
                </div>
              ));
            })()}
          </div>
        </div>

        <div className="card p-5 sm:p-6">
          <h3 className="text-lg font-black">Payment Status</h3>
          <p className="mt-1 text-xs text-[var(--muted)]">Paid vs pending deals.</p>
          {(() => {
            const paid = filteredLeads.filter((l) => l.paymentStatus === 'Paid').length;
            const partial = filteredLeads.filter((l) => l.paymentStatus === 'Partial').length;
            const pending = filteredLeads.length - paid - partial;
            const total = Math.max(1, filteredLeads.length);
            const paidDeg = (paid / total) * 360;
            const partialDeg = (partial / total) * 360;
            return (
              <div className="mt-5 flex flex-wrap items-center gap-6">
                <div
                  className="h-40 w-40 rounded-full shrink-0"
                  style={{
                    background: `conic-gradient(var(--success) 0deg ${paidDeg}deg, var(--orange) ${paidDeg}deg ${paidDeg + partialDeg}deg, var(--line) ${paidDeg + partialDeg}deg 360deg)`,
                  }}
                />
                <div className="space-y-2 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full bg-[var(--success)]" />
                    <span className="font-bold">Paid</span>
                    <span className="text-[var(--muted)]">({paid})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full bg-[var(--orange)]" />
                    <span className="font-bold">Partial</span>
                    <span className="text-[var(--muted)]">({partial})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full bg-[var(--line)]" />
                    <span className="font-bold">Pending</span>
                    <span className="text-[var(--muted)]">({pending})</span>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </section>

      <section className="mt-6 grid gap-5 lg:grid-cols-5">
        <div className="card p-5 sm:p-6 lg:col-span-3">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-black">Latest Deals</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('Leads')}
              className="text-sm font-extrabold cursor-pointer"
              style={{ color: 'var(--blue)' }}
            >
              View All <ArrowForward sx={{ fontSize: 14 }} />
            </button>
          </div>
          <div className="mt-5 space-y-3">
            {filteredLeads.slice(0, 4).map((lead) => (
              <button
                key={lead.id}
                type="button"
                onClick={() => onSelectLead(lead)}
                className="flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left cursor-pointer"
                style={{ borderColor: 'var(--line)' }}
              >
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--soft)] font-black"
                  style={{ color: 'var(--navy)' }}
                >
                  {lead.name?.[0]?.toUpperCase() || '•'}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-extrabold [overflow-wrap:anywhere]">{lead.company}</p>
                  <p className="text-xs text-[var(--muted)]">
                    {lead.id} • {lead.executive} • {lead.requirement}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-black">{formatINR(lead.amount)}</p>
                  <span
                    className="chip inline-block mt-1"
                    style={{ background: 'var(--soft)', color: stageColor(lead.status) }}
                  >
                    {lead.status}
                  </span>
                </div>
              </button>
            ))}
            {filteredLeads.length === 0 && (
              <div className="rounded-2xl bg-[var(--bg)] p-6 text-center">
                <p className="font-black">No filteredLeads yet. Add your first lead.</p>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  Create a lead to start the pipeline. A Deal ID will be generated automatically.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <div className="card overflow-hidden">
            <div className="p-5">
              <span className="chip bg-[var(--amber)] text-[var(--orange)]">OWNER VIEW ONLY</span>
              <h3 className="mt-3 text-lg font-black">Payment Account</h3>
              {isOwner ? (
                <>
                  <p className="mt-3 text-sm leading-6">
                    <b>Slice Small Finance Bank</b>
                    <br />
                    Koramangala, Bangalore
                    <br />
                    A/c <b>****0824</b>
                    <br />
                    IFSC: <b>NESF0000333</b>
                  </p>
                  <p className="mt-3 rounded-xl bg-[var(--amber)] p-3 text-xs font-semibold leading-5 text-[var(--warning)]">
                    Do not share account details directly. Send the customer a secure payment link instead.
                  </p>
                </>
              ) : (
                <div className="mt-4 flex gap-2 rounded-xl bg-[var(--bg)] p-3 text-sm font-semibold">
                  <Lock sx={{ fontSize: 18 }} />
                  <span>Bank details are visible to the Owner only.</span>
                </div>
              )}
            </div>
            <div className="gold-line" />
          </div>

          <div className="card p-5">
            <h3 className="font-black">Next Steps</h3>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
              Add your first lead, assign it to a Sales Executive, update remarks and follow-up dates, then
              create a payment link after client approval.
            </p>
            <button
              type="button"
              onClick={() => onNavigateTab('Payments & WhatsApp')}
              className="btn mt-4 w-full bg-[var(--navy)] text-white"
            >
              <Chat sx={{ fontSize: 18 }} /> WhatsApp Templates
            </button>
          </div>
        </div>
      </section>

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
              <div><label className="label">Date (ETA / Remark)</label><input type="date" className="input" value={advFilter.date} onChange={(e) => setAdvFilter({ ...advFilter, date: e.target.value })} /></div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setAdvFilter({ name: '', company: '', status: 'All', executive: '', requirement: 'All', source: 'All', minAmount: '', maxAmount: '', date: '' })} className="btn bg-[var(--surface)] border" style={{ borderColor: 'var(--line)' }}>Clear</button>
              <button type="button" onClick={() => setShowAdvFilter(false)} className="btn bg-[var(--orange)] text-white">Apply Filters</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};


