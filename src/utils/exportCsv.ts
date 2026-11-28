// src/utils/exportCsv.ts
import { Platform } from 'react-native';

export interface ExportableAtmRecord {
  serialId: string;
  receivedDate: string;
  name: string;
  accountNumber: string;
  mobileNumber?: string;
  isVerified: boolean;
  deliveryStatus: string;
  deliveredDate?: string;
  enteredBy?: string;
  verifiedBy?: string;
  deliveredBy?: string;
}

const escapeCsvText = (value: unknown): string => {
  const str = String(value ?? '').replace(/"/g, '""');
  // Prevent CSV formula injection in spreadsheet tools
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  return `"${safe}"`;
};

const formatExcelNumericString = (value: unknown): string => {
  const str = String(value ?? '').trim();
  if (!str) return '""';
  return `"=""${str.replace(/"/g, '""')}"""`;
};

export const exportAtmRecordsToCsv = (
  records: ExportableAtmRecord[],
  viewMode: string = 'ALL'
) => {
  if (!records || records.length === 0) {
    alert('No records available to export for the current filter.');
    return;
  }

  const headers = [
    'S/N',
    'Received Date',
    'Customer Name',
    'Account No (Last 4 / Full)',
    'Mobile Number',
    'Verified',
    'Delivery Status',
    'Delivered Date',
    'Entered By',
    'Verified By',
    'Delivered By',
  ];

  const rows = records.map((r) => [
    escapeCsvText(r.serialId),
    escapeCsvText(r.receivedDate),
    escapeCsvText(r.name),
    formatExcelNumericString(r.accountNumber),
    formatExcelNumericString(r.mobileNumber || ''),
    escapeCsvText(r.isVerified ? 'Yes' : 'No'),
    escapeCsvText(r.deliveryStatus),
    escapeCsvText(r.deliveredDate || ''),
    escapeCsvText(r.enteredBy || ''),
    escapeCsvText(r.verifiedBy || ''),
    escapeCsvText(r.deliveredBy || ''),
  ]);

  const csvContent =
    '\uFEFF' + [headers.map(escapeCsvText).join(','), ...rows.map((r) => r.join(','))].join('\n');

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const today = new Date().toISOString().split('T')[0];
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `ATM_Register_${viewMode}_${today}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  } else {
    alert('CSV download is currently supported on the Web dashboard.');
  }
};