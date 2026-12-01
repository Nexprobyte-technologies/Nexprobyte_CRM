import { AttendanceRecord, DbLeadRow } from '../types/crm';

export const formatINR = (amount: number): string =>
  '₹' + (Number(amount) || 0).toLocaleString('en-IN');

export const stageColor = (status: string): string => {
  if (status === 'Delivered') return 'var(--success)';
  if (status === 'Client Approved' || status === 'Payment') return 'var(--orange)';
  if (status === 'Development' || status === 'Testing') return 'var(--blue)';
  return 'var(--navy)';
};

export const formatTime12 = (time24: string): string => {
  const [h, m] = time24.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${suffix}`;
};

export const timeToMinutes = (time?: string): number | null => {
  if (!time || !time.includes(':')) return null;
  const [h, m] = time.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
};

export const calcDurationMinutes = (start?: string, end?: string): number => {
  const s = timeToMinutes(start);
  const e = timeToMinutes(end);
  if (s === null || e === null) return 0;
  return Math.max(0, e - s);
};

export const formatMinutes = (mins: number): string => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
};

export const calcDailyHours = (record: AttendanceRecord) => {
  const total = calcDurationMinutes(record.checkIn, record.checkOut);
  const brk =
    calcDurationMinutes(record.tea1Start, record.tea1End) +
    calcDurationMinutes(record.lunchStart, record.lunchEnd) +
    calcDurationMinutes(record.tea2Start, record.tea2End);
  return { total, brk, net: Math.max(0, total - brk) };
};

export const getAttendanceStatus = (record: AttendanceRecord): string => {
  if (record.statusOverride) return record.statusOverride;
  if (record.markedAbsent) return 'Absent';
  if (!record.checkIn) return 'Absent';
  if (record.checkOut) {
    const { net } = calcDailyHours(record);
    if (net < 240) return 'Half Day';
  }
  return (timeToMinutes(record.checkIn) ?? 0) > 570 ? 'Late' : 'Present';
};

export const getAttendanceDelta = (actual?: string, scheduled?: string): string => {
  if (!actual || !scheduled) return '';
  const diff = (timeToMinutes(actual) ?? 0) - (timeToMinutes(scheduled) ?? 0);
  if (diff === 0) return 'On scheduled time';
  return diff > 0 ? `${diff} min late` : `${Math.abs(diff)} min early`;
};

export const formatMonthLabel = (month: string): string => {
  if (!month) return 'All Months';
  const d = new Date(`${month}-02T00:00:00`);
  if (Number.isNaN(d.getTime())) return month;
  return d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
};

export const getTodayDateStr = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const getCurrentTimeStr = (): string => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export const getCurrentMonthStr = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export const normalizeIndianPhone = (phone: string): string => {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length === 10) return '91' + digits;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  if (digits.length === 11 && digits.startsWith('0')) return '91' + digits.slice(1);
  return digits;
};

export const numberToIndianWords = (amount: number): string => {
  const num = Math.floor(Math.abs(amount));
  if (num === 0) return 'Zero';
  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const twoDigits = (n: number) =>
    n < 20 ? ones[n] : tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '');
  const threeDigits = (n: number) => {
    const h = Math.floor(n / 100);
    const rest = n % 100;
    return (h ? ones[h] + ' Hundred' + (rest ? ' ' : '') : '') + (rest ? twoDigits(rest) : '');
  };
  let out = '';
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const remainder = num % 1000;
  if (crore) out += threeDigits(crore) + ' Crore ';
  if (lakh) out += threeDigits(lakh) + ' Lakh ';
  if (thousand) out += threeDigits(thousand) + ' Thousand ';
  if (remainder) out += threeDigits(remainder);
  return out.trim();
};

export const downloadTextFile = (filename: string, content: string, mimeType: string): void => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const escapeCsvCell = (val: unknown): string =>
  `"${String(val ?? '').replace(/"/g, '""')}"`;

export const escapeHtml = (val: unknown): string =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const parseCsvText = (text: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      cell = '';
      rows.push(row);
      row = [];
    } else if (ch !== '\r') {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
};

export const parsePdfLeadsText = (text: string): DbLeadRow[] => {
  const blocks = text
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  const out: DbLeadRow[] = [];

  const parseBlock = (block: string) => {
    const lines = block
      .split(/\n|;/)
      .map((l) => l.trim())
      .filter(Boolean);
    let company = '';
    let contact = '';
    let phone = '';
    let email = '';
    let city = '';
    let website = '';
    let designation = '';
    const emailRe = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
    const phoneRe = /(\+?91[\s-]?)?[6-9]\d{9}/;

    lines.forEach((line, idx) => {
      const lower = line.toLowerCase();
      const valAfter = (prefix: string) =>
        line
          .slice(lower.indexOf(prefix) + prefix.length)
          .replace(/^[:\-–\s]+/, '')
          .trim();
      if (lower.startsWith('company')) company = valAfter('company');
      else if (lower.startsWith('contact') || lower.startsWith('name'))
        contact = valAfter(lower.startsWith('contact') ? 'contact' : 'name');
      else if (
        lower.startsWith('phone') ||
        lower.startsWith('mobile') ||
        lower.startsWith('contact no')
      )
        phone = valAfter('phone') || valAfter('mobile') || valAfter('contact no');
      else if (lower.startsWith('email')) email = valAfter('email');
      else if (lower.startsWith('city')) city = valAfter('city');
      else if (lower.startsWith('website')) website = valAfter('website');
      else if (lower.startsWith('designation')) designation = valAfter('designation');
      else {
        const em = line.match(emailRe);
        const ph = line.match(phoneRe);
        if (em && !email) email = em[0];
        if (ph && !phone) phone = ph[0];
        if (!company && idx === 0 && !em && !ph) company = line;
        else if (!contact && idx === 1 && !em && !ph) contact = line;
      }
    });

    if (company || contact || phone || email) {
      out.push({
        company: company || contact,
        contact: contact || company,
        designation,
        email,
        phone,
        alternatePhone: '',
        city,
        state: '',
        pincode: '',
        website,
        origin: 'PDF',
      });
    }
  };

  if (blocks.length > 1 || (blocks.length === 1 && blocks[0].split(/\n/).length > 2)) {
    blocks.forEach(parseBlock);
  } else {
    text
      .split(/\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .forEach((l) => {
        const parts = l.split(/[,|;]/).map((p) => p.trim());
        if (parts.length >= 2) parseBlock(parts.join('\n'));
      });
  }
  return out;
};
