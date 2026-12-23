import { Router } from 'express';
import { qrIssueSchema } from '@cas-erp/shared';
import { QrCredentialModel, UserModel } from '../models/index.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { generateCode, signQrPayload, verifyQrPayloadSignature } from '../utils/crypto.js';
import { logAudit } from '../utils/audit.js';
import { parseBody } from '../utils/exports.js';

const router = Router();

// GET /credentials — issuers see all; STUDENT/PARENT see own / linked ward
router.get('/credentials', authenticate, async (req, res, next) => {
  try {
    const user = req.user!;
    const canIssue =
      user.roleCode === 'SUPER_ADMIN' || user.permissions.includes('qr:issue');

    const filter: Record<string, unknown> = {};
    if (canIssue) {
      if (typeof req.query.subjectUserId === 'string' && req.query.subjectUserId) {
        filter.subjectUserId = req.query.subjectUserId;
      }
    } else if (user.roleCode === 'STUDENT') {
      filter.subjectUserId = user.id;
    } else if (user.roleCode === 'PARENT') {
      const wards = await UserModel.find({ parentIds: user.id, roleCode: 'STUDENT' })
        .select('_id')
        .lean<Array<{ _id: unknown }>>();
      filter.subjectUserId = { $in: wards.map((w) => w._id) };
    } else {
      filter.subjectUserId = user.id;
    }

    const credentials = await QrCredentialModel.find(filter)
      .populate('subjectUserId', 'name email rollNo')
      .populate('issuedBy', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ credentials });
  } catch (err) {
    next(err);
  }
});

// POST /issue — builds canonical payload, signs with HMAC-SHA256, stores QrCredential
router.post('/issue', authenticate, requirePermission('qr:issue'), async (req, res, next) => {
  try {
    const data = parseBody(qrIssueSchema, req.body, res);
    if (!data) return;

    const subject = await UserModel.findById(data.subjectUserId)
      .select('name email rollNo')
      .lean<any>();
    if (!subject) {
      res.status(404).json({ error: 'Subject user not found' });
      return;
    }

    const credentialId = generateCode('QR');
    const issuedAt = new Date().toISOString();
    const payload = {
      credentialId,
      docType: data.docType,
      subjectUserId: String(subject._id),
      subjectName: subject.name,
      rollNo: subject.rollNo || '',
      referenceId: data.referenceId || null,
      title: data.title,
      summary: data.summary || '',
      issuedAt,
      metadata: data.metadata || {},
    };

    const signature = signQrPayload(payload);

    const credential = await QrCredentialModel.create({
      credentialId,
      docType: data.docType,
      subjectUserId: subject._id,
      referenceId: data.referenceId || null,
      title: data.title,
      summary: data.summary || '',
      payload,
      signature,
      issuedBy: req.user!.id,
    });

    await logAudit({
      req,
      action: 'QR_CREDENTIAL_ISSUED',
      entityType: 'QrCredential',
      entityId: String(credential._id),
      summary: `Issued signed QR credential ${credentialId} (${data.docType}) for ${subject.name}`,
    });

    res.status(201).json({ credential });
  } catch (err) {
    next(err);
  }
});

// POST /verify — constant-time HMAC-SHA256 verification
router.post('/verify', async (req, res, next) => {
  try {
    const rawCredentialId =
      typeof req.body?.credentialId === 'string'
        ? req.body.credentialId.trim().toUpperCase()
        : '';
    const rawPayload = req.body?.payload;
    const rawSignature = typeof req.body?.signature === 'string' ? req.body.signature.trim() : '';

    const lookupId = rawCredentialId || (rawPayload?.credentialId ? String(rawPayload.credentialId).toUpperCase() : '');

    let credential: any = null;
    if (lookupId) {
      credential = await QrCredentialModel.findOne({ credentialId: lookupId })
        .populate('subjectUserId', 'name email rollNo')
        .populate('issuedBy', 'name email')
        .lean();
    }

    if (rawPayload && rawSignature) {
      const signatureValid = verifyQrPayloadSignature(rawPayload, rawSignature);
      if (!signatureValid) {
        res.json({
          valid: false,
          status: 'INVALID_SIGNATURE',
          signatureValid: false,
          credential: null,
        });
        return;
      }

      if (credential) {
        const matchesStored = credential.signature === rawSignature.toLowerCase();
        if (!matchesStored) {
          res.json({
            valid: false,
            status: 'TAMPERED_PAYLOAD',
            signatureValid: false,
            credential: null,
          });
          return;
        }
        const status = credential.revokedAt ? 'REVOKED' : 'VALID';
        res.json({
          valid: status === 'VALID',
          status,
          signatureValid: true,
          credential,
        });
        return;
      }

      res.json({
        valid: true,
        status: 'VALID_UNINDEXED',
        signatureValid: true,
        credential: null,
      });
      return;
    }

    if (!credential) {
      res.status(404).json({
        valid: false,
        status: 'NOT_FOUND',
        signatureValid: false,
        credential: null,
      });
      return;
    }

    const signatureValid = verifyQrPayloadSignature(credential.payload, credential.signature);
    const status = !signatureValid
      ? 'INVALID_SIGNATURE'
      : credential.revokedAt
        ? 'REVOKED'
        : 'VALID';

    res.json({
      valid: status === 'VALID',
      status,
      signatureValid,
      credential,
    });
  } catch (err) {
    next(err);
  }
});

// POST /credentials/:id/revoke
router.post(
  '/credentials/:id/revoke',
  authenticate,
  requirePermission('qr:issue'),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const credential = await QrCredentialModel.findByIdAndUpdate(
        id,
        { $set: { revokedAt: new Date() } },
        { new: true }
      );
      if (!credential) {
        res.status(404).json({ error: 'QR credential not found' });
        return;
      }

      await logAudit({
        req,
        action: 'QR_CREDENTIAL_REVOKED',
        entityType: 'QrCredential',
        entityId: id,
        summary: `Revoked QR credential ${credential.credentialId}`,
      });

      res.json({ credential });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
