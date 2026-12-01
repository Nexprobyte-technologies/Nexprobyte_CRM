import React, { useEffect, useState } from 'react';
import { Code, ContentCopy, Chat, Close } from '@mui/icons-material';
import { DEV_STAGES, LEAD_STAGES } from '../constants/branding';
import type { LeadRecord } from '../types/crm';
import { formatINR, normalizeIndianPhone, stageColor } from '../utils/crm';

interface LeadDetailModalProps {
  lead: LeadRecord | null;
  onClose: () => void;
  onUpdateLead: (leadId: string, patch: Partial<LeadRecord>) => Promise<void>;
  onAddRemark: (leadId: string, input: { text: string; call: string; next: string }) => Promise<void>;
  onNotify: (msg: string) => void;
}

export const LeadDetailModal: React.FC<LeadDetailModalProps> = ({
  lead,
  onClose,
  onUpdateLead,
  onAddRemark,
  onNotify,
}) => {
  const [status, setStatus] = useState('');
  const [progress, setProgress] = useState(0);
  const [devStage, setDevStage] = useState('To Do');
  const [eta, setEta] = useState('');
  const [devRemark, setDevRemark] = useState('');
  const [remarkText, setRemarkText] = useState('');
  const [callStatus, setCallStatus] = useState('Connected');
  const [nextFollowUp, setNextFollowUp] = useState('');

  useEffect(() => {
    if (!lead) return;
    setStatus(lead.status);
    setProgress(lead.progress);
    setDevStage(lead.devStage);
    setEta(lead.eta === '—' ? '' : lead.eta);
    setDevRemark(lead.devRemark);
    setRemarkText('');
    setNextFollowUp('');
  }, [lead]);

  if (!lead) return null;

  const payUrl = `https://pay.nexprobyte.com/${lead.id}?type=${encodeURIComponent(
    lead.paymentType
  )}&amount=${lead.amount}`;
  const waPhone = normalizeIndianPhone(lead.phone);

  const handleSaveUpdates = async () => {
    await onUpdateLead(lead.id, {
      status,
      progress,
      devStage,
      eta: eta.trim() || '—',
      devRemark: devRemark.trim(),
    });
    onNotify('Lead details updated.');
  };

  const handleSaveRemark = async () => {
    if (!remarkText.trim()) {
      onNotify('Please enter a remark note.');
      return;
    }
    await onAddRemark(lead.id, {
      text: remarkText.trim(),
      call: callStatus,
      next: nextFollowUp.trim(),
    });
    setRemarkText('');
    setNextFollowUp('');
    onNotify('Call remark added.');
  };

  const handleSendToDev = async () => {
    if (lead.paymentStatus !== 'Paid' && lead.paymentStatus !== 'Partial') {
      onNotify('Payment must be Paid or Partial before handing to Developer.');
      return;
    }
    await onUpdateLead(lead.id, { status: 'Handed to Development', devStage: 'To Do' });
    onNotify(`${lead.company} handed to Developer.`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5">
      <div
        className="card scrollbar max-h-[92vh] w-full max-w-3xl overflow-y-auto p-5 sm:p-6"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span
              className="chip"
              style={{ background: 'var(--soft)', color: stageColor(lead.status) }}
            >
              {lead.id} • {lead.status}
            </span>
            <h3 className="mt-2 text-2xl font-black [overflow-wrap:anywhere]">{lead.company}</h3>
            <p className="text-sm text-[var(--muted)] [overflow-wrap:anywhere]">
              {lead.name} • {lead.phone}
              {lead.email ? ` • ${lead.email}` : ''} • {lead.requirement} • {formatINR(lead.amount)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border p-2 cursor-pointer"
            style={{ borderColor: 'var(--line)' }}
            aria-label="Close details"
          >
            <Close sx={{ fontSize: 18 }} />
          </button>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-[var(--bg)] p-4">
            <p className="label">Stage &amp; Project Progress</p>
            <select
              className="input"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {LEAD_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <div className="mt-3">
              <div className="flex justify-between text-xs font-extrabold">
                <span>Completion Progress</span>
                <span>{progress}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={progress}
                onChange={(e) => setProgress(Number(e.target.value))}
                className="mt-1 w-full accent-[var(--orange)]"
              />
            </div>
          </div>

          <div className="rounded-2xl bg-[var(--bg)] p-4">
            <p className="label">Developer Handoff &amp; ETA</p>
            <select
              className="input"
              value={devStage}
              onChange={(e) => setDevStage(e.target.value)}
            >
              {DEV_STAGES.map((ds) => (
                <option key={ds} value={ds}>
                  {ds}
                </option>
              ))}
            </select>
            <input
              className="input mt-2"
              value={eta}
              onChange={(e) => setEta(e.target.value)}
              placeholder="ETA (e.g. 25 Nov 2026)"
            />
            <input
              className="input mt-2"
              value={devRemark}
              onChange={(e) => setDevRemark(e.target.value)}
              placeholder="Developer remark"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleSaveUpdates}
            className="btn bg-[var(--navy)] text-white"
          >
            Save Stage &amp; Progress
          </button>
          <a
            href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
              `Hello ${lead.name}, regarding ${lead.company} (${lead.id}) from NEXPROBYTE Technologies.`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn bg-[var(--whatsapp)] text-white"
          >
            <Chat sx={{ fontSize: 17 }} /> WhatsApp
          </a>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(payUrl);
              onNotify('Payment link copied.');
            }}
            className="btn bg-[var(--bg)]"
          >
            <ContentCopy sx={{ fontSize: 17 }} /> ContentCopy Payment Link
          </button>
          <button
            type="button"
            onClick={handleSendToDev}
            className="btn bg-[var(--orange)] text-white"
          >
            <Code sx={{ fontSize: 17 }} /> Send to Developer
          </button>
        </div>

        <div className="mt-5 border-t pt-4" style={{ borderColor: 'var(--line)' }}>
          <h4 className="font-black">Call Follow-up &amp; Remarks Timeline</h4>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <select
              className="input"
              value={callStatus}
              onChange={(e) => setCallStatus(e.target.value)}
            >
              <option>Connected</option>
              <option>No Answer</option>
              <option>Callback Requested</option>
              <option>Busy</option>
              <option>Interested</option>
              <option>Not Interested</option>
            </select>
            <input
              className="input sm:col-span-2"
              value={nextFollowUp}
              onChange={(e) => setNextFollowUp(e.target.value)}
              placeholder="Next follow-up date / note"
            />
          </div>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input
              className="input flex-1"
              value={remarkText}
              onChange={(e) => setRemarkText(e.target.value)}
              placeholder="Write call note or requirement update..."
            />
            <button
              type="button"
              onClick={handleSaveRemark}
              className="btn bg-[var(--navy)] text-white"
            >
              Add Remark
            </button>
          </div>

          <div className="mt-4 space-y-2">
            {lead.remarks.map((r, idx) => (
              <div key={idx} className="rounded-xl bg-[var(--bg)] p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[var(--muted)]">
                  <span>
                    {r.call}
                    {r.next ? ` • Next: ${r.next}` : ''}
                  </span>
                  <span>{r.at}</span>
                </div>
                <p className="mt-1 font-semibold [overflow-wrap:anywhere]">{r.text}</p>
              </div>
            ))}
            {lead.remarks.length === 0 && (
              <p className="text-sm text-[var(--muted)]">No call remarks recorded yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

