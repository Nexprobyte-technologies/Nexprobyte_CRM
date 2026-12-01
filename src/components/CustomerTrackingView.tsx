import React from 'react';
import { CheckCircle, Chat } from '@mui/icons-material';
import type { LeadRecord } from '../types/crm';
import { formatINR, normalizeIndianPhone } from '../utils/crm';

interface CustomerTrackingViewProps {
  lead: LeadRecord | null;
  supportPhone: string;
}

const CUSTOMER_MILESTONES = [
  'Enquiry Received',
  'Quotation Approved',
  'Payment Confirmed',
  'Development In Progress',
  'Quality Testing',
  'Delivered',
];

function computeMilestoneIndex(lead: LeadRecord): number {
  if (lead.status === 'Delivered' || lead.devStage === 'Delivered') return 5;
  if (lead.status === 'Testing' || lead.devStage === 'Testing') return 4;
  if (
    lead.status === 'Development' ||
    lead.status === 'Handed to Development' ||
    lead.devStage === 'In Progress'
  ) {
    return 3;
  }
  if (lead.paymentStatus === 'Paid' || lead.paymentStatus === 'Partial') return 2;
  if (lead.status === 'Client Approved' || lead.status === 'Payment') return 1;
  return 0;
}

export const CustomerTrackingView: React.FC<CustomerTrackingViewProps> = ({
  lead,
  supportPhone,
}) => {
  if (!lead) {
    return (
      <section className="card mt-6 p-8 text-center">
        <h2 className="text-2xl font-black">Customer Project Tracker</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          No matching active project found for your account yet. Contact NEXPROBYTE support at{' '}
          <b>{supportPhone}</b>.
        </p>
      </section>
    );
  }

  const activeIdx = computeMilestoneIndex(lead);
  const waPhone = normalizeIndianPhone(supportPhone);

  return (
    <section className="mt-5 space-y-5">
      <div className="card p-6">
        <span className="chip bg-[var(--soft)] text-[var(--navy)]">
          DEAL ID: {lead.id} • LIVE PROJECT TRACKER
        </span>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black">{lead.company}</h2>
            <p className="text-sm text-[var(--muted)]">
              {lead.name} • {lead.requirement} • Deal Value {formatINR(lead.amount)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs font-extrabold uppercase text-[var(--muted)]">Estimated ETA</p>
            <p className="text-lg font-black text-[var(--orange)]">{lead.eta || '—'}</p>
          </div>
        </div>

        <div className="mt-5">
          <div className="flex justify-between text-xs font-extrabold">
            <span>Overall Completion</span>
            <span>{lead.progress}%</span>
          </div>
          <div className="mt-1.5 h-3 w-full rounded-full bg-[var(--line)] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[var(--blue)] to-[var(--orange)]"
              style={{ width: `${lead.progress}%` }}
            />
          </div>
        </div>
      </div>

      <div className="card p-6">
        <h3 className="text-lg font-black">Delivery Milestones</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CUSTOMER_MILESTONES.map((label, idx) => {
            const done = idx <= activeIdx;
            return (
              <div
                key={label}
                className="flex items-center gap-3 rounded-2xl border p-3.5"
                style={{
                  borderColor: done ? 'var(--success)' : 'var(--line)',
                  background: done ? 'var(--mint)' : 'var(--bg)',
                }}
              >
                <CheckCircle sx={{ fontSize: 20 }} style={{ color: done ? 'var(--success)' : 'var(--muted)' }} />
                <div>
                  <p className="text-xs font-extrabold text-[var(--muted)]">Step {idx + 1}</p>
                  <p className="font-black text-sm">{label}</p>
                </div>
              </div>
            );
          })}
        </div>

        {lead.devRemark && (
          <div className="mt-5 rounded-2xl bg-[var(--soft)] p-4">
            <p className="label">Latest Engineering Update</p>
            <p className="font-bold text-sm">{lead.devRemark}</p>
          </div>
        )}

        <div className="mt-5">
          <a
            href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
              `Hello NEXPROBYTE Team, checking status update for ${lead.company} (Deal ID: ${lead.id}).`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn bg-[var(--whatsapp)] text-white"
          >
            <Chat sx={{ fontSize: 17 }} /> Message Support on WhatsApp
          </a>
        </div>
      </div>
    </section>
  );
};

