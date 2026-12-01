import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  getEnvOwnerPasscode,
  hashPassword,
  signAuthToken,
  verifyAuthToken,
  verifyPassword,
} from './server/auth.ts';
import {
  createInitialStore,
  readStore,
  sanitizeUser,
  updateStore,
  type CrmStoreData,
  type StoredUser,
} from './server/store.ts';
import {
  DEV_STAGES,
  LEAD_STAGES,
  PUNCH_WINDOWS,
  getDefaultRolePermissions,
} from './src/constants/branding.ts';
import type {
  AttendanceRecord,
  BikeAllowanceEntry,
  ClaimBillEntry,
  CompanyAccountState,
  CrmBootstrapPayload,
  CustomRole,
  DbLeadRow,
  ExpansionEntry,
  IncomeEntry,
  InvestmentEntry,
  LeadRecord,
  PayslipRecord,
  PunchField,
  PurchaseEntry,
  RolePermissions,
} from './src/types/crm.ts';

interface AuthContext {
  user: StoredUser;
  store: CrmStoreData;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

const VALID_PUNCH_FIELDS = Object.keys(PUNCH_WINDOWS) as PunchField[];
const ACCOUNT_KINDS = ['expansion', 'income', 'investment', 'purchase', 'bike', 'claim'] as const;
type AccountKind = (typeof ACCOUNT_KINDS)[number];

function getRolePermissions(store: CrmStoreData, roleName: string): RolePermissions {
  const custom = store.customRoles.find((r) => r.name === roleName);
  if (custom) return custom.permissions;
  return getDefaultRolePermissions(roleName);
}

function cleanPhone(val: string): string {
  return (val || '').replace(/\s+/g, '');
}

function getTodayDateStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getCurrentTimeStr(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function nextDealId(leads: LeadRecord[]): string {
  let maxNum = leads.length;
  for (const lead of leads) {
    const match = /^NXB-2026-(\d+)$/i.exec(lead.id);
    if (match) {
      const n = Number(match[1]);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }
  }
  return `NXB-2026-${String(maxNum + 1).padStart(3, '0')}`;
}

function buildBootstrapPayload(store: CrmStoreData, currentUser: StoredUser): CrmBootstrapPayload {
  const isOwner = currentUser.role === 'Owner' || currentUser.role === 'Super Admin';
  const isCustomer = currentUser.role === 'Customer';
  const isDeveloper = currentUser.role === 'Developer';
  const isSalesExec = currentUser.role === 'Sales Executive';
  const perms = isOwner ? getDefaultRolePermissions('Owner') : getRolePermissions(store, currentUser.role);

  let visibleLeads = store.leads;
  if (isCustomer) {
    const userPhone = cleanPhone(currentUser.phone);
    const userEmailLower = currentUser.email.trim().toLowerCase();
    visibleLeads = store.leads.filter(
      (l) =>
        (userPhone && cleanPhone(l.phone) === userPhone) ||
        l.id.toLowerCase() === userEmailLower ||
        cleanPhone(l.phone) === cleanPhone(currentUser.email)
    );
  } else if (!isOwner) {
    if (isDeveloper && !perms.viewLeads) {
      visibleLeads = store.leads.filter((l) =>
        ['Handed to Development', 'Development', 'Testing', 'Delivered'].includes(l.status)
      );
    } else if (isSalesExec) {
      visibleLeads = store.leads.filter(
        (l) => l.executive === currentUser.name || l.executive === currentUser.email
      );
    } else if (!perms.viewLeads && !perms.viewDevBoard && !perms.viewPayments) {
      visibleLeads = [];
    }
  }

  const canSeeDb = isOwner || perms.viewLeadsDb || perms.addLeads;
  const visibleUsers = isCustomer ? [sanitizeUser(currentUser)] : store.users.map(sanitizeUser);

  const visibleAttendance = isCustomer
    ? []
    : isOwner || perms.attendance === 'All'
      ? store.attendance
      : perms.attendance === 'Own'
        ? store.attendance.filter((a) => a.userId === currentUser.id)
        : [];

  const visiblePending = isCustomer
    ? []
    : isOwner
      ? store.pendingApprovals
      : store.pendingApprovals.filter((p) => p.userId === currentUser.id);

  const visibleSalarySettings = isOwner
    ? store.salarySettings
    : currentUser.id in store.salarySettings
      ? { [currentUser.id]: store.salarySettings[currentUser.id] }
      : {};

  const visibleSalaryStatus: Record<string, string> = {};
  if (isOwner) {
    Object.assign(visibleSalaryStatus, store.salaryStatusMap);
  } else {
    for (const [k, v] of Object.entries(store.salaryStatusMap)) {
      if (k.startsWith(`${currentUser.id}_`)) {
        visibleSalaryStatus[k] = v;
      }
    }
  }

  const visiblePayslips = isCustomer
    ? []
    : isOwner
      ? store.payslips
      : store.payslips.filter((p) => p.userId === currentUser.id);

  const emptyAccount: CompanyAccountState = {
    expansion: [],
    income: [],
    investment: [],
    purchase: [],
    bike: [],
    claim: [],
  };

  return {
    user: sanitizeUser(currentUser),
    users: visibleUsers,
    customRoles: store.customRoles,
    leads: visibleLeads,
    dbLeads: canSeeDb ? store.dbLeads : [],
    dbFileName: canSeeDb ? store.dbFileName : '',
    dbTotal: canSeeDb ? store.dbTotal : 0,
    convertedDb: canSeeDb ? store.convertedDb : {},
    attendance: visibleAttendance,
    pendingApprovals: visiblePending,
    salarySettings: visibleSalarySettings,
    salaryStatusMap: visibleSalaryStatus,
    payslips: visiblePayslips,
    company: store.company,
    companyAccount: isOwner ? store.companyAccount : emptyAccount,
  };
}

async function resolveUserFromToken(userId: string, store: CrmStoreData): Promise<StoredUser | null> {
  if (userId.startsWith('CUST-')) {
    const dealId = userId.slice(5);
    const matchedLead = store.leads.find((l) => l.id === dealId);
    if (!matchedLead) return null;
    return {
      id: userId,
      name: matchedLead.name,
      email: matchedLead.id,
      passwordHash: null,
      role: 'Customer',
      phone: matchedLead.phone,
      active: true,
      created: 'Customer Access',
    };
  }
  const found = store.users.find((u) => u.id === userId);
  if (!found || !found.active) return null;
  return found;
}

async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = header.slice(7).trim();
  const payload = verifyAuthToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  const store = await readStore();
  const user = await resolveUserFromToken(payload.userId, store);
  if (!user) {
    res.status(401).json({ error: 'User account is unavailable or deactivated.' });
    return;
  }
  req.auth = { user, store };
  next();
}

function requireOwner(req: Request, res: Response, next: NextFunction) {
  if (!req.auth || (req.auth.user.role !== 'Owner' && req.auth.user.role !== 'Super Admin')) {
    res.status(403).json({ error: 'Owner permission required for this action.' });
    return;
  }
  next();
}

function isValidDateStr(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

function isValidTimeStr(s: unknown): s is string {
  return typeof s === 'string' && /^\d{2}:\d{2}$/.test(s);
}

function isValidMonthStr(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}-\d{2}$/.test(s);
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/auth/status', async (_req, res) => {
    const store = await readStore();
    const owner = store.users.find((u) => u.id === 'USR-OWNER');
    const hasEnvPasscode = Boolean(getEnvOwnerPasscode());
    const ownerClaimed = Boolean(hasEnvPasscode || owner?.passwordHash);
    res.json({
      ownerClaimed,
      hasEnvPasscode,
      roles: ['Owner', 'Super Admin', 'Sales Executive', 'Developer', 'Customer', ...store.customRoles.map((r) => r.name)],
    });
  });

  app.post('/api/auth/claim-owner', async (req, res) => {
    const { password, email, phone, name } = req.body ?? {};
    if (getEnvOwnerPasscode()) {
      res.status(403).json({ error: 'Owner passcode is configured by server environment.' });
      return;
    }
    if (typeof password !== 'string' || password.trim().length < 6) {
      res.status(400).json({ error: 'Owner password must be at least 6 characters.' });
      return;
    }

    const store = await readStore();
    const existingOwner = store.users.find((u) => u.id === 'USR-OWNER');
    if (existingOwner?.passwordHash) {
      res.status(409).json({ error: 'Owner password is already configured. Please sign in.' });
      return;
    }

    let ownerAccount!: StoredUser;
    const updatedStore = await updateStore((draft) => {
      const target = draft.users.find((u) => u.id === 'USR-OWNER');
      const hashed = hashPassword(password.trim());
      if (target) {
        target.passwordHash = hashed;
        if (typeof email === 'string' && email.trim()) target.email = email.trim();
        if (typeof phone === 'string' && phone.trim()) target.phone = phone.trim();
        if (typeof name === 'string' && name.trim()) target.name = name.trim();
        ownerAccount = { ...target };
      }
    });

    const token = signAuthToken(ownerAccount.id, ownerAccount.role);
    res.json({
      token,
      bootstrap: buildBootstrapPayload(updatedStore, ownerAccount),
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    const { identifier, password, role } = req.body ?? {};
    if (typeof identifier !== 'string' || !identifier.trim() || typeof password !== 'string' || !password) {
      res.status(400).json({ error: 'Please enter both Email/Username/Phone and Password/Deal ID.' });
      return;
    }
    const selectedRole = typeof role === 'string' && role.trim() ? role.trim() : 'Owner';
    const idTrim = identifier.trim();
    const idLower = idTrim.toLowerCase();
    const idPhone = cleanPhone(idTrim);

    const store = await readStore();

    if (selectedRole === 'Customer') {
      const matchedLead = store.leads.find(
        (l) =>
          (cleanPhone(l.phone) === idPhone || l.phone.trim().toLowerCase() === idLower) &&
          l.id.trim().toLowerCase() === password.trim().toLowerCase()
      );
      if (matchedLead) {
        const virtualCustomer: StoredUser = {
          id: `CUST-${matchedLead.id}`,
          name: matchedLead.name,
          email: matchedLead.id,
          passwordHash: null,
          role: 'Customer',
          phone: matchedLead.phone,
          active: true,
          created: 'Customer Tracking',
        };
        const token = signAuthToken(virtualCustomer.id, 'Customer');
        res.json({ token, bootstrap: buildBootstrapPayload(store, virtualCustomer) });
        return;
      }

      const custUser = store.users.find(
        (u) =>
          u.role === 'Customer' &&
          (u.email.toLowerCase() === idLower || (idPhone && cleanPhone(u.phone) === idPhone))
      );
      if (custUser) {
        if (!custUser.active) {
          res.status(403).json({ error: 'Account is deactivated. Contact Owner.' });
          return;
        }
        if (custUser.passwordHash && verifyPassword(password, custUser.passwordHash)) {
          const token = signAuthToken(custUser.id, custUser.role);
          res.json({ token, bootstrap: buildBootstrapPayload(store, custUser) });
          return;
        }
      }
      res.status(401).json({ error: 'Invalid Customer Phone + Deal ID or Customer credentials.' });
      return;
    }

    if (selectedRole === 'Owner') {
      const owner = store.users.find((u) => u.id === 'USR-OWNER' || u.role === 'Owner');
      if (!owner) {
        res.status(500).json({ error: 'Owner profile missing.' });
        return;
      }
      const envPass = getEnvOwnerPasscode();
      if (!envPass && !owner.passwordHash) {
        res.status(403).json({
          code: 'OWNER_UNCLAIMED',
          error: 'First-run setup required: configure the Owner password first.',
        });
        return;
      }
      const idMatchesOwner =
        owner.email.toLowerCase() === idLower ||
        owner.name.toLowerCase() === idLower ||
        idLower === 'owner' ||
        idLower === 'admin' ||
        (idPhone && cleanPhone(owner.phone) === idPhone);

      if (!idMatchesOwner) {
        res.status(401).json({ error: 'Incorrect Owner email/username.' });
        return;
      }
      const passOk = envPass
        ? password === envPass || (owner.passwordHash ? verifyPassword(password, owner.passwordHash) : false)
        : Boolean(owner.passwordHash && verifyPassword(password, owner.passwordHash));

      if (!passOk) {
        res.status(401).json({ error: 'Incorrect password for Owner.' });
        return;
      }
      const token = signAuthToken(owner.id, owner.role);
      res.json({ token, bootstrap: buildBootstrapPayload(store, owner) });
      return;
    }

    const matchedUser = store.users.find(
      (u) =>
        u.role === selectedRole &&
        (u.email.toLowerCase() === idLower ||
          u.name.toLowerCase() === idLower ||
          (idPhone && cleanPhone(u.phone) === idPhone))
    );
    if (!matchedUser) {
      res.status(401).json({ error: `No ${selectedRole} user found matching that email/username.` });
      return;
    }
    if (!matchedUser.active) {
      res.status(403).json({ error: 'This account is deactivated. Contact Owner.' });
      return;
    }
    if (!matchedUser.passwordHash || !verifyPassword(password, matchedUser.passwordHash)) {
      res.status(401).json({ error: 'Incorrect password.' });
      return;
    }

    const token = signAuthToken(matchedUser.id, matchedUser.role);
    res.json({ token, bootstrap: buildBootstrapPayload(store, matchedUser) });
  });

  app.get('/api/crm/bootstrap', requireAuth, (req, res) => {
    const { store, user } = req.auth!;
    res.json(buildBootstrapPayload(store, user));
  });

  // --- LEADS ---
  app.post('/api/crm/leads', requireAuth, async (req, res) => {
    const { user, store } = req.auth!;
    const perms = getRolePermissions(store, user.role);
    if (user.role !== 'Owner' && !perms.addLeads) {
      res.status(403).json({ error: 'You do not have permission to add leads.' });
      return;
    }
    const { name, phone, company, email, requirement, amount, source, executive } = req.body ?? {};
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      typeof phone !== 'string' ||
      !phone.trim() ||
      typeof company !== 'string' ||
      !company.trim()
    ) {
      res.status(400).json({ error: 'Customer Name, Phone / WhatsApp, and Company are required.' });
      return;
    }

    let createdLead!: LeadRecord;
    const nextStore = await updateStore((draft) => {
      const id = nextDealId(draft.leads);
      createdLead = {
        id,
        name: name.trim(),
        phone: phone.trim(),
        company: company.trim(),
        email: typeof email === 'string' ? email.trim() : '',
        requirement: typeof requirement === 'string' && requirement.trim() ? requirement.trim() : 'Website',
        amount: Math.max(0, Number(amount) || 0),
        source: typeof source === 'string' && source.trim() ? source.trim() : 'WhatsApp',
        executive:
          typeof executive === 'string' && executive.trim() ? executive.trim() : user.name || 'Unassigned',
        status: 'New Lead',
        progress: 5,
        remarks: [],
        paymentType: 'Advance',
        paymentStatus: 'Not Started',
        devStage: 'To Do',
        eta: '—',
        devRemark: '',
      };
      draft.leads.unshift(createdLead);

      const dbRow: DbLeadRow = {
        company: createdLead.company,
        contact: createdLead.name,
        designation: '',
        email: createdLead.email || '',
        phone: createdLead.phone,
        alternatePhone: '',
        city: '',
        state: '',
        pincode: '',
        website: '',
        origin: 'Manual',
      };
      draft.dbLeads.unshift(dbRow);
      draft.dbTotal = draft.dbLeads.length;
    });

    res.json({ lead: createdLead, bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  app.patch('/api/crm/leads/:id', requireAuth, async (req, res) => {
    const { user, store } = req.auth!;
    if (user.role === 'Customer') {
      res.status(403).json({ error: 'Customers cannot modify pipeline leads.' });
      return;
    }
    const leadId = req.params.id;
    const existing = store.leads.find((l) => l.id === leadId);
    if (!existing) {
      res.status(404).json({ error: 'Lead not found.' });
      return;
    }
    if (user.role === 'Sales Executive' && existing.executive !== user.name && existing.executive !== user.email) {
      res.status(403).json({ error: 'You can only update leads assigned to you.' });
      return;
    }

    const patch = req.body ?? {};
    if (patch.status === 'Handed to Development' || patch.devStage) {
      const targetPayStatus = typeof patch.paymentStatus === 'string' ? patch.paymentStatus : existing.paymentStatus;
      if (
        patch.status === 'Handed to Development' &&
        targetPayStatus !== 'Paid' &&
        targetPayStatus !== 'Partial'
      ) {
        res.status(400).json({ error: 'Lead cannot be handed to development until payment is Paid or Partial.' });
        return;
      }
    }

    const nextStore = await updateStore((draft) => {
      const target = draft.leads.find((l) => l.id === leadId);
      if (!target) return;
      if (typeof patch.status === 'string' && LEAD_STAGES.includes(patch.status)) {
        target.status = patch.status;
      }
      if (typeof patch.progress === 'number' && Number.isFinite(patch.progress)) {
        target.progress = Math.max(0, Math.min(100, Math.round(patch.progress)));
      }
      if (typeof patch.paymentType === 'string') target.paymentType = patch.paymentType;
      if (typeof patch.paymentStatus === 'string') target.paymentStatus = patch.paymentStatus;
      if (typeof patch.devStage === 'string' && DEV_STAGES.includes(patch.devStage)) {
        target.devStage = patch.devStage;
      }
      if (typeof patch.eta === 'string') target.eta = patch.eta.trim() || '—';
      if (typeof patch.devRemark === 'string') target.devRemark = patch.devRemark.trim();
      if (typeof patch.executive === 'string' && user.role === 'Owner') {
        target.executive = patch.executive.trim() || target.executive;
      }
      if (typeof patch.amount === 'number' && Number.isFinite(patch.amount)) {
        target.amount = Math.max(0, patch.amount);
      }
    });

    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  app.delete('/api/crm/leads/:id', requireAuth, async (req, res) => {
    const { user, store } = req.auth!;
    if (user.role === 'Customer') {
      res.status(403).json({ error: 'Customers cannot delete leads.' });
      return;
    }
    const leadId = req.params.id;
    const existing = store.leads.find((l) => l.id === leadId);
    if (!existing) {
      res.status(404).json({ error: 'Lead not found.' });
      return;
    }
    if (user.role === 'Sales Executive' && existing.executive !== user.name && existing.executive !== user.email) {
      res.status(403).json({ error: 'You can only delete leads assigned to you.' });
      return;
    }
    const nextStore = await updateStore((draft) => {
      draft.leads = draft.leads.filter((l) => l.id !== leadId);
      draft.dbLeads = draft.dbLeads.filter((r) => r.contact !== existing.name || r.phone !== existing.phone);
      draft.dbTotal = draft.dbLeads.length;
    });
    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  app.post('/api/crm/leads/bulk-delete', requireAuth, async (req, res) => {
    const { user, store } = req.auth!;
    if (user.role === 'Customer') {
      res.status(403).json({ error: 'Customers cannot delete leads.' });
      return;
    }
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
    if (!ids.length) {
      res.status(400).json({ error: 'No lead ids provided.' });
      return;
    }
    const nextStore = await updateStore((draft) => {
      const toDelete = new Set(ids);
      draft.leads = draft.leads.filter((l) => {
        if (!toDelete.has(l.id)) return true;
        if (user.role === 'Sales Executive' && l.executive !== user.name && l.executive !== user.email) return true;
        return false;
      });
    });
    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  app.post('/api/crm/leads/:id/remarks', requireAuth, async (req, res) => {
    const { user, store } = req.auth!;
    if (user.role === 'Customer') {
      res.status(403).json({ error: 'Customers cannot add internal remarks.' });
      return;
    }
    const leadId = req.params.id;
    const existing = store.leads.find((l) => l.id === leadId);
    if (!existing) {
      res.status(404).json({ error: 'Lead not found.' });
      return;
    }
    if (user.role === 'Sales Executive' && existing.executive !== user.name && existing.executive !== user.email) {
      res.status(403).json({ error: 'You can only update leads assigned to you.' });
      return;
    }
    const { text, call, next } = req.body ?? {};
    if (typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Remark text is required.' });
      return;
    }

    const at = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const nextStore = await updateStore((draft) => {
      const target = draft.leads.find((l) => l.id === leadId);
      if (!target) return;
      target.remarks.unshift({
        text: text.trim(),
        call: typeof call === 'string' && call.trim() ? call.trim() : 'Connected',
        next: typeof next === 'string' ? next.trim() : '',
        at,
      });
    });

    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  // --- LEADS DATABASE ---
  app.post('/api/crm/db-leads/import', requireAuth, async (req, res) => {
    const { user, store } = req.auth!;
    const perms = getRolePermissions(store, user.role);
    if (user.role !== 'Owner' && !perms.viewLeadsDb && !perms.addLeads) {
      res.status(403).json({ error: 'Permission required to import leads database.' });
      return;
    }

    const { rows, mode, fileName, total } = req.body ?? {};
    if (!Array.isArray(rows)) {
      res.status(400).json({ error: 'Invalid rows payload.' });
      return;
    }
    const cleanRows: DbLeadRow[] = rows.map((r: Partial<DbLeadRow>) => ({
      company: String(r.company || '').trim(),
      contact: String(r.contact || '').trim(),
      designation: String(r.designation || '').trim(),
      email: String(r.email || '').trim(),
      phone: String(r.phone || '').trim(),
      alternatePhone: String(r.alternatePhone || '').trim(),
      city: String(r.city || '').trim(),
      state: String(r.state || '').trim(),
      pincode: String(r.pincode || '').trim(),
      website: String(r.website || '').trim(),
      origin: typeof r.origin === 'string' && r.origin.trim() ? r.origin.trim() : 'CSV',
    }));

    const nextStore = await updateStore((draft) => {
      if (mode === 'replace') {
        draft.dbLeads = cleanRows;
        draft.convertedDb = {};
        if (typeof fileName === 'string') draft.dbFileName = fileName;
        draft.dbTotal = typeof total === 'number' && total > 0 ? total : cleanRows.length;
      } else if (mode === 'append') {
        draft.dbLeads = [...draft.dbLeads, ...cleanRows];
        if (typeof fileName === 'string') draft.dbFileName = fileName;
        draft.dbTotal = typeof total === 'number' && total > draft.dbLeads.length ? total : draft.dbLeads.length;
      } else {
        draft.dbLeads = [...cleanRows, ...draft.dbLeads];
        draft.dbTotal = draft.dbLeads.length;
      }
    });

    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  app.post('/api/crm/db-leads/convert', requireAuth, async (req, res) => {
    const { user, store } = req.auth!;
    const perms = getRolePermissions(store, user.role);
    if (user.role !== 'Owner' && !perms.viewLeadsDb && !perms.addLeads) {
      res.status(403).json({ error: 'Permission required to convert database rows.' });
      return;
    }

    const idx = Number(req.body?.idx);
    if (!Number.isInteger(idx) || idx < 0 || idx >= store.dbLeads.length) {
      res.status(400).json({ error: 'Invalid database row index.' });
      return;
    }
    const key = String(idx);
    if (store.convertedDb[key]) {
      res.status(409).json({ error: `This row is already converted to CRM lead (${store.convertedDb[key]}).` });
      return;
    }

    let createdLead!: LeadRecord;
    const nextStore = await updateStore((draft) => {
      const row = draft.dbLeads[idx];
      if (!row) return;
      const dealId = nextDealId(draft.leads);
      createdLead = {
        id: dealId,
        name: row.contact || row.company || 'Lead Contact',
        phone: row.phone,
        company: row.company || row.contact || 'Prospect',
        email: row.email,
        requirement: 'Website',
        amount: 0,
        source: 'Leads Database',
        executive: user.name || 'Unassigned',
        status: 'New Lead',
        progress: 5,
        remarks: [],
        paymentType: 'Advance',
        paymentStatus: 'Not Started',
        devStage: 'To Do',
        eta: '—',
        devRemark: '',
        city: row.city,
        designation: row.designation,
        alternatePhone: row.alternatePhone,
        pincode: row.pincode,
        website: row.website,
      };
      draft.leads.unshift(createdLead);
      draft.convertedDb[key] = dealId;
    });

    res.json({ lead: createdLead, bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  app.post('/api/crm/db-leads/bulk-delete', requireAuth, async (req, res) => {
    const { user, store } = req.auth!;
    const perms = getRolePermissions(store, user.role);
    if (user.role !== 'Owner' && !perms.viewLeadsDb && !perms.addLeads) {
      res.status(403).json({ error: 'Permission required.' });
      return;
    }
    const indices = Array.isArray(req.body?.indices) ? req.body.indices.map(Number) : [];
    if (!indices.length) {
      res.status(400).json({ error: 'No row indices provided.' });
      return;
    }
    const nextStore = await updateStore((draft) => {
      const sorted = ([...new Set(indices.map(Number))] as number[]).sort((a, b) => b - a);
      for (const idx of sorted) {
        const i = idx as number;
        if (Number.isInteger(i) && i >= 0 && i < draft.dbLeads.length) {
          draft.dbLeads.splice(i, 1);
        }
      }
      draft.dbTotal = draft.dbLeads.length;
    });
    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  // --- TEAM & ROLES (OWNER ONLY) ---
  app.post('/api/crm/users', requireAuth, requireOwner, async (req, res) => {
    const { user } = req.auth!;
    const { name, email, password, role, phone, active } = req.body ?? {};
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      typeof email !== 'string' ||
      !email.trim() ||
      typeof password !== 'string' ||
      password.trim().length < 4
    ) {
      res.status(400).json({ error: 'Name, Email, and Password (min 4 chars) are required.' });
      return;
    }

    const store = await readStore();
    if (store.users.some((u) => u.email.toLowerCase() === email.trim().toLowerCase())) {
      res.status(409).json({ error: 'A user with that email already exists.' });
      return;
    }

    let createdUser!: StoredUser;
    const nextStore = await updateStore((draft) => {
      createdUser = {
        id: `USR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        name: name.trim(),
        email: email.trim(),
        passwordHash: hashPassword(password.trim()),
        role: typeof role === 'string' && role.trim() ? role.trim() : 'Sales Executive',
        phone: typeof phone === 'string' ? phone.trim() : '',
        active: active !== false,
        created: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
      };
      draft.users.push(createdUser);
    });

    res.json({
      createdUser: sanitizeUser(createdUser),
      bootstrap: buildBootstrapPayload(nextStore, user),
    });
  });

  app.patch('/api/crm/users/:id/toggle', requireAuth, requireOwner, async (req, res) => {
    const { user, store } = req.auth!;
    const targetId = req.params.id;
    if (targetId === 'USR-OWNER') {
      res.status(400).json({ error: 'Owner account cannot be deactivated.' });
      return;
    }
    if (!store.users.some((u) => u.id === targetId)) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const nextStore = await updateStore((draft) => {
      const target = draft.users.find((u) => u.id === targetId);
      if (target) target.active = !target.active;
    });
    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  app.patch('/api/crm/users/:id/reset-password', requireAuth, requireOwner, async (req, res) => {
    const { user, store } = req.auth!;
    const targetId = req.params.id;
    const { password } = req.body ?? {};
    if (typeof password !== 'string' || password.trim().length < 4) {
      res.status(400).json({ error: 'New password must be at least 4 characters.' });
      return;
    }
    if (!store.users.some((u) => u.id === targetId)) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const nextStore = await updateStore((draft) => {
      const target = draft.users.find((u) => u.id === targetId);
      if (target) target.passwordHash = hashPassword(password.trim());
    });
    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  app.delete('/api/crm/users/:id', requireAuth, requireOwner, async (req, res) => {
    const { user, store } = req.auth!;
    const targetId = req.params.id;
    if (targetId === 'USR-OWNER') {
      res.status(400).json({ error: 'Owner account is protected and cannot be deleted.' });
      return;
    }
    if (!store.users.some((u) => u.id === targetId)) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const nextStore = await updateStore((draft) => {
      draft.users = draft.users.filter((u) => u.id !== targetId);
    });
    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  app.post('/api/crm/roles', requireAuth, requireOwner, async (req, res) => {
    const { user, store } = req.auth!;
    const { name, description, permissions } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Role Name is required.' });
      return;
    }
    const trimmed = name.trim();
    if (
      ['Owner', 'Sales Executive', 'Developer', 'Customer'].includes(trimmed) ||
      store.customRoles.some((r) => r.name.toLowerCase() === trimmed.toLowerCase())
    ) {
      res.status(409).json({ error: 'A role with this name already exists.' });
      return;
    }

    const roleObj: CustomRole = {
      id: `ROLE-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      name: trimmed,
      description: typeof description === 'string' ? description.trim() : '',
      permissions: {
        viewLeads: Boolean(permissions?.viewLeads),
        addLeads: Boolean(permissions?.addLeads),
        viewPayments: Boolean(permissions?.viewPayments),
        viewDevBoard: Boolean(permissions?.viewDevBoard),
        viewLeadsDb: Boolean(permissions?.viewLeadsDb),
        attendance:
          permissions?.attendance === 'All' || permissions?.attendance === 'None'
            ? permissions.attendance
            : 'Own',
      },
    };
    const nextStore = await updateStore((draft) => {
      draft.customRoles.push(roleObj);
    });
    res.json({ role: roleObj, bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  app.patch('/api/crm/roles/:id', requireAuth, requireOwner, async (req, res) => {
    const { user, store } = req.auth!;
    const roleId = req.params.id;
    const { name, description, permissions } = req.body ?? {};
    const existing = store.customRoles.find((r) => r.id === roleId);
    if (!existing) {
      res.status(404).json({ error: 'Role not found.' });
      return;
    }

    const nextStore = await updateStore((draft) => {
      const target = draft.customRoles.find((r) => r.id === roleId);
      if (!target) return;
      if (typeof name === 'string' && name.trim()) {
        const oldName = target.name;
        const newName = name.trim();
        target.name = newName;
        for (const u of draft.users) {
          if (u.role === oldName) u.role = newName;
        }
      }
      if (typeof description === 'string') target.description = description.trim();
      if (permissions && typeof permissions === 'object') {
        target.permissions = {
          viewLeads: Boolean(permissions.viewLeads),
          addLeads: Boolean(permissions.addLeads),
          viewPayments: Boolean(permissions.viewPayments),
          viewDevBoard: Boolean(permissions.viewDevBoard),
          viewLeadsDb: Boolean(permissions.viewLeadsDb),
          attendance:
            permissions.attendance === 'All' || permissions.attendance === 'None'
              ? permissions.attendance
              : 'Own',
        };
      }
    });

    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  app.delete('/api/crm/roles/:id', requireAuth, requireOwner, async (req, res) => {
    const { user, store } = req.auth!;
    const roleId = req.params.id;
    const existing = store.customRoles.find((r) => r.id === roleId);
    if (!existing) {
      res.status(404).json({ error: 'Role not found.' });
      return;
    }
    const nextStore = await updateStore((draft) => {
      draft.customRoles = draft.customRoles.filter((r) => r.id !== roleId);
    });
    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  // --- ATTENDANCE ---
  app.post('/api/crm/attendance/punch', requireAuth, async (req, res) => {
    const { user, store } = req.auth!;
    const perms = getRolePermissions(store, user.role);
    if (user.role === 'Customer' || (user.role !== 'Owner' && perms.attendance === 'None')) {
      res.status(403).json({ error: 'Attendance is not enabled for your role.' });
      return;
    }

    const { field, reason, date, time } = req.body ?? {};
    if (!VALID_PUNCH_FIELDS.includes(field)) {
      res.status(400).json({ error: 'Invalid punch field.' });
      return;
    }
    const punchDate = isValidDateStr(date) ? date : getTodayDateStr();
    const punchTime = isValidTimeStr(time) ? time : getCurrentTimeStr();
    const win = PUNCH_WINDOWS[field as PunchField];
    const inWindow = punchTime >= win.start && punchTime <= win.end;

    const existingRec = store.attendance.find((a) => a.userId === user.id && a.date === punchDate);
    if (existingRec && existingRec[field as PunchField]) {
      res.status(409).json({ error: `${win.label} is already recorded for ${punchDate}.` });
      return;
    }

    if (inWindow) {
      const nextStore = await updateStore((draft) => {
        let rec = draft.attendance.find((a) => a.userId === user.id && a.date === punchDate);
        if (!rec) {
          rec = {
            id: `ATT-${user.id}-${punchDate}`,
            userId: user.id,
            employeeName: user.name,
            role: user.role,
            date: punchDate,
            approvalFlags: {},
            editHistory: [],
          };
          draft.attendance.unshift(rec);
        }
        rec[field as PunchField] = punchTime;
        rec.markedAbsent = false;
        rec.approvalFlags = { ...(rec.approvalFlags || {}), [field]: 'In Window' };
      });
      res.json({
        status: 'recorded',
        message: `${win.label} recorded at ${punchTime} (In Window).`,
        bootstrap: buildBootstrapPayload(nextStore, user),
      });
      return;
    }

    if (typeof reason !== 'string' || !reason.trim()) {
      res.status(400).json({
        code: 'OUT_OF_WINDOW',
        scheduled: win.scheduled,
        windowLabel: win.windowLabel,
        punchTime,
        error: `${win.label} at ${punchTime} is outside window (${win.windowLabel}). Provide a reason for Owner approval.`,
      });
      return;
    }

    const alreadyPending = store.pendingApprovals.some(
      (p) => p.userId === user.id && p.date === punchDate && p.field === field
    );
    if (alreadyPending) {
      res.status(409).json({ error: `A pending approval already exists for ${win.label} today.` });
      return;
    }

    const nextStore = await updateStore((draft) => {
      draft.pendingApprovals.unshift({
        id: `APR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        userId: user.id,
        employeeName: user.name,
        role: user.role,
        date: punchDate,
        field: field as PunchField,
        requestedTime: punchTime,
        scheduledTime: win.scheduled,
        reason: reason.trim(),
      });
    });

    res.json({
      status: 'pending',
      message: `${win.label} approval request sent to Owner.`,
      bootstrap: buildBootstrapPayload(nextStore, user),
    });
  });

  app.post('/api/crm/attendance/approvals/:id/decide', requireAuth, requireOwner, async (req, res) => {
    const { user, store } = req.auth!;
    const approvalId = req.params.id;
    const { decision } = req.body ?? {};
    if (decision !== 'approve' && decision !== 'reject') {
      res.status(400).json({ error: 'Decision must be approve or reject.' });
      return;
    }
    const pending = store.pendingApprovals.find((p) => p.id === approvalId);
    if (!pending) {
      res.status(404).json({ error: 'Approval request not found.' });
      return;
    }

    const nextStore = await updateStore((draft) => {
      const target = draft.pendingApprovals.find((p) => p.id === approvalId);
      if (!target) return;
      if (decision === 'approve') {
        let rec = draft.attendance.find((a) => a.userId === target.userId && a.date === target.date);
        if (!rec) {
          rec = {
            id: `ATT-${target.userId}-${target.date}`,
            userId: target.userId,
            employeeName: target.employeeName,
            role: target.role,
            date: target.date,
            approvalFlags: {},
            editHistory: [],
          };
          draft.attendance.unshift(rec);
        }
        rec[target.field] = target.requestedTime;
        rec.markedAbsent = false;
        rec.approvalFlags = { ...(rec.approvalFlags || {}), [target.field]: 'Owner Approved' };
        rec.editHistory = [
          `Approved ${PUNCH_WINDOWS[target.field].label} at ${target.requestedTime} (Reason: ${target.reason})`,
          ...(rec.editHistory || []),
        ];
      }
      draft.pendingApprovals = draft.pendingApprovals.filter((p) => p.id !== approvalId);
    });

    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  app.post('/api/crm/attendance/owner-edit', requireAuth, requireOwner, async (req, res) => {
    const { user, store } = req.auth!;
    const { userId, date, times, statusOverride, reason } = req.body ?? {};
    if (typeof userId !== 'string' || !isValidDateStr(date) || typeof reason !== 'string' || !reason.trim()) {
      res.status(400).json({ error: 'Employee, valid date, and edit reason are required.' });
      return;
    }
    const emp = store.users.find((u) => u.id === userId);
    if (!emp) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }

    const nextStore = await updateStore((draft) => {
      let rec = draft.attendance.find((a) => a.userId === userId && a.date === date);
      if (!rec) {
        rec = {
          id: `ATT-${userId}-${date}`,
          userId,
          employeeName: emp.name,
          role: emp.role,
          date,
          approvalFlags: {},
          editHistory: [],
        };
        draft.attendance.unshift(rec);
      }
      if (times && typeof times === 'object') {
        for (const f of VALID_PUNCH_FIELDS) {
          const val = times[f];
          if (typeof val === 'string' && isValidTimeStr(val)) {
            rec[f] = val;
          } else if (val === '') {
            delete rec[f];
          }
        }
      }
      rec.statusOverride = typeof statusOverride === 'string' && statusOverride.trim() ? statusOverride.trim() : '';
      rec.markedAbsent = rec.statusOverride === 'Absent';
      rec.editedByOwner = true;
      rec.editReason = reason.trim();
      const stamp = new Date().toLocaleString('en-GB', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
      rec.editHistory = [`Owner edited (${stamp}): ${reason.trim()}`, ...(rec.editHistory || [])];
    });

    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  app.post('/api/crm/attendance/mark-absent', requireAuth, requireOwner, async (req, res) => {
    const { user, store } = req.auth!;
    const { userId, date, reason } = req.body ?? {};
    if (typeof userId !== 'string' || !isValidDateStr(date)) {
      res.status(400).json({ error: 'Employee and valid date are required.' });
      return;
    }
    const emp = store.users.find((u) => u.id === userId);
    if (!emp) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }

    const nextStore = await updateStore((draft) => {
      let rec = draft.attendance.find((a) => a.userId === userId && a.date === date);
      if (!rec) {
        rec = {
          id: `ATT-${userId}-${date}`,
          userId,
          employeeName: emp.name,
          role: emp.role,
          date,
          approvalFlags: {},
          editHistory: [],
        };
        draft.attendance.unshift(rec);
      }
      rec.markedAbsent = true;
      rec.statusOverride = 'Absent';
      rec.editedByOwner = true;
      rec.editReason = typeof reason === 'string' && reason.trim() ? reason.trim() : 'Marked Absent by Owner';
      rec.editHistory = [`Marked Absent by Owner: ${rec.editReason}`, ...(rec.editHistory || [])];
    });

    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  // --- SALARY & PAYSLIP ---
  app.put('/api/crm/salary/setting', requireAuth, requireOwner, async (req, res) => {
    const { user, store } = req.auth!;
    const { userId, monthlySalary, lateDeduction } = req.body ?? {};
    if (typeof userId !== 'string' || !store.users.some((u) => u.id === userId)) {
      res.status(400).json({ error: 'Valid employee is required.' });
      return;
    }
    const nextStore = await updateStore((draft) => {
      draft.salarySettings[userId] = {
        monthlySalary: Math.max(0, Number(monthlySalary) || 0),
        lateDeduction: Math.max(0, Number(lateDeduction) || 0),
      };
    });
    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  app.put('/api/crm/salary/status', requireAuth, requireOwner, async (req, res) => {
    const { user } = req.auth!;
    const { userId, month, status } = req.body ?? {};
    if (typeof userId !== 'string' || !isValidMonthStr(month) || (status !== 'Pending' && status !== 'Paid')) {
      res.status(400).json({ error: 'Valid userId, month, and status (Pending/Paid) required.' });
      return;
    }
    const nextStore = await updateStore((draft) => {
      draft.salaryStatusMap[`${userId}_${month}`] = status;
    });
    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  app.post('/api/crm/salary/payslip', requireAuth, async (req, res) => {
    const { user } = req.auth!;
    const { userId, employeeName, month, gross, lateDeduction, net } = req.body ?? {};
    if (user.role !== 'Owner' && user.id !== userId) {
      res.status(403).json({ error: 'You can only generate your own payslip.' });
      return;
    }
    if (typeof userId !== 'string' || !isValidMonthStr(month)) {
      res.status(400).json({ error: 'Valid employee and month are required.' });
      return;
    }

    let created!: PayslipRecord;
    const nextStore = await updateStore((draft) => {
      const id = `NXB-PAY-2026-${month.replace('-', '')}-${String(draft.payslips.length + 1).padStart(3, '0')}`;
      created = {
        id,
        userId,
        employeeName: String(employeeName || user.name),
        month,
        gross: Math.max(0, Number(gross) || 0),
        lateDeduction: Math.max(0, Number(lateDeduction) || 0),
        net: Math.max(0, Number(net) || 0),
        generatedAt: new Date().toISOString(),
      };
      draft.payslips.unshift(created);
    });

    res.json({ payslip: created, bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  // --- COMPANY ACCOUNT (OWNER ONLY) ---
  app.post('/api/crm/company-account/:kind', requireAuth, requireOwner, async (req, res) => {
    const { user } = req.auth!;
    const kind = req.params.kind as AccountKind;
    if (!ACCOUNT_KINDS.includes(kind)) {
      res.status(400).json({ error: 'Invalid company account section.' });
      return;
    }
    const body = req.body ?? {};
    const id = `CA-${kind.slice(0, 3).toUpperCase()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const today = getTodayDateStr();

    const nextStore = await updateStore((draft) => {
      if (kind === 'expansion') {
        const entry: ExpansionEntry = {
          id,
          date: isValidDateStr(body.date) ? body.date : today,
          category: String(body.category || 'Office'),
          description: String(body.description || '').trim(),
          amount: Math.max(0, Number(body.amount) || 0),
          paymentMode: String(body.paymentMode || 'UPI'),
          receiptNo: String(body.receiptNo || '').trim(),
          notes: String(body.notes || '').trim(),
        };
        draft.companyAccount.expansion.unshift(entry);
      } else if (kind === 'income') {
        const entry: IncomeEntry = {
          id,
          date: isValidDateStr(body.date) ? body.date : today,
          source: String(body.source || 'Client Project'),
          client: String(body.client || '').trim(),
          description: String(body.description || '').trim(),
          amount: Math.max(0, Number(body.amount) || 0),
          paymentMode: String(body.paymentMode || 'Bank Transfer'),
          invoiceNo: String(body.invoiceNo || '').trim(),
        };
        draft.companyAccount.income.unshift(entry);
      } else if (kind === 'investment') {
        const entry: InvestmentEntry = {
          id,
          date: isValidDateStr(body.date) ? body.date : today,
          investorName: String(body.investorName || '').trim(),
          investmentType: String(body.investmentType || 'Capital'),
          description: String(body.description || '').trim(),
          amount: Math.max(0, Number(body.amount) || 0),
          expectedReturn: Math.max(0, Number(body.expectedReturn) || 0),
          returnDate: isValidDateStr(body.returnDate) ? body.returnDate : '',
          status: String(body.status || 'Active'),
        };
        draft.companyAccount.investment.unshift(entry);
      } else if (kind === 'purchase') {
        const qty = Math.max(0, Number(body.quantity) || 1);
        const unit = Math.max(0, Number(body.unitPrice) || 0);
        const entry: PurchaseEntry = {
          id,
          date: isValidDateStr(body.date) ? body.date : today,
          itemName: String(body.itemName || '').trim(),
          vendor: String(body.vendor || '').trim(),
          category: String(body.category || 'Hardware'),
          quantity: qty,
          unitPrice: unit,
          totalAmount: Math.round(qty * unit),
          paymentMode: String(body.paymentMode || 'Bank Transfer'),
          billNo: String(body.billNo || '').trim(),
          notes: String(body.notes || '').trim(),
        };
        draft.companyAccount.purchase.unshift(entry);
      } else if (kind === 'bike') {
        const totalKm = Math.max(0, Number(body.totalKm) || 0);
        const ratePerKm = Math.max(0, Number(body.ratePerKm) ?? 3);
        const entry: BikeAllowanceEntry = {
          id,
          date: isValidDateStr(body.date) ? body.date : today,
          employeeId: String(body.employeeId || ''),
          employeeName: String(body.employeeName || '').trim(),
          month: isValidMonthStr(body.month) ? body.month : today.slice(0, 7),
          bikeNumber: String(body.bikeNumber || '').trim(),
          totalKm,
          ratePerKm,
          totalAllowance: Math.round(totalKm * ratePerKm),
          petrolBillAmount: Math.max(0, Number(body.petrolBillAmount) || 0),
          status: String(body.status || 'Pending'),
        };
        draft.companyAccount.bike.unshift(entry);
      } else if (kind === 'claim') {
        const entry: ClaimBillEntry = {
          id,
          date: isValidDateStr(body.date) ? body.date : today,
          employeeId: String(body.employeeId || ''),
          employeeName: String(body.employeeName || '').trim(),
          claimType: String(body.claimType || 'Travel'),
          description: String(body.description || '').trim(),
          amount: Math.max(0, Number(body.amount) || 0),
          billNo: String(body.billNo || '').trim(),
          status: String(body.status || 'Pending'),
        };
        draft.companyAccount.claim.unshift(entry);
      }
    });

    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  app.patch('/api/crm/company-account/:kind/:id', requireAuth, requireOwner, async (req, res) => {
    const { user, store } = req.auth!;
    const kind = req.params.kind as AccountKind;
    const entryId = req.params.id;
    if (!ACCOUNT_KINDS.includes(kind)) {
      res.status(400).json({ error: 'Invalid company account section.' });
      return;
    }
    const list = store.companyAccount[kind] as Array<{ id: string }>;
    if (!list.some((item) => item.id === entryId)) {
      res.status(404).json({ error: 'Entry not found.' });
      return;
    }

    const patch = req.body ?? {};
    const nextStore = await updateStore((draft) => {
      const targetList = draft.companyAccount[kind] as unknown as Array<Record<string, unknown>>;
      const idx = targetList.findIndex((item) => item.id === entryId);
      if (idx === -1) return;
      const merged: Record<string, unknown> = { ...targetList[idx], ...patch, id: entryId };
      if (kind === 'purchase') {
        const qty = Math.max(0, Number(merged.quantity) || 0);
        const unit = Math.max(0, Number(merged.unitPrice) || 0);
        merged.quantity = qty;
        merged.unitPrice = unit;
        merged.totalAmount = Math.round(qty * unit);
      }
      if (kind === 'bike') {
        const km = Math.max(0, Number(merged.totalKm) || 0);
        const rate = Math.max(0, Number(merged.ratePerKm) || 0);
        merged.totalKm = km;
        merged.ratePerKm = rate;
        merged.totalAllowance = Math.round(km * rate);
      }
      targetList[idx] = merged;
    });

    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  app.delete('/api/crm/company-account/:kind/:id', requireAuth, requireOwner, async (req, res) => {
    const { user, store } = req.auth!;
    const kind = req.params.kind as AccountKind;
    const entryId = req.params.id;
    if (!ACCOUNT_KINDS.includes(kind)) {
      res.status(400).json({ error: 'Invalid company account section.' });
      return;
    }
    const list = store.companyAccount[kind] as Array<{ id: string }>;
    if (!list.some((item) => item.id === entryId)) {
      res.status(404).json({ error: 'Entry not found.' });
      return;
    }
    const nextStore = await updateStore((draft) => {
      const filtered = (draft.companyAccount[kind] as Array<{ id: string }>).filter(
        (item) => item.id !== entryId
      );
      (draft.companyAccount as unknown as Record<string, unknown>)[kind] = filtered;
    });
    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  // --- SETTINGS ---
  app.put('/api/crm/settings/company', requireAuth, async (req, res) => {
    const { user } = req.auth!;
    if (user.role === 'Customer') {
      res.status(403).json({ error: 'Not allowed.' });
      return;
    }
    const { website, email, phone } = req.body ?? {};
    const nextStore = await updateStore((draft) => {
      draft.company = {
        website: typeof website === 'string' && website.trim() ? website.trim() : draft.company.website,
        email: typeof email === 'string' && email.trim() ? email.trim() : draft.company.email,
        phone: typeof phone === 'string' && phone.trim() ? phone.trim() : draft.company.phone,
      };
    });
    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  app.post('/api/crm/settings/change-password', requireAuth, async (req, res) => {
    const { user } = req.auth!;
    if (user.id.startsWith('CUST-')) {
      res.status(400).json({ error: 'Deal-ID customer sessions do not have a changeable password.' });
      return;
    }
    const { currentPassword, newPassword } = req.body ?? {};
    if (typeof newPassword !== 'string' || newPassword.trim().length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }

    const store = await readStore();
    const target = store.users.find((u) => u.id === user.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const envOwner = user.role === 'Owner' ? getEnvOwnerPasscode() : '';
    const validCurrent =
      (envOwner && currentPassword === envOwner) ||
      (target.passwordHash ? verifyPassword(String(currentPassword || ''), target.passwordHash) : false);

    if (!validCurrent) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const nextStore = await updateStore((draft) => {
      const u = draft.users.find((item) => item.id === user.id);
      if (u) u.passwordHash = hashPassword(newPassword.trim());
    });
    res.json({ message: 'Password updated successfully.', bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  app.get('/api/crm/settings/backup', requireAuth, requireOwner, async (req, res) => {
    const { store } = req.auth!;
    res.json({
      version: 1,
      exportedAt: new Date().toISOString(),
      users: store.users.map(sanitizeUser),
      customRoles: store.customRoles,
      leads: store.leads,
      dbLeads: store.dbLeads,
      dbFileName: store.dbFileName,
      dbTotal: store.dbTotal,
      convertedDb: store.convertedDb,
      attendance: store.attendance,
      pendingApprovals: store.pendingApprovals,
      salarySettings: store.salarySettings,
      salaryStatusMap: store.salaryStatusMap,
      payslips: store.payslips,
      company: store.company,
      companyAccount: store.companyAccount,
    });
  });

  app.post('/api/crm/settings/restore', requireAuth, requireOwner, async (req, res) => {
    const { user } = req.auth!;
    const backup = req.body ?? {};
    if (!backup || typeof backup !== 'object') {
      res.status(400).json({ error: 'Invalid backup JSON.' });
      return;
    }

    const nextStore = await updateStore((draft) => {
      if (Array.isArray(backup.customRoles)) draft.customRoles = backup.customRoles;
      if (Array.isArray(backup.leads)) draft.leads = backup.leads;
      if (Array.isArray(backup.dbLeads)) draft.dbLeads = backup.dbLeads;
      if (typeof backup.dbFileName === 'string') draft.dbFileName = backup.dbFileName;
      if (typeof backup.dbTotal === 'number') draft.dbTotal = backup.dbTotal;
      if (backup.convertedDb && typeof backup.convertedDb === 'object') draft.convertedDb = backup.convertedDb;
      if (Array.isArray(backup.attendance)) draft.attendance = backup.attendance;
      if (Array.isArray(backup.pendingApprovals)) draft.pendingApprovals = backup.pendingApprovals;
      if (backup.salarySettings && typeof backup.salarySettings === 'object') {
        draft.salarySettings = backup.salarySettings;
      }
      if (backup.salaryStatusMap && typeof backup.salaryStatusMap === 'object') {
        draft.salaryStatusMap = backup.salaryStatusMap;
      }
      if (Array.isArray(backup.payslips)) draft.payslips = backup.payslips;
      if (backup.company && typeof backup.company === 'object') draft.company = backup.company;
      if (backup.companyAccount && typeof backup.companyAccount === 'object') {
        draft.companyAccount = backup.companyAccount;
      }
    });

    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  app.post('/api/crm/settings/clear-all', requireAuth, requireOwner, async (req, res) => {
    const { user } = req.auth!;
    const nextStore = await updateStore((draft) => {
      const fresh = createInitialStore();
      const owner = draft.users.find((u) => u.id === 'USR-OWNER') || fresh.users[0];
      fresh.users = [owner];
      return fresh;
    });
    res.json({ bootstrap: buildBootstrapPayload(nextStore, user) });
  });

  // Vite dev middleware or static dist serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nexprobyte CRM server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
