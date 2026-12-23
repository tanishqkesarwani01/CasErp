import { z } from 'zod';
import { PERMISSIONS, ROLE_CODES } from './roles.js';

export const roleCodeSchema = z.enum(ROLE_CODES);
export const permissionSchema = z.enum(PERMISSIONS);

export const timeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be in HH:MM 24-hour format');

export const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

// First-run bootstrap (FR-AUTH-01)
export const setupSchema = z.object({
  institutionName: z.string().min(2).max(160).default('Centre for Advanced Studies'),
  shortName: z.string().min(2).max(30).default('CAS'),
  university: z.string().min(2).max(160).default('Dr. A.P.J. Abdul Kalam Technical University'),
  city: z.string().min(2).max(80).default('Lucknow'),
  academicYear: z.string().min(4).max(30).default('2026-27'),
  attendanceThreshold: z.coerce.number().min(1).max(100).default(75),
  sessionIdleMinutes: z.coerce.number().min(5).max(120).default(15),
  adminName: z.string().min(2).max(120),
  adminEmail: z.string().email().max(160),
  adminPhone: z.string().max(30).optional().default(''),
  adminPassword: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  roleCode: roleCodeSchema.optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

export const userCreateSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(160),
  password: z.string().min(8).max(128),
  roleCode: roleCodeSchema,
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
  phone: z.string().max(30).optional().default(''),
  rollNo: z.string().max(40).optional(),
  programId: z.string().optional(),
  semesterNumber: z.coerce.number().int().min(1).max(12).optional(),
  section: z.string().max(20).optional(),
  parentIds: z.array(z.string()).optional(),
  employeeId: z.string().max(40).optional(),
  departmentId: z.string().optional(),
  designation: z.string().max(80).optional(),
});

export const userUpdateSchema = userCreateSchema
  .omit({ password: true })
  .partial()
  .extend({
    password: z.string().min(8).max(128).optional(),
  });

export const institutionSettingsSchema = z.object({
  name: z.string().min(2).max(160),
  shortName: z.string().min(2).max(30),
  university: z.string().min(2).max(160),
  city: z.string().min(2).max(80),
  academicYear: z.string().min(4).max(30),
  attendanceThreshold: z.coerce.number().min(1).max(100),
  sessionIdleMinutes: z.coerce.number().min(5).max(120),
  address: z.string().max(300).optional().default(''),
  contactEmail: z.string().max(160).optional().default(''),
  contactPhone: z.string().max(40).optional().default(''),
});

export const circularSchema = z.object({
  titleEn: z.string().min(2).max(200),
  titleHi: z.string().max(200).optional().default(''),
  bodyEn: z.string().min(2).max(4000),
  bodyHi: z.string().max(4000).optional().default(''),
  category: z.enum(['GENERAL', 'ACADEMIC', 'EXAM', 'ADMISSION', 'EVENT']).default('GENERAL'),
  isPublished: z.boolean().default(true),
  isPinned: z.boolean().default(false),
});

export const departmentSchema = z.object({
  code: z.string().min(2).max(20),
  name: z.string().min(2).max(120),
  description: z.string().max(500).optional().default(''),
  hodUserId: z.string().optional().nullable(),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
});

export const programSchema = z.object({
  code: z.string().min(2).max(20),
  name: z.string().min(2).max(160),
  departmentId: z.string().min(1),
  degreeType: z.enum(['UG', 'PG', 'DIPLOMA', 'PHD']).default('UG'),
  durationSemesters: z.coerce.number().int().min(1).max(12),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
});

export const semesterSchema = z.object({
  code: z.string().min(2).max(30),
  label: z.string().min(2).max(80),
  startDate: dateStringSchema,
  endDate: dateStringSchema,
  isActive: z.boolean().default(true),
});

export const courseSchema = z.object({
  code: z.string().min(2).max(25),
  title: z.string().min(2).max(160),
  departmentId: z.string().min(1),
  programId: z.string().min(1),
  semesterNumber: z.coerce.number().int().min(1).max(12),
  credits: z.coerce.number().min(0.5).max(20),
  type: z.enum(['THEORY', 'LAB', 'ELECTIVE', 'PROJECT']).default('THEORY'),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
});

export const roomSchema = z.object({
  code: z.string().min(1).max(20),
  name: z.string().min(1).max(80),
  building: z.string().max(80).optional().default('Main Block'),
  capacity: z.coerce.number().int().min(1).max(1000),
  type: z.enum(['CLASSROOM', 'LAB', 'HALL', 'SEMINAR']).default('CLASSROOM'),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
});

export const courseOfferingSchema = z.object({
  courseId: z.string().min(1),
  semesterId: z.string().min(1),
  section: z.string().min(1).max(20).default('A'),
  facultyId: z.string().min(1),
  maxSeats: z.coerce.number().int().min(1).max(500).default(60),
  status: z.enum(['ACTIVE', 'CLOSED']).default('ACTIVE'),
});

export const enrollmentSchema = z.object({
  studentId: z.string().min(1),
  offeringId: z.string().min(1),
});

export const bulkEnrollmentSchema = z.object({
  offeringId: z.string().min(1),
  studentIds: z.array(z.string().min(1)).min(1),
});

export const DAYS_OF_WEEK = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;

export const timetableSlotSchema = z.object({
  offeringId: z.string().min(1),
  roomId: z.string().min(1),
  dayOfWeek: z.enum(DAYS_OF_WEEK),
  startTime: timeStringSchema,
  endTime: timeStringSchema,
});

export const attendanceSubmitSchema = z.object({
  offeringId: z.string().min(1),
  date: dateStringSchema,
  entries: z
    .array(
      z.object({
        enrollmentId: z.string().min(1),
        status: z.enum(['PRESENT', 'ABSENT']),
        remarks: z.string().max(200).optional().default(''),
      })
    )
    .min(1),
});

export const qrAttendanceSessionSchema = z.object({
  offeringId: z.string().min(1),
  date: dateStringSchema,
  durationMinutes: z.coerce.number().int().min(1).max(120).default(10),
});

export const admissionApplySchema = z.object({
  applicantName: z.string().min(2).max(120),
  email: z.string().email().max(160),
  phone: z.string().min(7).max(30),
  dob: dateStringSchema,
  guardianName: z.string().min(2).max(120),
  programId: z.string().min(1),
  qualification: z.string().min(2).max(160),
  percentage: z.coerce.number().min(0).max(100),
  address: z.string().min(4).max(400),
});

export const admissionDecisionSchema = z.object({
  status: z.enum(['UNDER_REVIEW', 'VERIFIED', 'APPROVED', 'REJECTED']),
  remarks: z.string().max(500).optional().default(''),
});

export const admissionConvertSchema = z.object({
  rollNo: z.string().min(2).max(40),
  semesterNumber: z.coerce.number().int().min(1).max(12).default(1),
  section: z.string().min(1).max(20).default('A'),
  initialPassword: z.string().min(8).max(128),
  feePlanId: z.string().optional(),
  dueDate: dateStringSchema.optional(),
});

export const feePlanSchema = z.object({
  code: z.string().min(2).max(30),
  name: z.string().min(2).max(140),
  programId: z.string().min(1),
  semesterNumber: z.coerce.number().int().min(1).max(12),
  items: z
    .array(
      z.object({
        head: z.string().min(1).max(100),
        amount: z.coerce.number().positive(),
      })
    )
    .min(1),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
});

export const feeInvoiceSchema = z.object({
  studentId: z.string().min(1),
  feePlanId: z.string().optional(),
  dueDate: dateStringSchema,
  items: z
    .array(
      z.object({
        head: z.string().min(1).max(100),
        amount: z.coerce.number().positive(),
      })
    )
    .optional(),
});

export const feeReceiptSchema = z.object({
  invoiceId: z.string().min(1),
  amount: z.coerce.number().positive(),
  mode: z.enum(['CASH', 'BANK_TRANSFER', 'UPI', 'CHEQUE', 'SANDBOX']).default('BANK_TRANSFER'),
  referenceNo: z.string().min(2).max(100),
  idempotencyKey: z.string().max(120).optional(),
});

export const ledgerEntrySchema = z.object({
  date: dateStringSchema,
  description: z.string().min(2).max(240),
  lines: z
    .array(
      z.object({
        accountCode: z.string().min(2).max(30),
        accountName: z.string().min(2).max(100),
        debit: z.coerce.number().min(0).default(0),
        credit: z.coerce.number().min(0).default(0),
      })
    )
    .min(2),
});

export const examScheduleSchema = z.object({
  semesterId: z.string().min(1),
  offeringId: z.string().min(1),
  examType: z.enum(['MID_SEM', 'END_SEM', 'PRACTICAL', 'QUIZ', 'INTERNAL']).default('END_SEM'),
  date: dateStringSchema,
  startTime: timeStringSchema,
  endTime: timeStringSchema,
  roomId: z.string().min(1),
  maxMarks: z.coerce.number().positive(),
  notes: z.string().max(300).optional().default(''),
});

export const assessmentSchema = z.object({
  offeringId: z.string().min(1),
  title: z.string().min(2).max(140),
  type: z.enum(['ASSIGNMENT', 'QUIZ', 'MID_SEM', 'END_SEM', 'PRACTICAL', 'OTHER']).default('ASSIGNMENT'),
  maxMarks: z.coerce.number().positive(),
  weightage: z.coerce.number().min(0).max(100).default(10),
});

export const marksEntrySchema = z.object({
  assessmentId: z.string().min(1),
  entries: z
    .array(
      z.object({
        enrollmentId: z.string().min(1),
        marksObtained: z.coerce.number().min(0),
        remarks: z.string().max(200).optional().default(''),
      })
    )
    .min(1),
});

export const courseNoteSchema = z.object({
  offeringId: z.string().min(1),
  title: z.string().min(2).max(160),
  description: z.string().max(500).optional().default(''),
  externalUrl: z.string().url().optional().or(z.literal('')),
});

export const qrIssueSchema = z.object({
  docType: z.enum(['TRANSCRIPT', 'ADMIT_CARD', 'FEE_RECEIPT']),
  subjectUserId: z.string().min(1),
  referenceId: z.string().optional(),
  title: z.string().min(2).max(160),
  summary: z.string().max(500).optional().default(''),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
});
