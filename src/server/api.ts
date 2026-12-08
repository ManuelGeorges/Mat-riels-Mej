import express from 'express';
import { db, initDatabase, getSystemSetting, setSystemSetting } from './db';
import { seedDatabase } from './seed';
import {
  hashPassword,
  verifyPassword,
  createSessionToken,
  invalidateToken,
  invalidateUserTokens,
  authMiddleware,
  requireRole,
  AuthenticatedRequest,
} from './auth';
import {
  getMaterials,
  getMaterialById,
  createMaterial,
  updateMaterial,
  adjustStock,
  getStockMovements,
} from './services/inventoryService';
import {
  getOrders,
  getOrderById,
  createOrder,
  updateOrder,
  checkoutOrder,
  chefAcknowledgeReceipt,
  returnOrderItems,
  quickMarkReturned,
  getOutstandingReturns,
  getSmartOrderSuggestions,
  isOrderingFrozen,
  getOrderingFreezeReason,
} from './services/orderService';
import {
  getOrderingPeriods,
  getOrderingPeriodById,
  createOrderingPeriod,
  updateOrderingPeriod,
  reopenPeriod,
} from './services/periodService';
import {
  getWarnings,
  getWarningById,
  issueWarning,
  revokeWarning,
  disputeWarning,
  getAllBlacklists,
  overrideBlacklist,
  setChefBlacklist,
} from './services/warningService';
import {
  logAudit,
  getAuditLogs,
  clearAuditLogs,
  getUserNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from './services/notificationService';
import {
  getDashboardStats,
  getPopularMaterialsReport,
  getLossAndDamageReport,
  generateOrdersCsv,
  generateInventoryCsv,
  generateWarningsCsv,
  clearAllOrdersData,
} from './services/statsService';
import { runAllAcceptanceTests } from './services/acceptanceTestRunner';
import {
  verifyGoogleUserToken,
  getDatabaseTableCounts,
  inspectGoogleSheet,
  createGoogleSheetDatabase,
  pushDatabaseToGoogleSheet,
  pullDatabaseFromGoogleSheet,
  exportDatabaseToXlsxBuffer,
  previewXlsxBuffer,
  importDatabaseFromXlsxBuffer,
} from './services/spreadsheetService';

// Initialize and seed DB
initDatabase();
seedDatabase();

export const apiRouter = express.Router();

// Automatic background sync to connected Google Sheet after successful mutating requests
apiRouter.use((req, res, next) => {
  const googleToken = req.headers['x-google-access-token'];
  const spreadsheetId = req.headers['x-google-spreadsheet-id'];
  const autoSync = req.headers['x-google-auto-sync'];

  if (
    autoSync === '1' &&
    typeof googleToken === 'string' &&
    googleToken.trim() &&
    typeof spreadsheetId === 'string' &&
    spreadsheetId.trim() &&
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
    !req.path.startsWith('/auth/') &&
    !req.path.startsWith('/sheets/') &&
    !req.path.startsWith('/excel/')
  ) {
    res.on('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        pushDatabaseToGoogleSheet(googleToken.trim(), spreadsheetId.trim()).catch((err) => {
          console.error('Auto-sync to Google Sheets failed:', err?.message || err);
        });
      }
    });
  }
  next();
});

// Public / Auth routes
apiRouter.post('/auth/login', (req, res) => {
  const { identifier, password } = req.body;
  if (!identifier || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const cleanId = identifier.trim().toLowerCase();
  const user = db.prepare(`
    SELECT u.*, t.name as team_name
    FROM users u
    LEFT JOIN teams t ON u.team_id = t.id
    WHERE (
      LOWER(u.email) = ?
      OR LOWER(u.username) = ?
      OR LOWER(u.full_name) = ?
      OR (u.email = 'johnramsis8@gmail.com' AND ? IN ('john', 'john ramsis', 'ramsis'))
      OR (u.email = 'william.ashraf@mej.org' AND ? IN ('william', 'william ashraf', 'ashraf'))
    ) AND u.is_active = 1
  `).get(cleanId, cleanId, cleanId, cleanId, cleanId) as any;

  if (!user || !verifyPassword(password, user.password_hash, user.salt)) {
    return res.status(401).json({ error: 'Invalid credentials or inactive account' });
  }

  const token = createSessionToken(user.id);
  logAudit(user.id, 'LOGIN', 'user', user.id, `User logged in: ${user.full_name} (${user.role})`);

  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
      team_id: user.team_id,
      team_name: user.team_name,
      assigned_locations: user.assigned_locations,
      is_active: Boolean(user.is_active),
      created_at: user.created_at,
    },
  });
});

apiRouter.post('/auth/google-login', async (req, res) => {
  try {
    const { accessToken, spreadsheetId } = req.body;
    if (!accessToken || typeof accessToken !== 'string') {
      return res.status(400).json({ error: 'Google access token is required' });
    }

    const googleInfo = await verifyGoogleUserToken(accessToken);

    // If a spreadsheetId was provided and local database has 0 orders and no linked sheet yet,
    // attempt to check if user has access only when requested via explicit restore;
    // here we only authenticate the user against existing users table.
    const user = db.prepare(`
      SELECT u.*, t.name as team_name
      FROM users u
      LEFT JOIN teams t ON u.team_id = t.id
      WHERE LOWER(u.email) = ? AND u.is_active = 1
    `).get(googleInfo.email) as any;

    if (!user) {
      return res.status(403).json({
        error: `No active MEJ account matches Google email "${googleInfo.email}". Ask an administrator to add this email in Users & MEJ Legions (or restore from your Google Sheet).`,
        googleEmail: googleInfo.email,
        spreadsheetId: spreadsheetId || null,
      });
    }

    const token = createSessionToken(user.id);
    logAudit(user.id, 'GOOGLE_LOGIN', 'user', user.id, `User signed in via Google: ${user.full_name} (${user.email})`);

    res.json({
      token,
      googleEmail: googleInfo.email,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        full_name: user.full_name,
        role: user.role,
        team_id: user.team_id,
        team_name: user.team_name,
        assigned_locations: user.assigned_locations,
        is_active: Boolean(user.is_active),
        created_at: user.created_at,
      },
    });
  } catch (err: any) {
    res.status(401).json({ error: err.message || 'Google sign-in verification failed' });
  }
});

apiRouter.post('/auth/logout', authMiddleware, (req: AuthenticatedRequest, res) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    invalidateToken(authHeader.substring(7).trim());
  }
  res.json({ success: true });
});

apiRouter.get('/auth/me', authMiddleware, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

apiRouter.get('/auth/demo-users', authMiddleware, requireRole(['admin']), (_req, res) => {
  res.status(403).json({ error: 'Demo user listing is disabled in production' });
});

apiRouter.post('/auth/switch-user', (_req, res) => {
  res.status(403).json({ error: 'Direct role switching is disabled for security. Please sign in with account credentials.' });
});

// Teams
apiRouter.get('/teams', (_req, res) => {
  const teams = db.prepare('SELECT * FROM teams ORDER BY name ASC').all();
  res.json({ teams });
});

apiRouter.post('/teams', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  try {
    const { name, code, description, age_group } = req.body;
    const result = db.prepare(`
      INSERT INTO teams (name, code, description, age_group, is_active, created_at)
      VALUES (?, ?, ?, ?, 1, datetime('now'))
    `).run(name.trim(), code.trim().toUpperCase(), description || null, age_group || 'General');

    const newTeam = db.prepare('SELECT * FROM teams WHERE id = ?').get(result.lastInsertRowid);
    logAudit(req.user!.id, 'CREATE_TEAM', 'team', Number(result.lastInsertRowid), `Created team ${name}`);
    res.json({ team: newTeam });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Users management (Admin only)
apiRouter.get('/users', authMiddleware, requireRole(['admin', 'materials_responsable']), (_req, res) => {
  const users = db.prepare(`
    SELECT u.id, u.email, u.username, u.full_name, u.role, u.team_id, u.assigned_locations, u.is_active, u.created_at,
           t.name as team_name
    FROM users u
    LEFT JOIN teams t ON u.team_id = t.id
    ORDER BY u.role, u.full_name ASC
  `).all();
  res.json({ users });
});

apiRouter.post('/users', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  try {
    const { email, username, password, full_name, role, team_id, assigned_locations } = req.body;
    if (!email || !password || !full_name || !role) {
      return res.status(400).json({ error: 'Full name, email, password, and role are required' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username && username.trim() ? username.trim().toLowerCase() : cleanEmail;

    const { hash, salt } = hashPassword(password);
    const result = db.prepare(`
      INSERT INTO users (
        email, username, password_hash, salt, full_name, role, team_id, assigned_locations, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now'), datetime('now'))
    `).run(
      cleanEmail,
      cleanUsername,
      hash,
      salt,
      full_name.trim(),
      role,
      role === 'chef' ? team_id : null,
      role === 'materials_responsable' ? assigned_locations : null
    );

    const newId = Number(result.lastInsertRowid);
    logAudit(req.user!.id, 'CREATE_USER', 'user', newId, `Created user ${full_name} (${cleanEmail}, ${role})`);
    res.json({ success: true, userId: newId });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.put('/users/:id', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { full_name, email, username, role, team_id, assigned_locations, is_active } = req.body;

    const existingUser = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as any;
    if (!existingUser) {
      return res.status(404).json({ error: 'User account not found' });
    }

    // Check username uniqueness if changing
    if (username !== undefined && username !== null) {
      const cleanUsername = String(username).trim().toLowerCase();
      if (!cleanUsername) {
        return res.status(400).json({ error: 'Username cannot be blank' });
      }
      const duplicateUsername = db.prepare('SELECT id FROM users WHERE LOWER(username) = ? AND id != ?').get(cleanUsername, id);
      if (duplicateUsername) {
        return res.status(400).json({ error: `Username "${username}" is already taken by another account.` });
      }
    }

    // Check email uniqueness if changing
    if (email !== undefined && email !== null) {
      const cleanEmail = String(email).trim().toLowerCase();
      if (!cleanEmail) {
        return res.status(400).json({ error: 'Email address cannot be blank' });
      }
      const duplicateEmail = db.prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?').get(cleanEmail, id);
      if (duplicateEmail) {
        return res.status(400).json({ error: `Email "${email}" is already registered to another account.` });
      }
    }

    db.prepare(`
      UPDATE users SET
        full_name = COALESCE(?, full_name),
        email = COALESCE(?, email),
        username = COALESCE(?, username),
        role = COALESCE(?, role),
        team_id = ?,
        assigned_locations = ?,
        is_active = COALESCE(?, is_active),
        updated_at = datetime('now')
      WHERE id = ?
    `).run(
      full_name ? full_name.trim() : null,
      email ? email.trim().toLowerCase() : null,
      username ? username.trim().toLowerCase() : null,
      role ?? null,
      role === 'chef' ? team_id : null,
      role === 'materials_responsable' ? assigned_locations : null,
      is_active !== undefined ? (is_active ? 1 : 0) : null,
      id
    );

    logAudit(req.user!.id, 'UPDATE_USER', 'user', id, `Updated account information for ${full_name || existingUser.full_name} (${username || existingUser.username})`);
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.delete('/users/:id', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!id || isNaN(id)) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }

    // Prevent self-deletion
    if (id === req.user!.id) {
      return res.status(400).json({ error: 'You cannot delete your own active administrator account.' });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as any;
    if (!user) {
      return res.status(404).json({ error: 'User account not found' });
    }

    // Safely delete and reassign dependencies
    db.exec('PRAGMA foreign_keys = OFF;');
    try {
      // 1. Delete user notifications, warnings issued against this chef, and blacklists
      db.prepare('DELETE FROM notifications WHERE user_id = ?').run(id);
      db.prepare('DELETE FROM warnings WHERE chef_id = ?').run(id);
      db.prepare('DELETE FROM blacklists WHERE chef_id = ?').run(id);

      // 2. Delete orders requested by this chef (including items and status history)
      const orders = db.prepare('SELECT id FROM orders WHERE chef_id = ?').all(id) as { id: number }[];
      for (const ord of orders) {
        db.prepare('DELETE FROM order_items WHERE order_id = ?').run(ord.id);
        db.prepare('DELETE FROM order_history WHERE order_id = ?').run(ord.id);
      }
      db.prepare('DELETE FROM orders WHERE chef_id = ?').run(id);

      // 3. Reassign or nullify operational references so historical logs are retained
      db.prepare('UPDATE orders SET collected_by_id = NULL WHERE collected_by_id = ?').run(id);
      db.prepare('UPDATE orders SET handed_over_by_id = NULL WHERE handed_over_by_id = ?').run(id);
      db.prepare('UPDATE warnings SET issued_by_id = ? WHERE issued_by_id = ?').run(req.user!.id, id);
      db.prepare('UPDATE warnings SET revoked_by_id = NULL WHERE revoked_by_id = ?').run(id);
      db.prepare('UPDATE blacklists SET overridden_by_id = NULL WHERE overridden_by_id = ?').run(id);
      db.prepare('UPDATE visible_notes SET created_by_id = ? WHERE created_by_id = ?').run(req.user!.id, id);
      db.prepare('UPDATE ordering_periods SET created_by_id = ? WHERE created_by_id = ?').run(req.user!.id, id);
      db.prepare('UPDATE stock_movements SET created_by_id = ? WHERE created_by_id = ?').run(req.user!.id, id);
      db.prepare('UPDATE order_history SET changed_by_id = ? WHERE changed_by_id = ?').run(req.user!.id, id);
      db.prepare('UPDATE audit_logs SET user_id = ? WHERE user_id = ?').run(req.user!.id, id);

      // 4. Delete the user record
      db.prepare('DELETE FROM users WHERE id = ?').run(id);
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }

    // Invalidate any active session tokens for this user
    invalidateUserTokens(id);

    // Audit log the deletion
    logAudit(
      req.user!.id,
      'DELETE_USER',
      'user',
      id,
      `Admin ${req.user!.full_name} deleted account: ${user.full_name} (${user.email}, ${user.role})`
    );

    res.json({
      success: true,
      message: `Account for ${user.full_name} (${user.email}) has been permanently deleted.`,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.post('/users/:id/reset-password', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { newPassword } = req.body;
    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const { hash, salt } = hashPassword(newPassword);
    db.prepare(`
      UPDATE users SET password_hash = ?, salt = ?, updated_at = datetime('now') WHERE id = ?
    `).run(hash, salt, id);

    logAudit(req.user!.id, 'RESET_PASSWORD', 'user', id, `Admin reset password`);
    res.json({ success: true, message: 'Password updated successfully' });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Materials / Inventory
apiRouter.get('/materials', authMiddleware, (req, res) => {
  const category = req.query.category as string | undefined;
  const search = req.query.search as string | undefined;
  const lowStockOnly = req.query.lowStock === 'true';
  const includeArchived = req.query.includeArchived === 'true';

  const materials = getMaterials({ category, search, lowStockOnly, includeArchived });
  res.json({ materials });
});

apiRouter.get('/materials/:id', authMiddleware, (req, res) => {
  const material = getMaterialById(Number(req.params.id));
  if (!material) return res.status(404).json({ error: 'Material not found' });
  res.json({ material });
});

apiRouter.post('/materials', authMiddleware, requireRole(['admin', 'materials_responsable']), (req: AuthenticatedRequest, res) => {
  try {
    const material = createMaterial({
      ...req.body,
      userId: req.user!.id,
    });
    res.json({ material });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.put('/materials/:id', authMiddleware, requireRole(['admin', 'materials_responsable']), (req: AuthenticatedRequest, res) => {
  try {
    const material = updateMaterial(Number(req.params.id), req.body, req.user!.id);
    res.json({ material });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.post('/materials/:id/adjust', authMiddleware, requireRole(['admin', 'materials_responsable']), (req: AuthenticatedRequest, res) => {
  try {
    const { type, quantity, reason, orderId } = req.body;
    const material = adjustStock(Number(req.params.id), type, Number(quantity), reason, req.user!.id, orderId);
    res.json({ material });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.get('/materials/:id/movements', authMiddleware, (req, res) => {
  const movements = getStockMovements(Number(req.params.id));
  res.json({ movements });
});

apiRouter.get('/stock-movements', authMiddleware, requireRole(['admin', 'materials_responsable']), (_req, res) => {
  const movements = getStockMovements();
  res.json({ movements });
});

// Quick Material Suggestions (Admin & Responsable manage suggestions for chefs)
apiRouter.get('/material-suggestions', authMiddleware, (_req, res) => {
  const suggestions = db.prepare(`
    SELECT * FROM material_suggestions
    WHERE is_active = 1
    ORDER BY sort_order ASC, id ASC
  `).all();
  res.json({ suggestions });
});

apiRouter.post('/material-suggestions', authMiddleware, requireRole(['admin', 'materials_responsable']), (req: AuthenticatedRequest, res) => {
  try {
    const { name } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Suggestion name is required' });
    }
    const cleanName = name.trim();

    const existing = db.prepare('SELECT * FROM material_suggestions WHERE LOWER(name) = LOWER(?)').get(cleanName) as any;
    if (existing) {
      db.prepare('UPDATE material_suggestions SET is_active = 1 WHERE id = ?').run(existing.id);
      logAudit(req.user!.id, 'UPDATE_MATERIAL_SUGGESTION', 'material_suggestion', existing.id, `Reactivated material suggestion: ${cleanName}`);
      return res.json({ suggestion: { ...existing, is_active: 1 } });
    }

    const maxSort = (db.prepare('SELECT MAX(sort_order) as m FROM material_suggestions').get() as any)?.m || 0;
    const result = db.prepare(`
      INSERT INTO material_suggestions (name, sort_order, is_active, created_at)
      VALUES (?, ?, 1, datetime('now'))
    `).run(cleanName, maxSort + 1);

    const newId = Number(result.lastInsertRowid);
    logAudit(req.user!.id, 'ADD_MATERIAL_SUGGESTION', 'material_suggestion', newId, `Added quick material suggestion: ${cleanName}`);

    const suggestion = db.prepare('SELECT * FROM material_suggestions WHERE id = ?').get(newId);
    res.json({ suggestion });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.put('/material-suggestions/:id', authMiddleware, requireRole(['admin', 'materials_responsable']), (req: AuthenticatedRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { name, sort_order, is_active } = req.body;
    const existing = db.prepare('SELECT * FROM material_suggestions WHERE id = ?').get(id) as any;
    if (!existing) {
      return res.status(404).json({ error: 'Suggestion not found' });
    }

    const newName = name !== undefined && typeof name === 'string' && name.trim() ? name.trim() : existing.name;
    const newSort = sort_order !== undefined ? Number(sort_order) : existing.sort_order;
    const newActive = is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active;

    db.prepare('UPDATE material_suggestions SET name = ?, sort_order = ?, is_active = ? WHERE id = ?')
      .run(newName, newSort, newActive, id);

    logAudit(req.user!.id, 'UPDATE_MATERIAL_SUGGESTION', 'material_suggestion', id, `Updated material suggestion ${id}: "${existing.name}" -> "${newName}"`);
    const updated = db.prepare('SELECT * FROM material_suggestions WHERE id = ?').get(id);
    res.json({ suggestion: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.delete('/material-suggestions/:id', authMiddleware, requireRole(['admin', 'materials_responsable']), (req: AuthenticatedRequest, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM material_suggestions WHERE id = ?').get(id) as any;
    if (!existing) {
      return res.status(404).json({ error: 'Suggestion not found' });
    }

    db.prepare('DELETE FROM material_suggestions WHERE id = ?').run(id);
    logAudit(req.user!.id, 'DELETE_MATERIAL_SUGGESTION', 'material_suggestion', id, `Removed quick material suggestion: ${existing.name}`);
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.post('/material-suggestions/reset', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  try {
    db.prepare('DELETE FROM material_suggestions').run();
    const defaultSuggestions = [
      'Photohall',
      'Patafix',
      'Mokas',
      'Col',
      'Aklam',
      'Sticky notes',
      'Mosadas shame3',
      'Alwan flomaster',
      'Kobayat plastic',
      'Kowar ping pong',
      'Dosiers',
      'Basama',
      'Scotch alwan',
      'ألوان مياه',
      'ألوان خشب',
      'Dbast 54b',
      'M4m3',
      'Wara2 Abyad',
      'Toothpicks',
      '8era',
    ];
    const insertSugg = db.prepare('INSERT INTO material_suggestions (name, sort_order, is_active) VALUES (?, ?, 1)');
    defaultSuggestions.forEach((name, idx) => {
      insertSugg.run(name, idx);
    });

    logAudit(req.user!.id, 'RESET_MATERIAL_SUGGESTIONS', 'material_suggestion', 0, 'Reset quick material suggestions to defaults');
    const suggestions = db.prepare('SELECT * FROM material_suggestions ORDER BY sort_order ASC, id ASC').all();
    res.json({ suggestions });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Visible Notes to All (Admin managed notice board)
apiRouter.get('/visible-notes', authMiddleware, (req: AuthenticatedRequest, res) => {
  try {
    const isAdmin = req.user?.role === 'admin';
    const query = isAdmin
      ? `SELECT n.*, u.full_name as author_name 
         FROM visible_notes n 
         LEFT JOIN users u ON n.created_by_id = u.id 
         ORDER BY n.is_active DESC, n.created_at DESC`
      : `SELECT n.*, u.full_name as author_name 
         FROM visible_notes n 
         LEFT JOIN users u ON n.created_by_id = u.id 
         WHERE n.is_active = 1 
         ORDER BY n.created_at DESC`;

    const notes = db.prepare(query).all();
    res.json({ notes });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.get('/visible-notes/active', authMiddleware, (_req, res) => {
  try {
    const notes = db.prepare(`
      SELECT n.*, u.full_name as author_name 
      FROM visible_notes n 
      LEFT JOIN users u ON n.created_by_id = u.id 
      WHERE n.is_active = 1 
      ORDER BY n.created_at DESC
    `).all();
    res.json({ notes });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

apiRouter.post('/visible-notes', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  try {
    const { title, content, priority } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Note content is required' });
    }

    const noteTitle = (title && title.trim()) || 'Notice from Administration';
    const notePriority = ['info', 'warning', 'urgent'].includes(priority) ? priority : 'info';

    const insertStmt = db.prepare(`
      INSERT INTO visible_notes (title, content, priority, is_active, created_by_id, created_at, updated_at)
      VALUES (?, ?, ?, 1, ?, datetime('now'), datetime('now'))
    `);
    const result = insertStmt.run(noteTitle, content.trim(), notePriority, req.user!.id);
    const newId = Number(result.lastInsertRowid);

    const note = db.prepare(`
      SELECT n.*, u.full_name as author_name 
      FROM visible_notes n 
      LEFT JOIN users u ON n.created_by_id = u.id 
      WHERE n.id = ?
    `).get(newId);

    logAudit(req.user!.id, 'CREATE_VISIBLE_NOTE', 'visible_note', newId, `Published visible note to all: "${noteTitle}"`);
    res.status(201).json({ note });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.put('/visible-notes/:id', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM visible_notes WHERE id = ?').get(id) as any;
    if (!existing) {
      return res.status(404).json({ error: 'Visible note not found' });
    }

    const { title, content, priority, is_active } = req.body;
    const newTitle = title !== undefined ? title.trim() : existing.title;
    const newContent = content !== undefined ? content.trim() : existing.content;
    const newPriority = priority !== undefined && ['info', 'warning', 'urgent'].includes(priority) ? priority : existing.priority;
    const newIsActive = is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active;

    db.prepare(`
      UPDATE visible_notes 
      SET title = ?, content = ?, priority = ?, is_active = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(newTitle, newContent, newPriority, newIsActive, id);

    const updated = db.prepare(`
      SELECT n.*, u.full_name as author_name 
      FROM visible_notes n 
      LEFT JOIN users u ON n.created_by_id = u.id 
      WHERE n.id = ?
    `).get(id);

    logAudit(req.user!.id, 'UPDATE_VISIBLE_NOTE', 'visible_note', id, `Updated visible note #${id}`);
    res.json({ note: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.delete('/visible-notes/:id', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM visible_notes WHERE id = ?').get(id) as any;
    if (!existing) {
      return res.status(404).json({ error: 'Visible note not found' });
    }

    db.prepare('DELETE FROM visible_notes WHERE id = ?').run(id);
    logAudit(req.user!.id, 'DELETE_VISIBLE_NOTE', 'visible_note', id, `Deleted visible note: "${existing.title}"`);
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Ordering Periods
apiRouter.get('/periods', authMiddleware, (req: AuthenticatedRequest, res) => {
  const activeOnly = req.query.activeOnly === 'true';
  const periods = getOrderingPeriods({ activeOnly, teamId: req.user?.team_id || undefined });
  res.json({ periods });
});

apiRouter.post('/periods', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  try {
    const period = createOrderingPeriod({
      ...req.body,
      userId: req.user!.id,
    });
    res.json({ period });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.put('/periods/:id', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  try {
    const period = updateOrderingPeriod(Number(req.params.id), req.body, req.user!.id);
    res.json({ period });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.post('/periods/:id/reopen', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  try {
    const { newDeadline } = req.body;
    const period = reopenPeriod(Number(req.params.id), newDeadline, req.user!.id);
    res.json({ period });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Orders
apiRouter.get('/orders', authMiddleware, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const status = req.query.status as string | undefined;
  const periodId = req.query.periodId ? Number(req.query.periodId) : undefined;
  const search = req.query.search as string | undefined;
  const collectionDate = req.query.collectionDate as string | undefined;

  // Security constraint: chefs only see their own orders
  const chefId = user.role === 'chef' ? user.id : req.query.chefId ? Number(req.query.chefId) : undefined;
  const teamId = user.role === 'chef' ? user.team_id || undefined : req.query.teamId ? Number(req.query.teamId) : undefined;

  const orders = getOrders({ chefId, teamId, status, periodId, search, collectionDate });
  res.json({ orders });
});

apiRouter.get('/orders/:id', authMiddleware, (req: AuthenticatedRequest, res) => {
  const order = getOrderById(Number(req.params.id));
  if (!order) return res.status(404).json({ error: 'Order not found' });

  // Chef privacy check
  if (req.user!.role === 'chef' && order.chef_id !== req.user!.id) {
    return res.status(403).json({ error: 'Forbidden: You can only view your own orders' });
  }

  res.json({ order });
});

apiRouter.post('/orders', authMiddleware, (req: AuthenticatedRequest, res) => {
  try {
    const order = createOrder(req.user!, req.body);
    res.json({ order });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.put('/orders/:id', authMiddleware, (req: AuthenticatedRequest, res) => {
  try {
    const order = updateOrder(Number(req.params.id), req.user!, req.body);
    res.json({ order });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.post('/orders/:id/checkout', authMiddleware, requireRole(['admin', 'materials_responsable']), (req: AuthenticatedRequest, res) => {
  try {
    const { items, notes } = req.body;
    const order = checkoutOrder(Number(req.params.id), req.user!, items, notes);
    res.json({ order });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.post('/orders/:id/quick-pickup', authMiddleware, requireRole(['admin', 'materials_responsable']), (req: AuthenticatedRequest, res) => {
  try {
    const orderId = Number(req.params.id);
    const notes = req.body?.notes || 'Direct confirmation and pickup';
    const order = checkoutOrder(orderId, req.user!, undefined, notes);
    res.json({ order, success: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.post('/orders/:id/acknowledge-receipt', authMiddleware, requireRole(['chef']), (req: AuthenticatedRequest, res) => {
  try {
    const order = chefAcknowledgeReceipt(Number(req.params.id), req.user!);
    res.json({ order });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.post('/orders/:id/return', authMiddleware, requireRole(['admin', 'materials_responsable']), (req: AuthenticatedRequest, res) => {
  try {
    const { items, notes } = req.body;
    const order = returnOrderItems(Number(req.params.id), req.user!, items, notes);
    res.json({ order });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.post('/orders/:id/quick-return', authMiddleware, requireRole(['admin', 'materials_responsable']), (req: AuthenticatedRequest, res) => {
  try {
    const { outcome, notes, itemIssues } = req.body;
    const order = quickMarkReturned(Number(req.params.id), req.user!, outcome, notes, itemIssues);
    res.json({ order });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.get('/outstanding-returns', authMiddleware, (_req, res) => {
  const returns = getOutstandingReturns();
  res.json({ returns });
});

apiRouter.get('/smart-suggestions', authMiddleware, (_req, res) => {
  const suggestions = getSmartOrderSuggestions();
  res.json({ suggestions });
});

// Warnings & Blacklists
apiRouter.get('/warnings', authMiddleware, (req: AuthenticatedRequest, res) => {
  const chefId = req.query.chefId ? Number(req.query.chefId) : undefined;
  const warnings = getWarnings(req.user!, chefId);
  res.json({ warnings });
});

apiRouter.post('/warnings', authMiddleware, requireRole(['admin', 'materials_responsable']), (req: AuthenticatedRequest, res) => {
  try {
    const warning = issueWarning({
      ...req.body,
      issued_by_id: req.user!.id,
    });
    res.json({ warning });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.post('/warnings/:id/revoke', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  try {
    const { reason } = req.body;
    const warning = revokeWarning(Number(req.params.id), req.user!.id, reason);
    res.json({ warning });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.post('/warnings/:id/dispute', authMiddleware, requireRole(['chef']), (req: AuthenticatedRequest, res) => {
  try {
    const { disputeNotes } = req.body;
    const warning = disputeWarning(Number(req.params.id), req.user!.id, disputeNotes);
    res.json({ warning });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.get('/blacklists', authMiddleware, (_req, res) => {
  const blacklists = getAllBlacklists();
  res.json({ blacklists });
});

apiRouter.post('/blacklists/:chefId/toggle', authMiddleware, requireRole(['admin', 'materials_responsable']), (req: AuthenticatedRequest, res) => {
  try {
    const chefId = Number(req.params.chefId);
    const { is_blacklisted, reason } = req.body;
    const result = setChefBlacklist(chefId, Boolean(is_blacklisted), req.user!.id, reason);
    res.json({ blacklist: result });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.post('/blacklists/:chefId/override', authMiddleware, requireRole(['admin', 'materials_responsable']), (req: AuthenticatedRequest, res) => {
  try {
    const chefId = Number(req.params.chefId);
    const { reason } = req.body;
    const result = setChefBlacklist(chefId, false, req.user!.id, reason);
    res.json({ blacklist: result });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Notifications
apiRouter.get('/notifications', authMiddleware, (req: AuthenticatedRequest, res) => {
  try {
    const notifications = getUserNotifications(req.user!.id);
    res.json({ notifications: notifications || [] });
  } catch (err: any) {
    console.error('Error fetching notifications:', err);
    res.json({ notifications: [] });
  }
});

apiRouter.post('/notifications/:id/read', authMiddleware, (req: AuthenticatedRequest, res) => {
  try {
    markNotificationRead(Number(req.params.id), req.user!.id);
    res.json({ success: true });
  } catch (err: any) {
    res.json({ success: true });
  }
});

apiRouter.post('/notifications/read-all', authMiddleware, (req: AuthenticatedRequest, res) => {
  try {
    markAllNotificationsRead(req.user!.id);
    res.json({ success: true });
  } catch (err: any) {
    res.json({ success: true });
  }
});

// Reports & Analytics
apiRouter.get('/reports/dashboard-stats', authMiddleware, (_req, res) => {
  const stats = getDashboardStats();
  res.json({ stats });
});

apiRouter.get('/reports/popular-materials', authMiddleware, requireRole(['admin', 'materials_responsable']), (_req, res) => {
  const popular = getPopularMaterialsReport();
  res.json({ popular });
});

apiRouter.get('/reports/loss-damage', authMiddleware, requireRole(['admin', 'materials_responsable']), (_req, res) => {
  const lossDamage = getLossAndDamageReport();
  res.json({ lossDamage });
});

apiRouter.post('/reports/clear-orders', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  try {
    clearAllOrdersData(req.user!.id);
    res.json({ success: true, message: 'All orders ledger records and material reservations have been cleared successfully.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to clear orders' });
  }
});

// CSV Exports
apiRouter.get('/reports/export-orders.csv', authMiddleware, requireRole(['admin', 'materials_responsable']), (_req, res) => {
  const csv = generateOrdersCsv();
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="mej_orders.csv"');
  res.send(csv);
});

apiRouter.get('/reports/export-inventory.csv', authMiddleware, requireRole(['admin', 'materials_responsable']), (_req, res) => {
  const csv = generateInventoryCsv();
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="mej_inventory.csv"');
  res.send(csv);
});

apiRouter.get('/reports/export-warnings.csv', authMiddleware, requireRole(['admin', 'materials_responsable']), (_req, res) => {
  const csv = generateWarningsCsv();
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="mej_warnings_blacklist.csv"');
  res.send(csv);
});

// Audit Log
apiRouter.get('/audit', authMiddleware, requireRole(['admin']), (_req, res) => {
  const logs = getAuditLogs(100);
  res.json({ logs });
});

apiRouter.delete('/audit', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  try {
    clearAuditLogs(req.user!.id);
    res.json({ success: true, message: 'Audit logs cleared successfully.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to clear audit logs' });
  }
});

apiRouter.post('/audit/clear', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  try {
    clearAuditLogs(req.user!.id);
    res.json({ success: true, message: 'Audit logs cleared successfully.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to clear audit logs' });
  }
});

// System Settings & Ordering Freeze Control
apiRouter.get('/system/settings', (_req, res) => {
  res.json({
    orders_frozen: isOrderingFrozen(),
    orders_freeze_reason: getOrderingFreezeReason(),
  });
});

apiRouter.post('/system/settings/freeze', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  const { frozen, reason } = req.body;
  const isFrozen = Boolean(frozen);
  const defaultReason = 'Ordering is currently paused by Administration. Existing orders remain active for pickup and returns.';
  const reasonText = (reason && reason.trim()) ? reason.trim() : defaultReason;

  setSystemSetting('orders_frozen', isFrozen ? '1' : '0');
  if (isFrozen) {
    setSystemSetting('orders_freeze_reason', reasonText);
  }

  logAudit(
    req.user!.id,
    isFrozen ? 'STOP_ALL_ORDERS' : 'RESUME_ALL_ORDERS',
    'system_settings',
    0,
    isFrozen
      ? `Administration stopped all new orders: ${reasonText}`
      : 'Administration resumed accepting new orders'
  );

  res.json({
    success: true,
    orders_frozen: isFrozen,
    orders_freeze_reason: getOrderingFreezeReason(),
  });
});

// Automated Acceptance Tests
apiRouter.post('/tests/run', authMiddleware, (_req, res) => {
  const report = runAllAcceptanceTests();
  res.json({ report });
});

// ============================================================================
// GOOGLE SHEETS & EXCEL (.XLSX) SPREADSHEET DATABASE ROUTES
// ============================================================================

apiRouter.get('/sheets/status', authMiddleware, requireRole(['admin', 'materials_responsable']), (_req, res) => {
  res.json({
    spreadsheetId: getSystemSetting('google_spreadsheet_id', ''),
    lastSyncAt: getSystemSetting('last_sheets_sync_at', ''),
    tableCounts: getDatabaseTableCounts(),
  });
});

apiRouter.post('/sheets/inspect', authMiddleware, requireRole(['admin', 'materials_responsable']), async (req: AuthenticatedRequest, res) => {
  try {
    const { accessToken, spreadsheetId } = req.body;
    if (!accessToken) {
      return res.status(400).json({ error: 'Please sign in with Google first to access Google Sheets.' });
    }
    if (!spreadsheetId) {
      return res.status(400).json({ error: 'Spreadsheet URL or ID is required.' });
    }
    const info = await inspectGoogleSheet(accessToken, spreadsheetId);
    res.json(info);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to inspect Google Sheet' });
  }
});

apiRouter.post('/sheets/create', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  try {
    const { accessToken, title } = req.body;
    if (!accessToken) {
      return res.status(400).json({ error: 'Please sign in with Google first to create a Google Sheet.' });
    }
    const result = await createGoogleSheetDatabase(accessToken, title);
    logAudit(req.user!.id, 'SHEETS_CREATE_DB', 'spreadsheet', result.spreadsheetId, `Created Google Sheet database "${result.title}" (${result.spreadsheetId})`);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create Google Sheet database' });
  }
});

apiRouter.post('/sheets/push', authMiddleware, requireRole(['admin', 'materials_responsable']), async (req: AuthenticatedRequest, res) => {
  try {
    const { accessToken, spreadsheetId } = req.body;
    if (!accessToken) {
      return res.status(400).json({ error: 'Please sign in with Google first to sync to Google Sheets.' });
    }
    if (!spreadsheetId) {
      return res.status(400).json({ error: 'Spreadsheet URL or ID is required.' });
    }
    const result = await pushDatabaseToGoogleSheet(accessToken, spreadsheetId);
    logAudit(req.user!.id, 'SHEETS_PUSH_SYNC', 'spreadsheet', result.spreadsheetId, `Synced all website database tables to Google Sheet "${result.title}"`);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to sync data to Google Sheet' });
  }
});

apiRouter.post('/sheets/pull', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  try {
    const { accessToken, spreadsheetId } = req.body;
    if (!accessToken) {
      return res.status(400).json({ error: 'Please sign in with Google first to load data from Google Sheets.' });
    }
    if (!spreadsheetId) {
      return res.status(400).json({ error: 'Spreadsheet URL or ID is required.' });
    }
    const result = await pullDatabaseFromGoogleSheet(accessToken, spreadsheetId);
    logAudit(req.user!.id, 'SHEETS_PULL_RESTORE', 'spreadsheet', result.spreadsheetId, `Restored website database from Google Sheet "${result.title}"`);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to load data from Google Sheet' });
  }
});

apiRouter.post('/sheets/disconnect', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  setSystemSetting('google_spreadsheet_id', '');
  logAudit(req.user!.id, 'SHEETS_DISCONNECT', 'spreadsheet', '0', 'Disconnected linked Google Sheet database');
  res.json({ success: true });
});

apiRouter.get('/excel/export', authMiddleware, requireRole(['admin', 'materials_responsable']), (_req, res) => {
  try {
    const buffer = exportDatabaseToXlsxBuffer();
    const dateStr = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="MEJ_Materials_Database_${dateStr}.xlsx"`);
    res.send(buffer);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to export Excel workbook' });
  }
});

apiRouter.post('/excel/preview', authMiddleware, requireRole(['admin']), (req, res) => {
  try {
    const { base64Data } = req.body;
    if (!base64Data || typeof base64Data !== 'string') {
      return res.status(400).json({ error: 'Excel file data is required' });
    }
    const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
    const buffer = Buffer.from(cleanBase64, 'base64');
    const preview = previewXlsxBuffer(buffer);
    res.json(preview);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Invalid Excel (.xlsx) file' });
  }
});

apiRouter.post('/excel/import', authMiddleware, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
  try {
    const { base64Data } = req.body;
    if (!base64Data || typeof base64Data !== 'string') {
      return res.status(400).json({ error: 'Excel file data is required' });
    }
    const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
    const buffer = Buffer.from(cleanBase64, 'base64');
    const result = importDatabaseFromXlsxBuffer(buffer);
    logAudit(req.user!.id, 'EXCEL_IMPORT_RESTORE', 'excel', '0', 'Restored website database from uploaded Excel (.xlsx) workbook');
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to import Excel (.xlsx) workbook' });
  }
});

