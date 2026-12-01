export type AttendanceScope = 'None' | 'Own' | 'All';

export interface RolePermissions {
  viewLeads: boolean;
  addLeads: boolean;
  viewPayments: boolean;
  viewDevBoard: boolean;
  viewLeadsDb: boolean;
  attendance: AttendanceScope;
}

export interface CustomRole {
  id: string;
  name: string;
  description: string;
  permissions: RolePermissions;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: string;
  phone: string;
  active: boolean;
  created: string;
}

export interface LeadRemark {
  text: string;
  call: string;
  next: string;
  at: string;
}

export interface LeadRecord {
  id: string;
  name: string;
  phone: string;
  company: string;
  email?: string;
  requirement: string;
  amount: number;
  source: string;
  executive: string;
  status: string;
  progress: number;
  remarks: LeadRemark[];
  paymentType: string;
  paymentStatus: string;
  devStage: string;
  eta: string;
  devRemark: string;
  city?: string;
  designation?: string;
  alternatePhone?: string;
  pincode?: string;
  website?: string;
}

export interface DbLeadRow {
  company: string;
  contact: string;
  designation: string;
  email: string;
  phone: string;
  alternatePhone: string;
  city: string;
  state: string;
  pincode: string;
  website: string;
  origin?: string;
  _idx?: number;
}

export type PunchField =
  | 'checkIn'
  | 'tea1Start'
  | 'tea1End'
  | 'lunchStart'
  | 'lunchEnd'
  | 'tea2Start'
  | 'tea2End'
  | 'checkOut';

export interface AttendanceRecord {
  id: string;
  userId: string;
  employeeName: string;
  role: string;
  date: string;
  checkIn?: string;
  tea1Start?: string;
  tea1End?: string;
  lunchStart?: string;
  lunchEnd?: string;
  tea2Start?: string;
  tea2End?: string;
  checkOut?: string;
  markedAbsent?: boolean;
  editedByOwner?: boolean;
  editReason?: string;
  statusOverride?: string;
  approvalFlags?: Partial<Record<PunchField, string>>;
  editHistory?: string[];
}

export interface PendingApproval {
  id: string;
  userId: string;
  employeeName: string;
  role: string;
  date: string;
  field: PunchField;
  requestedTime: string;
  scheduledTime: string;
  reason: string;
}

export interface SalarySetting {
  monthlySalary: number;
  lateDeduction: number;
}

export interface PayslipRecord {
  id: string;
  userId: string;
  employeeName: string;
  month: string;
  gross: number;
  lateDeduction: number;
  net: number;
  generatedAt: string;
}

export interface CompanyDetails {
  website: string;
  email: string;
  phone: string;
}

export interface ExpansionEntry {
  id: string;
  date: string;
  category: string;
  description: string;
  amount: number;
  paymentMode: string;
  receiptNo: string;
  notes: string;
}

export interface IncomeEntry {
  id: string;
  date: string;
  source: string;
  client: string;
  description: string;
  amount: number;
  paymentMode: string;
  invoiceNo: string;
}

export interface InvestmentEntry {
  id: string;
  date: string;
  investorName: string;
  investmentType: string;
  description: string;
  amount: number;
  expectedReturn: number;
  returnDate: string;
  status: string;
}

export interface PurchaseEntry {
  id: string;
  date: string;
  itemName: string;
  vendor: string;
  category: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  paymentMode: string;
  billNo: string;
  notes: string;
}

export interface BikeAllowanceEntry {
  id: string;
  date: string;
  employeeId: string;
  employeeName: string;
  month: string;
  bikeNumber: string;
  totalKm: number;
  ratePerKm: number;
  totalAllowance: number;
  petrolBillAmount: number;
  status: string;
}

export interface ClaimBillEntry {
  id: string;
  date: string;
  employeeId: string;
  employeeName: string;
  claimType: string;
  description: string;
  amount: number;
  billNo: string;
  status: string;
}

export interface CompanyAccountState {
  expansion: ExpansionEntry[];
  income: IncomeEntry[];
  investment: InvestmentEntry[];
  purchase: PurchaseEntry[];
  bike: BikeAllowanceEntry[];
  claim: ClaimBillEntry[];
}

export interface CrmBootstrapPayload {
  user: UserAccount;
  users: UserAccount[];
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
