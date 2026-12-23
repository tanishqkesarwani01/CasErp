/**
 * Pure domain calculation helpers aligned with SRS BR-03, BR-04, BR-05, BR-06, BR-09, BR-10.
 */

export function calculateAttendancePercent(attended: number, held: number): number {
  if (!Number.isFinite(attended) || !Number.isFinite(held)) {
    throw new Error('Attendance counts must be finite numbers');
  }
  if (attended < 0 || held < 0) {
    throw new Error('Attendance counts cannot be negative');
  }
  if (held === 0) {
    return 0;
  }
  if (attended > held) {
    throw new Error('Attended sessions cannot exceed held sessions');
  }
  return Math.round((attended / held) * 10000) / 100;
}

export function isAttendanceDefaulter(
  attended: number,
  held: number,
  threshold = 75
): boolean {
  if (held <= 0) return false;
  return calculateAttendancePercent(attended, held) < threshold;
}

export interface WeightedAssessmentInput {
  marksObtained: number;
  maxMarks: number;
  weightage: number;
}

export interface WeightedAssessmentResult {
  totalPercentage: number;
  totalWeight: number;
  usedFallbackEqualWeights: boolean;
}

export function calculateWeightedTotal(
  items: WeightedAssessmentInput[]
): WeightedAssessmentResult {
  if (items.length === 0) {
    return { totalPercentage: 0, totalWeight: 0, usedFallbackEqualWeights: false };
  }

  for (const item of items) {
    if (item.maxMarks <= 0) {
      throw new Error('Assessment max marks must be greater than zero');
    }
    if (item.marksObtained < 0 || item.marksObtained > item.maxMarks) {
      throw new Error('Marks obtained must be between 0 and max marks');
    }
    if (item.weightage < 0) {
      throw new Error('Assessment weightage cannot be negative');
    }
  }

  const totalWeight = items.reduce((sum, item) => sum + item.weightage, 0);
  if (totalWeight > 0) {
    const weightedSum = items.reduce(
      (sum, item) => sum + (item.marksObtained / item.maxMarks) * item.weightage,
      0
    );
    return {
      totalPercentage: Math.round((weightedSum / totalWeight) * 10000) / 100,
      totalWeight: Math.round(totalWeight * 100) / 100,
      usedFallbackEqualWeights: false,
    };
  }

  // Fallback when all configured weights are 0: proportional sum of obtained / max
  const totalObtained = items.reduce((sum, item) => sum + item.marksObtained, 0);
  const totalMax = items.reduce((sum, item) => sum + item.maxMarks, 0);
  return {
    totalPercentage: totalMax > 0 ? Math.round((totalObtained / totalMax) * 10000) / 100 : 0,
    totalWeight: 0,
    usedFallbackEqualWeights: true,
  };
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface LedgerLineInput {
  debit: number;
  credit: number;
}

export function validateLedgerBalance(lines: LedgerLineInput[]): {
  balanced: boolean;
  totalDebit: number;
  totalCredit: number;
} {
  const totalDebit = roundMoney(lines.reduce((sum, l) => sum + (Number(l.debit) || 0), 0));
  const totalCredit = roundMoney(lines.reduce((sum, l) => sum + (Number(l.credit) || 0), 0));
  return {
    balanced: totalDebit > 0 && Math.abs(totalDebit - totalCredit) < 0.005,
    totalDebit,
    totalCredit,
  };
}

export function timeToMinutes(hhmm: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) {
    throw new Error(`Invalid time format "${hhmm}". Expected HH:MM (24-hour).`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

export function timeRangesOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number
): boolean {
  return startA < endB && startB < endA;
}

export function canonicalJsonStringify(obj: unknown): string {
  if (obj === null || typeof obj !== 'object') {
    return JSON.stringify(obj);
  }
  if (Array.isArray(obj)) {
    return `[${obj.map((item) => canonicalJsonStringify(item)).join(',')}]`;
  }
  const keys = Object.keys(obj as Record<string, unknown>).sort();
  const entries = keys.map(
    (k) => `${JSON.stringify(k)}:${canonicalJsonStringify((obj as Record<string, unknown>)[k])}`
  );
  return `{${entries.join(',')}}`;
}
