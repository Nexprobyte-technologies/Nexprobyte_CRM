import fs from 'fs/promises';
import path from 'path';
import { Pool } from 'pg';
import type {
  AttendanceRecord,
  CompanyAccountState,
  CompanyDetails,
  CustomRole,
  DbLeadRow,
  LeadRecord,
  PayslipRecord,
  PendingApproval,
  SalarySetting,
  UserAccount,
} from '../src/types/crm.ts';

export interface StoredUser extends UserAccount {
  passwordHash: string | null;
}

export interface CrmStoreData {
  users: StoredUser[];
  customRoles: CustomRole[];
  leads: LeadRecord[];
  dbLeads: DbLeadRow[];
  dbFileName: string;
  dbTotal: number;
  convertedDb: Record<string, string>;
  attendance: AttendanceRecord[];
  pendingApprovals: PendingApproval[];
  salarySettings: Record<string, SalarySetting>;
  salaryStatusMap: Record<string, string>;
  payslips: PayslipRecord[];
  company: CompanyDetails;
  companyAccount: CompanyAccountState;
}

export const OWNER_SEED: StoredUser = {
  id: 'USR-OWNER',
  name: 'Owner',
  email: 'owner@nexprobyte.com',
  passwordHash: null,
  role: 'Owner',
  phone: '9500042426',
  active: true,
  created: 'Today',
};

export function createInitialStore(): CrmStoreData {
  return {
    users: [{ ...OWNER_SEED }],
    customRoles: [],
    leads: [],
    dbLeads: [],
    dbFileName: '',
    dbTotal: 0,
    convertedDb: {},
    attendance: [],
    pendingApprovals: [],
    salarySettings: {},
    salaryStatusMap: {},
    payslips: [],
    company: {
      website: 'Nexprobyte.com',
      email: 'Info@nexprobyte.com',
      phone: '9500042426',
    },
    companyAccount: {
      expansion: [],
      income: [],
      investment: [],
      purchase: [],
      bike: [],
      claim: [],
    },
  };
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'nexprobyte-crm.json');

let pgPool: Pool | null = null;
function getPgPool(): Pool | null {
  if (pgPool) return pgPool;
  const host = (process.env.PGHOST || '').trim();
  const database = (process.env.PGDATABASE || '').trim();
  const user = (process.env.PGUSER || '').trim();
  if (!host || !database || !user) return null;
  pgPool = new Pool({
    host,
    port: Number(process.env.PGPORT || 5432),
    user,
    password: process.env.PGPASSWORD || '',
    database,
    max: 10,
    connectionTimeoutMillis: 10000,
  });
  pgPool.on('error', (err) => {
    console.error('Unexpected PostgreSQL pool error:', err);
  });
  return pgPool;
}

let cachedStore: CrmStoreData | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function normalizeStore(raw: Partial<CrmStoreData>): CrmStoreData {
  const base = createInitialStore();
  const users = Array.isArray(raw.users) && raw.users.length ? raw.users : [{ ...OWNER_SEED }];
  if (!users.some((u) => u.id === OWNER_SEED.id)) {
    users.unshift({ ...OWNER_SEED });
  }
  return {
    users,
    customRoles: Array.isArray(raw.customRoles) ? raw.customRoles : [],
    leads: Array.isArray(raw.leads) ? raw.leads : [],
    dbLeads: Array.isArray(raw.dbLeads) ? raw.dbLeads : [],
    dbFileName: typeof raw.dbFileName === 'string' ? raw.dbFileName : '',
    dbTotal: typeof raw.dbTotal === 'number' ? raw.dbTotal : 0,
    convertedDb: raw.convertedDb && typeof raw.convertedDb === 'object' ? raw.convertedDb : {},
    attendance: Array.isArray(raw.attendance) ? raw.attendance : [],
    pendingApprovals: Array.isArray(raw.pendingApprovals) ? raw.pendingApprovals : [],
    salarySettings:
      raw.salarySettings && typeof raw.salarySettings === 'object' ? raw.salarySettings : {},
    salaryStatusMap:
      raw.salaryStatusMap && typeof raw.salaryStatusMap === 'object' ? raw.salaryStatusMap : {},
    payslips: Array.isArray(raw.payslips) ? raw.payslips : [],
    company:
      raw.company && typeof raw.company === 'object'
        ? {
            website: raw.company.website || base.company.website,
            email: raw.company.email || base.company.email,
            phone: raw.company.phone || base.company.phone,
          }
        : base.company,
    companyAccount:
      raw.companyAccount && typeof raw.companyAccount === 'object'
        ? {
            expansion: Array.isArray(raw.companyAccount.expansion) ? raw.companyAccount.expansion : [],
            income: Array.isArray(raw.companyAccount.income) ? raw.companyAccount.income : [],
            investment: Array.isArray(raw.companyAccount.investment) ? raw.companyAccount.investment : [],
            purchase: Array.isArray(raw.companyAccount.purchase) ? raw.companyAccount.purchase : [],
            bike: Array.isArray(raw.companyAccount.bike) ? raw.companyAccount.bike : [],
            claim: Array.isArray(raw.companyAccount.claim) ? raw.companyAccount.claim : [],
          }
        : base.companyAccount,
  };
}

export async function readStore(): Promise<CrmStoreData> {
  if (cachedStore) return cachedStore;

  const pool = getPgPool();
  if (pool) {
    try {
      await pool.query(
        'CREATE TABLE IF NOT EXISTS crm_state_snapshot (id INTEGER PRIMARY KEY, payload JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())'
      );
      const res = await pool.query('SELECT payload FROM crm_state_snapshot WHERE id = $1', [1]);
      if (res.rows[0]?.payload) {
        cachedStore = normalizeStore(res.rows[0].payload as Partial<CrmStoreData>);
        return cachedStore;
      }
      cachedStore = createInitialStore();
      await pool.query(
        'INSERT INTO crm_state_snapshot (id, payload) VALUES ($1, $2::jsonb) ON CONFLICT (id) DO NOTHING',
        [1, JSON.stringify(cachedStore)]
      );
      return cachedStore;
    } catch (err) {
      console.error('PostgreSQL read failed, falling back to local file store:', err);
    }
  }

  try {
    const content = await fs.readFile(DATA_FILE, 'utf8');
    cachedStore = normalizeStore(JSON.parse(content) as Partial<CrmStoreData>);
    return cachedStore;
  } catch {
    cachedStore = createInitialStore();
    return cachedStore;
  }
}

export async function updateStore(
  mutator: (current: CrmStoreData) => CrmStoreData | void
): Promise<CrmStoreData> {
  let resultStore!: CrmStoreData;
  writeQueue = writeQueue.then(async () => {
    const current = await readStore();
    const cloned = structuredClone(current);
    const maybeNext = mutator(cloned);
    const next = normalizeStore(maybeNext || cloned);
    cachedStore = next;
    resultStore = next;

    const pool = getPgPool();
    if (pool) {
      try {
        await pool.query(
          'INSERT INTO crm_state_snapshot (id, payload, updated_at) VALUES ($1, $2::jsonb, NOW()) ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()',
          [1, JSON.stringify(next)]
        );
        return;
      } catch (err) {
        console.error('PostgreSQL write failed, persisting to local file store:', err);
      }
    }

    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmpFile = `${DATA_FILE}.tmp`;
    await fs.writeFile(tmpFile, JSON.stringify(next), 'utf8');
    await fs.rename(tmpFile, DATA_FILE);
  });
  await writeQueue;
  return resultStore;
}

export function sanitizeUser(user: StoredUser): UserAccount {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    active: user.active,
    created: user.created,
  };
}
