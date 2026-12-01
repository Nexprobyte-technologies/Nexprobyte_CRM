import React, { useMemo, useRef, useState } from 'react';
import { Chat, Phone, Search, Upload, FilterList, Close } from '@mui/icons-material';
import type { DbLeadRow } from '../types/crm';
import { normalizeIndianPhone, parseCsvText } from '../utils/crm';

interface LeadsDatabaseViewProps {
  dbLeads: DbLeadRow[];
  dbFileName: string;
  dbTotal: number;
  convertedDb: Record<string, string>;
  onImportCsvRows: (rows: DbLeadRow[], fileName: string, total: number) => Promise<void>;
  onConvertRow: (idx: number) => Promise<void>;
  onBulkDeleteDbLeads: (indices: number[]) => Promise<void>;
  onNotify: (msg: string) => void;
}

export const LeadsDatabaseView: React.FC<LeadsDatabaseViewProps> = ({
  dbLeads,
  dbFileName,
  dbTotal,
  convertedDb,
  onImportCsvRows,
  onConvertRow,
  onBulkDeleteDbLeads,
  onNotify,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('All');
  const [cityFilter, setCityFilter] = useState('');
  const [page, setPage] = useState(1);
  const [selectedIdx, setSelectedIdx] = useState<Set<number>>(new Set());
  const [showAdvFilter, setShowAdvFilter] = useState(false);
  const [advFilter, setAdvFilter] = useState({
    company: '',
    contact: '',
    email: '',
    phone: '',
    city: '',
    state: '',
    origin: 'All',
  });
  const [importing, setImporting] = useState(false);
  const [progressCount, setProgressCount] = useState(0);
  const [parseError, setParseError] = useState('');

  const states = useMemo(
    () =>
      Array.from(new Set(dbLeads.map((r) => r.state).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [dbLeads]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const c = cityFilter.trim().toLowerCase();
    const a = advFilter;
    return dbLeads
      .map((row, idx) => ({ ...row, _idx: idx }))
      .filter((r) => {
        if (!(stateFilter === 'All' || r.state === stateFilter)) return false;
        if (c && !r.city.toLowerCase().includes(c)) return false;
        if (q && !`${r.company} ${r.contact} ${r.city} ${r.phone} ${r.email}`.toLowerCase().includes(q))
          return false;
        if (a.company.trim() && !r.company.toLowerCase().includes(a.company.trim().toLowerCase()))
          return false;
        if (a.contact.trim() && !r.contact.toLowerCase().includes(a.contact.trim().toLowerCase()))
          return false;
        if (a.email.trim() && !r.email.toLowerCase().includes(a.email.trim().toLowerCase())) return false;
        if (a.phone.trim() && !r.phone.includes(a.phone.trim())) return false;
        if (a.city.trim() && !r.city.toLowerCase().includes(a.city.trim().toLowerCase())) return false;
        if (a.state.trim() && !r.state.toLowerCase().includes(a.state.trim().toLowerCase())) return false;
        if (a.origin !== 'All' && (r.origin || 'CSV') !== a.origin) return false;
        return true;
      });
  }, [dbLeads, search, stateFilter, cityFilter, advFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / 10));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * 10, safePage * 10);

  const handleFileChange = async (file?: File) => {
    if (!file) return;
    setParseError('');
    setImporting(true);
    setProgressCount(0);
    setPage(1);

    try {
      const text = await file.text();
      const rows = parseCsvText(text);
      if (rows.length < 2) {
        setParseError('This CSV file has no data rows. Please upload Nexprobyte_Leads_Cleaned.csv.');
        setImporting(false);
        return;
      }

      const headers = rows[0].map((h) => h.trim().toLowerCase());
      const findCol = (names: string[], fallback: number) => {
        for (const n of names) {
          const i = headers.indexOf(n);
          if (i >= 0) return i;
        }
        return fallback;
      };

      const cols = {
        company: findCol(['company name', 'company'], 0),
        contact: findCol(['contact name', 'contact', 'name'], 1),
        designation: findCol(['designation'], 2),
        email: findCol(['email'], 3),
        phone: findCol(['phone'], 4),
        alt: findCol(['alternate phone', 'alt phone', 'alternatephone'], 5),
        city: findCol(['city'], 6),
        state: findCol(['state'], 7),
        pincode: findCol(['pincode', 'pin code', 'pin'], 8),
        website: findCol(['website'], 9),
      };

      const dataRows = rows.slice(1);
      const parsed: DbLeadRow[] = [];
      for (let i = 0; i < dataRows.length; i++) {
        const row = dataRows[i];
        const cell = (idx: number) => (row[idx] || '').trim();
        parsed.push({
          company: cell(cols.company),
          contact: cell(cols.contact),
          designation: cell(cols.designation),
          email: cell(cols.email),
          phone: cell(cols.phone),
          alternatePhone: cell(cols.alt),
          city: cell(cols.city),
          state: cell(cols.state),
          pincode: cell(cols.pincode),
          website: cell(cols.website),
          origin: 'CSV',
        });
        if (i % 1500 === 0) setProgressCount(i);
      }
      setProgressCount(parsed.length);
      await onImportCsvRows(parsed, file.name, parsed.length);
      onNotify(`Loaded ${parsed.length.toLocaleString('en-IN')} rows from ${file.name}.`);
    } catch {
      setParseError('Could not read this CSV file. Please try again with Nexprobyte_Leads_Cleaned.csv.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <section className="mt-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--orange)]">
            BULK PROSPECT DATA
          </p>
          <h2 className="mt-1 text-[clamp(22px,3.5vw,30px)] font-black">Leads Storage</h2>
        </div>
        <div>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            aria-label="Import Leads CSV"
            onChange={(e) => {
              handleFileChange(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={importing}
            className="btn bg-[var(--orange)] text-white disabled:opacity-50"
          >
            <Upload sx={{ fontSize: 17 }} /> {importing ? 'Importing...' : 'Import Nexprobyte_Leads_Cleaned.csv'}
          </button>
        </div>
      </div>

      {importing && (
        <div className="card mt-4 p-4 text-sm font-bold" style={{ color: 'var(--navy)' }}>
          Parsing CSV rows... {progressCount.toLocaleString('en-IN')}
          {dbTotal ? ` / ${dbTotal.toLocaleString('en-IN')}` : ''}
        </div>
      )}

      {parseError && (
        <div className="mt-4 rounded-2xl bg-[var(--danger-soft)] p-4 text-sm font-bold text-[var(--danger)]">
          {parseError}
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card p-4">
          <p className="label">Total Rows</p>
          <p className="text-2xl font-black">{dbLeads.length.toLocaleString('en-IN')}</p>
        </div>
        <div className="card p-4">
          <p className="label">Matching Rows</p>
          <p className="text-2xl font-black">{filtered.length.toLocaleString('en-IN')}</p>
        </div>
        <div className="card p-4">
          <p className="label">Converted to CRM</p>
          <p className="text-2xl font-black text-[var(--success)]">
            {Object.keys(convertedDb).length.toLocaleString('en-IN')}
          </p>
        </div>
        <div className="card p-4">
          <p className="label">Source File</p>
          <p className="truncate text-sm font-extrabold">{dbFileName || 'Not imported yet'}</p>
        </div>
      </div>

      <div className="mt-4 grid gap-2 md:grid-cols-[220px_140px_140px_auto]">
        <label className="relative block">
          <Search className="absolute left-3 top-3 text-[var(--muted)]" sx={{ fontSize: 18 }} />
          <input
            className="input !pl-10"
            placeholder="Search company, contact, phone, email, city..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <select
          className="input"
          value={stateFilter}
          onChange={(e) => {
            setStateFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="All">All States</option>
          {states.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
        <input
          className="input"
          placeholder="Filter by City..."
          value={cityFilter}
          onChange={(e) => {
            setCityFilter(e.target.value);
            setPage(1);
          }}
        />
      </div>
      <button
        type="button"
        onClick={() => setShowAdvFilter(true)}
        className="btn bg-[var(--navy)] text-white"
      >
        <FilterList sx={{ fontSize: 17 }} /> Advanced Filter
      </button>

      {selectedIdx.size > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border p-3" style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}>
          <span className="text-sm font-bold">{selectedIdx.size} selected</span>
          <button
            type="button"
            onClick={async () => {
              await onBulkDeleteDbLeads(Array.from(selectedIdx));
              setSelectedIdx(new Set());
            }}
            className="btn bg-[var(--danger)] text-white"
          >
            Delete Selected
          </button>
          <button
            type="button"
            onClick={() => {
              const rows = filtered.filter((r) => selectedIdx.has(r._idx!));
              const header = ['Company', 'Contact', 'Designation', 'Email', 'Phone', 'City', 'State', 'Origin'];
              const csv = [header.join(','), ...rows.map((r) => [r.company, r.contact, r.designation, r.email, r.phone, r.city, r.state, r.origin || 'CSV'].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))].join('\n');
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'leads-storage-selected.csv';
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="btn bg-[var(--navy)] text-white"
          >
            Download XLS/CSV
          </button>
          <button type="button" onClick={() => setSelectedIdx(new Set())} className="btn bg-[var(--surface)] border" style={{ borderColor: 'var(--line)' }}>
            Clear
          </button>
        </div>
      )}

      <div
        className="mt-4 overflow-hidden rounded-[20px] border"
        style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}
      >
        <div className="scrollbar overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead style={{ background: 'var(--navy)', color: 'white' }}>
              <tr>
                <th className="px-4 py-3">
                  <input
                    type="checkbox"
                    checked={pageRows.length > 0 && pageRows.every((r) => selectedIdx.has(r._idx!))}
                    onChange={(e) => {
                      const next = new Set(selectedIdx);
                      if (e.target.checked) pageRows.forEach((r) => next.add(r._idx!));
                      else pageRows.forEach((r) => next.delete(r._idx!));
                      setSelectedIdx(next);
                    }}
                  />
                </th>
                <th className="px-4 py-3">Company</th>
                <th className="px-4 py-3">Contact &amp; Designation</th>
                <th className="px-4 py-3">Phone &amp; Email</th>
                <th className="px-4 py-3">City / State</th>
                <th className="px-4 py-3">Origin</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((row) => {
                const key = String(row._idx);
                const convertedId = convertedDb[key];
                const cleanTel = (row.phone || '').replace(/\D/g, '');
                const waTel = normalizeIndianPhone(row.phone);

                return (
                  <tr key={key} className="border-t" style={{ borderColor: 'var(--line)' }}>
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIdx.has(row._idx!)}
                        onChange={(e) => {
                          const next = new Set(selectedIdx);
                          if (e.target.checked) next.add(row._idx!);
                          else next.delete(row._idx!);
                          setSelectedIdx(next);
                        }}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <b className="[overflow-wrap:anywhere]">{row.company || '—'}</b>
                      {row.website && (
                        <div className="text-xs text-[var(--muted)] [overflow-wrap:anywhere]">
                          {row.website}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold [overflow-wrap:anywhere]">{row.contact || '—'}</div>
                      <div className="text-xs text-[var(--muted)]">{row.designation || '—'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold">{row.phone || '—'}</div>
                      {row.alternatePhone && (
                        <div className="text-xs text-[var(--muted)]">Alt: {row.alternatePhone}</div>
                      )}
                      <div className="text-xs text-[var(--muted)] [overflow-wrap:anywhere]">
                        {row.email || '—'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {[row.city, row.state, row.pincode].filter(Boolean).join(', ') || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className="chip"
                        style={{
                          background: row.origin === 'Manual' ? 'var(--amber)' : 'var(--soft)',
                          color: row.origin === 'Manual' ? 'var(--orange)' : 'var(--navy)',
                        }}
                      >
                        {row.origin || 'CSV'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {convertedId ? (
                          <span className="chip bg-[var(--mint)] text-[var(--success)]">
                            Converted ({convertedId})
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onConvertRow(row._idx!)}
                            className="btn bg-[var(--navy)] text-white !py-2 !px-3 !min-h-0 text-xs"
                          >
                            Convert to Lead
                          </button>
                        )}
                        {cleanTel && (
                          <a
                            href={`tel:${cleanTel}`}
                            className="btn bg-[var(--bg)] !py-2 !px-3 !min-h-0 text-xs"
                          >
                            <Phone sx={{ fontSize: 14 }} /> Call
                          </a>
                        )}
                        {waTel && (
                          <a
                            href={`https://wa.me/${waTel}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn bg-[var(--whatsapp)] text-white !py-2 !px-3 !min-h-0 text-xs"
                          >
                            <Chat sx={{ fontSize: 14 }} /> WhatsApp
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {pageRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-[var(--muted)]">
                    No database rows yet. Import Nexprobyte_Leads_Cleaned.csv or add leads above.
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
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="label">Company</label>
                <input className="input" value={advFilter.company} onChange={(e) => setAdvFilter({ ...advFilter, company: e.target.value })} />
              </div>
              <div>
                <label className="label">Contact / Name</label>
                <input className="input" value={advFilter.contact} onChange={(e) => setAdvFilter({ ...advFilter, contact: e.target.value })} />
              </div>
              <div>
                <label className="label">Email / Mail</label>
                <input className="input" value={advFilter.email} onChange={(e) => setAdvFilter({ ...advFilter, email: e.target.value })} />
              </div>
              <div>
                <label className="label">Phone</label>
                <input className="input" value={advFilter.phone} onChange={(e) => setAdvFilter({ ...advFilter, phone: e.target.value })} />
              </div>
              <div>
                <label className="label">City</label>
                <input className="input" value={advFilter.city} onChange={(e) => setAdvFilter({ ...advFilter, city: e.target.value })} />
              </div>
              <div>
                <label className="label">State</label>
                <input className="input" value={advFilter.state} onChange={(e) => setAdvFilter({ ...advFilter, state: e.target.value })} />
              </div>
              <div>
                <label className="label">Origin</label>
                <select className="input" value={advFilter.origin} onChange={(e) => setAdvFilter({ ...advFilter, origin: e.target.value })}>
                  <option value="All">All</option>
                  <option value="CSV">CSV</option>
                  <option value="Manual">Manual</option>
                </select>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdvFilter({ company: '', contact: '', email: '', phone: '', city: '', state: '', origin: 'All' })}
                className="btn bg-[var(--surface)] border"
                style={{ borderColor: 'var(--line)' }}
              >
                Clear
              </button>
              <button type="button" onClick={() => setShowAdvFilter(false)} className="btn bg-[var(--orange)] text-white">
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between">
          <p className="text-xs font-bold text-[var(--muted)]">
            Page {safePage} of {totalPages}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="btn bg-[var(--surface)] border disabled:opacity-50"
              style={{ borderColor: 'var(--line)' }}
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="btn bg-[var(--navy)] text-white disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

