import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

// Ensure data folder exists
const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'mej_materials.db');

function openDatabase() {
  try {
    const inst = new DatabaseSync(dbPath);
    inst.exec('PRAGMA busy_timeout = 5000;');
    inst.exec('PRAGMA journal_mode = WAL;');
    inst.exec('PRAGMA synchronous = FULL;');
    inst.exec('PRAGMA foreign_keys = ON;');
    return inst;
  } catch (err) {
    console.error('Failed to open database at path', dbPath, err);
    throw err;
  }
}

export const db = openDatabase();

export function checkpointDatabase(): void {
  try {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  } catch (err) {
    console.error('Database checkpoint error:', err);
  }
}

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS teams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL UNIQUE,
      description TEXT,
      age_group TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'materials_responsable', 'chef')),
      team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,
      assigned_locations TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT,
      photo_url TEXT,
      total_stock INTEGER NOT NULL DEFAULT 0,
      available_stock INTEGER NOT NULL DEFAULT 0,
      borrowed_stock INTEGER NOT NULL DEFAULT 0,
      damaged_stock INTEGER NOT NULL DEFAULT 0,
      storage_location TEXT NOT NULL,
      condition TEXT NOT NULL DEFAULT 'Good',
      notes TEXT,
      is_consumable INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      min_stock_alert INTEGER NOT NULL DEFAULT 2,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK(type IN ('purchase', 'donation', 'check_out', 'return', 'damaged', 'lost', 'adjustment')),
      quantity INTEGER NOT NULL,
      previous_stock INTEGER NOT NULL,
      new_stock INTEGER NOT NULL,
      reason TEXT NOT NULL,
      created_by_id INTEGER NOT NULL REFERENCES users(id),
      order_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ordering_periods (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      event_type TEXT NOT NULL,
      open_date TEXT NOT NULL,
      close_deadline TEXT NOT NULL,
      eligible_teams TEXT NOT NULL DEFAULT 'all',
      is_mandatory INTEGER NOT NULL DEFAULT 0,
      allow_late_requests INTEGER NOT NULL DEFAULT 0,
      is_reopened INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by_id INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      chef_id INTEGER NOT NULL REFERENCES users(id),
      team_id INTEGER NOT NULL REFERENCES teams(id),
      ordering_period_id INTEGER REFERENCES ordering_periods(id),
      status TEXT NOT NULL DEFAULT 'submitted',
      intended_activity TEXT NOT NULL,
      purpose_details TEXT,
      required_date TEXT NOT NULL,
      collection_date TEXT NOT NULL,
      return_date TEXT NOT NULL,
      actual_collected_at TEXT,
      collected_by_id INTEGER REFERENCES users(id),
      handed_over_by_id INTEGER REFERENCES users(id),
      actual_returned_at TEXT,
      chef_notes TEXT,
      responsable_notes TEXT,
      internal_notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      material_id INTEGER REFERENCES materials(id),
      custom_item_name TEXT,
      requested_qty INTEGER NOT NULL CHECK(requested_qty > 0),
      approved_qty INTEGER NOT NULL DEFAULT 0,
      handed_over_qty INTEGER NOT NULL DEFAULT 0,
      returned_qty INTEGER NOT NULL DEFAULT 0,
      missing_damaged_qty INTEGER NOT NULL DEFAULT 0,
      item_status TEXT NOT NULL DEFAULT 'pending',
      returned_status TEXT DEFAULT 'not_returned',
      proposed_alternative_id INTEGER REFERENCES materials(id),
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS order_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      changed_by_id INTEGER NOT NULL REFERENCES users(id),
      previous_status TEXT,
      new_status TEXT,
      change_type TEXT NOT NULL,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS warnings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chef_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reason TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('lost_materials', 'late_return', 'damaged_materials', 'non_return', 'ignored_instructions', 'other')),
      explanation TEXT NOT NULL,
      order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
      issued_by_id INTEGER NOT NULL REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'under_review', 'revoked', 'disputed')),
      dispute_notes TEXT,
      dispute_submitted_at TEXT,
      revoked_by_id INTEGER REFERENCES users(id),
      revoked_reason TEXT,
      revoked_at TEXT,
      supporting_evidence TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS blacklists (
      chef_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      is_blacklisted INTEGER NOT NULL DEFAULT 1,
      reason TEXT NOT NULL,
      auto_triggered INTEGER NOT NULL DEFAULT 1,
      overridden_by_id INTEGER REFERENCES users(id),
      override_reason TEXT,
      overridden_at TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'system',
      link_url TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details TEXT NOT NULL,
      ip_address TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS material_suggestions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS visible_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'info' CHECK(priority IN ('info', 'warning', 'urgent')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by_id INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_materials_category ON materials(category);
    CREATE INDEX IF NOT EXISTS idx_materials_active ON materials(is_active);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_chef ON orders(chef_id);
    CREATE INDEX IF NOT EXISTS idx_orders_team ON orders(team_id);
    CREATE INDEX IF NOT EXISTS idx_warnings_chef ON warnings(chef_id);
    CREATE INDEX IF NOT EXISTS idx_warnings_status ON warnings(status);
    CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, is_read);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_visible_notes_active ON visible_notes(is_active);
  `);

  // Initialize default material suggestions if empty
  try {
    const suggCount = db.prepare('SELECT COUNT(*) as c FROM material_suggestions').get() as any;
    if (!suggCount || suggCount.c === 0) {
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
      const insertSugg = db.prepare('INSERT OR IGNORE INTO material_suggestions (name, sort_order) VALUES (?, ?)');
      defaultSuggestions.forEach((name, idx) => {
        insertSugg.run(name, idx);
      });
    }
  } catch (err) {
    console.error('Error initializing material_suggestions:', err);
  }

  try {
    db.exec('ALTER TABLE order_items ADD COLUMN custom_item_name TEXT;');
  } catch {}
  try {
    db.exec("ALTER TABLE order_items ADD COLUMN returned_status TEXT DEFAULT 'not_returned';");
  } catch {}

  // Migration columns ensured cleanly
  // Teams synchronization

  // Ensure teams are exactly ETL, FN, JTC, TA, EA
  try {
    const requiredTeams = [
      { id: 1, code: 'ETL', name: 'ETL', description: 'Branche ETL', age_group: 'ETL' },
      { id: 2, code: 'FN', name: 'FN', description: 'Branche FN', age_group: 'FN' },
      { id: 3, code: 'JTC', name: 'JTC', description: 'Branche JTC', age_group: 'JTC' },
      { id: 4, code: 'TA', name: 'TA', description: 'Branche TA', age_group: 'TA' },
      { id: 5, code: 'EA', name: 'EA', description: 'Branche EA', age_group: 'EA' },
    ];

    for (const t of requiredTeams) {
      const existing = db.prepare('SELECT id FROM teams WHERE id = ?').get(t.id);
      if (existing) {
        db.prepare('UPDATE teams SET code = ?, name = ?, description = ?, age_group = ? WHERE id = ?')
          .run(t.code, t.name, t.description, t.age_group, t.id);
      } else {
        db.prepare('INSERT INTO teams (id, code, name, description, age_group, is_active, created_at) VALUES (?, ?, ?, ?, ?, 1, datetime(\'now\'))')
          .run(t.id, t.code, t.name, t.description, t.age_group);
      }
    }
  } catch (err) {
    console.error('Teams sync error:', err);
  }
}

export function getSystemSetting(key: string, defaultValue = ''): string {
  try {
    const row = db.prepare('SELECT value FROM system_settings WHERE key = ?').get(key) as any;
    return row ? row.value : defaultValue;
  } catch {
    return defaultValue;
  }
}

export function setSystemSetting(key: string, value: string): void {
  try {
    db.prepare(`
      INSERT INTO system_settings (key, value, updated_at)
      VALUES (?, ?, datetime('now'))
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
    `).run(key, value);
  } catch (err) {
    console.error('Failed to set system setting:', err);
  }
}
