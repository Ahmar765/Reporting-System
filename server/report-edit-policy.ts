import { DateTime } from './calendar.js';

export const REPORT_EDIT_TIMEZONE = 'Asia/Karachi';
type ReportEditState = { status: string; employee_edit_count?: number; employee_edit_open?: number; first_submitted_at?: string | null; submitted_at?: string | null };

export function reportEditDeadline(report: ReportEditState): string | null {
  const submitted = report.first_submitted_at || report.submitted_at;
  if (!submitted || !Number.isFinite(Date.parse(submitted))) return null;
  const day = DateTime.fromISO(submitted, { zone: REPORT_EDIT_TIMEZONE }).toISODate();
  return DateTime.fromISO(day, { zone: REPORT_EDIT_TIMEZONE }).plus({ days: 2 }).toISO();
}

export function reportEditExpired(report: ReportEditState, at = new Date()) {
  const deadline = reportEditDeadline(report);
  return report.status !== 'draft' && (!deadline || at.getTime() >= Date.parse(deadline));
}

export function canChangeReport(report: ReportEditState, at = new Date()) {
  return report.status === 'draft' || report.status === 'correction_requested'
    && report.employee_edit_count === 1 && report.employee_edit_open === 1 && !reportEditExpired(report, at);
}

export function canStartReportEdit(report: ReportEditState, at = new Date()) {
  return ['submitted', 'corrected', 'approved', 'correction_requested'].includes(report.status)
    && (report.employee_edit_count || 0) === 0 && (report.employee_edit_open || 0) === 0 && !reportEditExpired(report, at);
}
