import fs from 'node:fs';
import path from 'node:path';
import { Router, type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import {
  admissionApplySchema,
  admissionConvertSchema,
  admissionDecisionSchema,
  roundMoney,
} from '@cas-erp/shared';
import { env } from '../config/env.js';
import {
  AdmissionApplicationModel,
  FeeInvoiceModel,
  FeePlanModel,
  LedgerEntryModel,
  ProgramModel,
  UserModel,
} from '../models/index.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { generateCode } from '../utils/crypto.js';
import { logAudit } from '../utils/audit.js';
import { parseBody } from '../utils/exports.js';

const router = Router();
router.use(authenticate);

const admissionsUploadsDir = path.join(env.uploadsDir, 'admissions');
fs.mkdirSync(admissionsUploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(admissionsUploadsDir, { recursive: true });
    cb(null, admissionsUploadsDir);
  },
  filename: (_req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${safeName}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
});

function handleError(res: Response, err: any, fallback = 'Internal server error'): void {
  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    res.status(409).json({
      error: `Duplicate value for ${field}`,
      code: 'DUPLICATE_KEY',
      field,
    });
    return;
  }
  if (err?.name === 'CastError') {
    res.status(400).json({ error: 'Invalid identifier format', code: 'INVALID_ID' });
    return;
  }
  console.error('[AdmissionsRoute]', err);
  res.status(500).json({ error: fallback, code: 'INTERNAL_ERROR' });
}

// GET /applications
router.get('/applications', requirePermission('admissions:read'), async (req: Request, res: Response) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.status) filter.status = String(req.query.status);
    if (req.query.programId) filter.programId = String(req.query.programId);

    const search = String(req.query.search || '').trim();
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ trackingCode: regex }, { applicantName: regex }, { email: regex }];
    }

    const applications = await AdmissionApplicationModel.find(filter)
      .populate('programId', 'code name degreeType')
      .populate('reviewedBy', 'name email')
      .populate('convertedStudentId', 'name email rollNo')
      .populate('convertedInvoiceId', 'invoiceNumber totalAmount status')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ applications });
  } catch (err) {
    handleError(res, err, 'Failed to load applications');
  }
});

// GET /applications/:id
router.get('/applications/:id', requirePermission('admissions:read'), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const application = await AdmissionApplicationModel.findById(id)
      .populate('programId', 'code name degreeType')
      .populate('reviewedBy', 'name email')
      .populate('convertedStudentId', 'name email rollNo')
      .populate('convertedInvoiceId', 'invoiceNumber totalAmount paidAmount balanceDue status')
      .lean();

    if (!application) {
      res.status(404).json({ error: 'Application not found', code: 'NOT_FOUND' });
      return;
    }

    res.json({ application });
  } catch (err) {
    handleError(res, err, 'Failed to load application');
  }
});

// POST /applications
router.post('/applications', requirePermission('admissions:write'), async (req: Request, res: Response) => {
  const data = parseBody(admissionApplySchema, req.body, res);
  if (!data) return;

  try {
    const program = await ProgramModel.findById(data.programId).lean();
    if (!program) {
      res.status(404).json({ error: 'Program not found', code: 'PROGRAM_NOT_FOUND' });
      return;
    }

    let trackingCode = generateCode('CAS-ADM');
    while (await AdmissionApplicationModel.exists({ trackingCode })) {
      trackingCode = generateCode('CAS-ADM');
    }

    const application = await AdmissionApplicationModel.create({
      ...data,
      trackingCode,
      email: data.email.toLowerCase().trim(),
      status: 'SUBMITTED',
    });

    await logAudit({
      req,
      action: 'ADMISSION_CREATED',
      entityType: 'AdmissionApplication',
      entityId: String(application._id),
      summary: `Created admission application ${trackingCode} for ${data.applicantName}`,
    });

    res.status(201).json({ application });
  } catch (err) {
    handleError(res, err, 'Failed to create application');
  }
});

// POST /applications/:id/decision
router.post(
  '/applications/:id/decision',
  requirePermission('admissions:write'),
  async (req: Request, res: Response) => {
    const data = parseBody(admissionDecisionSchema, req.body, res);
    if (!data) return;

    try {
      const id = String(req.params.id);
      const application = await AdmissionApplicationModel.findById(id);
      if (!application) {
        res.status(404).json({ error: 'Application not found', code: 'NOT_FOUND' });
        return;
      }

      if (application.status === 'CONVERTED') {
        res.status(409).json({
          error: 'Converted applications cannot be modified',
          code: 'ALREADY_CONVERTED',
        });
        return;
      }

      application.status = data.status;
      application.remarks = data.remarks || '';
      application.reviewedBy = req.user!.id as any;
      await application.save();

      await logAudit({
        req,
        action: 'ADMISSION_DECISION',
        entityType: 'AdmissionApplication',
        entityId: id,
        summary: `Updated application ${application.trackingCode} status to ${data.status}`,
      });

      res.json({ application });
    } catch (err) {
      handleError(res, err, 'Failed to update application decision');
    }
  }
);

// POST /applications/:id/documents
router.post(
  '/applications/:id/documents',
  requirePermission('admissions:write'),
  upload.single('file'),
  async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);
      const application = await AdmissionApplicationModel.findById(id);
      if (!application) {
        res.status(404).json({ error: 'Application not found', code: 'NOT_FOUND' });
        return;
      }

      if (!req.file) {
        res.status(400).json({ error: 'File upload is required', code: 'MISSING_FILE' });
        return;
      }

      const title = String(req.body?.title || req.file.originalname).trim();
      application.documents.push({
        title,
        fileName: req.file.originalname,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        storagePath: req.file.path,
        verified: Boolean(req.body?.verified === 'true' || req.body?.verified === true),
      });
      await application.save();

      await logAudit({
        req,
        action: 'ADMISSION_DOCUMENT_UPLOADED',
        entityType: 'AdmissionApplication',
        entityId: id,
        summary: `Uploaded document "${title}" for application ${application.trackingCode}`,
      });

      res.status(201).json({ application });
    } catch (err) {
      handleError(res, err, 'Failed to upload document');
    }
  }
);

// POST /applications/:id/convert
router.post(
  '/applications/:id/convert',
  requirePermission('admissions:convert'),
  async (req: Request, res: Response) => {
    const data = parseBody(admissionConvertSchema, req.body, res);
    if (!data) return;

    try {
      const id = String(req.params.id);
      const application = await AdmissionApplicationModel.findById(id);
      if (!application) {
        res.status(404).json({ error: 'Application not found', code: 'NOT_FOUND' });
        return;
      }

      // Idempotent return if already converted
      if (application.status === 'CONVERTED' && application.convertedStudentId) {
        const [student, invoice] = await Promise.all([
          UserModel.findById(application.convertedStudentId).select('-passwordHash').lean(),
          application.convertedInvoiceId
            ? FeeInvoiceModel.findById(application.convertedInvoiceId).lean()
            : Promise.resolve(null),
        ]);
        res.json({
          alreadyConverted: true,
          application,
          student,
          invoice,
        });
        return;
      }

      if (application.status !== 'APPROVED') {
        res.status(409).json({
          error: 'Only APPROVED applications can be converted to students',
          code: 'INVALID_STATUS',
        });
        return;
      }

      const passwordHash = await bcrypt.hash(data.initialPassword, 12);
      const studentDoc = await UserModel.create({
        name: application.applicantName,
        email: application.email.toLowerCase().trim(),
        passwordHash,
        roleCode: 'STUDENT',
        status: 'ACTIVE',
        phone: application.phone,
        rollNo: data.rollNo.trim(),
        programId: application.programId,
        semesterNumber: data.semesterNumber,
        section: (data.section || 'A').toUpperCase().trim(),
      });

      let invoiceDoc: any = null;
      if (data.feePlanId) {
        const feePlan = await FeePlanModel.findById(data.feePlanId).lean<any>();
        if (!feePlan) {
          res.status(404).json({ error: 'Selected fee plan not found', code: 'FEE_PLAN_NOT_FOUND' });
          return;
        }

        const totalAmount = roundMoney(Number(feePlan.totalAmount));
        const entryNumber = generateCode('JRN');
        const invoiceNumber = generateCode('INV');
        const today = new Date().toISOString().slice(0, 10);
        const dueDate =
          data.dueDate ||
          new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

        const ledgerEntry = await LedgerEntryModel.create({
          entryNumber,
          date: today,
          description: `Admission fee invoice ${invoiceNumber} for ${studentDoc.name} (${studentDoc.rollNo})`,
          referenceType: 'FEE_INVOICE',
          referenceId: invoiceNumber,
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

        invoiceDoc = await FeeInvoiceModel.create({
          invoiceNumber,
          studentId: studentDoc._id,
          feePlanId: feePlan._id,
          items: feePlan.items,
          totalAmount,
          paidAmount: 0,
          balanceDue: totalAmount,
          dueDate,
          status: 'UNPAID',
          ledgerEntryId: ledgerEntry._id,
        });
      }

      application.status = 'CONVERTED';
      application.convertedStudentId = studentDoc._id as any;
      if (invoiceDoc) {
        application.convertedInvoiceId = invoiceDoc._id as any;
      }
      application.reviewedBy = req.user!.id as any;
      await application.save();

      const student = await UserModel.findById(studentDoc._id).select('-passwordHash').lean();

      await logAudit({
        req,
        action: 'ADMISSION_CONVERTED',
        entityType: 'AdmissionApplication',
        entityId: id,
        summary: `Converted ${application.trackingCode} to student ${studentDoc.rollNo}${
          invoiceDoc ? ` with invoice ${invoiceDoc.invoiceNumber}` : ''
        }`,
      });

      res.status(201).json({
        alreadyConverted: false,
        application,
        student,
        invoice: invoiceDoc,
      });
    } catch (err) {
      handleError(res, err, 'Failed to convert application');
    }
  }
);

export default router;
