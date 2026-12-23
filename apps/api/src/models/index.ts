import mongoose, { Schema, type Types } from 'mongoose';
import { DAYS_OF_WEEK, ROLE_CODES, type RoleCode } from '@cas-erp/shared';

// 1. InstitutionSettings (singleton)
const institutionSettingsSchema = new Schema(
  {
    key: { type: String, unique: true, default: 'PRIMARY' },
    name: { type: String, required: true, trim: true },
    shortName: { type: String, required: true, trim: true },
    university: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    academicYear: { type: String, required: true, trim: true },
    attendanceThreshold: { type: Number, default: 75, min: 1, max: 100 },
    sessionIdleMinutes: { type: Number, default: 15, min: 5, max: 120 },
    address: { type: String, default: '' },
    contactEmail: { type: String, default: '' },
    contactPhone: { type: String, default: '' },
    setupCompletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
export const InstitutionSettingsModel =
  mongoose.models.InstitutionSettings ||
  mongoose.model('InstitutionSettings', institutionSettingsSchema);

// 2. Role
const roleSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, enum: ROLE_CODES },
    labelEn: { type: String, required: true },
    labelHi: { type: String, required: true },
    description: { type: String, default: '' },
    permissions: { type: [String], default: [] },
    isSystem: { type: Boolean, default: true },
  },
  { timestamps: true }
);
export const RoleModel = mongoose.models.Role || mongoose.model('Role', roleSchema);

// 3. User
const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    roleCode: { type: String, required: true, enum: ROLE_CODES, index: true },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE', index: true },
    phone: { type: String, default: '' },
    failedLoginAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    // Student fields
    rollNo: { type: String, unique: true, sparse: true, trim: true },
    programId: { type: Schema.Types.ObjectId, ref: 'Program', default: null },
    semesterNumber: { type: Number, default: null },
    section: { type: String, default: '' },
    parentIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    // Faculty / Staff fields
    employeeId: { type: String, unique: true, sparse: true, trim: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    designation: { type: String, default: '' },
  },
  { timestamps: true }
);
export const UserModel = mongoose.models.User || mongoose.model('User', userSchema);

// 4. Session (refresh token rotation + inactivity + revocation)
const sessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    refreshTokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    lastActivityAt: { type: Date, default: () => new Date() },
    revokedAt: { type: Date, default: null },
    userAgent: { type: String, default: '' },
    ip: { type: String, default: '' },
  },
  { timestamps: true }
);
export const SessionModel = mongoose.models.Session || mongoose.model('Session', sessionSchema);

// 5. Department
const departmentSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    hodUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
  },
  { timestamps: true }
);
export const DepartmentModel =
  mongoose.models.Department || mongoose.model('Department', departmentSchema);

// 6. Program
const programSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    degreeType: { type: String, enum: ['UG', 'PG', 'DIPLOMA', 'PHD'], default: 'UG' },
    durationSemesters: { type: Number, required: true, min: 1, max: 12 },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
  },
  { timestamps: true }
);
export const ProgramModel = mongoose.models.Program || mongoose.model('Program', programSchema);

// 7. Semester
const semesterSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    label: { type: String, required: true, trim: true },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
export const SemesterModel = mongoose.models.Semester || mongoose.model('Semester', semesterSchema);

// 8. Course
const courseSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    title: { type: String, required: true, trim: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    programId: { type: Schema.Types.ObjectId, ref: 'Program', required: true, index: true },
    semesterNumber: { type: Number, required: true, min: 1, max: 12 },
    credits: { type: Number, required: true, min: 0.5 },
    type: { type: String, enum: ['THEORY', 'LAB', 'ELECTIVE', 'PROJECT'], default: 'THEORY' },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
  },
  { timestamps: true }
);
export const CourseModel = mongoose.models.Course || mongoose.model('Course', courseSchema);

// 9. Room
const roomSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    building: { type: String, default: 'Main Block' },
    capacity: { type: Number, required: true, min: 1 },
    type: { type: String, enum: ['CLASSROOM', 'LAB', 'HALL', 'SEMINAR'], default: 'CLASSROOM' },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
  },
  { timestamps: true }
);
export const RoomModel = mongoose.models.Room || mongoose.model('Room', roomSchema);

// 10. CourseOffering
const courseOfferingSchema = new Schema(
  {
    courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
    semesterId: { type: Schema.Types.ObjectId, ref: 'Semester', required: true, index: true },
    section: { type: String, required: true, uppercase: true, trim: true, default: 'A' },
    facultyId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    maxSeats: { type: Number, default: 60, min: 1 },
    status: { type: String, enum: ['ACTIVE', 'CLOSED'], default: 'ACTIVE' },
  },
  { timestamps: true }
);
courseOfferingSchema.index({ courseId: 1, semesterId: 1, section: 1 }, { unique: true });
export const CourseOfferingModel =
  mongoose.models.CourseOffering || mongoose.model('CourseOffering', courseOfferingSchema);

// 11. Enrollment
const enrollmentSchema = new Schema(
  {
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    offeringId: { type: Schema.Types.ObjectId, ref: 'CourseOffering', required: true, index: true },
    status: { type: String, enum: ['ACTIVE', 'DROPPED'], default: 'ACTIVE' },
  },
  { timestamps: true }
);
enrollmentSchema.index({ studentId: 1, offeringId: 1 }, { unique: true });
export const EnrollmentModel =
  mongoose.models.Enrollment || mongoose.model('Enrollment', enrollmentSchema);

// 12. TimetableSlot
const timetableSlotSchema = new Schema(
  {
    semesterId: { type: Schema.Types.ObjectId, ref: 'Semester', required: true, index: true },
    offeringId: { type: Schema.Types.ObjectId, ref: 'CourseOffering', required: true, index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    facultyId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    programId: { type: Schema.Types.ObjectId, ref: 'Program', required: true, index: true },
    semesterNumber: { type: Number, required: true },
    section: { type: String, required: true },
    dayOfWeek: { type: String, enum: DAYS_OF_WEEK, required: true, index: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    startMinutes: { type: Number, required: true },
    endMinutes: { type: Number, required: true },
  },
  { timestamps: true }
);
export const TimetableSlotModel =
  mongoose.models.TimetableSlot || mongoose.model('TimetableSlot', timetableSlotSchema);

// 13. Attendance
const attendanceSchema = new Schema(
  {
    offeringId: { type: Schema.Types.ObjectId, ref: 'CourseOffering', required: true, index: true },
    enrollmentId: { type: Schema.Types.ObjectId, ref: 'Enrollment', required: true, index: true },
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    date: { type: String, required: true, index: true },
    status: { type: String, enum: ['PRESENT', 'ABSENT'], required: true },
    markedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    method: { type: String, enum: ['MANUAL', 'QR', 'DEVICE'], default: 'MANUAL' },
    remarks: { type: String, default: '' },
  },
  { timestamps: true }
);
attendanceSchema.index({ enrollmentId: 1, date: 1 }, { unique: true });
export const AttendanceModel =
  mongoose.models.Attendance || mongoose.model('Attendance', attendanceSchema);

// 14. QrAttendanceSession
const qrAttendanceSessionSchema = new Schema(
  {
    offeringId: { type: Schema.Types.ObjectId, ref: 'CourseOffering', required: true, index: true },
    date: { type: String, required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
export const QrAttendanceSessionModel =
  mongoose.models.QrAttendanceSession ||
  mongoose.model('QrAttendanceSession', qrAttendanceSessionSchema);

// 15. AdmissionApplication
const admissionApplicationSchema = new Schema(
  {
    trackingCode: { type: String, required: true, unique: true, uppercase: true },
    applicantName: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    dob: { type: String, required: true },
    guardianName: { type: String, required: true, trim: true },
    programId: { type: Schema.Types.ObjectId, ref: 'Program', required: true },
    qualification: { type: String, required: true },
    percentage: { type: Number, required: true, min: 0, max: 100 },
    address: { type: String, required: true },
    documents: [
      {
        title: String,
        fileName: String,
        mimeType: String,
        sizeBytes: Number,
        storagePath: String,
        verified: { type: Boolean, default: false },
      },
    ],
    status: {
      type: String,
      enum: ['SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'APPROVED', 'REJECTED', 'CONVERTED'],
      default: 'SUBMITTED',
      index: true,
    },
    remarks: { type: String, default: '' },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    convertedStudentId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    convertedInvoiceId: { type: Schema.Types.ObjectId, ref: 'FeeInvoice', default: null },
  },
  { timestamps: true }
);
export const AdmissionApplicationModel =
  mongoose.models.AdmissionApplication ||
  mongoose.model('AdmissionApplication', admissionApplicationSchema);

// 16. FeePlan
const feePlanSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    programId: { type: Schema.Types.ObjectId, ref: 'Program', required: true },
    semesterNumber: { type: Number, required: true, min: 1, max: 12 },
    items: [{ head: { type: String, required: true }, amount: { type: Number, required: true } }],
    totalAmount: { type: Number, required: true },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
  },
  { timestamps: true }
);
export const FeePlanModel = mongoose.models.FeePlan || mongoose.model('FeePlan', feePlanSchema);

// 17. FeeInvoice
const feeInvoiceSchema = new Schema(
  {
    invoiceNumber: { type: String, required: true, unique: true, uppercase: true },
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    feePlanId: { type: Schema.Types.ObjectId, ref: 'FeePlan', default: null },
    items: [{ head: { type: String, required: true }, amount: { type: Number, required: true } }],
    totalAmount: { type: Number, required: true },
    paidAmount: { type: Number, default: 0 },
    balanceDue: { type: Number, required: true },
    dueDate: { type: String, required: true },
    status: {
      type: String,
      enum: ['UNPAID', 'PARTIAL', 'PAID', 'CANCELLED'],
      default: 'UNPAID',
      index: true,
    },
    ledgerEntryId: { type: Schema.Types.ObjectId, ref: 'LedgerEntry', default: null },
  },
  { timestamps: true }
);
export const FeeInvoiceModel =
  mongoose.models.FeeInvoice || mongoose.model('FeeInvoice', feeInvoiceSchema);

// 18. FeeReceipt
const feeReceiptSchema = new Schema(
  {
    receiptNumber: { type: String, required: true, unique: true, uppercase: true },
    invoiceId: { type: Schema.Types.ObjectId, ref: 'FeeInvoice', required: true, index: true },
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    amount: { type: Number, required: true },
    mode: {
      type: String,
      enum: ['CASH', 'BANK_TRANSFER', 'UPI', 'CHEQUE', 'SANDBOX'],
      default: 'BANK_TRANSFER',
    },
    referenceNo: { type: String, required: true },
    idempotencyKey: { type: String, unique: true, sparse: true },
    status: { type: String, enum: ['VERIFIED', 'VOID'], default: 'VERIFIED' },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    ledgerEntryId: { type: Schema.Types.ObjectId, ref: 'LedgerEntry', default: null },
  },
  { timestamps: true }
);
export const FeeReceiptModel =
  mongoose.models.FeeReceipt || mongoose.model('FeeReceipt', feeReceiptSchema);

// 19. LedgerEntry (double-entry balanced)
const ledgerEntrySchema = new Schema(
  {
    entryNumber: { type: String, required: true, unique: true, uppercase: true },
    date: { type: String, required: true, index: true },
    description: { type: String, required: true },
    referenceType: { type: String, default: 'MANUAL' },
    referenceId: { type: String, default: null },
    lines: [
      {
        accountCode: { type: String, required: true },
        accountName: { type: String, required: true },
        debit: { type: Number, default: 0 },
        credit: { type: Number, default: 0 },
      },
    ],
    totalDebit: { type: Number, required: true },
    totalCredit: { type: Number, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);
export const LedgerEntryModel =
  mongoose.models.LedgerEntry || mongoose.model('LedgerEntry', ledgerEntrySchema);

// 20. ExamSchedule
const examScheduleSchema = new Schema(
  {
    semesterId: { type: Schema.Types.ObjectId, ref: 'Semester', required: true, index: true },
    offeringId: { type: Schema.Types.ObjectId, ref: 'CourseOffering', required: true, index: true },
    examType: {
      type: String,
      enum: ['MID_SEM', 'END_SEM', 'PRACTICAL', 'QUIZ', 'INTERNAL'],
      default: 'END_SEM',
    },
    date: { type: String, required: true, index: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    startMinutes: { type: Number, required: true },
    endMinutes: { type: Number, required: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true },
    maxMarks: { type: Number, required: true, min: 1 },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);
export const ExamScheduleModel =
  mongoose.models.ExamSchedule || mongoose.model('ExamSchedule', examScheduleSchema);

// 21. Assessment
const assessmentSchema = new Schema(
  {
    offeringId: { type: Schema.Types.ObjectId, ref: 'CourseOffering', required: true, index: true },
    title: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['ASSIGNMENT', 'QUIZ', 'MID_SEM', 'END_SEM', 'PRACTICAL', 'OTHER'],
      default: 'ASSIGNMENT',
    },
    maxMarks: { type: Number, required: true, min: 0.5 },
    weightage: { type: Number, default: 10, min: 0, max: 100 },
    isLocked: { type: Boolean, default: false },
    isPublished: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);
export const AssessmentModel =
  mongoose.models.Assessment || mongoose.model('Assessment', assessmentSchema);

// 22. MarkRecord
const markRecordSchema = new Schema(
  {
    assessmentId: { type: Schema.Types.ObjectId, ref: 'Assessment', required: true, index: true },
    offeringId: { type: Schema.Types.ObjectId, ref: 'CourseOffering', required: true, index: true },
    enrollmentId: { type: Schema.Types.ObjectId, ref: 'Enrollment', required: true, index: true },
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    marksObtained: { type: Number, required: true, min: 0 },
    remarks: { type: String, default: '' },
    enteredBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    verifiedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
markRecordSchema.index({ assessmentId: 1, enrollmentId: 1 }, { unique: true });
export const MarkRecordModel =
  mongoose.models.MarkRecord || mongoose.model('MarkRecord', markRecordSchema);

// 23. CourseNote (LMS)
const courseNoteSchema = new Schema(
  {
    offeringId: { type: Schema.Types.ObjectId, ref: 'CourseOffering', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    fileName: { type: String, default: '' },
    mimeType: { type: String, default: '' },
    sizeBytes: { type: Number, default: 0 },
    storagePath: { type: String, default: '' },
    externalUrl: { type: String, default: '' },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);
export const CourseNoteModel =
  mongoose.models.CourseNote || mongoose.model('CourseNote', courseNoteSchema);

// 24. Circular
const circularSchema = new Schema(
  {
    titleEn: { type: String, required: true, trim: true },
    titleHi: { type: String, default: '' },
    bodyEn: { type: String, required: true },
    bodyHi: { type: String, default: '' },
    category: {
      type: String,
      enum: ['GENERAL', 'ACADEMIC', 'EXAM', 'ADMISSION', 'EVENT'],
      default: 'GENERAL',
    },
    isPublished: { type: Boolean, default: true, index: true },
    isPinned: { type: Boolean, default: false },
    publishedAt: { type: Date, default: () => new Date() },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);
export const CircularModel = mongoose.models.Circular || mongoose.model('Circular', circularSchema);

// 25. QrCredential
const qrCredentialSchema = new Schema(
  {
    credentialId: { type: String, required: true, unique: true, uppercase: true },
    docType: {
      type: String,
      enum: ['TRANSCRIPT', 'ADMIT_CARD', 'FEE_RECEIPT'],
      required: true,
    },
    subjectUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    referenceId: { type: String, default: null },
    title: { type: String, required: true },
    summary: { type: String, default: '' },
    payload: { type: Schema.Types.Mixed, required: true },
    signature: { type: String, required: true },
    issuedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
export const QrCredentialModel =
  mongoose.models.QrCredential || mongoose.model('QrCredential', qrCredentialSchema);

// 26. AuditEvent
const auditEventSchema = new Schema(
  {
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorEmail: { type: String, default: 'SYSTEM' },
    actorRole: { type: String, default: 'SYSTEM' },
    action: { type: String, required: true, index: true },
    entityType: { type: String, required: true, index: true },
    entityId: { type: String, default: null },
    summary: { type: String, required: true },
    ip: { type: String, default: '' },
  },
  { timestamps: true }
);
auditEventSchema.index({ createdAt: -1 });
export const AuditEventModel =
  mongoose.models.AuditEvent || mongoose.model('AuditEvent', auditEventSchema);

export type ObjectIdLike = Types.ObjectId | string;
export type UserRoleCode = RoleCode;
