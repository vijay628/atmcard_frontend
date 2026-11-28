// src/utils/printRegister.ts
import { Platform } from 'react-native';

export interface PrintableAtmRecord {
  _id: string;
  serialId: string;
  receivedDate: string;
  name: string;
  accountNumber: string;
  mobileNumber: string;
  deliveryStatus: 'Pending' | 'Delivered' | 'Blocked';
  isVerified: boolean;
}

export interface DateFilterRange {
  fromDate?: string;
  toDate?: string;
}

const escapeHtml = (value: string = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const printAtmRegister = (
  records: PrintableAtmRecord[],
  viewMode: 'ALL' | 'DELIVERED' | 'BLOCKED',
  dateFilter?: DateFilterRange
) => {
  if (Platform.OS !== 'web') {
    alert('A4 register printing is supported when running in a desktop web browser.');
    return;
  }

  const printWindow = window.open('', '_blank', 'width=1100,height=750');
  if (!printWindow) {
    alert('Pop-up blocked! Please allow pop-ups for this site to print.');
    return;
  }

  const reportTitle =
    viewMode === 'DELIVERED'
      ? 'Delivered ATM Cards Register'
      : viewMode === 'BLOCKED'
      ? 'Blocked ATM Cards Register'
      : 'Complete ATM Card Inventory Register';

  const printedDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  let dateRangeLabel = 'All Dates';
  if (dateFilter?.fromDate && dateFilter?.toDate) {
    dateRangeLabel =
      dateFilter.fromDate === dateFilter.toDate
        ? dateFilter.fromDate
        : `${dateFilter.fromDate} to ${dateFilter.toDate}`;
  } else if (dateFilter?.fromDate) {
    dateRangeLabel = `From ${dateFilter.fromDate}`;
  } else if (dateFilter?.toDate) {
    dateRangeLabel = `Up to ${dateFilter.toDate}`;
  }

  const rowsHtml = records
    .map((item) => {
      const statusLabel = !item.isVerified ? 'Unverified' : item.deliveryStatus;
      return `
        <tr>
          <td class="center bold">${escapeHtml(item.serialId)}</td>
          <td class="center">${escapeHtml(item.receivedDate)}</td>
          <td class="bold">${escapeHtml(item.name)}</td>
          <td class="mono">${escapeHtml(item.accountNumber)}</td>
          <td class="center">${escapeHtml(item.mobileNumber || 'N/A')}</td>
          <td class="center">${escapeHtml(statusLabel)}</td>
          <td class="sig-col"></td>
        </tr>
      `;
    })
    .join('');

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Bank of Baroda - ${reportTitle}</title>
        <style>
          @page {
            size: A4 landscape;
            margin: 10mm;
          }
          * { box-sizing: border-box; }
          body {
            font-family: Arial, Helvetica, sans-serif;
            font-size: 11px;
            color: #000;
            margin: 0;
            padding: 0;
          }
          .header {
            display: flex;
            justify-content: space-between;
            align-items: flex-end;
            border-bottom: 2px solid #002060;
            padding-bottom: 6px;
            margin-bottom: 10px;
          }
          .bank-name {
            font-size: 18px;
            font-weight: bold;
            color: #f16623;
          }
          .report-title {
            font-size: 14px;
            font-weight: bold;
            color: #002060;
            margin-top: 2px;
          }
          .meta {
            text-align: right;
            font-size: 11px;
            line-height: 1.4;
          }
          table {
            width: 100%;
            border-collapse: collapse;
          }
          thead {
            display: table-header-group;
          }
          tr {
            page-break-inside: avoid;
          }
          th, td {
            border: 1px solid #333;
            padding: 6px 8px;
            text-align: left;
            vertical-align: middle;
          }
          th {
            background-color: #002060;
            color: #fff;
            font-weight: bold;
            text-align: center;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          tbody tr:nth-child(even) {
            background-color: #f7f9fc;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .center { text-align: center; }
          .bold { font-weight: bold; }
          .mono { font-family: 'Courier New', monospace; font-size: 12px; }
          .sig-col { width: 150px; height: 26px; }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <div class="bank-name">Bank of Baroda</div>
            <div class="report-title">${reportTitle}</div>
          </div>
          <div class="meta">
            <div><strong>Date Filter:</strong> ${escapeHtml(dateRangeLabel)}</div>
            <div><strong>Printed On:</strong> ${printedDate} | <strong>Total Records:</strong> ${records.length}</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width: 60px;">S/N</th>
              <th style="width: 95px;">Received Date</th>
              <th>Customer Name</th>
              <th style="width: 150px;">Account Number</th>
              <th style="width: 110px;">Mobile No.</th>
              <th style="width: 95px;">Status</th>
              <th style="width: 160px;">Customer Signature</th>
            </tr>
          </thead>
          <tbody>
            ${
              rowsHtml ||
              '<tr><td colspan="7" class="center">No records found for the current filter.</td></tr>'
            }
          </tbody>
        </table>

        <script>
          window.onload = function() {
            window.focus();
            window.print();
          };
        </script>
      </body>
    </html>
  `;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
};