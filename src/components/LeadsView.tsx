import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TableChart, Description, Add, Search, FilterList, Close } from '@mui/icons-material';
import { LEAD_STAGES } from '../constants/branding';
import type { DbLeadRow, LeadRecord, UserAccount } from '../types/crm';
import { formatINR, parseCsvText, parsePdfLeadsText, stageColor } from '../utils/crm';
import { Pagination } from './Pagination';

interface LeadsViewProps {
  leads: LeadRecord[];
  allLeadsCount: number;
  assignableUsers: UserAccount[];
  canAddLead: boolean;
  showAddForm: boolean;
  setShowAddForm: (val: boolean) => void;
  onAddManualLead: (input: {
    name: string;
    phone: string;
    company: string;
    email: string;
    requirement: string;
    amount: number;
    source: string;
    executive: string;
  }) => Promise<void>;
  onImportToDb: (rows: DbLeadRow[], originLabel: string) => Promise<void>;
  onChangeLeadStage: (leadId: string, nextStatus: string) => Promise<void>;
  onDeleteLead: (leadId: string) => Promise<void>;
  onBulkDeleteLeads: (ids: string[]) => Promise<void>;
  onSelectLead: (lead: LeadRecord) => void;
  onNotify: (msg: string) => void;
}

export const LeadsView: React.FC<LeadsViewProps> = ({
  leads,
  allLeadsCount,
  assignableUsers,
  canAddLead,
  showAddForm,
  setShowAddForm,
  onAddManualLead,
  onImportToDb,
  onChangeLeadStage,
  onDeleteLead,
  onBulkDeleteLeads,
  onSelectLead,
  onNotify,
}) => {
  const [addMode, setAddMode] = useState<'Manual' | 'Excel' | 'PDF'>('Manual');
  const [form, setForm] = useState({
    name: '',
    phone: '',
    company: '',
    email: '',
    requirement: 'Website',
    amount: '',
    source: 'WhatsApp',
    executive: '',
  });

  const [search, setSearch] = useState('');
  const [execFilter, setExecFilter] = useState('All');
  const [stageFilter, setStageFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Advanced filter popup state
  const [showAdvFilter, setShowAdvFilter] = useState(false);
  const [advFilter, setAdvFilter] = useState({
    dateFrom: '',
    dateTo: '',
    name: '',
    company: '',
    email: '',
    phone: '',
    executive: '',
    status: 'All',
    requirement: 'All',
    source: 'All',
    minAmount: '',
    maxAmount: '',
  });

  // Excel import state
  const excelInputRef = useRef<HTMLInputElement>(null);
  const [excelFileName, setExcelFileName] = useState('');
  const [excelHeaders, setExcelHeaders] = useState<string[]>([]);
  const [excelRows, setExcelRows] = useState<string[][]>([]);
  const [colMap, setColMap] = useState({
    company: 0,
    contact: 1,
    email: 2,
    phone: 3,
    city: 4,
    designation: 5,
  });

  // PDF import state
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const [pdfFileName, setPdfFileName] = useState('');
  const [pdfText, setPdfText] = useState('');
  const [pdfParsed, setPdfParsed] = useState<DbLeadRow[]>([]);

  const nextDealCode = `NXB-2026-${String(allLeadsCount + 1).padStart(3, '0')}`;

  const executives = useMemo(
    () => Array.from(new Set(leads.map((l) => l.executive).filter(Boolean))),
    [leads]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const a = advFilter;
    return leads.filter((l) => {
      if (!(execFilter === 'All' || l.executive === execFilter)) return false;
      if (!(stageFilter === 'All' || l.status === stageFilter)) return false;
      if (q && !`${l.name} ${l.company} ${l.id} ${l.phone} ${l.email || ''}`.toLowerCase().includes(q))
        return false;

      // Advanced filters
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
      if (a.name.trim() && !l.name.toLowerCase().includes(a.name.trim().toLowerCase())) return false;
      if (a.company.trim() && !l.company.toLowerCase().includes(a.company.trim().toLowerCase()))
        return false;
      if (a.email.trim() && !(l.email || '').toLowerCase().includes(a.email.trim().toLowerCase()))
        return false;
      if (a.phone.trim() && !l.phone.includes(a.phone.trim())) return false;
      if (a.executive.trim() && l.executive !== a.executive.trim()) return false;
      if (a.status !== 'All' && l.status !== a.status) return false;
      if (a.requirement !== 'All' && l.requirement !== a.requirement) return false;
      if (a.source !== 'All' && l.source !== a.source) return false;
      if (a.minAmount.trim() && !(l.amount >= (Number(a.minAmount) || 0))) return false;
      if (a.maxAmount.trim() && !(l.amount <= (Number(a.maxAmount) || Infinity))) return false;
      return true;
    });
  }, [leads, search, execFilter, stageFilter, advFilter]);

  useEffect(() => {
    setPage(1);
  }, [leads, search, execFilter, stageFilter, advFilter]);

  const pagedLeads = filtered.slice((page - 1) * 10, page * 10);

  const handleSaveManual = async () => {
    if (!form.name.trim() || !form.phone.trim() || !form.company.trim()) {
      onNotify('Customer Name, Phone / WhatsApp, and Company are required.');
      return;
    }
    await onAddManualLead({
      name: form.name.trim(),
      phone: form.phone.trim(),
      company: form.company.trim(),
      email: form.email.trim(),
      requirement: form.requirement,
      amount: Number(form.amount) || 0,
      source: form.source,
      executive: form.executive,
    });
    setForm({
      name: '',
      phone: '',
      company: '',
      email: '',
      requirement: 'Website',
      amount: '',
      source: 'WhatsApp',
      executive: '',
    });
    setShowAddForm(false);
  };

  const handleExcelPick = async (file?: File) => {
    if (!file) return;
    setExcelFileName(file.name);
    const text = await file.text();
    const parsed = parseCsvText(text);
    if (parsed.length < 2) {
      onNotify('No rows found in CSV/Excel file.');
      return;
    }
    const headers = parsed[0];
    const findIdx = (keys: string[], fallback: number) => {
      const lower = headers.map((h) => h.trim().toLowerCase());
      for (const k of keys) {
        const i = lower.indexOf(k);
        if (i >= 0) return i;
      }
      return Math.min(fallback, Math.max(0, headers.length - 1));
    };
    setExcelHeaders(headers);
    setExcelRows(parsed.slice(1));
    setColMap({
      company: findIdx(['company name', 'company'], 0),
      contact: findIdx(['contact name', 'contact', 'name'], 1),
      email: findIdx(['email'], 2),
      phone: findIdx(['phone', 'mobile'], 3),
      city: findIdx(['city'], 4),
      designation: findIdx(['designation'], 5),
    });
  };

  const handleImportExcel = async () => {
    const mapped: DbLeadRow[] = excelRows.map((r) => ({
      company: (r[colMap.company] || '').trim(),
      contact: (r[colMap.contact] || '').trim(),
      designation: (r[colMap.designation] || '').trim(),
      email: (r[colMap.email] || '').trim(),
      phone: (r[colMap.phone] || '').trim(),
      alternatePhone: '',
      city: (r[colMap.city] || '').trim(),
      state: '',
      pincode: '',
      website: '',
      origin: 'Excel',
    }));
    await onImportToDb(mapped, 'Excel');
    setExcelFileName('');
    setExcelHeaders([]);
    setExcelRows([]);
  };

  const handleImportPdf = async () => {
    if (!pdfParsed.length) return;
    await onImportToDb(pdfParsed, 'PDF');
    setPdfParsed([]);
    setPdfText('');
    setPdfFileName('');
  };

  return (
    <section className="mt-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--orange)]">
            LEADS &amp; PIPELINE
          </p>
          <h2 className="mt-1 text-[clamp(22px,3.5vw,30px)] font-black">Customers &amp; Leads</h2>
        </div>
        {canAddLead && (
          <button
            type="button"
            onClick={() => setShowAddForm(!showAddForm)}
            className="btn bg-[var(--orange)] text-white"
          >
            <Add sx={{ fontSize: 18 }} /> {showAddForm ? 'Close Form' : 'Add New Customer'}
          </button>
        )}
      </div>

      {canAddLead && (
        <div className="card mt-4 p-4 sm:p-5">
          <h3 className="font-black">Add Lead — 3 Options</h3>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Manual adds one lead. Excel and PDF imports add rows to the Leads Storage with a source badge.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(['Manual', 'Excel', 'PDF'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setAddMode(m);
                  if (m === 'Manual') setShowAddForm(true);
                }}
                className={`chip border px-4 py-2 cursor-pointer ${
                  addMode === m ? 'bg-[var(--navy)] text-white' : ''
                }`}
                style={{ borderColor: 'var(--line)' }}
              >
                {m === 'Manual' ? 'Manual Add' : m === 'Excel' ? 'Import Excel' : 'Import PDF'}
              </button>
            ))}
          </div>

          {addMode === 'Manual' && (
            <p className="mt-3 text-sm text-[var(--muted)]">
              Use the Manual Add form below. It includes Email, and manual leads also appear in the Leads
              Storage with a Manual badge.
            </p>
          )}

          {addMode === 'Excel' && (
            <div className="mt-4">
              <input
                ref={excelInputRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                aria-label="Choose Excel file"
                onChange={(e) => {
                  handleExcelPick(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => excelInputRef.current?.click()}
                className="btn bg-[var(--orange)] text-white"
              >
                <TableChart sx={{ fontSize: 17 }} /> Choose Excel / CSV File
              </button>
              {excelFileName && (
                <p className="mt-2 text-sm font-bold [overflow-wrap:anywhere]">
                  {excelFileName} • {excelRows.length} rows ready
                </p>
              )}

              {excelHeaders.length > 0 && (
                <>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {(Object.keys(colMap) as Array<keyof typeof colMap>).map((field) => (
                      <div key={field}>
                        <label className="label">{field}</label>
                        <select
                          className="input"
                          value={colMap[field]}
                          onChange={(e) => setColMap({ ...colMap, [field]: Number(e.target.value) })}
                        >
                          {excelHeaders.map((h, idx) => (
                            <option key={idx} value={idx}>
                              {h || `Column ${idx + 1}`}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 overflow-hidden rounded-xl border" style={{ borderColor: 'var(--line)' }}>
                    <div className="scrollbar overflow-x-auto">
                      <table className="w-full min-w-[700px] text-left text-xs">
                        <thead style={{ background: 'var(--navy)', color: 'white' }}>
                          <tr>
                            {excelHeaders.slice(0, 6).map((h, i) => (
                              <th key={i} className="px-3 py-2">
                                {h || `Column ${i + 1}`}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {excelRows.slice(0, 10).map((r, rIdx) => (
                            <tr key={rIdx} className="border-t" style={{ borderColor: 'var(--line)' }}>
                              {r.slice(0, 6).map((c, cIdx) => (
                                <td key={cIdx} className="px-3 py-2 [overflow-wrap:anywhere]">
                                  {c}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-[var(--muted)]">
                    Preview: first 10 rows. Column mapping above is applied to all rows on Import All.
                  </p>
                  <button
                    type="button"
                    onClick={handleImportExcel}
                    className="btn mt-3 bg-[var(--navy)] text-white"
                  >
                    Import All ({excelRows.length})
                  </button>
                </>
              )}
            </div>
          )}

          {addMode === 'PDF' && (
            <div className="mt-4">
              <p className="rounded-xl bg-[var(--amber)] p-3 text-sm leading-6">
                PDF text will be parsed — paste or upload PDF with Company, Contact, Phone, Email lines. Choose
                a PDF file to record its name, then paste the copied text below.
              </p>
              <input
                ref={pdfInputRef}
                type="file"
                accept=".pdf"
                className="hidden"
                aria-label="Choose PDF file"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setPdfFileName(f.name);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                className="btn mt-3 bg-[var(--bg)]"
              >
                <Description sx={{ fontSize: 17 }} /> Choose PDF File
              </button>
              {pdfFileName && (
                <p className="mt-2 text-sm font-bold [overflow-wrap:anywhere]">{pdfFileName}</p>
              )}

              <label className="label mt-4">Paste PDF-Extracted Text</label>
              <textarea
                className="input min-h-[140px]"
                value={pdfText}
                onChange={(e) => setPdfText(e.target.value)}
                placeholder={`Company: Example Pvt Ltd\nContact: Priya Sharma\nPhone: 9876543210\nEmail: priya@example.com`}
              />
              <button
                type="button"
                onClick={() => {
                  const parsed = parsePdfLeadsText(pdfText);
                  setPdfParsed(parsed);
                  if (!parsed.length) {
                    onNotify('No leads found in the pasted text. Use Company, Contact, Phone and Email lines.');
                  } else {
                    onNotify(`${parsed.length} lead(s) parsed. Review the preview, then Import.`);
                  }
                }}
                className="btn mt-3 bg-[var(--navy)] text-white"
              >
                Parse
              </button>
              {pdfParsed.length > 0 && (
                <>
                  <div className="mt-3 space-y-2">
                    {pdfParsed.slice(0, 10).map((row, idx) => (
                      <div key={idx} className="rounded-xl bg-[var(--bg)] p-3 text-sm">
                        <b className="[overflow-wrap:anywhere]">{row.company}</b> •{' '}
                        <span className="[overflow-wrap:anywhere]">
                          {row.contact} • {row.phone} • {row.email}
                        </span>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleImportPdf}
                    className="btn mt-3 bg-[var(--orange)] text-white"
                  >
                    Import {pdfParsed.length} PDF Lead(s)
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {showAddForm && canAddLead && (
        <div className="card mt-4 p-4 sm:p-5">
          <h3 className="font-black">New Lead Form</h3>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Deal ID is generated automatically: Next ID is <b>{nextDealCode}</b>.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="label">Customer Name *</label>
              <input
                className="input"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Full name"
              />
            </div>
            <div>
              <label className="label">Phone / WhatsApp *</label>
              <input
                className="input"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="Phone number"
              />
            </div>
            <div>
              <label className="label">Company / Business *</label>
              <input
                className="input"
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
                placeholder="Company • City"
              />
            </div>
            <div>
              <label className="label">Email</label>
              <input
                className="input"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="client@company.com"
              />
            </div>
            <div>
              <label className="label">Requirement</label>
              <select
                className="input"
                value={form.requirement}
                onChange={(e) => setForm({ ...form, requirement: e.target.value })}
              >
                <option>Website</option>
                <option>App</option>
                <option>Billing Software</option>
                <option>CRM</option>
                <option>Logo</option>
                <option>Digital Marketing</option>
              </select>
            </div>
            <div>
              <label className="label">Estimated Amount ₹</label>
              <input
                className="input"
                type="number"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="Amount"
              />
            </div>
            <div>
              <label className="label">Source</label>
              <select
                className="input"
                value={form.source}
                onChange={(e) => setForm({ ...form, source: e.target.value })}
              >
                <option>WhatsApp</option>
                <option>Instagram</option>
                <option>Referral</option>
                <option>Google</option>
                <option>Walk-in</option>
              </select>
            </div>
            <div>
              <label className="label">Assign to Sales Executive</label>
              <select
                className="input"
                value={form.executive}
                onChange={(e) => setForm({ ...form, executive: e.target.value })}
              >
                <option value="">Select executive</option>
                {assignableUsers.map((u) => (
                  <option key={u.id} value={u.name}>
                    {u.name} • {u.role}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <button type="button" onClick={handleSaveManual} className="btn bg-[var(--navy)] text-white">
              Save Lead
            </button>
          </div>
        </div>
      )}

      <div className="mt-3 grid gap-2 md:grid-cols-[1fr_150px_180px_auto]">
        <label className="relative block">
          <Search className="absolute left-3 top-3 text-[var(--muted)]" sx={{ fontSize: 18 }} />
          <input
            className="input !pl-10"
            placeholder="Name, company, Deal ID, phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select className="input" value={execFilter} onChange={(e) => setExecFilter(e.target.value)}>
          <option value="All">All Executives</option>
          {executives.map((ex) => (
            <option key={ex} value={ex}>
              {ex}
            </option>
          ))}
        </select>
        <select className="input" value={stageFilter} onChange={(e) => setStageFilter(e.target.value)}>
          <option value="All">All Stages</option>
          {LEAD_STAGES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setShowAdvFilter(true)}
          className="btn bg-[var(--navy)] text-white"
        >
          <FilterList sx={{ fontSize: 17 }} /> Advanced Filter
          {Object.values(advFilter).some((v) => v && v !== 'All') && (
            <span className="ml-1 rounded-full bg-[var(--orange)] px-1.5 text-[10px] font-black">
              {Object.values(advFilter).filter((v) => v && v !== 'All').length}
            </span>
          )}
        </button>
      </div>

      {selectedIds.size > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border p-3" style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}>
          <span className="text-sm font-bold">{selectedIds.size} selected</span>
          <select
            className="input w-auto"
            defaultValue=""
            onChange={async (e) => {
              const status = e.target.value;
              if (!status) return;
              for (const id of selectedIds) {
                await onChangeLeadStage(id, status);
              }
              setSelectedIds(new Set());
              e.target.value = '';
            }}
          >
            <option value="">Change Stage...</option>
            {LEAD_STAGES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={async () => {
              const ids = Array.from(selectedIds);
              await onBulkDeleteLeads(ids);
              setSelectedIds(new Set());
            }}
            className="btn bg-[var(--danger)] text-white"
          >
            Delete Selected
          </button>
          <button
            type="button"
            onClick={() => {
              const rows = leads.filter((l) => selectedIds.has(l.id));
              const header = ['Deal ID', 'Name', 'Company', 'Phone', 'Email', 'Status', 'Executive', 'Amount'];
              const csv = [header.join(','), ...rows.map((r) => [r.id, r.name, r.company, r.phone, r.email || '', r.status, r.executive, r.amount].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))].join('\n');
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'leads-selected.csv';
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="btn bg-[var(--navy)] text-white"
          >
            Download XLS/CSV
          </button>
          <button type="button" onClick={() => setSelectedIds(new Set())} className="btn bg-[var(--surface)] border" style={{ borderColor: 'var(--line)' }}>
            Clear
          </button>
        </div>
      )}

      <div
        className="mt-3 overflow-hidden rounded-[20px] border"
        style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}
      >
        <div className="scrollbar overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead style={{ background: 'var(--navy)', color: 'white' }}>
              <tr>
                <th className="px-4 py-3">
                  <input
                    type="checkbox"
                    checked={pagedLeads.length > 0 && pagedLeads.every((l) => selectedIds.has(l.id))}
                    onChange={(e) => {
                      const next = new Set(selectedIds);
                      if (e.target.checked) pagedLeads.forEach((l) => next.add(l.id));
                      else pagedLeads.forEach((l) => next.delete(l.id));
                      setSelectedIds(next);
                    }}
                  />
                </th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Requirement</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Executive</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Progress</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {pagedLeads.map((lead) => (
                <tr key={lead.id} className="border-t" style={{ borderColor: 'var(--line)' }}>
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(lead.id)}
                      onChange={(e) => {
                        const next = new Set(selectedIds);
                        if (e.target.checked) next.add(lead.id);
                        else next.delete(lead.id);
                        setSelectedIds(next);
                      }}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <b className="[overflow-wrap:anywhere]">{lead.name}</b>
                    <div className="text-xs text-[var(--muted)] [overflow-wrap:anywhere]">
                      {lead.company}
                      <br />
                      {lead.id} • {lead.phone}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {lead.requirement}
                    <div className="text-xs text-[var(--muted)]">{lead.source}</div>
                  </td>
                  <td className="px-4 py-3 font-black">{formatINR(lead.amount)}</td>
                  <td className="px-4 py-3">{lead.executive}</td>
                  <td className="px-4 py-3">
                    <select
                      className="input !py-2 !px-3 text-xs font-extrabold"
                      value={lead.status}
                      style={{ color: stageColor(lead.status) }}
                      onChange={(e) => onChangeLeadStage(lead.id, e.target.value)}
                    >
                      {LEAD_STAGES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-24 rounded-full bg-[var(--line)] overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[var(--blue)] to-[var(--orange)]"
                          style={{ width: `${lead.progress}%` }}
                        />
                      </div>
                      <span className="text-xs font-black">{lead.progress}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => onSelectLead(lead)}
                      className="btn bg-[var(--navy)] text-white !py-2 !px-3 !min-h-0 text-xs"
                    >
                      Details
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-[var(--muted)]">
                    No matching leads yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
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
              <button
                type="button"
                onClick={() => setShowAdvFilter(false)}
                className="rounded-lg border p-1.5 cursor-pointer"
                style={{ borderColor: 'var(--line)' }}
              >
                <Close sx={{ fontSize: 16 }} />
              </button>
            </div>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Filter leads by date, name, mail, phone and more. Leave blank to ignore.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="label">Date From (ETA / Remark)</label>
                <input
                  type="date"
                  className="input"
                  value={advFilter.dateFrom}
                  onChange={(e) => setAdvFilter({ ...advFilter, dateFrom: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Date To (ETA / Remark)</label>
                <input
                  type="date"
                  className="input"
                  value={advFilter.dateTo}
                  onChange={(e) => setAdvFilter({ ...advFilter, dateTo: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Name</label>
                <input
                  className="input"
                  value={advFilter.name}
                  onChange={(e) => setAdvFilter({ ...advFilter, name: e.target.value })}
                  placeholder="Customer name"
                />
              </div>
              <div>
                <label className="label">Company</label>
                <input
                  className="input"
                  value={advFilter.company}
                  onChange={(e) => setAdvFilter({ ...advFilter, company: e.target.value })}
                  placeholder="Company"
                />
              </div>
              <div>
                <label className="label">Email / Mail</label>
                <input
                  className="input"
                  value={advFilter.email}
                  onChange={(e) => setAdvFilter({ ...advFilter, email: e.target.value })}
                  placeholder="Email address"
                />
              </div>
              <div>
                <label className="label">Phone</label>
                <input
                  className="input"
                  value={advFilter.phone}
                  onChange={(e) => setAdvFilter({ ...advFilter, phone: e.target.value })}
                  placeholder="Phone number"
                />
              </div>
              <div>
                <label className="label">Executive</label>
                <select
                  className="input"
                  value={advFilter.executive}
                  onChange={(e) => setAdvFilter({ ...advFilter, executive: e.target.value })}
                >
                  <option value="">All Executives</option>
                  {executives.map((ex) => (
                    <option key={ex} value={ex}>
                      {ex}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Status</label>
                <select
                  className="input"
                  value={advFilter.status}
                  onChange={(e) => setAdvFilter({ ...advFilter, status: e.target.value })}
                >
                  <option value="All">All Stages</option>
                  {LEAD_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Requirement</label>
                <select
                  className="input"
                  value={advFilter.requirement}
                  onChange={(e) => setAdvFilter({ ...advFilter, requirement: e.target.value })}
                >
                  <option value="All">All</option>
                  {['Website', 'App', 'Billing Software', 'CRM', 'Logo', 'Digital Marketing'].map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Source</label>
                <select
                  className="input"
                  value={advFilter.source}
                  onChange={(e) => setAdvFilter({ ...advFilter, source: e.target.value })}
                >
                  <option value="All">All</option>
                  {['WhatsApp', 'Instagram', 'Referral', 'Google', 'Walk-in'].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Min Amount ₹</label>
                <input
                  type="number"
                  className="input"
                  value={advFilter.minAmount}
                  onChange={(e) => setAdvFilter({ ...advFilter, minAmount: e.target.value })}
                  placeholder="0"
                />
              </div>
              <div>
                <label className="label">Max Amount ₹</label>
                <input
                  type="number"
                  className="input"
                  value={advFilter.maxAmount}
                  onChange={(e) => setAdvFilter({ ...advFilter, maxAmount: e.target.value })}
                  placeholder="Any"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() =>
                  setAdvFilter({
                    dateFrom: '',
                    dateTo: '',
                    name: '',
                    company: '',
                    email: '',
                    phone: '',
                    executive: '',
                    status: 'All',
                    requirement: 'All',
                    source: 'All',
                    minAmount: '',
                    maxAmount: '',
                  })
                }
                className="btn bg-[var(--surface)] border"
                style={{ borderColor: 'var(--line)' }}
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setShowAdvFilter(false)}
                className="btn bg-[var(--orange)] text-white"
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}

      <Pagination total={filtered.length} page={page} onPageChange={setPage} />
    </section>
  );
};

