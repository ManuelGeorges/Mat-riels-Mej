import { db } from '../db';
import { Warning, WarningCategory, WarningStatus, BlacklistStatus, User } from '../../types';
import { logAudit, createNotification } from './notificationService';

export function getActiveWarningCount(chefId: number): number {
  const row = db.prepare(`
    SELECT COUNT(*) as count FROM warnings
    WHERE chef_id = ? AND status = 'active'
  `).get(chefId) as any;
  return row ? Number(row.count) : 0;
}

export function evaluateBlacklist(chefId: number): BlacklistStatus {
  const activeCount = getActiveWarningCount(chefId);
  let currentBlacklist = db.prepare('SELECT * FROM blacklists WHERE chef_id = ?').get(chefId) as any;

  // Auto trigger blacklist if activeCount >= 3 and not overridden
  if (activeCount >= 3 && (!currentBlacklist || (!currentBlacklist.overridden_by_id && currentBlacklist.is_blacklisted === 0))) {
    db.prepare(`
      INSERT INTO blacklists (chef_id, is_blacklisted, reason, auto_triggered, updated_at)
      VALUES (?, 1, 'Automatic restriction: 3 active warnings reached', 1, datetime('now'))
      ON CONFLICT(chef_id) DO UPDATE SET
        is_blacklisted = 1,
        reason = excluded.reason,
        auto_triggered = 1,
        updated_at = datetime('now')
      WHERE overridden_by_id IS NULL
    `).run(chefId);
    currentBlacklist = db.prepare('SELECT * FROM blacklists WHERE chef_id = ?').get(chefId) as any;
  }

  const user = db.prepare(`
    SELECT u.full_name as chef_name, t.name as team_name
    FROM users u
    LEFT JOIN teams t ON u.team_id = t.id
    WHERE u.id = ?
  `).get(chefId) as any;

  const isBl = Boolean(
    (currentBlacklist && currentBlacklist.is_blacklisted === 1) || activeCount >= 3
  );

  if (!currentBlacklist) {
    return {
      chef_id: chefId,
      chef_name: user?.chef_name || '',
      team_name: user?.team_name || '',
      is_blacklisted: isBl,
      active_warning_count: activeCount,
      reason: isBl ? 'Automatic restriction: 3 active warnings reached' : undefined,
      auto_triggered: isBl,
      updated_at: new Date().toISOString(),
    };
  }

  return {
    chef_id: currentBlacklist.chef_id,
    chef_name: user?.chef_name || '',
    team_name: user?.team_name || '',
    is_blacklisted: Boolean(currentBlacklist.is_blacklisted),
    active_warning_count: activeCount,
    reason: currentBlacklist.reason,
    auto_triggered: Boolean(currentBlacklist.auto_triggered),
    overridden_by_id: currentBlacklist.overridden_by_id,
    override_reason: currentBlacklist.override_reason,
    updated_at: currentBlacklist.updated_at,
  };
}

export function isChefBlacklisted(chefId: number): boolean {
  const row = db.prepare('SELECT is_blacklisted FROM blacklists WHERE chef_id = ?').get(chefId) as any;
  if (row && row.is_blacklisted === 1) return true;
  const activeCount = getActiveWarningCount(chefId);
  return activeCount >= 3;
}

export function setChefBlacklist(
  chefId: number,
  isBlacklisted: boolean,
  operatorUserId: number,
  reason?: string
): BlacklistStatus {
  const reasonText = (reason && reason.trim())
    ? reason.trim()
    : isBlacklisted
    ? 'Placed on blacklist by materials team'
    : 'Removed from blacklist by materials team';

  db.prepare(`
    INSERT INTO blacklists (chef_id, is_blacklisted, reason, auto_triggered, overridden_by_id, override_reason, overridden_at, updated_at)
    VALUES (?, ?, ?, 0, ?, ?, datetime('now'), datetime('now'))
    ON CONFLICT(chef_id) DO UPDATE SET
      is_blacklisted = excluded.is_blacklisted,
      reason = excluded.reason,
      auto_triggered = 0,
      overridden_by_id = excluded.overridden_by_id,
      override_reason = excluded.override_reason,
      overridden_at = datetime('now'),
      updated_at = datetime('now')
  `).run(chefId, isBlacklisted ? 1 : 0, reasonText, operatorUserId, reasonText);

  logAudit(
    operatorUserId,
    isBlacklisted ? 'BLACKLIST_CHEF' : 'UNBLACKLIST_CHEF',
    'blacklist',
    chefId,
    `${isBlacklisted ? 'Placed chef on blacklist' : 'Removed chef from blacklist'}: ${reasonText}`
  );

  createNotification(
    chefId,
    isBlacklisted ? 'Account Blacklisted' : 'Blacklist Lifted',
    isBlacklisted
      ? `Your account was placed on the blacklist by the materials team: ${reasonText}`
      : `Your blacklist restriction has been lifted: ${reasonText}`,
    'blacklist'
  );

  return evaluateBlacklist(chefId);
}

export function issueWarning(data: {
  chef_id: number;
  reason: string;
  category: WarningCategory;
  explanation?: string;
  order_id?: number | null;
  issued_by_id: number;
  supporting_evidence?: string;
}): Warning {
  db.exec('BEGIN IMMEDIATE');
  try {
    // Allow multiple warnings to be issued freely to the same chef (per MEJ administration requirements)
    const reasonText = (data.reason && data.reason.trim()) ? data.reason.trim() : 'Materials violation warning';
    const validCategories: WarningCategory[] = [
      'lost_materials',
      'late_return',
      'damaged_materials',
      'non_return',
      'ignored_instructions',
      'other',
    ];
    const category = validCategories.includes(data.category) ? data.category : 'other';
    const explanationText = (data.explanation && data.explanation.trim()) ? data.explanation.trim() : reasonText;

    const res = db.prepare(`
      INSERT INTO warnings (
        chef_id, reason, category, explanation, order_id, issued_by_id, status, supporting_evidence, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, datetime('now'))
    `).run(
      data.chef_id,
      reasonText,
      category,
      explanationText,
      data.order_id || null,
      data.issued_by_id,
      data.supporting_evidence || null
    );

    const warningId = Number(res.lastInsertRowid);

    // Evaluate 3-warning rule immediately
    evaluateBlacklist(data.chef_id);

    logAudit(
      data.issued_by_id,
      'ISSUE_WARNING',
      'warning',
      warningId,
      `Issued ${data.category} warning to chef ID ${data.chef_id}: ${data.reason}`
    );

    createNotification(
      data.chef_id,
      'Warning Issued',
      `A materials violation warning was issued: "${data.reason}". Please review your warning details.`,
      'warning',
      '/warnings'
    );

    db.exec('COMMIT');
    return getWarningById(warningId)!;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function revokeWarning(warningId: number, adminUserId: number, reason?: string): Warning {
  const reasonText = (reason && reason.trim()) ? reason.trim() : 'Revoked by administrator';

  db.exec('BEGIN IMMEDIATE');
  try {
    const warning = getWarningById(warningId);
    if (!warning) throw new Error('Warning not found');

    db.prepare(`
      UPDATE warnings SET
        status = 'revoked',
        revoked_by_id = ?,
        revoked_reason = ?,
        revoked_at = datetime('now')
      WHERE id = ?
    `).run(adminUserId, reasonText, warningId);

    // Recalculate blacklist status
    evaluateBlacklist(warning.chef_id);

    logAudit(
      adminUserId,
      'REVOKE_WARNING',
      'warning',
      warningId,
      `Revoked warning ID ${warningId} for chef ${warning.chef_name}. Reason: ${reasonText}`
    );

    createNotification(
      warning.chef_id,
      'Warning Revoked',
      `Warning "${warning.reason}" was revoked by the administrator: ${reasonText}`,
      'warning',
      '/warnings'
    );

    db.exec('COMMIT');
    return getWarningById(warningId)!;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function disputeWarning(warningId: number, chefUserId: number, disputeNotes?: string): Warning {
  const notes = (disputeNotes && disputeNotes.trim()) ? disputeNotes.trim() : 'Disputed by chef';

  const warning = getWarningById(warningId);
  if (!warning) throw new Error('Warning not found');
  if (warning.chef_id !== chefUserId) throw new Error('Forbidden: You can only dispute your own warnings');
  if (warning.status === 'revoked') throw new Error('Cannot dispute an already revoked warning');

  db.prepare(`
    UPDATE warnings SET
      status = 'disputed',
      dispute_notes = ?,
      dispute_submitted_at = datetime('now')
    WHERE id = ?
  `).run(notes, warningId);

  logAudit(
    chefUserId,
    'DISPUTE_WARNING',
    'warning',
    warningId,
    `Chef submitted dispute for warning ${warningId}: ${notes}`
  );

  return getWarningById(warningId)!;
}

export function overrideBlacklist(chefId: number, adminUserId: number, overrideReason?: string): BlacklistStatus {
  const reasonText = (overrideReason && overrideReason.trim()) ? overrideReason.trim() : 'Administrative override';

  db.prepare(`
    INSERT INTO blacklists (chef_id, is_blacklisted, reason, auto_triggered, overridden_by_id, override_reason, overridden_at, updated_at)
    VALUES (?, 0, 'Admin override', 0, ?, ?, datetime('now'), datetime('now'))
    ON CONFLICT(chef_id) DO UPDATE SET
      is_blacklisted = 0,
      reason = 'Admin override',
      overridden_by_id = excluded.overridden_by_id,
      override_reason = excluded.override_reason,
      overridden_at = excluded.overridden_at,
      updated_at = datetime('now')
  `).run(chefId, adminUserId, reasonText);

  logAudit(
    adminUserId,
    'OVERRIDE_BLACKLIST',
    'blacklist',
    chefId,
    `Admin overrode blacklist for chef ID ${chefId}. Reason: ${reasonText}`
  );

  createNotification(
    chefId,
    'Blacklist Overridden',
    `Your blacklist status has been manually lifted by an administrator: ${overrideReason}`,
    'blacklist'
  );

  return evaluateBlacklist(chefId);
}

export function getWarningById(id: number): Warning | null {
  const row = db.prepare(`
    SELECT w.*, u.full_name as chef_name, t.name as team_name,
           iss.full_name as issued_by_name,
           rev.full_name as revoked_by_name,
           o.order_number
    FROM warnings w
    JOIN users u ON w.chef_id = u.id
    LEFT JOIN teams t ON u.team_id = t.id
    JOIN users iss ON w.issued_by_id = iss.id
    LEFT JOIN users rev ON w.revoked_by_id = rev.id
    LEFT JOIN orders o ON w.order_id = o.id
    WHERE w.id = ?
  `).get(id) as any;

  return row ? (row as Warning) : null;
}

export function getWarnings(currentUser: User, chefIdFilter?: number): Warning[] {
  let query = `
    SELECT w.*, u.full_name as chef_name, t.name as team_name,
           iss.full_name as issued_by_name,
           rev.full_name as revoked_by_name,
           o.order_number
    FROM warnings w
    JOIN users u ON w.chef_id = u.id
    LEFT JOIN teams t ON u.team_id = t.id
    JOIN users iss ON w.issued_by_id = iss.id
    LEFT JOIN users rev ON w.revoked_by_id = rev.id
    LEFT JOIN orders o ON w.order_id = o.id
    WHERE 1=1
  `;
  const params: any[] = [];

  if (currentUser.role === 'chef') {
    query += ` AND w.chef_id = ?`;
    params.push(currentUser.id);
  } else if (chefIdFilter) {
    query += ` AND w.chef_id = ?`;
    params.push(chefIdFilter);
  }

  query += ` ORDER BY w.created_at DESC`;

  const rows = db.prepare(query).all(...params) as any[];
  return rows as Warning[];
}

export function getAllBlacklists(): BlacklistStatus[] {
  const chefs = db.prepare(`
    SELECT u.id, u.full_name as chef_name, t.name as team_name
    FROM users u
    LEFT JOIN teams t ON u.team_id = t.id
    WHERE u.role = 'chef' AND u.is_active = 1
  `).all() as any[];

  return chefs.map((c) => evaluateBlacklist(c.id));
}
