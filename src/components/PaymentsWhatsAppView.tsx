import React, { useEffect, useMemo, useState } from 'react';
import { Code, ContentCopy, Download, Chat, FilterList, Close } from '@mui/icons-material';
import { WHATSAPP_TEMPLATES } from '../constants/branding';
import type { LeadRecord } from '../types/crm';
import { downloadTextFile, formatINR, normalizeIndianPhone } from '../utils/crm';
import { Pagination } from './Pagination';

interface PaymentsWhatsAppViewProps {
  leads: LeadRecord[];
  onUpdateLead: (leadId: string, patch: Partial<LeadRecord>) => Promise<void>;
  onNotify: (msg: string) => void;
}

export const PaymentsWhatsAppView: React.FC<PaymentsWhatsAppViewProps> = ({
  leads,
  onUpdateLead,
  onNotify,
}) => {
  const [paymentType, setPaymentType] = useState<'Advance' | 'Full' | 'Milestone'>('Advance');
  const [selectedLeadId, setSelectedLeadId] = useState(leads[0]?.id || '');
  const [selectedTemplateIdx, setSelectedTemplateIdx] = useState(0);
  const [page, setPage] = useState(1);
  const [customMessage, setCustomMessage] = useState(WHATSAPP_TEMPLATES[0].text);
  const [showAdvFilter, setShowAdvFilter] = useState(false);
  const [advFilter, setAdvFilter] = useState({
    name: '',
    company: '',
    phone: '',
    status: 'All',
    paymentStatus: 'All',
    minAmount: '',
    maxAmount: '',
  });

  const approvedDeals = useMemo(
    () =>
      leads.filter((l) =>
        ['Client Approved', 'Payment', 'Handed to Development', 'Development', 'Testing', 'Delivered'].includes(
          l.status
        )
      ),
    [leads]
  );

  useEffect(() => {
    setPage(1);
  }, [leads]);

  const filteredApproved = useMemo(() => {
    const a = advFilter;
    return approvedDeals.filter((l) => {
      if (a.name.trim() && !l.name.toLowerCase().includes(a.name.trim().toLowerCase())) return false;
      if (a.company.trim() && !l.company.toLowerCase().includes(a.company.trim().toLowerCase()))
        return false;
      if (a.phone.trim() && !l.phone.includes(a.phone.trim())) return false;
      if (a.status !== 'All' && l.status !== a.status) return false;
      if (a.paymentStatus !== 'All' && l.paymentStatus !== a.paymentStatus) return false;
      if (a.minAmount.trim() && !(l.amount >= (Number(a.minAmount) || 0))) return false;
      if (a.maxAmount.trim() && !(l.amount <= (Number(a.maxAmount) || Infinity))) return false;
      return true;
    });
  }, [approvedDeals, advFilter]);

  const pagedDeals = filteredApproved.slice((page - 1) * 10, page * 10);

  const selectedLead = leads.find((l) => l.id === selectedLeadId) || leads[0] || null;
  const waPhone = selectedLead ? normalizeIndianPhone(selectedLead.phone) : '';

  const previewText = useMemo(() => {
    if (!selectedLead) return customMessage;
    return `${customMessage}\n\nClient: ${selectedLead.name} (${selectedLead.company})\nDeal ID: ${selectedLead.id}`;
  }, [customMessage, selectedLead]);

  return (
    <section className="mt-5 grid gap-5 lg:grid-cols-2">
      {/* Payments Panel */}
      <div className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--orange)]">
              PAYMENT LINKS &amp; COLLECTIONS
            </p>
            <h2 className="mt-1 text-2xl font-black">Approved Deals</h2>
          </div>
          <select
            className="input w-auto"
            value={paymentType}
            onChange={(e) => setPaymentType(e.target.value as 'Advance' | 'Full' | 'Milestone')}
          >
            <option value="Advance">Advance</option>
            <option value="Full">Full</option>
            <option value="Milestone">Milestone</option>
          </select>
          <button
            type="button"
            onClick={() => setShowAdvFilter(true)}
            className="btn bg-[var(--navy)] text-white"
          >
            <FilterList sx={{ fontSize: 17 }} /> Advanced Filter
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {pagedDeals.map((lead) => {
            const payUrl = `https://pay.nexprobyte.com/${lead.id}?type=${encodeURIComponent(
              paymentType
            )}&amount=${lead.amount}`;
            const isPaid = lead.paymentStatus === 'Paid';
            const canSendDev = lead.paymentStatus === 'Paid' || lead.paymentStatus === 'Partial';

            return (
              <div
                key={lead.id}
                className="rounded-2xl border p-4"
                style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-black [overflow-wrap:anywhere]">{lead.company}</p>
                    <p className="text-xs text-[var(--muted)]">
                      {lead.id} • {lead.name} • {lead.requirement}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-black">{formatINR(lead.amount)}</p>
                    <span
                      className="chip inline-block mt-1"
                      style={{
                        background: isPaid ? 'var(--mint)' : 'var(--amber)',
                        color: isPaid ? 'var(--success)' : 'var(--warning)',
                      }}
                    >
                      {lead.paymentStatus}
                    </span>
                  </div>
                </div>

                <p className="mt-2 truncate rounded-lg bg-[var(--surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--muted)]">
                  {payUrl}
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(payUrl);
                      onNotify('Payment link copied.');
                    }}
                    className="btn bg-[var(--surface)] border !py-2 !px-3 !min-h-0 text-xs"
                    style={{ borderColor: 'var(--line)' }}
                  >
                    <ContentCopy sx={{ fontSize: 13 }} /> ContentCopy Link
                  </button>
                  <a
                    href={`https://wa.me/${normalizeIndianPhone(lead.phone)}?text=${encodeURIComponent(
                      `Hello ${lead.name}, please complete your ${paymentType} payment for ${lead.company} (${lead.id}) using this secure link: ${payUrl}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn bg-[var(--whatsapp)] text-white !py-2 !px-3 !min-h-0 text-xs"
                  >
                    <Chat sx={{ fontSize: 13 }} /> WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateLead(lead.id, {
                        paymentType,
                        paymentStatus: isPaid ? 'Pending' : 'Paid',
                      })
                    }
                    className="btn bg-[var(--navy)] text-white !py-2 !px-3 !min-h-0 text-xs"
                  >
                    {isPaid ? 'Mark Pending' : 'Mark Paid'}
                  </button>
                  <button
                    type="button"
                    disabled={!canSendDev}
                    onClick={async () => {
                      await onUpdateLead(lead.id, {
                        status: 'Handed to Development',
                        devStage: 'To Do',
                      });
                      onNotify(`${lead.company} sent to Developer Board.`);
                    }}
                    className="btn bg-[var(--orange)] text-white !py-2 !px-3 !min-h-0 text-xs disabled:opacity-50"
                  >
                    <Code sx={{ fontSize: 13 }} /> Send to Developer
                  </button>
                </div>
              </div>
            );
          })}
          {filteredApproved.length === 0 && (
            <div className="rounded-2xl bg-[var(--bg)] p-6 text-center text-sm text-[var(--muted)]">
              No Client Approved deals yet. Move a lead to Client Approved or Payment stage first.
            </div>
          )}
          <Pagination total={filteredApproved.length} page={page} onPageChange={setPage} />
        </div>
      </div>

      {/* WhatsApp Templates Panel */}
      <div className="card p-5 sm:p-6">
        <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--orange)]">
          CLIENT COMMUNICATION
        </p>
        <h2 className="mt-1 text-2xl font-black">WhatsApp Templates</h2>

        <div className="mt-4">
          <label className="label">Select Customer</label>
          <select
            className="input"
            value={selectedLead?.id || ''}
            onChange={(e) => setSelectedLeadId(e.target.value)}
          >
            {leads.length === 0 && <option value="">No leads yet</option>}
            {leads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.company} — {l.name} ({l.id})
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {WHATSAPP_TEMPLATES.map((tpl, idx) => (
            <button
              key={tpl.title}
              type="button"
              onClick={() => {
                setSelectedTemplateIdx(idx);
                setCustomMessage(tpl.text);
              }}
              className={`chip border px-3 py-2 cursor-pointer ${
                selectedTemplateIdx === idx ? 'tab-active' : ''
              }`}
              style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}
            >
              {tpl.title}
            </button>
          ))}
        </div>

        <div className="mt-4">
          <label className="label">Customize Message</label>
          <textarea
            className="input min-h-[110px]"
            value={customMessage}
            onChange={(e) => setCustomMessage(e.target.value)}
          />
        </div>

        <div className="mt-4 rounded-2xl bg-[var(--whatsapp-soft)] p-4 text-sm font-semibold text-[var(--whatsapp-dark)] whitespace-pre-wrap">
          {previewText}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {waPhone ? (
            <a
              href={`https://wa.me/${waPhone}?text=${encodeURIComponent(previewText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn bg-[var(--whatsapp)] text-white"
            >
              <Chat sx={{ fontSize: 17 }} /> Open in WhatsApp
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="btn bg-[var(--whatsapp)] text-white opacity-50"
            >
              <Chat sx={{ fontSize: 17 }} /> Open in WhatsApp
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              downloadTextFile(
                `whatsapp-preview-${selectedLead?.id || 'template'}.txt`,
                previewText,
                'text/plain;charset=utf-8'
              );
              onNotify('WhatsApp preview saved locally.');
            }}
            className="btn bg-[var(--navy)] text-white"
          >
            <Download sx={{ fontSize: 17 }} /> Save Preview Locally
          </button>
        </div>
      </div>

      {showAdvFilter && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div
            className="w-full max-w-2xl rounded-2xl border p-5 shadow-2xl"
            style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black">Advanced Filter</h3>
              <button type="button" onClick={() => setShowAdvFilter(false)} className="rounded-lg border p-1.5 cursor-pointer" style={{ borderColor: 'var(--line)' }}>
                <Close sx={{ fontSize: 16 }} />
              </button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div><label className="label">Name</label><input className="input" value={advFilter.name} onChange={(e) => setAdvFilter({ ...advFilter, name: e.target.value })} /></div>
              <div><label className="label">Company</label><input className="input" value={advFilter.company} onChange={(e) => setAdvFilter({ ...advFilter, company: e.target.value })} /></div>
              <div><label className="label">Phone</label><input className="input" value={advFilter.phone} onChange={(e) => setAdvFilter({ ...advFilter, phone: e.target.value })} /></div>
              <div>
                <label className="label">Status</label>
                <select className="input" value={advFilter.status} onChange={(e) => setAdvFilter({ ...advFilter, status: e.target.value })}>
                  <option value="All">All</option>
                  {['Client Approved', 'Payment', 'Handed to Development', 'Development', 'Testing', 'Delivered'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Payment Status</label>
                <select className="input" value={advFilter.paymentStatus} onChange={(e) => setAdvFilter({ ...advFilter, paymentStatus: e.target.value })}>
                  <option value="All">All</option>
                  <option value="Paid">Paid</option>
                  <option value="Partial">Partial</option>
                  <option value="Pending">Pending</option>
                  <option value="Not Started">Not Started</option>
                </select>
              </div>
              <div><label className="label">Min Amount ₹</label><input type="number" className="input" value={advFilter.minAmount} onChange={(e) => setAdvFilter({ ...advFilter, minAmount: e.target.value })} /></div>
              <div><label className="label">Max Amount ₹</label><input type="number" className="input" value={advFilter.maxAmount} onChange={(e) => setAdvFilter({ ...advFilter, maxAmount: e.target.value })} /></div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setAdvFilter({ name: '', company: '', phone: '', status: 'All', paymentStatus: 'All', minAmount: '', maxAmount: '' })} className="btn bg-[var(--surface)] border" style={{ borderColor: 'var(--line)' }}>Clear</button>
              <button type="button" onClick={() => setShowAdvFilter(false)} className="btn bg-[var(--orange)] text-white">Apply Filters</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

