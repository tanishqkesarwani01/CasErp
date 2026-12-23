import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText, RefreshCw } from 'lucide-react';
import { apiFetch, downloadFile } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  PageHeader,
  TableWrap,
  Td,
  Th,
} from '../components/UI';

type ReportType =
  | 'course-wise'
  | 'semester-wise'
  | 'student-wise'
  | 'attendance-defaulters'
  | 'financial-ledger';

const REPORT_OPTIONS: { id: ReportType; label: string; description: string }[] = [
  {
    id: 'course-wise',
    label: 'Course-wise',
    description: 'Offering enrollment counts, faculty allocation, and academic performance summary.',
  },
  {
    id: 'semester-wise',
    label: 'Semester-wise',
    description: 'Cohort strength, active offerings, and attendance overview by semester.',
  },
  {
    id: 'student-wise',
    label: 'Student-wise',
    description: 'Consolidated roll-wise attendance standing, marks summary, and fee dues.',
  },
  {
    id: 'attendance-defaulters',
    label: 'Attendance Defaulters',
    description: 'Students below the mandatory institutional attendance threshold.',
  },
  {
    id: 'financial-ledger',
    label: 'Financial Ledger',
    description: 'Balanced double-entry journal postings with debit and credit totals.',
  },
];

function formatCell(val: unknown): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'number') {
    return Number.isInteger(val) ? String(val) : val.toFixed(2);
  }
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

function headerLabel(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export const ReportsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { t } = useI18n();

  const canExport = hasPermission('reports:export');

  const [reportType, setReportType] = useState<ReportType>('course-wise');
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);
  const [error, setError] = useState('');

  const loadReport = useCallback(async (type: ReportType) => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<any>(`/api/reports/${type}`);
      const list: Record<string, unknown>[] = Array.isArray(res)
        ? res
        : res?.rows ?? res?.data ?? res?.items ?? res?.report ?? [];
      setRows(list);
    } catch (err: any) {
      setRows([]);
      setError(err?.message || 'Failed to load report preview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReport(reportType);
  }, [reportType, loadReport]);

  const columns = useMemo(() => {
    if (rows.length === 0) return [];
    const keys = Object.keys(rows[0]).filter((k) => k !== '_id' && k !== '__v');
    return keys;
  }, [rows]);

  const handleExport = async (format: 'csv' | 'pdf') => {
    setExporting(format);
    setError('');
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      await downloadFile(
        `/api/reports/${reportType}?format=${format}`,
        `cas-erp-${reportType}-${stamp}.${format}`
      );
    } catch (err: any) {
      setError(err?.message || `Failed to export ${format.toUpperCase()} report.`);
    } finally {
      setExporting(null);
    }
  };

  const activeMeta = REPORT_OPTIONS.find((r) => r.id === reportType)!;

  return (
    <div>
      <PageHeader
        eyebrow="Institutional Analytics"
        title={t('reports')}
        subtitle="Preview live academic, attendance, and financial reports with one-click CSV and PDF exports."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadReport(reportType)}
              disabled={loading}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {t('refresh')}
            </Button>
            {canExport && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={exporting !== null}
                  onClick={() => void handleExport('csv')}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  {exporting === 'csv' ? 'Exporting...' : t('exportCsv')}
                </Button>
                <Button
                  size="sm"
                  disabled={exporting !== null}
                  onClick={() => void handleExport('pdf')}
                >
                  <FileText className="h-3.5 w-3.5" />
                  {exporting === 'pdf' ? 'Exporting...' : t('exportPdf')}
                </Button>
              </>
            )}
          </>
        }
      />

      {error && (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      )}

      {/* Report Type Selector */}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {REPORT_OPTIONS.map((opt) => {
          const active = opt.id === reportType;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setReportType(opt.id)}
              className={`border p-4 text-left transition-colors ${
                active
                  ? 'border-navy bg-navy text-paper'
                  : 'border-hairline bg-white text-ink hover:bg-stone'
              }`}
            >
              <p
                className={`font-serif text-lg font-semibold ${
                  active ? 'text-paper' : 'text-navy'
                }`}
              >
                {opt.label}
              </p>
              <p className={`mt-1 text-[11px] leading-snug ${active ? 'text-paper/80' : 'text-muted'}`}>
                {opt.description}
              </p>
            </button>
          );
        })}
      </div>

      {/* Preview Header */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-navy">
            {activeMeta.label} Report Preview
          </h2>
          <p className="text-xs text-muted">{activeMeta.description}</p>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted tabular-nums">
          <Download className="h-3.5 w-3.5 text-brass" />
          <span>
            {rows.length} row{rows.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {loading ? (
        <Card className="p-10 text-center text-sm text-muted">{t('loading')}</Card>
      ) : rows.length === 0 ? (
        <EmptyState
          title={`No ${activeMeta.label.toLowerCase()} records yet`}
          description="Populate the relevant academic, attendance, or finance modules to generate live report previews and exports."
        />
      ) : (
        <TableWrap>
          <thead>
            <tr>
              {columns.map((col) => (
                <Th key={col}>{headerLabel(col)}</Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => (
              <tr key={rIdx} className="hover:bg-paper/60">
                {columns.map((col) => {
                  const val = row[col];
                  const isNumeric = typeof val === 'number';
                  return (
                    <Td
                      key={col}
                      className={`text-xs ${isNumeric ? 'tabular-nums font-medium text-navy' : 'text-ink'}`}
                    >
                      {formatCell(val)}
                    </Td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}
    </div>
  );
};
