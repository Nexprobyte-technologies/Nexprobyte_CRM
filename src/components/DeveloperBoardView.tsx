import React from 'react';
import { ArrowForward } from '@mui/icons-material';
import { DEV_STAGES } from '../constants/branding';
import type { LeadRecord } from '../types/crm';

interface DeveloperBoardViewProps {
  leads: LeadRecord[];
  onAdvanceDevStage: (lead: LeadRecord, nextStage: string) => Promise<void>;
  onSelectLead: (lead: LeadRecord) => void;
}

export const DeveloperBoardView: React.FC<DeveloperBoardViewProps> = ({
  leads,
  onAdvanceDevStage,
  onSelectLead,
}) => {
  const boardLeads = leads.filter(
    (l) =>
      l.paymentStatus === 'Paid' ||
      l.paymentStatus === 'Partial' ||
      ['Client Approved', 'Payment', 'Handed to Development', 'Development', 'Testing', 'Delivered'].includes(
        l.status
      )
  );

  return (
    <section className="mt-5">
      <div>
        <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--orange)]">
          ENGINEERING DELIVERY
        </p>
        <h2 className="mt-1 text-[clamp(22px,3.5vw,30px)] font-black">Developer Board</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Paid and partial-payment deals handed over for execution.
        </p>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-4">
        {DEV_STAGES.map((stage, stageIdx) => {
          const cards = boardLeads.filter((l) => (l.devStage || 'To Do') === stage);
          const nextStage = stageIdx < DEV_STAGES.length - 1 ? DEV_STAGES[stageIdx + 1] : null;

          return (
            <div key={stage} className="card p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-black">{stage}</h3>
                <span className="chip bg-[var(--soft)] text-[var(--navy)]">{cards.length}</span>
              </div>

              <div className="mt-4 space-y-3">
                {cards.map((lead) => (
                  <div
                    key={lead.id}
                    className="rounded-2xl border p-3.5"
                    style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
                  >
                    <p className="text-xs font-extrabold text-[var(--orange)]">{lead.id}</p>
                    <p className="mt-0.5 font-black [overflow-wrap:anywhere]">{lead.company}</p>
                    <p className="text-xs text-[var(--muted)]">{lead.requirement}</p>
                    <div className="mt-2 space-y-0.5 text-xs text-[var(--muted)]">
                      <p><b className="text-[var(--ink)]">Client:</b> {lead.name}</p>
                      <p><b className="text-[var(--ink)]">Phone:</b> {lead.phone}</p>
                      {lead.email && <p><b className="text-[var(--ink)]">Email:</b> {lead.email}</p>}
                      <p><b className="text-[var(--ink)]">Date:</b> {lead.remarks?.length ? lead.remarks[lead.remarks.length - 1].at : '—'}</p>
                    </div>

                    <div className="mt-2 h-2 w-full rounded-full bg-[var(--line)] overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[var(--blue)] to-[var(--orange)]"
                        style={{ width: `${lead.progress}%` }}
                      />
                    </div>
                    <p className="mt-1 text-xs font-bold">
                      Progress: {lead.progress}% • ETA: {lead.eta || '—'}
                    </p>
                    {lead.devRemark && (
                      <p className="mt-1 text-xs text-[var(--muted)] [overflow-wrap:anywhere]">
                        {lead.devRemark}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectLead(lead)}
                        className="btn bg-[var(--surface)] border !py-1.5 !px-2.5 !min-h-0 text-xs"
                        style={{ borderColor: 'var(--line)' }}
                      >
                        Details
                      </button>
                      {nextStage && (
                        <button
                          type="button"
                          onClick={() => onAdvanceDevStage(lead, nextStage)}
                          className="btn bg-[var(--navy)] text-white !py-1.5 !px-2.5 !min-h-0 text-xs"
                        >
                          Next Stage <ArrowForward sx={{ fontSize: 12 }} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {cards.length === 0 && (
                  <p className="rounded-xl bg-[var(--bg)] p-4 text-center text-xs text-[var(--muted)]">
                    No items in {stage}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

