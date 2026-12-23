import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { courseNoteSchema } from '@cas-erp/shared';
import { CourseNoteModel, CourseOfferingModel, EnrollmentModel } from '../models/index.js';
import { env } from '../config/env.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { logAudit } from '../utils/audit.js';
import { parseBody } from '../utils/exports.js';

const router = Router();
router.use(authenticate);

fs.mkdirSync(env.uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(env.uploadsDir, { recursive: true });
    cb(null, env.uploadsDir);
  },
  filename: (_req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}-${safeName}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
});

// GET /notes — students only see notes for actively enrolled offerings
router.get('/notes', requirePermission('lms:read'), async (req, res, next) => {
  try {
    const user = req.user!;
    const requestedOfferingId =
      typeof req.query.offeringId === 'string' && req.query.offeringId
        ? req.query.offeringId
        : undefined;

    const filter: Record<string, unknown> = {};
    if (user.roleCode === 'STUDENT') {
      const enrollments = await EnrollmentModel.find({
        studentId: user.id,
        status: 'ACTIVE',
      })
        .select('offeringId')
        .lean<Array<{ offeringId: unknown }>>();
      const enrolledIds = enrollments.map((e) => String(e.offeringId));
      if (requestedOfferingId) {
        if (!enrolledIds.includes(requestedOfferingId)) {
          res.json({ notes: [] });
          return;
        }
        filter.offeringId = requestedOfferingId;
      } else {
        filter.offeringId = { $in: enrolledIds };
      }
    } else if (requestedOfferingId) {
      filter.offeringId = requestedOfferingId;
    } else if (user.roleCode === 'FACULTY') {
      const offerings = await CourseOfferingModel.find({ facultyId: user.id })
        .select('_id')
        .lean<Array<{ _id: unknown }>>();
      filter.offeringId = { $in: offerings.map((o) => o._id) };
    }

    const notes = await CourseNoteModel.find(filter)
      .populate({
        path: 'offeringId',
        populate: [
          { path: 'courseId', select: 'code title' },
          { path: 'semesterId', select: 'code label' },
        ],
      })
      .populate('uploadedBy', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ notes });
  } catch (err) {
    next(err);
  }
});

// POST /notes — optional file upload OR externalUrl
router.post('/notes', requirePermission('lms:write'), upload.single('file'), async (req, res, next) => {
  try {
    const data = parseBody(courseNoteSchema, req.body, res);
    if (!data) {
      if (req.file) fs.rmSync(req.file.path, { force: true });
      return;
    }

    const offering = await CourseOfferingModel.findById(data.offeringId).lean<{
      _id: unknown;
      facultyId: unknown;
    }>();
    if (!offering) {
      if (req.file) fs.rmSync(req.file.path, { force: true });
      res.status(404).json({ error: 'Course offering not found' });
      return;
    }

    if (
      req.user!.roleCode === 'FACULTY' &&
      String(offering.facultyId) !== req.user!.id
    ) {
      if (req.file) fs.rmSync(req.file.path, { force: true });
      res.status(403).json({ error: 'Only assigned faculty can upload notes for this offering' });
      return;
    }

    if (!req.file && !data.externalUrl) {
      res.status(400).json({ error: 'Provide either a file attachment or an external URL' });
      return;
    }

    const note = await CourseNoteModel.create({
      offeringId: data.offeringId,
      title: data.title,
      description: data.description || '',
      fileName: req.file?.originalname || '',
      mimeType: req.file?.mimetype || '',
      sizeBytes: req.file?.size || 0,
      storagePath: req.file ? path.basename(req.file.path) : '',
      externalUrl: data.externalUrl || '',
      uploadedBy: req.user!.id,
    });

    await logAudit({
      req,
      action: 'LMS_NOTE_UPLOADED',
      entityType: 'CourseNote',
      entityId: String(note._id),
      summary: `Uploaded note "${note.title}" for offering ${data.offeringId}`,
    });

    res.status(201).json({ note });
  } catch (err) {
    next(err);
  }
});

// GET /notes/:id/download — safe attachment streaming
router.get('/notes/:id/download', requirePermission('lms:read'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const note = await CourseNoteModel.findById(id).lean<any>();
    if (!note || !note.storagePath) {
      res.status(404).json({ error: 'Note file not found' });
      return;
    }

    if (req.user!.roleCode === 'STUDENT') {
      const enrolled = await EnrollmentModel.exists({
        studentId: req.user!.id,
        offeringId: note.offeringId,
        status: 'ACTIVE',
      });
      if (!enrolled) {
        res.status(403).json({ error: 'Not enrolled in this course offering' });
        return;
      }
    }

    const resolvedPath = path.resolve(env.uploadsDir, path.basename(note.storagePath));
    if (!resolvedPath.startsWith(path.resolve(env.uploadsDir)) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'Stored file missing on disk' });
      return;
    }

    const downloadName = (note.fileName || path.basename(resolvedPath)).replace(/["\r\n]/g, '');
    res.setHeader('Content-Type', note.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
    fs.createReadStream(resolvedPath).pipe(res);
  } catch (err) {
    next(err);
  }
});

// DELETE /notes/:id
router.delete('/notes/:id', requirePermission('lms:write'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const note = await CourseNoteModel.findById(id).lean<any>();
    if (!note) {
      res.status(404).json({ error: 'Note not found' });
      return;
    }

    if (
      req.user!.roleCode === 'FACULTY' &&
      String(note.uploadedBy) !== req.user!.id
    ) {
      res.status(403).json({ error: 'Only the uploader or admin can delete this note' });
      return;
    }

    if (note.storagePath) {
      const resolvedPath = path.resolve(env.uploadsDir, path.basename(note.storagePath));
      if (resolvedPath.startsWith(path.resolve(env.uploadsDir)) && fs.existsSync(resolvedPath)) {
        fs.rmSync(resolvedPath, { force: true });
      }
    }

    await CourseNoteModel.findByIdAndDelete(id);

    await logAudit({
      req,
      action: 'LMS_NOTE_DELETED',
      entityType: 'CourseNote',
      entityId: id,
      summary: `Deleted note "${note.title}"`,
    });

    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
