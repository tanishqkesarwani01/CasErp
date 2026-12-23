import { Router, type Request } from 'express';
import {
  feeInvoiceSchema,
  feePlanSchema,
  feeReceiptSchema,
  ledgerEntrySchema,
  roundMoney,
  validateLedgerBalance,
} from '@cas-erp/shared';
import {
  FeeInvoiceModel,
  FeePlanModel,
  FeeReceiptModel,
  LedgerEntryModel,
  UserModel,
} from '../models/index.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { generateCode } from '../utils/crypto.js';
import { logAudit } from '../utils/audit.js';
import { parseBody } from '../utils/exports.js';

const router = Router();
router.use(authenticate);

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

async function resolveStudentIdForSelf(
  req: Request,
  requestedStudentId?: string
): Promise<{ studentId: string } | { error: string; status: number }> {
  const user = req.user!;
  if (user.roleCode === 'STUDENT') return { studentId: user.id };
  if (user.roleCode === 'PARENT') {
    const query: Record<string, unknown> = { parentIds: user.id, roleCode: 'STUDENT' };
    if (requestedStudentId) query._id = requestedStudentId;
    const ward = await UserModel.findOne(query).select('_id').lean<{ _id: unknown }>();
    if (!ward) return { error: 'No linked student ward found', status: 403 };
    return { studentId: String(ward._id) };
  }
  return { studentId: requestedStudentId || user.id };
}

// --- FEE PLANS ---
router.get('/plans', requirePermission('fees:read'), async (_req, res, next) => {
  try {
    const plans = await FeePlanModel.find()
      .populate('programId', 'code name')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ plans });
  } catch (err) {
    next(err);
  }
});

router.post('/plans', requirePermission('fees:write'), async (req, res, next) => {
  try {
    const data = parseBody(feePlanSchema, req.body, res);
    if (!data) return;

    const totalAmount = roundMoney(data.items.reduce((sum, i) => sum + i.amount, 0));
    const plan = await FeePlanModel.create({
      ...data,
      code: data.code.toUpperCase(),
      totalAmount,
    });

    await logAudit({
      req,
      action: 'FEE_PLAN_CREATED',
      entityType: 'FeePlan',
      entityId: String(plan._id),
      summary: `Created fee plan ${plan.code} (₹${totalAmount})`,
    });

    res.status(201).json({ plan });
  } catch (err) {
    next(err);
  }
});

router.put('/plans/:id', requirePermission('fees:write'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = parseBody(feePlanSchema, req.body, res);
    if (!data) return;

    const totalAmount = roundMoney(data.items.reduce((sum, i) => sum + i.amount, 0));
    const plan = await FeePlanModel.findByIdAndUpdate(
      id,
      { ...data, code: data.code.toUpperCase(), totalAmount },
      { new: true, runValidators: true }
    );
    if (!plan) {
      res.status(404).json({ error: 'Fee plan not found' });
      return;
    }

    await logAudit({
      req,
      action: 'FEE_PLAN_UPDATED',
      entityType: 'FeePlan',
      entityId: String(plan._id),
      summary: `Updated fee plan ${plan.code} (₹${totalAmount})`,
    });

    res.json({ plan });
  } catch (err) {
    next(err);
  }
});

router.delete('/plans/:id', requirePermission('fees:write'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const deleted = await FeePlanModel.findByIdAndDelete(id);
    if (!deleted) {
      res.status(404).json({ error: 'Fee plan not found' });
      return;
    }
    await logAudit({
      req,
      action: 'FEE_PLAN_DELETED',
      entityType: 'FeePlan',
      entityId: id,
      summary: `Deleted fee plan ${deleted.code}`,
    });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

// --- INVOICES ---
router.get('/invoices', requirePermission('fees:read'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.studentId === 'string' && req.query.studentId) {
      filter.studentId = req.query.studentId;
    }
    if (typeof req.query.status === 'string' && req.query.status) {
      filter.status = req.query.status;
    }

    const invoices = await FeeInvoiceModel.find(filter)
      .populate('studentId', 'name email rollNo')
      .populate('feePlanId', 'code name')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ invoices });
  } catch (err) {
    next(err);
  }
});

router.post('/invoices', requirePermission('fees:write'), async (req, res, next) => {
  try {
    const data = parseBody(feeInvoiceSchema, req.body, res);
    if (!data) return;

    const student = await UserModel.findById(data.studentId).select('_id name rollNo').lean<any>();
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }

    let items = data.items;
    if ((!items || items.length === 0) && data.feePlanId) {
      const plan = await FeePlanModel.findById(data.feePlanId).lean<{
        items: Array<{ head: string; amount: number }>;
      }>();
      if (!plan) {
        res.status(404).json({ error: 'Fee plan not found' });
        return;
      }
      items = plan.items;
    }

    if (!items || items.length === 0) {
      res.status(400).json({ error: 'Provide either feePlanId or line items for the invoice' });
      return;
    }

    const totalAmount = roundMoney(items.reduce((sum, i) => sum + Number(i.amount), 0));
    const invoiceNumber = generateCode('INV');

    const invoice = await FeeInvoiceModel.create({
      invoiceNumber,
      studentId: data.studentId,
      feePlanId: data.feePlanId || null,
      items,
      totalAmount,
      paidAmount: 0,
      balanceDue: totalAmount,
      dueDate: data.dueDate,
      status: 'UNPAID',
    });

    // Auto-post balanced double-entry ledger: DR 1100 Accounts Receivable, CR 4000 Fee Income
    const entry = await LedgerEntryModel.create({
      entryNumber: generateCode('JRN'),
      date: todayIso(),
      description: `Invoice ${invoiceNumber} issued to ${student.name}`,
      referenceType: 'INVOICE',
      referenceId: String(invoice._id),
      lines: [
        {
          accountCode: '1100',
          accountName: 'Accounts Receivable',
          debit: totalAmount,
          credit: 0,
        },
        {
          accountCode: '4000',
          accountName: 'Fee Income',
          debit: 0,
          credit: totalAmount,
        },
      ],
      totalDebit: totalAmount,
      totalCredit: totalAmount,
      createdBy: req.user!.id,
    });

    invoice.ledgerEntryId = entry._id;
    await invoice.save();

    await logAudit({
      req,
      action: 'FEE_INVOICE_CREATED',
      entityType: 'FeeInvoice',
      entityId: String(invoice._id),
      summary: `Issued invoice ${invoiceNumber} for ₹${totalAmount} to ${student.name}`,
    });

    res.status(201).json({ invoice, ledgerEntry: entry });
  } catch (err) {
    next(err);
  }
});

// --- RECEIPTS ---
router.get('/receipts', requirePermission('fees:read'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.studentId === 'string' && req.query.studentId) {
      filter.studentId = req.query.studentId;
    }
    if (typeof req.query.invoiceId === 'string' && req.query.invoiceId) {
      filter.invoiceId = req.query.invoiceId;
    }

    const receipts = await FeeReceiptModel.find(filter)
      .populate('studentId', 'name email rollNo')
      .populate('invoiceId', 'invoiceNumber totalAmount balanceDue status')
      .populate('verifiedBy', 'name email')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ receipts });
  } catch (err) {
    next(err);
  }
});

router.post('/receipts', requirePermission('fees:write'), async (req, res, next) => {
  try {
    const data = parseBody(feeReceiptSchema, req.body, res);
    if (!data) return;

    // Idempotency check
    if (data.idempotencyKey) {
      const existing = await FeeReceiptModel.findOne({ idempotencyKey: data.idempotencyKey })
        .populate('invoiceId', 'invoiceNumber totalAmount paidAmount balanceDue status')
        .lean();
      if (existing) {
        res.status(200).json({ receipt: existing, idempotentReplay: true });
        return;
      }
    }

    const invoice = await FeeInvoiceModel.findById(data.invoiceId);
    if (!invoice) {
      res.status(404).json({ error: 'Fee invoice not found' });
      return;
    }
    if (invoice.status === 'CANCELLED') {
      res.status(400).json({ error: 'Cannot record payment against a cancelled invoice' });
      return;
    }

    const amount = roundMoney(data.amount);
    // BR-11: No overpayment beyond balanceDue
    if (amount > invoice.balanceDue + 0.005) {
      res.status(400).json({
        error: `Payment amount (₹${amount}) exceeds invoice balance due (₹${invoice.balanceDue})`,
        code: 'OVERPAYMENT_REJECTED',
      });
      return;
    }

    const newPaid = roundMoney(invoice.paidAmount + amount);
    const newBalance = Math.max(0, roundMoney(invoice.totalAmount - newPaid));
    const newStatus = newBalance <= 0.005 ? 'PAID' : 'PARTIAL';

    const receiptNumber = generateCode('RCP');
    const receipt = await FeeReceiptModel.create({
      receiptNumber,
      invoiceId: invoice._id,
      studentId: invoice.studentId,
      amount,
      mode: data.mode,
      referenceNo: data.referenceNo,
      idempotencyKey: data.idempotencyKey || undefined,
      status: 'VERIFIED',
      verifiedBy: req.user!.id,
    });

    // Auto-post balanced double-entry ledger: DR 1000 Cash/Bank, CR 1100 Accounts Receivable
    const entry = await LedgerEntryModel.create({
      entryNumber: generateCode('JRN'),
      date: todayIso(),
      description: `Receipt ${receiptNumber} against invoice ${invoice.invoiceNumber} (${data.mode})`,
      referenceType: 'RECEIPT',
      referenceId: String(receipt._id),
      lines: [
        {
          accountCode: '1000',
          accountName: 'Cash/Bank',
          debit: amount,
          credit: 0,
        },
        {
          accountCode: '1100',
          accountName: 'Accounts Receivable',
          debit: 0,
          credit: amount,
        },
      ],
      totalDebit: amount,
      totalCredit: amount,
      createdBy: req.user!.id,
    });

    receipt.ledgerEntryId = entry._id;
    await receipt.save();

    invoice.paidAmount = newPaid;
    invoice.balanceDue = newBalance;
    invoice.status = newStatus;
    await invoice.save();

    await logAudit({
      req,
      action: 'FEE_RECEIPT_RECORDED',
      entityType: 'FeeReceipt',
      entityId: String(receipt._id),
      summary: `Recorded receipt ${receiptNumber} of ₹${amount} against ${invoice.invoiceNumber}`,
    });

    res.status(201).json({ receipt, invoice, ledgerEntry: entry });
  } catch (err) {
    next(err);
  }
});

// --- LEDGER (DOUBLE-ENTRY) ---
router.get('/ledger', requirePermission('fees:read'), async (_req, res, next) => {
  try {
    const entries = await LedgerEntryModel.find()
      .populate('createdBy', 'name email')
      .sort({ date: -1, createdAt: -1 })
      .lean<Array<{ totalDebit: number; totalCredit: number }>>();

    const totalDebit = roundMoney(entries.reduce((sum, e) => sum + (e.totalDebit || 0), 0));
    const totalCredit = roundMoney(entries.reduce((sum, e) => sum + (e.totalCredit || 0), 0));
    const balanced = Math.abs(totalDebit - totalCredit) < 0.005;

    res.json({ entries, totalDebit, totalCredit, balanced });
  } catch (err) {
    next(err);
  }
});

router.post('/ledger', requirePermission('fees:write'), async (req, res, next) => {
  try {
    const data = parseBody(ledgerEntrySchema, req.body, res);
    if (!data) return;

    const normalizedLines = data.lines.map((l) => ({
      ...l,
      debit: roundMoney(l.debit ?? 0),
      credit: roundMoney(l.credit ?? 0),
    }));

    // BR-10: Balanced double-entry check
    const check = validateLedgerBalance(normalizedLines);
    if (!check.balanced) {
      res.status(400).json({
        error: `Ledger entry is unbalanced: DR ₹${check.totalDebit} != CR ₹${check.totalCredit}`,
        code: 'UNBALANCED_LEDGER_ENTRY',
        totalDebit: check.totalDebit,
        totalCredit: check.totalCredit,
      });
      return;
    }

    const entry = await LedgerEntryModel.create({
      entryNumber: generateCode('JRN'),
      date: data.date,
      description: data.description,
      referenceType: 'MANUAL',
      lines: normalizedLines,
      totalDebit: check.totalDebit,
      totalCredit: check.totalCredit,
      createdBy: req.user!.id,
    });

    await logAudit({
      req,
      action: 'LEDGER_ENTRY_POSTED',
      entityType: 'LedgerEntry',
      entityId: String(entry._id),
      summary: `Posted balanced journal entry ${entry.entryNumber} (₹${check.totalDebit})`,
    });

    res.status(201).json({ entry });
  } catch (err) {
    next(err);
  }
});

// --- SELF / PARENT VIEW ---
router.get('/my', requirePermission('fees:self'), async (req, res, next) => {
  try {
    const requested = typeof req.query.studentId === 'string' ? req.query.studentId : undefined;
    const resolved = await resolveStudentIdForSelf(req, requested);
    if ('error' in resolved) {
      res.status(resolved.status).json({ error: resolved.error });
      return;
    }

    const [invoices, receipts] = await Promise.all([
      FeeInvoiceModel.find({ studentId: resolved.studentId })
        .populate('feePlanId', 'code name')
        .sort({ createdAt: -1 })
        .lean<any[]>(),
      FeeReceiptModel.find({ studentId: resolved.studentId })
        .populate('invoiceId', 'invoiceNumber')
        .sort({ createdAt: -1 })
        .lean<any[]>(),
    ]);

    const totalBilled = roundMoney(invoices.reduce((sum, inv) => sum + (inv.totalAmount || 0), 0));
    const totalPaid = roundMoney(invoices.reduce((sum, inv) => sum + (inv.paidAmount || 0), 0));
    const totalDue = roundMoney(invoices.reduce((sum, inv) => sum + (inv.balanceDue || 0), 0));

    res.json({
      studentId: resolved.studentId,
      summary: { totalBilled, totalPaid, totalDue },
      invoices,
      receipts,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
