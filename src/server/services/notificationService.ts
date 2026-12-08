import { db } from '../db';
import { AuditLog, Notification } from '../../types';

export function logAudit(
  userId: number,
  action: string,
  entityType: string,
  entityId: string | number | null,
  details: string,
  ipAddress?: string
) {
  try {
    db.prepare(`
      INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, ip_address, created_at)
      VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
    `).run(userId, action, entityType, entityId !== null ? String(entityId) : null, details, ipAddress || '127.0.0.1');
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
}

export function getAuditLogs(limit = 100, entityType?: string): AuditLog[] {
  let query = `
    SELECT a.*, u.full_name as user_name, u.role as user_role
    FROM audit_logs a
    JOIN users u ON a.user_id = u.id
  `;
  const params: any[] = [];

  if (entityType) {
    query += ` WHERE a.entity_type = ?`;
    params.push(entityType);
  }

  query += ` ORDER BY a.created_at DESC LIMIT ?`;
  params.push(limit);

  return db.prepare(query).all(...params) as unknown as AuditLog[];
}

export function clearAuditLogs(adminUserId?: number) {
  try {
    db.prepare('DELETE FROM audit_logs').run();
    if (adminUserId) {
      logAudit(
        adminUserId,
        'CLEAR_AUDIT_LOG',
        'audit',
        null,
        'Administrator purged the audit log history'
      );
    }
  } catch (err) {
    console.error('Failed to clear audit logs:', err);
    throw err;
  }
}

export function createNotification(
  userId: number,
  title: string,
  message: string,
  type: 'order' | 'inventory' | 'warning' | 'blacklist' | 'deadline' | 'system' = 'system',
  linkUrl?: string
) {
  try {
    db.prepare(`
      INSERT INTO notifications (user_id, title, message, type, link_url, is_read, created_at)
      VALUES (?, ?, ?, ?, ?, 0, datetime('now'))
    `).run(userId, title, message, type, linkUrl || null);
  } catch (err) {
    console.error('Failed to create notification:', err);
  }
}

export function notifyAdminsAndResponsables(
  title: string,
  message: string,
  type: 'order' | 'inventory' | 'warning' | 'blacklist' | 'deadline' | 'system' = 'system',
  linkUrl?: string
) {
  try {
    const users = db.prepare(`
      SELECT id FROM users WHERE role IN ('admin', 'materials_responsable') AND is_active = 1
    `).all() as { id: number }[];

    const insert = db.prepare(`
      INSERT INTO notifications (user_id, title, message, type, link_url, is_read, created_at)
      VALUES (?, ?, ?, ?, ?, 0, datetime('now'))
    `);

    for (const u of users) {
      insert.run(u.id, title, message, type, linkUrl || null);
    }
  } catch (err) {
    console.error('Failed to broadcast notifications:', err);
  }
}

export function getUserNotifications(userId: number): Notification[] {
  try {
    return db.prepare(`
      SELECT * FROM notifications
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT 50
    `).all(userId) as unknown as Notification[];
  } catch (err) {
    console.error('Failed to get user notifications:', err);
    return [];
  }
}

export function markNotificationRead(id: number, userId: number) {
  try {
    db.prepare(`
      UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?
    `).run(id, userId);
  } catch (err) {
    console.error('Failed to mark notification read:', err);
  }
}

export function markAllNotificationsRead(userId: number) {
  try {
    db.prepare(`
      UPDATE notifications SET is_read = 1 WHERE user_id = ?
    `).run(userId);
  } catch (err) {
    console.error('Failed to mark all notifications read:', err);
  }
}
