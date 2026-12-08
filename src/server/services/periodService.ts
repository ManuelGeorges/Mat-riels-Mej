import { db } from '../db';
import { OrderingPeriod } from '../../types';
import { logAudit, notifyAdminsAndResponsables } from './notificationService';

export function getOrderingPeriods(options?: { activeOnly?: boolean; teamId?: number }): OrderingPeriod[] {
  let query = `SELECT * FROM ordering_periods WHERE 1=1`;
  const params: any[] = [];

  if (options?.activeOnly) {
    query += ` AND is_active = 1`;
  }

  query += ` ORDER BY close_deadline DESC`;

  const rows = db.prepare(query).all(...params) as any[];

  return rows.map((r) => ({
    ...r,
    is_mandatory: Boolean(r.is_mandatory),
    allow_late_requests: Boolean(r.allow_late_requests),
    is_reopened: Boolean(r.is_reopened),
    is_active: Boolean(r.is_active),
  }));
}

export function getOrderingPeriodById(id: number): OrderingPeriod | null {
  const row = db.prepare('SELECT * FROM ordering_periods WHERE id = ?').get(id) as any;
  if (!row) return null;
  return {
    ...row,
    is_mandatory: Boolean(row.is_mandatory),
    allow_late_requests: Boolean(row.allow_late_requests),
    is_reopened: Boolean(row.is_reopened),
    is_active: Boolean(row.is_active),
  };
}

export function isPeriodCurrentlyOpen(period: OrderingPeriod): { isOpen: boolean; reason?: string } {
  if (!period.is_active) {
    return { isOpen: false, reason: 'Ordering period is archived or deactivated.' };
  }

  const now = new Date();
  const openTime = new Date(period.open_date);
  const closeTime = new Date(period.close_deadline);

  if (now < openTime) {
    return { isOpen: false, reason: `Ordering period has not opened yet (Opens at ${period.open_date}).` };
  }

  if (now > closeTime) {
    if (period.allow_late_requests) {
      return { isOpen: true, reason: 'Late submissions allowed with special approval.' };
    }
    return { isOpen: false, reason: `Ordering period deadline passed on ${period.close_deadline}. Submissions are locked.` };
  }

  return { isOpen: true };
}

export function isTeamEligible(period: OrderingPeriod, teamId: number | null): boolean {
  if (!teamId) return true;
  if (!period.eligible_teams || period.eligible_teams === 'all') return true;

  try {
    const list: number[] = JSON.parse(period.eligible_teams);
    return list.includes(teamId);
  } catch {
    return true;
  }
}

export function createOrderingPeriod(data: {
  title: string;
  description?: string;
  event_type: 'thursday_reunion' | 'weekend_activity' | 'camp' | 'kermess' | 'special_event';
  open_date: string;
  close_deadline: string;
  eligible_teams?: string;
  is_mandatory?: boolean;
  allow_late_requests?: boolean;
  userId: number;
}): OrderingPeriod {
  const res = db.prepare(`
    INSERT INTO ordering_periods (
      title, description, event_type, open_date, close_deadline, eligible_teams,
      is_mandatory, allow_late_requests, is_reopened, is_active, created_by_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, datetime('now'))
  `).run(
    data.title.trim(),
    data.description || '',
    data.event_type,
    data.open_date,
    data.close_deadline,
    data.eligible_teams || 'all',
    data.is_mandatory ? 1 : 0,
    data.allow_late_requests ? 1 : 0,
    data.userId
  );

  const newId = Number(res.lastInsertRowid);
  logAudit(data.userId, 'CREATE_PERIOD', 'ordering_period', newId, `Created period "${data.title}" deadline ${data.close_deadline}`);

  notifyAdminsAndResponsables('New Ordering Period Opened', `Period "${data.title}" is now open. Deadline: ${data.close_deadline}`, 'deadline');

  return getOrderingPeriodById(newId)!;
}

export function updateOrderingPeriod(
  id: number,
  data: Partial<OrderingPeriod>,
  userId: number
): OrderingPeriod {
  const current = getOrderingPeriodById(id);
  if (!current) throw new Error('Ordering period not found');

  db.prepare(`
    UPDATE ordering_periods SET
      title = COALESCE(?, title),
      description = COALESCE(?, description),
      event_type = COALESCE(?, event_type),
      open_date = COALESCE(?, open_date),
      close_deadline = COALESCE(?, close_deadline),
      eligible_teams = COALESCE(?, eligible_teams),
      is_mandatory = COALESCE(?, is_mandatory),
      allow_late_requests = COALESCE(?, allow_late_requests),
      is_reopened = COALESCE(?, is_reopened),
      is_active = COALESCE(?, is_active)
    WHERE id = ?
  `).run(
    data.title ?? null,
    data.description ?? null,
    data.event_type ?? null,
    data.open_date ?? null,
    data.close_deadline ?? null,
    data.eligible_teams ?? null,
    data.is_mandatory !== undefined ? (data.is_mandatory ? 1 : 0) : null,
    data.allow_late_requests !== undefined ? (data.allow_late_requests ? 1 : 0) : null,
    data.is_reopened !== undefined ? (data.is_reopened ? 1 : 0) : null,
    data.is_active !== undefined ? (data.is_active ? 1 : 0) : null,
    id
  );

  logAudit(userId, 'UPDATE_PERIOD', 'ordering_period', id, `Updated ordering period ${current.title}`);
  return getOrderingPeriodById(id)!;
}

export function reopenPeriod(id: number, newDeadline: string, userId: number): OrderingPeriod {
  const current = getOrderingPeriodById(id);
  if (!current) throw new Error('Ordering period not found');

  db.prepare(`
    UPDATE ordering_periods SET
      close_deadline = ?,
      is_reopened = 1,
      is_active = 1
    WHERE id = ?
  `).run(newDeadline, id);

  logAudit(userId, 'REOPEN_PERIOD', 'ordering_period', id, `Reopened period ${current.title} with new deadline ${newDeadline}`);
  return getOrderingPeriodById(id)!;
}
