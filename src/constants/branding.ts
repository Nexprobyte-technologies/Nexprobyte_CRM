import { PunchField, RolePermissions } from '../types/crm';

export const PUNCH_WINDOWS: Record<
  PunchField,
  { label: string; start: string; end: string; scheduled: string; windowLabel: string }
> = {
  checkIn: {
    label: 'Check-In',
    start: '09:15',
    end: '09:45',
    scheduled: '09:30',
    windowLabel: '9:15 – 9:45 AM',
  },
  tea1Start: {
    label: 'Tea Break Start',
    start: '10:55',
    end: '11:10',
    scheduled: '11:00',
    windowLabel: '10:55 – 11:10 AM',
  },
  tea1End: {
    label: 'Tea Break End',
    start: '11:10',
    end: '11:25',
    scheduled: '11:15',
    windowLabel: '11:10 – 11:25 AM',
  },
  lunchStart: {
    label: 'Lunch Start',
    start: '12:55',
    end: '13:10',
    scheduled: '13:00',
    windowLabel: '12:55 – 1:10 PM',
  },
  lunchEnd: {
    label: 'Lunch End',
    start: '13:55',
    end: '14:10',
    scheduled: '14:00',
    windowLabel: '1:55 – 2:10 PM',
  },
  tea2Start: {
    label: 'Evening Tea Start',
    start: '15:55',
    end: '16:10',
    scheduled: '16:00',
    windowLabel: '3:55 – 4:10 PM',
  },
  tea2End: {
    label: 'Evening Tea End',
    start: '16:10',
    end: '16:25',
    scheduled: '16:15',
    windowLabel: '4:10 – 4:25 PM',
  },
  checkOut: {
    label: 'Check-Out',
    start: '18:15',
    end: '18:45',
    scheduled: '18:30',
    windowLabel: '6:15 – 6:45 PM',
  },
};

export const PUNCH_ORDER: PunchField[] = [
  'checkIn',
  'tea1Start',
  'tea1End',
  'lunchStart',
  'lunchEnd',
  'tea2Start',
  'tea2End',
  'checkOut',
];

export const DEFAULT_ROLES = ['Owner', 'Super Admin', 'Sales Executive', 'Developer', 'Customer'];

export const EMPTY_PERMISSIONS: RolePermissions = {
  viewLeads: false,
  addLeads: false,
  viewPayments: false,
  viewDevBoard: false,
  viewLeadsDb: false,
  attendance: 'Own',
};

export function getDefaultRolePermissions(role: string): RolePermissions {
  if (role === 'Owner' || role === 'Super Admin') {
    return {
      viewLeads: true,
      addLeads: true,
      viewPayments: true,
      viewDevBoard: true,
      viewLeadsDb: true,
      attendance: 'All',
    };
  }
  if (role === 'Sales Executive') {
    return {
      viewLeads: true,
      addLeads: true,
      viewPayments: true,
      viewDevBoard: false,
      viewLeadsDb: true,
      attendance: 'Own',
    };
  }
  if (role === 'Developer') {
    return {
      viewLeads: false,
      addLeads: false,
      viewPayments: false,
      viewDevBoard: true,
      viewLeadsDb: false,
      attendance: 'Own',
    };
  }
  return {
    viewLeads: false,
    addLeads: false,
    viewPayments: false,
    viewDevBoard: false,
    viewLeadsDb: false,
    attendance: 'None',
  };
}

export const LEAD_STAGES = [
  'New Lead',
  'In Discussion',
  'Follow-up',
  'Quotation Sent',
  'Client Approved',
  'Payment',
  'Handed to Development',
  'Development',
  'Testing',
  'Delivered',
];

export const DEV_STAGES = ['To Do', 'In Progress', 'Testing', 'Delivered'];

export const WHATSAPP_TEMPLATES = [
  {
    title: 'New Lead Welcome',
    text: 'Hello! Thank you for contacting NEXPROBYTE Technologies. We would be glad to discuss your requirement and recommend the most suitable plan for your business.',
  },
  {
    title: 'Follow-up Reminder',
    text: 'Hello! This is a brief follow-up regarding your project. Have you had an opportunity to review the quotation? Please let us know if you have any questions.',
  },
  {
    title: 'Quotation Sent',
    text: 'Hello! We have shared the quotation for your project. Please review the details and let us know if you would like any changes to the pricing or features.',
  },
  {
    title: 'Payment Link',
    text: 'Hello! We have shared the advance payment link to begin your project. Once the payment is complete, we will hand over the project to our development team.',
  },
  {
    title: 'Project Status Update',
    text: 'Hello! Your project is currently in progress. You can view the latest status on the tracking page. Please message us if you have any questions.',
  },
];
