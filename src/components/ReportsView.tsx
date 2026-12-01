import React from 'react';
import { LEAD_STAGES } from '../constants/branding';
import type { LeadRecord } from '../types/crm';
import { formatINR } from '../utils/crm';

interface ReportsViewProps {
  leads: LeadRecord[];
}

export const ReportsView: React.FC<ReportsViewProps> = ({ leads }) => {
  const totalPipeline = leads.reduce((sum, l) => sum + (Number(l.amount) || 0), 0);
  const collected = leads
    .filter((l) => l.paymentStatus === 'Paid' || l.paymentStatus === 'Partial')
    .reduce((sum, l) => sum + (l.paymentStatus === 'Paid' ? l.amount : Math.round(l.amount * 0.5)), 0);

  const byExecutive = Array.from(new Set(leads.map((l) => l.executive || 'Unassigned'))).map((exec) => {
    const rows = leads.filter((l) => (l.executive || 'Unassigned') === exec);
    return {
      exec,
      count: rows.length,
      value: rows.reduce((s, r) => s + (Number(r.amount) || 0), 0),
    };
  });

  return (
    <section className="mt-5 space-y-5">
      <div>
        <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--orange)]">
          OWNER ANALYTICS
        </p>
        <h2 className="mt-1 text-[clamp(22px,3.5vw,30px)] font-black">Reports</h2>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="card p-5">
          <p className="label">Total Deals</p>
          <p className="text-3xl font-black">{leads.length}</p>
        </div>
        <div className="card p-5">
          <p className="label">Pipeline Value</p>
          <p className="text-3xl font-black">{formatINR(totalPipeline)}</p>
        </div>
        <div className="card p-5">
          <p className="label">Revenue Estimate</p>
          <p className="text-3xl font-black text-[var(--success)]">{formatINR(collected)}</p>
        </div>
        <div className="card p-5">
          <p className="label">Delivered Projects</p>
          <p className="text-3xl font-black">
            {leads.filter((l) => l.status === 'Delivered').length}
          </p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card p-5 sm:p-6">
          <h3 className="text-lg font-black">Leads by Stage</h3>
          <div className="mt-4 space-y-3">
            {LEAD_STAGES.map((stage) => {
              const count = leads.filter((l) => l.status === stage).length;
              const pct = leads.length ? Math.round((count / leads.length) * 100) : 0;
              return (
                <div key={stage}>
                  <div className="flex justify-between text-xs font-bold">
                    <span>{stage}</span>
                    <span>
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-[var(--line)] overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[var(--navy)] to-[var(--orange)]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card p-5 sm:p-6">
          <h3 className="text-lg font-black">Leads by Executive</h3>
          <div className="mt-4 space-y-3">
            {byExecutive.map((row) => (
              <div
                key={row.exec}
                className="flex items-center justify-between rounded-2xl border p-3.5"
                style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
              >
                <div>
                  <p className="font-black">{row.exec}</p>
                  <p className="text-xs text-[var(--muted)]">{row.count} lead(s)</p>
                </div>
                <p className="font-black">{formatINR(row.value)}</p>
              </div>
            ))}
            {byExecutive.length === 0 && (
              <p className="text-sm text-[var(--muted)]">No leads recorded yet.</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

