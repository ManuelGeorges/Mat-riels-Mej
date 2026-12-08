import { db } from '../db';
import { DashboardStats, Order, AuditLog } from '../../types';
import { getOutstandingReturns } from './orderService';
import { logAudit } from './notificationService';

export function getDashboardStats(): DashboardStats {
  const chefs = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'chef' AND is_active = 1").get() as any;
  const responsables = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'materials_responsable' AND is_active = 1").get() as any;
  const teams = db.prepare("SELECT COUNT(*) as count FROM teams WHERE is_active = 1").get() as any;

  const nowIso = new Date().toISOString();
  const openPeriods = db.prepare(`
    SELECT COUNT(*) as count FROM ordering_periods
    WHERE is_active = 1 AND open_date <= ? AND close_deadline >= ?
  `).get(nowIso, nowIso) as any;

  const pendingOrders = db.prepare(`
    SELECT COUNT(*) as count FROM orders
    WHERE status IN ('submitted', 'under_review', 'preparing', 'changes_requested')
  `).get() as any;

  const readyOrders = db.prepare(`
    SELECT COUNT(*) as count FROM orders
    WHERE status = 'ready_for_collection'
  `).get() as any;

  const lowStock = db.prepare(`
    SELECT COUNT(*) as count FROM materials
    WHERE is_active = 1 AND available_stock <= min_stock_alert
  `).get() as any;

  const activeWarnings = db.prepare(`
    SELECT COUNT(*) as count FROM warnings
    WHERE status = 'active'
  `).get() as any;

  const blacklisted = db.prepare(`
    SELECT COUNT(*) as count FROM blacklists
    WHERE is_blacklisted = 1
  `).get() as any;

  const outstanding = getOutstandingReturns();
  const overdueReturnsCount = outstanding.filter((o) => o.days_overdue > 0).length;

  const recentOrders = db.prepare(`
    SELECT o.*, u.full_name as chef_name, t.name as team_name
    FROM orders o
    JOIN users u ON o.chef_id = u.id
    JOIN teams t ON o.team_id = t.id
    ORDER BY o.created_at DESC
    LIMIT 6
  `).all() as unknown as Order[];

  const recentActivity = db.prepare(`
    SELECT a.*, u.full_name as user_name, u.role as user_role
    FROM audit_logs a
    JOIN users u ON a.user_id = u.id
    ORDER BY a.created_at DESC
    LIMIT 8
  `).all() as unknown as AuditLog[];

  return {
    totalChefs: Number(chefs?.count || 0),
    totalResponsables: Number(responsables?.count || 0),
    totalTeams: Number(teams?.count || 0),
    openPeriodsCount: Number(openPeriods?.count || 0),
    pendingOrdersCount: Number(pendingOrders?.count || 0),
    readyOrdersCount: Number(readyOrders?.count || 0),
    overdueReturnsCount,
    lowStockCount: Number(lowStock?.count || 0),
    activeWarningsCount: Number(activeWarnings?.count || 0),
    blacklistedChefsCount: Number(blacklisted?.count || 0),
    recentOrders,
    recentActivity,
  };
}

export function getPopularMaterialsReport(limit = 10) {
  return db.prepare(`
    SELECT m.id, m.name, m.item_code, m.category,
           COUNT(oi.id) as order_count,
           COALESCE(SUM(oi.approved_qty), 0) as total_approved_units,
           COALESCE(SUM(oi.returned_qty), 0) as total_returned_units,
           COALESCE(SUM(oi.missing_damaged_qty), 0) as total_lost_or_damaged
    FROM materials m
    INNER JOIN order_items oi ON m.id = oi.material_id
    GROUP BY m.id
    HAVING COUNT(oi.id) > 0 AND (COALESCE(SUM(oi.approved_qty), 0) > 0 OR COALESCE(SUM(oi.requested_qty), 0) > 0)
    ORDER BY total_approved_units DESC, order_count DESC
    LIMIT ?
  `).all(limit);
}

export function clearAllOrdersData(adminUserId: number): void {
  db.exec(`
    DELETE FROM order_items;
    DELETE FROM order_history;
    DELETE FROM orders;
    UPDATE materials SET borrowed_stock = 0, available_stock = total_stock - damaged_stock;
    DELETE FROM notifications WHERE type IN ('order_status', 'order_submitted', 'order_ready', 'order_approved');
  `);
  logAudit(adminUserId, 'CLEAR_ALL_ORDERS', 'orders', 'all', 'Administrator cleared all order history to reset for new orders.');
}

export function getLossAndDamageReport() {
  return db.prepare(`
    SELECT m.id, m.name, m.item_code, m.category, m.total_stock, m.damaged_stock,
           SUM(CASE WHEN sm.type = 'damaged' THEN sm.quantity ELSE 0 END) as recorded_damages,
           SUM(CASE WHEN sm.type = 'lost' THEN sm.quantity ELSE 0 END) as recorded_losses
    FROM materials m
    LEFT JOIN stock_movements sm ON m.id = sm.material_id
    GROUP BY m.id
    HAVING (m.damaged_stock > 0 OR recorded_damages > 0 OR recorded_losses > 0)
    ORDER BY (recorded_damages + recorded_losses) DESC
  `).all();
}

function escapeCsv(value: any): string {
  if (value === null || value === undefined) return '""';
  const stringVal = String(value).replace(/"/g, '""');
  return `"${stringVal}"`;
}

export function generateOrdersCsv(): string {
  const rows = db.prepare(`
    SELECT o.order_number, u.full_name as chef_name, t.name as team_name,
           o.status, o.intended_activity, o.required_date, o.collection_date, o.return_date,
           o.created_at, o.chef_notes, o.responsable_notes
    FROM orders o
    JOIN users u ON o.chef_id = u.id
    JOIN teams t ON o.team_id = t.id
    ORDER BY o.created_at DESC
  `).all() as any[];

  const headers = ['Order Number', 'Chef', 'Team', 'Status', 'Activity', 'Required Date', 'Collection Date', 'Return Date', 'Created At', 'Chef Notes', 'Responsable Notes'];
  const lines = [headers.join(',')];

  for (const r of rows) {
    lines.push([
      escapeCsv(r.order_number),
      escapeCsv(r.chef_name),
      escapeCsv(r.team_name),
      escapeCsv(r.status),
      escapeCsv(r.intended_activity),
      escapeCsv(r.required_date),
      escapeCsv(r.collection_date),
      escapeCsv(r.return_date),
      escapeCsv(r.created_at),
      escapeCsv(r.chef_notes),
      escapeCsv(r.responsable_notes),
    ].join(','));
  }

  return lines.join('\n');
}

export function generateInventoryCsv(): string {
  const rows = db.prepare(`
    SELECT item_code, name, category, total_stock, available_stock, borrowed_stock,
           damaged_stock, storage_location, condition, is_consumable, min_stock_alert, notes
    FROM materials
    ORDER BY category ASC, name ASC
  `).all() as any[];

  const headers = ['Item Code', 'Name', 'Category', 'Total Stock', 'Available', 'Borrowed', 'Damaged', 'Location', 'Condition', 'Is Consumable', 'Min Alert', 'Notes'];
  const lines = [headers.join(',')];

  for (const r of rows) {
    lines.push([
      escapeCsv(r.item_code),
      escapeCsv(r.name),
      escapeCsv(r.category),
      escapeCsv(r.total_stock),
      escapeCsv(r.available_stock),
      escapeCsv(r.borrowed_stock),
      escapeCsv(r.damaged_stock),
      escapeCsv(r.storage_location),
      escapeCsv(r.condition),
      escapeCsv(r.is_consumable ? 'Yes' : 'No'),
      escapeCsv(r.min_stock_alert),
      escapeCsv(r.notes),
    ].join(','));
  }

  return lines.join('\n');
}

export function generateWarningsCsv(): string {
  const rows = db.prepare(`
    SELECT w.id, u.full_name as chef_name, t.name as team_name, w.category, w.reason,
           w.explanation, w.status, iss.full_name as issued_by, w.created_at,
           w.dispute_notes, w.revoked_reason
    FROM warnings w
    JOIN users u ON w.chef_id = u.id
    LEFT JOIN teams t ON u.team_id = t.id
    JOIN users iss ON w.issued_by_id = iss.id
    ORDER BY w.created_at DESC
  `).all() as any[];

  const headers = ['Warning ID', 'Chef', 'Team', 'Category', 'Reason', 'Explanation', 'Status', 'Issued By', 'Issued At', 'Dispute', 'Revocation Reason'];
  const lines = [headers.join(',')];

  for (const r of rows) {
    lines.push([
      escapeCsv(r.id),
      escapeCsv(r.chef_name),
      escapeCsv(r.team_name),
      escapeCsv(r.category),
      escapeCsv(r.reason),
      escapeCsv(r.explanation),
      escapeCsv(r.status),
      escapeCsv(r.issued_by),
      escapeCsv(r.created_at),
      escapeCsv(r.dispute_notes),
      escapeCsv(r.revoked_reason),
    ].join(','));
  }

  return lines.join('\n');
}
