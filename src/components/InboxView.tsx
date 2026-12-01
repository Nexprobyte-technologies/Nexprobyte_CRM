import React from 'react';
import { Chat, Mail } from '@mui/icons-material';
import type { LeadRecord } from '../types/crm';
import { formatINR } from '../utils/crm';

interface InboxViewProps {
  leads: LeadRecord[];
}

export const InboxView: React.FC<InboxViewProps> = ({ leads }) => {
  const items = leads.slice(0, 20).map((l) => ({
    id: l.id,
    title: `${l.company} — ${l.status}`,
    body: `${l.name} • ${l.requirement} • ${formatINR(l.amount)} • Exec: ${l.executive}`,
    at: l.remarks?.length ? l.remarks[l.remarks.length - 1].at : '—',
  }));

  return (
    <section className="mt-5 space-y-5">
      <div>
        <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--orange)]">
          INBOX
        </p>
        <h2 className="mt-1 text-[clamp(26px,4vw,38px)] font-black">Inbox &amp; Notifications</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Recent lead and payment updates across your workspace.
        </p>
      </div>

      <div className="card p-5">
        {items.length === 0 ? (
          <div className="rounded-2xl bg-[var(--bg)] p-6 text-center text-sm text-[var(--muted)]">
            No new messages.
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((it) => (
              <div
                key={it.id}
                className="flex items-start gap-3 rounded-2xl border p-4"
                style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
              >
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
    </section>
  );
};