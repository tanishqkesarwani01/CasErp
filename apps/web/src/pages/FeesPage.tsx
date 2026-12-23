import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpenCheck, FileText, Plus, Receipt, Trash2, Layers } from 'lucide-react';
import { apiFetch } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  StatCard,
  TableWrap,
  Td,
  Th,
  inputClass,
} from '../components/UI';

type StaffTab = 'plans' | 'invoices' | 'receipts' | 'ledger';

interface FeeItem {
  head: string;
  amount: number;
}

interface FeePlan {
  _id: string;
  code: string;
  name: string;
  programId?: { _id?: string; code?: string; name?: string } | string;
  semesterNumber: number;
  items: FeeItem[];
  totalAmount: number;
  status: string;
}

interface FeeInvoice {
  _id: string;
  invoiceNumber: string;
  studentId?: { _id?: string; name?: string; rollNo?: string; email?: string } | string;
  feePlanId?: { _id?: string; name?: string; code?: string } | string | null;
  items: FeeItem[];
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  dueDate: string;
  status: 'UNPAID' | 'PARTIAL' | 'PAID' | 'CANCELLED';
}

interface FeeReceipt {
  _id: string;
  receiptNumber: string;
  invoiceId?: { _id?: string; invoiceNumber?: string } | string;
  studentId?: { _id?: string; name?: string; rollNo?: string } | string;
  amount: number;
  mode: string;
  referenceNo: string;
  status: string;
  createdAt?: string;
}

interface LedgerLine {
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
}

interface LedgerEntry {
  _id: string;
  entryNumber: string;
  date: string;
  description: string;
  referenceType?: string;
  lines: LedgerLine[];
  totalDebit: number;
  totalCredit: number;
}

function formatINR(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function invoiceTone(status: string): 'forest' | 'amber' | 'oxblood' | 'stone' {
  if (status === 'PAID') return 'forest';
  if (status === 'PARTIAL') return 'amber';
  if (status === 'CANCELLED') return 'stone';
  return 'oxblood';
}

export const FeesPage: React.FC = () => {
  const { hasPermission, user } = useAuth();
  const { t } = useI18n();

  const canStaffRead = hasPermission('fees:read', 'fees:write');
  const canWrite = hasPermission('fees:write');
  const isSelfOnly = !canStaffRead && hasPermission('fees:self');

  const [tab, setTab] = useState<StaffTab>('invoices');
  const [plans, setPlans] = useState<FeePlan[]>([]);
  const [invoices, setInvoices] = useState<FeeInvoice[]>([]);
  const [receipts, setReceipts] = useState<FeeReceipt[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [programs, setPrograms] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Create Plan Modal
  const [planOpen, setPlanOpen] = useState(false);
  const [planForm, setPlanForm] = useState({
    code: '',
    name: '',
    programId: '',
    semesterNumber: 1,
    items: [{ head: 'Tuition Fee', amount: 0 }] as FeeItem[],
  });

  // Create Invoice Modal
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [invoiceForm, setInvoiceForm] = useState({
    studentId: '',
    feePlanId: '',
    dueDate: todayIso(),
    useCustom: false,
    items: [{ head: 'Tuition Fee', amount: 0 }] as FeeItem[],
  });

  // Record Receipt Modal
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [receiptForm, setReceiptForm] = useState({
    invoiceId: '',
    amount: 0,
    mode: 'BANK_TRANSFER' as 'CASH' | 'BANK_TRANSFER' | 'UPI' | 'CHEQUE' | 'SANDBOX',
    referenceNo: '',
    idempotencyKey: '',
  });

  // Ledger Entry Modal
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [ledgerForm, setLedgerForm] = useState({
    date: todayIso(),
    description: '',
    lines: [
      { accountCode: '1010', accountName: 'Bank / Cash', debit: 0, credit: 0 },
      { accountCode: '4010', accountName: 'Tuition Fee Income', debit: 0, credit: 0 },
    ] as LedgerLine[],
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (isSelfOnly) {
        const [invRes, recRes] = await Promise.all([
          apiFetch<any>('/api/fees/invoices').catch(() => ({ invoices: [] })),
          apiFetch<any>('/api/fees/receipts').catch(() => ({ receipts: [] })),
        ]);
        setInvoices(Array.isArray(invRes) ? invRes : invRes?.invoices ?? invRes?.items ?? []);
        setReceipts(Array.isArray(recRes) ? recRes : recRes?.receipts ?? recRes?.items ?? []);
      } else {
        const [planRes, invRes, recRes, ledRes] = await Promise.all([
          apiFetch<any>('/api/fees/plans').catch(() => ({ plans: [] })),
          apiFetch<any>('/api/fees/invoices').catch(() => ({ invoices: [] })),
          apiFetch<any>('/api/fees/receipts').catch(() => ({ receipts: [] })),
          apiFetch<any>('/api/fees/ledger').catch(() => ({ entries: [] })),
        ]);
        setPlans(Array.isArray(planRes) ? planRes : planRes?.plans ?? planRes?.items ?? []);
        setInvoices(Array.isArray(invRes) ? invRes : invRes?.invoices ?? invRes?.items ?? []);
        setReceipts(Array.isArray(recRes) ? recRes : recRes?.receipts ?? recRes?.items ?? []);
        setLedger(Array.isArray(ledRes) ? ledRes : ledRes?.entries ?? ledRes?.ledger ?? []);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load financial records.');
    } finally {
      setLoading(false);
    }
  }, [isSelfOnly]);

  const loadLookups = useCallback(async () => {
    if (!canWrite) return;
    try {
      const [progRes, stuRes] = await Promise.all([
        apiFetch<any>('/api/academic/programs').catch(() => ({ programs: [] })),
        apiFetch<any>('/api/users?roleCode=STUDENT').catch(() => ({ users: [] })),
      ]);
      const pList = Array.isArray(progRes) ? progRes : progRes?.programs ?? progRes?.items ?? [];
      const sList = Array.isArray(stuRes) ? stuRes : stuRes?.users ?? stuRes?.items ?? [];
      setPrograms(pList);
      setStudents(sList);
    } catch {
      // non-fatal
    }
  }, [canWrite]);

  useEffect(() => {
    void loadAll();
    void loadLookups();
  }, [loadAll, loadLookups]);

  const summary = useMemo(() => {
    const totalBilled = invoices.reduce((s, i) => s + Number(i.totalAmount || 0), 0);
    const totalPaid = invoices.reduce((s, i) => s + Number(i.paidAmount || 0), 0);
    const balanceDue = invoices.reduce((s, i) => s + Number(i.balanceDue || 0), 0);
    return { totalBilled, totalPaid, balanceDue };
  }, [invoices]);

  const ledgerTotals = useMemo(() => {
    const totalDebit = ledgerForm.lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
    const totalCredit = ledgerForm.lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
    const balanced = totalDebit > 0 && Math.abs(totalDebit - totalCredit) < 0.005;
    return { totalDebit, totalCredit, balanced };
  }, [ledgerForm.lines]);

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      const validItems = planForm.items
        .filter((it) => it.head.trim() && Number(it.amount) > 0)
        .map((it) => ({ head: it.head.trim(), amount: Number(it.amount) }));
      if (validItems.length === 0) {
        setError('Add at least one fee head with a positive amount.');
        return;
      }
      await apiFetch('/api/fees/plans', {
        method: 'POST',
        body: JSON.stringify({
          code: planForm.code.trim(),
          name: planForm.name.trim(),
          programId: planForm.programId,
          semesterNumber: Number(planForm.semesterNumber),
          items: validItems,
        }),
      });
      setPlanOpen(false);
      setPlanForm({
        code: '',
        name: '',
        programId: '',
        semesterNumber: 1,
        items: [{ head: 'Tuition Fee', amount: 0 }],
      });
      setSuccess('Fee plan created.');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Failed to create fee plan.');
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      const payload: Record<string, any> = {
        studentId: invoiceForm.studentId,
        dueDate: invoiceForm.dueDate,
      };
      if (invoiceForm.useCustom) {
        const items = invoiceForm.items
          .filter((it) => it.head.trim() && Number(it.amount) > 0)
          .map((it) => ({ head: it.head.trim(), amount: Number(it.amount) }));
        if (items.length === 0) {
          setError('Provide at least one custom line item.');
          return;
        }
        payload.items = items;
      } else {
        if (!invoiceForm.feePlanId) {
          setError('Select a fee plan or switch to custom line items.');
          return;
        }
        payload.feePlanId = invoiceForm.feePlanId;
      }
      await apiFetch('/api/fees/invoices', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setInvoiceOpen(false);
      setSuccess('Invoice generated and posted to ledger.');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Failed to generate invoice.');
    }
  };

  const handleRecordReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await apiFetch('/api/fees/receipts', {
        method: 'POST',
        body: JSON.stringify({
          invoiceId: receiptForm.invoiceId,
          amount: Number(receiptForm.amount),
          mode: receiptForm.mode,
          referenceNo: receiptForm.referenceNo.trim(),
          ...(receiptForm.idempotencyKey.trim()
            ? { idempotencyKey: receiptForm.idempotencyKey.trim() }
            : {}),
        }),
      });
      setReceiptOpen(false);
      setReceiptForm({
        invoiceId: '',
        amount: 0,
        mode: 'BANK_TRANSFER',
        referenceNo: '',
        idempotencyKey: '',
      });
      setSuccess('Payment receipt recorded and ledger updated.');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Failed to record payment receipt.');
    }
  };

  const handleCreateLedger = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ledgerTotals.balanced) {
      setError('Journal entry must be balanced (total debits equal total credits).');
      return;
    }
    setError('');
    setSuccess('');
    try {
      await apiFetch('/api/fees/ledger', {
        method: 'POST',
        body: JSON.stringify({
          date: ledgerForm.date,
          description: ledgerForm.description.trim(),
          lines: ledgerForm.lines.map((l) => ({
            accountCode: l.accountCode.trim(),
            accountName: l.accountName.trim(),
            debit: Number(l.debit) || 0,
            credit: Number(l.credit) || 0,
          })),
        }),
      });
      setLedgerOpen(false);
      setLedgerForm({
        date: todayIso(),
        description: '',
        lines: [
          { accountCode: '1010', accountName: 'Bank / Cash', debit: 0, credit: 0 },
          { accountCode: '4010', accountName: 'Tuition Fee Income', debit: 0, credit: 0 },
        ],
      });
      setSuccess('Balanced journal entry posted to general ledger.');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Failed to post journal entry.');
    }
  };

  // Student / Parent View
  if (isSelfOnly) {
    return (
      <div>
        <PageHeader
          eyebrow={user?.roleCode === 'PARENT' ? 'Guardian Accounts' : 'Student Accounts'}
          title={t('fees')}
          subtitle="View fee invoices, outstanding balances, and verified payment receipts."
        />

        {error && (
          <div className="mb-4">
            <Alert tone="error">{error}</Alert>
          </div>
        )}

        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <StatCard label="Total Billed" value={formatINR(summary.totalBilled)} />
          <StatCard label="Total Paid" value={formatINR(summary.totalPaid)} />
          <StatCard label="Balance Due" value={formatINR(summary.balanceDue)} />
        </div>

        <div className="space-y-6">
          <section>
            <h2 className="mb-3 font-serif text-xl font-semibold text-navy">Fee Invoices</h2>
            {loading ? (
              <Card className="p-6 text-center text-sm text-muted">{t('loading')}</Card>
            ) : invoices.length === 0 ? (
              <EmptyState
                title="No invoices issued"
                description="Your tuition and institutional fee invoices will appear here once generated by the Accounts Office."
              />
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Invoice No.</Th>
                    <Th>Due Date</Th>
                    <Th className="text-right">Total</Th>
                    <Th className="text-right">Paid</Th>
                    <Th className="text-right">Balance Due</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => (
                    <tr key={inv._id}>
                      <Td className="font-mono text-xs font-medium text-navy">
                        {inv.invoiceNumber}
                      </Td>
                      <Td className="tabular-nums text-xs text-muted">{inv.dueDate}</Td>
                      <Td className="text-right tabular-nums">{formatINR(inv.totalAmount)}</Td>
                      <Td className="text-right tabular-nums text-forest">
                        {formatINR(inv.paidAmount)}
                      </Td>
                      <Td className="text-right font-semibold tabular-nums text-navy">
                        {formatINR(inv.balanceDue)}
                      </Td>
                      <Td>
                        <Badge tone={invoiceTone(inv.status)}>{inv.status}</Badge>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </section>

          <section>
            <h2 className="mb-3 font-serif text-xl font-semibold text-navy">Payment Receipts</h2>
            {receipts.length === 0 ? (
              <EmptyState
                title="No receipts yet"
                description="Verified payment receipts will be listed here once recorded by the Accounts Office."
              />
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Receipt No.</Th>
                    <Th>Invoice</Th>
                    <Th>Mode</Th>
                    <Th>Reference</Th>
                    <Th className="text-right">Amount</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {receipts.map((rec) => (
                    <tr key={rec._id}>
                      <Td className="font-mono text-xs font-medium text-navy">
                        {rec.receiptNumber}
                      </Td>
                      <Td className="font-mono text-xs text-muted">
                        {typeof rec.invoiceId === 'object' && rec.invoiceId
                          ? rec.invoiceId.invoiceNumber
                          : '—'}
                      </Td>
                      <Td className="text-xs">{rec.mode.replace('_', ' ')}</Td>
                      <Td className="font-mono text-xs text-muted">{rec.referenceNo}</Td>
                      <Td className="text-right font-semibold tabular-nums text-forest">
                        {formatINR(rec.amount)}
                      </Td>
                      <Td>
                        <Badge tone={rec.status === 'VERIFIED' ? 'forest' : 'stone'}>
                          {rec.status}
                        </Badge>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </section>
        </div>
      </div>
    );
  }

  // Staff View
  return (
    <div>
      <PageHeader
        eyebrow="Finance & Accounts"
        title={t('fees')}
        subtitle="Manage structured fee plans, student invoices, payment receipts, and balanced double-entry journal records."
        actions={
          canWrite && (
            <>
              {tab === 'plans' && (
                <Button onClick={() => setPlanOpen(true)}>
                  <Plus className="h-4 w-4" />
                  New Fee Plan
                </Button>
              )}
              {tab === 'invoices' && (
                <Button onClick={() => setInvoiceOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Generate Invoice
                </Button>
              )}
              {tab === 'receipts' && (
                <Button onClick={() => setReceiptOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Record Payment
                </Button>
              )}
              {tab === 'ledger' && (
                <Button onClick={() => setLedgerOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Post Journal Entry
                </Button>
              )}
            </>
          )
        }
      />

      {error && (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      {success && (
        <div className="mb-4">
          <Alert tone="success">{success}</Alert>
        </div>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <StatCard label="Total Billed" value={formatINR(summary.totalBilled)} />
        <StatCard label="Total Collected" value={formatINR(summary.totalPaid)} />
        <StatCard label="Outstanding Due" value={formatINR(summary.balanceDue)} />
        <StatCard label="Journal Entries" value={ledger.length} />
      </div>

      {/* Tabs */}
      <div className="mb-5 flex flex-wrap gap-1 border-b border-hairline">
        {(
          [
            { id: 'plans', label: 'Fee Plans', icon: Layers },
            { id: 'invoices', label: 'Invoices', icon: FileText },
            { id: 'receipts', label: 'Receipts', icon: Receipt },
            { id: 'ledger', label: 'Double-Entry Ledger', icon: BookOpenCheck },
          ] as { id: StaffTab; label: string; icon: React.ElementType }[]
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                tab === item.id
                  ? 'border-navy text-navy'
                  : 'border-transparent text-muted hover:text-navy'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <Card className="p-8 text-center text-sm text-muted">{t('loading')}</Card>
      ) : tab === 'plans' ? (
        plans.length === 0 ? (
          <EmptyState
            title="No fee plans configured"
            description="Create a structured fee plan with itemized fee heads to generate invoices quickly."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {plans.map((plan) => (
              <Card key={plan._id} className="p-5">
                <div className="flex items-start justify-between gap-2 border-b border-hairline pb-3">
                  <div>
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-brass">
                      {plan.code} · Sem {plan.semesterNumber}
                    </p>
                    <h3 className="mt-0.5 font-serif text-xl font-semibold text-navy">
                      {plan.name}
                    </h3>
                    <p className="text-xs text-muted">
                      {typeof plan.programId === 'object' && plan.programId
                        ? `${plan.programId.code || ''} ${plan.programId.name || ''}`
                        : ''}
                    </p>
                  </div>
                  <Badge tone={plan.status === 'ACTIVE' ? 'forest' : 'stone'}>{plan.status}</Badge>
                </div>
                <div className="mt-3 space-y-1.5">
                  {plan.items?.map((it, idx) => (
                    <div key={idx} className="flex justify-between text-xs">
                      <span className="text-muted">{it.head}</span>
                      <span className="tabular-nums text-ink">{formatINR(it.amount)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-hairline pt-3">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Total Plan Amount
                  </span>
                  <span className="font-serif text-xl font-semibold text-navy tabular-nums">
                    {formatINR(plan.totalAmount)}
                  </span>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : tab === 'invoices' ? (
        invoices.length === 0 ? (
          <EmptyState
            title="No invoices generated"
            description="Generate student fee invoices from a fee plan or custom line items."
          />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>Invoice No.</Th>
                <Th>Student</Th>
                <Th>Due Date</Th>
                <Th className="text-right">Total</Th>
                <Th className="text-right">Paid</Th>
                <Th className="text-right">Balance</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => {
                const st = typeof inv.studentId === 'object' && inv.studentId ? inv.studentId : null;
                return (
                  <tr key={inv._id}>
                    <Td className="font-mono text-xs font-medium text-navy">{inv.invoiceNumber}</Td>
                    <Td>
                      <p className="font-medium text-ink">{st?.name || 'Student'}</p>
                      {st?.rollNo && <p className="font-mono text-[11px] text-muted">{st.rollNo}</p>}
                    </Td>
                    <Td className="tabular-nums text-xs text-muted">{inv.dueDate}</Td>
                    <Td className="text-right tabular-nums">{formatINR(inv.totalAmount)}</Td>
                    <Td className="text-right tabular-nums text-forest">
                      {formatINR(inv.paidAmount)}
                    </Td>
                    <Td className="text-right font-semibold tabular-nums text-navy">
                      {formatINR(inv.balanceDue)}
                    </Td>
                    <Td>
                      <Badge tone={invoiceTone(inv.status)}>{inv.status}</Badge>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
        )
      ) : tab === 'receipts' ? (
        receipts.length === 0 ? (
          <EmptyState
            title="No payment receipts recorded"
            description="Record verified student payments against outstanding invoices to issue receipts."
          />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>Receipt No.</Th>
                <Th>Student</Th>
                <Th>Invoice</Th>
                <Th>Mode</Th>
                <Th>Reference</Th>
                <Th className="text-right">Amount</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {receipts.map((rec) => {
                const st = typeof rec.studentId === 'object' && rec.studentId ? rec.studentId : null;
                const inv = typeof rec.invoiceId === 'object' && rec.invoiceId ? rec.invoiceId : null;
                return (
                  <tr key={rec._id}>
                    <Td className="font-mono text-xs font-medium text-navy">{rec.receiptNumber}</Td>
                    <Td>
                      <p className="font-medium text-ink">{st?.name || 'Student'}</p>
                      {st?.rollNo && <p className="font-mono text-[11px] text-muted">{st.rollNo}</p>}
                    </Td>
                    <Td className="font-mono text-xs text-muted">{inv?.invoiceNumber || '—'}</Td>
                    <Td className="text-xs">{rec.mode.replace('_', ' ')}</Td>
                    <Td className="font-mono text-xs text-muted">{rec.referenceNo}</Td>
                    <Td className="text-right font-semibold tabular-nums text-forest">
                      {formatINR(rec.amount)}
                    </Td>
                    <Td>
                      <Badge tone={rec.status === 'VERIFIED' ? 'forest' : 'stone'}>
                        {rec.status}
                      </Badge>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
        )
      ) : ledger.length === 0 ? (
        <EmptyState
          title="No ledger entries yet"
          description="Invoices, receipts, and manual balanced journal entries appear in the institutional general ledger."
        />
      ) : (
        <div className="space-y-4">
          {ledger.map((entry) => (
            <Card key={entry._id} className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-stone px-4 py-2.5">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs font-semibold text-navy">
                    {entry.entryNumber}
                  </span>
                  <span className="text-xs text-muted tabular-nums">{entry.date}</span>
                  <Badge tone="navy">{entry.referenceType || 'MANUAL'}</Badge>
                </div>
                <div className="flex items-center gap-3">
                  <Badge
                    tone={
                      Math.abs((entry.totalDebit || 0) - (entry.totalCredit || 0)) < 0.01
                        ? 'forest'
                        : 'oxblood'
                    }
                  >
                    {Math.abs((entry.totalDebit || 0) - (entry.totalCredit || 0)) < 0.01
                      ? 'BALANCED'
                      : 'UNBALANCED'}
                  </Badge>
                  <span className="font-mono text-xs font-semibold text-navy tabular-nums">
                    {formatINR(entry.totalDebit)}
                  </span>
                </div>
              </div>
              <div className="px-4 py-3">
                <p className="mb-2 text-sm font-medium text-ink">{entry.description}</p>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-hairline text-left text-[10px] uppercase tracking-wider text-muted">
                      <th className="py-1.5">Code</th>
                      <th className="py-1.5">Account</th>
                      <th className="py-1.5 text-right">Debit (₹)</th>
                      <th className="py-1.5 text-right">Credit (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entry.lines?.map((line, i) => (
                      <tr key={i} className="border-b border-hairline/60 last:border-b-0">
                        <td className="py-1.5 font-mono text-muted">{line.accountCode}</td>
                        <td className="py-1.5 text-ink">{line.accountName}</td>
                        <td className="py-1.5 text-right tabular-nums">
                          {line.debit > 0 ? formatINR(line.debit) : '—'}
                        </td>
                        <td className="py-1.5 text-right tabular-nums">
                          {line.credit > 0 ? formatINR(line.credit) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create Fee Plan Modal */}
      <Modal open={planOpen} title="Create Fee Plan" onClose={() => setPlanOpen(false)} wide>
        <form onSubmit={handleCreatePlan} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Plan Code" required>
              <input
                required
                value={planForm.code}
                onChange={(e) => setPlanForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                placeholder="e.g. MTECH-CSE-S1"
                className={inputClass}
              />
            </Field>
            <Field label="Plan Name" required>
              <input
                required
                value={planForm.name}
                onChange={(e) => setPlanForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. M.Tech CSE Semester 1 Fee"
                className={inputClass}
              />
            </Field>
            <Field label="Program" required>
              <select
                required
                value={planForm.programId}
                onChange={(e) => setPlanForm((f) => ({ ...f, programId: e.target.value }))}
                className={inputClass}
              >
                <option value="">Select program...</option>
                {programs.map((p: any) => (
                  <option key={p._id} value={p._id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Semester Number" required>
              <input
                type="number"
                min={1}
                max={12}
                required
                value={planForm.semesterNumber}
                onChange={(e) =>
                  setPlanForm((f) => ({ ...f, semesterNumber: Number(e.target.value) }))
                }
                className={inputClass}
              />
            </Field>
          </div>

          <div className="border-t border-hairline pt-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                Fee Line Items
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setPlanForm((f) => ({ ...f, items: [...f.items, { head: '', amount: 0 }] }))
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add Head
              </Button>
            </div>
            <div className="space-y-2">
              {planForm.items.map((it, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    required
                    value={it.head}
                    onChange={(e) => {
                      const next = [...planForm.items];
                      next[idx] = { ...next[idx], head: e.target.value };
                      setPlanForm((f) => ({ ...f, items: next }));
                    }}
                    placeholder="Fee Head (e.g. Tuition Fee)"
                    className={inputClass}
                  />
                  <input
                    type="number"
                    min={1}
                    step="0.01"
                    required
                    value={it.amount || ''}
                    onChange={(e) => {
                      const next = [...planForm.items];
                      next[idx] = { ...next[idx], amount: Number(e.target.value) };
                      setPlanForm((f) => ({ ...f, items: next }));
                    }}
                    placeholder="Amount"
                    className={`${inputClass} max-w-[160px] tabular-nums`}
                  />
                  {planForm.items.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPlanForm((f) => ({
                          ...f,
                          items: f.items.filter((_, i) => i !== idx),
                        }))
                      }
                      className="p-2 text-muted hover:text-oxblood"
                      aria-label="Remove line"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <p className="mt-3 text-right text-sm font-semibold text-navy tabular-nums">
              Total:{' '}
              {formatINR(planForm.items.reduce((s, it) => s + (Number(it.amount) || 0), 0))}
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setPlanOpen(false)}>
              {t('cancel')}
            </Button>
            <Button type="submit">Save Fee Plan</Button>
          </div>
        </form>
      </Modal>

      {/* Generate Invoice Modal */}
      <Modal open={invoiceOpen} title="Generate Fee Invoice" onClose={() => setInvoiceOpen(false)} wide>
        <form onSubmit={handleCreateInvoice} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Student" required>
              <select
                required
                value={invoiceForm.studentId}
                onChange={(e) => setInvoiceForm((f) => ({ ...f, studentId: e.target.value }))}
                className={inputClass}
              >
                <option value="">Select student...</option>
                {students.map((s: any) => (
                  <option key={s._id} value={s._id}>
                    {s.name} {s.rollNo ? `(${s.rollNo})` : ''}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Due Date" required>
              <input
                type="date"
                required
                value={invoiceForm.dueDate}
                onChange={(e) => setInvoiceForm((f) => ({ ...f, dueDate: e.target.value }))}
                className={inputClass}
              />
            </Field>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <label className="flex items-center gap-1.5 font-medium text-ink">
              <input
                type="radio"
                checked={!invoiceForm.useCustom}
                onChange={() => setInvoiceForm((f) => ({ ...f, useCustom: false }))}
              />
              From Fee Plan
            </label>
            <label className="flex items-center gap-1.5 font-medium text-ink">
              <input
                type="radio"
                checked={invoiceForm.useCustom}
                onChange={() => setInvoiceForm((f) => ({ ...f, useCustom: true }))}
              />
              Custom Line Items
            </label>
          </div>

          {!invoiceForm.useCustom ? (
            <Field label="Fee Plan" required>
              <select
                required
                value={invoiceForm.feePlanId}
                onChange={(e) => setInvoiceForm((f) => ({ ...f, feePlanId: e.target.value }))}
                className={inputClass}
              >
                <option value="">Select a fee plan...</option>
                {plans.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.code} — {p.name} ({formatINR(p.totalAmount)})
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <div className="space-y-2">
              {invoiceForm.items.map((it, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    required
                    value={it.head}
                    onChange={(e) => {
                      const next = [...invoiceForm.items];
                      next[idx] = { ...next[idx], head: e.target.value };
                      setInvoiceForm((f) => ({ ...f, items: next }));
                    }}
                    placeholder="Fee head"
                    className={inputClass}
                  />
                  <input
                    type="number"
                    min={1}
                    step="0.01"
                    required
                    value={it.amount || ''}
                    onChange={(e) => {
                      const next = [...invoiceForm.items];
                      next[idx] = { ...next[idx], amount: Number(e.target.value) };
                      setInvoiceForm((f) => ({ ...f, items: next }));
                    }}
                    placeholder="Amount"
                    className={`${inputClass} max-w-[160px] tabular-nums`}
                  />
                  {invoiceForm.items.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setInvoiceForm((f) => ({
                          ...f,
                          items: f.items.filter((_, i) => i !== idx),
                        }))
                      }
                      className="p-2 text-muted hover:text-oxblood"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setInvoiceForm((f) => ({ ...f, items: [...f.items, { head: '', amount: 0 }] }))
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add Item
              </Button>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setInvoiceOpen(false)}>
              {t('cancel')}
            </Button>
            <Button type="submit">Generate Invoice</Button>
          </div>
        </form>
      </Modal>

      {/* Record Receipt Modal */}
      <Modal open={receiptOpen} title="Record Payment Receipt" onClose={() => setReceiptOpen(false)}>
        <form onSubmit={handleRecordReceipt} className="space-y-4">
          <Field label="Invoice" required>
            <select
              required
              value={receiptForm.invoiceId}
              onChange={(e) => {
                const inv = invoices.find((i) => i._id === e.target.value);
                setReceiptForm((f) => ({
                  ...f,
                  invoiceId: e.target.value,
                  amount: inv ? inv.balanceDue : f.amount,
                }));
              }}
              className={inputClass}
            >
              <option value="">Select unpaid/partial invoice...</option>
              {invoices
                .filter((i) => i.status !== 'PAID' && i.status !== 'CANCELLED')
                .map((i) => {
                  const st = typeof i.studentId === 'object' && i.studentId ? i.studentId : null;
                  return (
                    <option key={i._id} value={i._id}>
                      {i.invoiceNumber} — {st?.name || 'Student'} (Due: {formatINR(i.balanceDue)})
                    </option>
                  );
                })}
            </select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Amount (₹)" required>
              <input
                type="number"
                min={0.01}
                step="0.01"
                required
                value={receiptForm.amount || ''}
                onChange={(e) => setReceiptForm((f) => ({ ...f, amount: Number(e.target.value) }))}
                className={`${inputClass} tabular-nums`}
              />
            </Field>
            <Field label="Payment Mode" required>
              <select
                value={receiptForm.mode}
                onChange={(e) =>
                  setReceiptForm((f) => ({ ...f, mode: e.target.value as any }))
                }
                className={inputClass}
              >
                <option value="BANK_TRANSFER">Bank Transfer (NEFT/RTGS)</option>
                <option value="UPI">UPI</option>
                <option value="CHEQUE">Cheque / DD</option>
                <option value="CASH">Cash</option>
                <option value="SANDBOX">Sandbox</option>
              </select>
            </Field>
          </div>
          <Field label="Reference / UTR Number" required>
            <input
              required
              value={receiptForm.referenceNo}
              onChange={(e) => setReceiptForm((f) => ({ ...f, referenceNo: e.target.value }))}
              placeholder="Transaction reference..."
              className={inputClass}
            />
          </Field>
          <Field label="Idempotency Key (Optional)" hint="Prevents duplicate posting if retried.">
            <input
              value={receiptForm.idempotencyKey}
              onChange={(e) => setReceiptForm((f) => ({ ...f, idempotencyKey: e.target.value }))}
              placeholder="e.g. PAY-2026-0001"
              className={`${inputClass} font-mono text-xs`}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setReceiptOpen(false)}>
              {t('cancel')}
            </Button>
            <Button type="submit">Record Receipt</Button>
          </div>
        </form>
      </Modal>

      {/* Manual Double-Entry Ledger Modal */}
      <Modal open={ledgerOpen} title="Post Balanced Journal Entry" onClose={() => setLedgerOpen(false)} wide>
        <form onSubmit={handleCreateLedger} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Posting Date" required>
              <input
                type="date"
                required
                value={ledgerForm.date}
                onChange={(e) => setLedgerForm((f) => ({ ...f, date: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Description / Narration" required>
                <input
                  required
                  value={ledgerForm.description}
                  onChange={(e) => setLedgerForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Purpose of this journal entry..."
                  className={inputClass}
                />
              </Field>
            </div>
          </div>

          <div className="border-t border-hairline pt-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                Journal Lines
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setLedgerForm((f) => ({
                    ...f,
                    lines: [...f.lines, { accountCode: '', accountName: '', debit: 0, credit: 0 }],
                  }))
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add Line
              </Button>
            </div>

            <div className="space-y-2">
              {ledgerForm.lines.map((line, idx) => (
                <div key={idx} className="grid grid-cols-12 items-center gap-2">
                  <input
                    required
                    value={line.accountCode}
                    onChange={(e) => {
                      const next = [...ledgerForm.lines];
                      next[idx] = { ...next[idx], accountCode: e.target.value };
                      setLedgerForm((f) => ({ ...f, lines: next }));
                    }}
                    placeholder="Code"
                    className={`${inputClass} col-span-2 font-mono text-xs`}
                  />
                  <input
                    required
                    value={line.accountName}
                    onChange={(e) => {
                      const next = [...ledgerForm.lines];
                      next[idx] = { ...next[idx], accountName: e.target.value };
                      setLedgerForm((f) => ({ ...f, lines: next }));
                    }}
                    placeholder="Account name"
                    className={`${inputClass} col-span-4`}
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={line.debit || ''}
                    onChange={(e) => {
                      const next = [...ledgerForm.lines];
                      next[idx] = { ...next[idx], debit: Number(e.target.value) };
                      setLedgerForm((f) => ({ ...f, lines: next }));
                    }}
                    placeholder="Debit"
                    className={`${inputClass} col-span-2 tabular-nums`}
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={line.credit || ''}
                    onChange={(e) => {
                      const next = [...ledgerForm.lines];
                      next[idx] = { ...next[idx], credit: Number(e.target.value) };
                      setLedgerForm((f) => ({ ...f, lines: next }));
                    }}
                    placeholder="Credit"
                    className={`${inputClass} col-span-3 tabular-nums`}
                  />
                  <div className="col-span-1 text-right">
                    {ledgerForm.lines.length > 2 && (
                      <button
                        type="button"
                        onClick={() =>
                          setLedgerForm((f) => ({
                            ...f,
                            lines: f.lines.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-1 text-muted hover:text-oxblood"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border border-hairline bg-stone px-4 py-2.5 text-xs">
              <div className="flex items-center gap-6">
                <span>
                  Total Debit:{' '}
                  <strong className="font-mono text-navy tabular-nums">
                    {formatINR(ledgerTotals.totalDebit)}
                  </strong>
                </span>
                <span>
                  Total Credit:{' '}
                  <strong className="font-mono text-navy tabular-nums">
                    {formatINR(ledgerTotals.totalCredit)}
                  </strong>
                </span>
              </div>
              <Badge tone={ledgerTotals.balanced ? 'forest' : 'oxblood'}>
                {ledgerTotals.balanced ? 'BALANCED' : 'UNBALANCED'}
              </Badge>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setLedgerOpen(false)}>
              {t('cancel')}
            </Button>
            <Button type="submit" disabled={!ledgerTotals.balanced}>
              Post Entry
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
