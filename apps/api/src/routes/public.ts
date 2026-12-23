import { Router, type Request, type Response } from 'express';
import { admissionApplySchema } from '@cas-erp/shared';
import {
  AdmissionApplicationModel,
  CircularModel,
  DepartmentModel,
  InstitutionSettingsModel,
  ProgramModel,
  QrCredentialModel,
  UserModel,
} from '../models/index.js';
import { generateCode, verifyQrPayloadSignature } from '../utils/crypto.js';
import { parseBody } from '../utils/exports.js';

const router = Router();

// GET /overview
router.get('/overview', async (_req: Request, res: Response) => {
  try {
    const [institution, programs, departments, students, faculty, pinnedCirculars] =
      await Promise.all([
        InstitutionSettingsModel.findOne({ key: 'PRIMARY' }).lean(),
        ProgramModel.countDocuments({ status: 'ACTIVE' }),
        DepartmentModel.countDocuments({ status: 'ACTIVE' }),
        UserModel.countDocuments({ roleCode: 'STUDENT', status: 'ACTIVE' }),
        UserModel.countDocuments({ roleCode: { $in: ['FACULTY', 'DEAN_HOD'] }, status: 'ACTIVE' }),
        CircularModel.find({ isPublished: true, isPinned: true })
          .sort({ publishedAt: -1 })
          .limit(5)
          .lean(),
      ]);

    res.json({
      institution: institution || null,
      counts: {
        programs,
        departments,
        students,
        faculty,
      },
      pinnedCirculars,
    });
  } catch (err) {
    console.error('[PublicRoute:overview]', err);
    res.status(500).json({ error: 'Failed to load overview', code: 'INTERNAL_ERROR' });
  }
});

// GET /programs
router.get('/programs', async (_req: Request, res: Response) => {
  try {
    const programs = await ProgramModel.find({ status: 'ACTIVE' })
      .populate('departmentId', 'code name')
      .sort({ code: 1 })
      .lean();
    res.json({ programs });
  } catch (err) {
    console.error('[PublicRoute:programs]', err);
    res.status(500).json({ error: 'Failed to load programs', code: 'INTERNAL_ERROR' });
  }
});

// GET /circulars
router.get('/circulars', async (_req: Request, res: Response) => {
  try {
    const circulars = await CircularModel.find({ isPublished: true })
      .sort({ isPinned: -1, publishedAt: -1 })
      .lean();
    res.json({ circulars });
  } catch (err) {
    console.error('[PublicRoute:circulars]', err);
    res.status(500).json({ error: 'Failed to load circulars', code: 'INTERNAL_ERROR' });
  }
});

// POST /admissions/apply
router.post('/admissions/apply', async (req: Request, res: Response) => {
  const data = parseBody(admissionApplySchema, req.body, res);
  if (!data) return;

  try {
    const program = await ProgramModel.findOne({ _id: data.programId, status: 'ACTIVE' }).lean();
    if (!program) {
      res.status(404).json({ error: 'Selected active program not found', code: 'PROGRAM_NOT_FOUND' });
      return;
    }

    let trackingCode = generateCode('CAS-ADM');
    while (await AdmissionApplicationModel.exists({ trackingCode })) {
      trackingCode = generateCode('CAS-ADM');
    }

    const application = await AdmissionApplicationModel.create({
      trackingCode,
      applicantName: data.applicantName,
      email: data.email.toLowerCase().trim(),
      phone: data.phone,
      dob: data.dob,
      guardianName: data.guardianName,
      programId: data.programId,
      qualification: data.qualification,
      percentage: data.percentage,
      address: data.address,
      status: 'SUBMITTED',
    });

    res.status(201).json({ application });
  } catch (err: any) {
    if (err?.code === 11000) {
      res.status(409).json({ error: 'Duplicate application tracking code', code: 'DUPLICATE_KEY' });
      return;
    }
    if (err?.name === 'CastError') {
      res.status(400).json({ error: 'Invalid program ID', code: 'INVALID_ID' });
      return;
    }
    console.error('[PublicRoute:apply]', err);
    res.status(500).json({ error: 'Failed to submit application', code: 'INTERNAL_ERROR' });
  }
});

// GET /admissions/track?trackingCode=...&email=...
router.get('/admissions/track', async (req: Request, res: Response) => {
  try {
    const trackingCode = String(req.query.trackingCode || req.query.code || '').trim().toUpperCase();
    const email = String(req.query.email || '').trim().toLowerCase();

    if (!trackingCode || !email) {
      res.status(400).json({
        error: 'Both trackingCode and email are required',
        code: 'MISSING_QUERY_PARAMS',
      });
      return;
    }

    const app = await AdmissionApplicationModel.findOne({ trackingCode, email })
      .populate('programId', 'code name degreeType')
      .lean<any>();

    if (!app) {
      res.status(404).json({
        error: 'No matching application found for the provided tracking code and email',
        code: 'NOT_FOUND',
      });
      return;
    }

    const statusOrder = ['SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'APPROVED', 'CONVERTED'];
    const currentIndex = statusOrder.indexOf(app.status);
    const timeline = statusOrder.map((step, idx) => ({
      step,
      completed:
        app.status === 'REJECTED'
          ? step === 'SUBMITTED' || step === 'UNDER_REVIEW'
          : currentIndex >= idx,
      current: app.status === step,
    }));

    if (app.status === 'REJECTED') {
      timeline.push({ step: 'REJECTED', completed: true, current: true });
    }

    res.json({
      application: {
        trackingCode: app.trackingCode,
        applicantName: app.applicantName,
        email: app.email,
        program: app.programId,
        status: app.status,
        remarks: app.remarks || '',
        submittedAt: app.createdAt,
        updatedAt: app.updatedAt,
        documentCount: Array.isArray(app.documents) ? app.documents.length : 0,
        timeline,
      },
    });
  } catch (err) {
    console.error('[PublicRoute:track]', err);
    res.status(500).json({ error: 'Failed to track application', code: 'INTERNAL_ERROR' });
  }
});

// POST /qr/verify
router.post('/qr/verify', async (req: Request, res: Response) => {
  try {
    const { payload, signature, credentialId } = req.body || {};

    if (!credentialId && (!payload || !signature)) {
      res.status(400).json({
        error: 'Provide either credentialId or both payload and signature',
        code: 'INVALID_REQUEST',
      });
      return;
    }

    let credential: any = null;
    if (credentialId && typeof credentialId === 'string') {
      credential = await QrCredentialModel.findOne({
        credentialId: credentialId.trim().toUpperCase(),
      })
        .populate('subjectUserId', 'name email rollNo employeeId')
        .lean();
    } else if (payload && typeof payload === 'object' && payload.credentialId) {
      credential = await QrCredentialModel.findOne({
        credentialId: String(payload.credentialId).trim().toUpperCase(),
      })
        .populate('subjectUserId', 'name email rollNo employeeId')
        .lean();
    }

    if (!credential) {
      res.json({
        valid: false,
        status: 'NOT_FOUND',
        credential: null,
      });
      return;
    }

    if (credential.revokedAt) {
      res.json({
        valid: false,
        status: 'REVOKED',
        credential: {
          credentialId: credential.credentialId,
          docType: credential.docType,
          title: credential.title,
          revokedAt: credential.revokedAt,
        },
      });
      return;
    }

    const payloadToVerify = payload ?? credential.payload;
    const signatureToVerify = signature ?? credential.signature;
    const signatureValid = verifyQrPayloadSignature(payloadToVerify, String(signatureToVerify || ''));

    // Also verify against stored signature if caller supplied payload/signature
    const matchesStored =
      !signature || String(signature).trim().toLowerCase() === String(credential.signature).trim().toLowerCase();

    if (!signatureValid || !matchesStored) {
      res.json({
        valid: false,
        status: 'TAMPERED',
        credential: {
          credentialId: credential.credentialId,
          docType: credential.docType,
          title: credential.title,
        },
      });
      return;
    }

    res.json({
      valid: true,
      status: 'VERIFIED',
      credential: {
        credentialId: credential.credentialId,
        docType: credential.docType,
        title: credential.title,
        summary: credential.summary,
        subject: credential.subjectUserId,
        payload: credential.payload,
        issuedAt: credential.createdAt,
      },
    });
  } catch (err) {
    console.error('[PublicRoute:qr-verify]', err);
    res.status(500).json({ error: 'QR verification failed', code: 'INTERNAL_ERROR' });
  }
});

export default router;
