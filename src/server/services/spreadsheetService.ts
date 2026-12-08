import crypto from 'node:crypto';
import * as XLSX from 'xlsx';
import { db, checkpointDatabase, getSystemSetting, setSystemSetting } from '../db';

export type ColumnType = 'int' | 'nullable_int' | 'text' | 'nullable_text';

export interface TableColumnDef {
  name: string;
  type: ColumnType;
}

export interface SheetTableDef {
  tableName: string;
  sheetName: string;
  columns: TableColumnDef[];
}

// Ordered in foreign-key dependency order (parents before children)
export const SHEET_TABLES: SheetTableDef[] = [
  {
    tableName: 'teams',
    sheetName: 'Teams',
    columns: [
      { name: 'id', type: 'int' },
      { name: 'name', type: 'text' },
      { name: 'code', type: 'text' },
      { name: 'description', type: 'nullable_text' },
      { name: 'age_group', type: 'text' },
      { name: 'is_active', type: 'int' },
      { name: 'created_at', type: 'text' },
    ],
  },
  {
    tableName: 'users',
    sheetName: 'Users',
    columns: [
      { name: 'id', type: 'int' },
      { name: 'email', type: 'text' },
      { name: 'username', type: 'text' },
      { name: 'full_name', type: 'text' },
      { name: 'role', type: 'text' },
      { name: 'team_id', type: 'nullable_int' },
      { name: 'assigned_locations', type: 'nullable_text' },
      { name: 'is_active', type: 'int' },
      { name: 'password_hash', type: 'text' },
      { name: 'salt', type: 'text' },
      { name: 'created_at', type: 'text' },
      { name: 'updated_at', type: 'text' },
    ],
  },
  {
    tableName: 'materials',
    sheetName: 'Materials',
    columns: [
      { name: 'id', type: 'int' },
      { name: 'item_code', type: 'text' },
      { name: 'name', type: 'text' },
      { name: 'category', type: 'text' },
      { name: 'description', type: 'nullable_text' },
      { name: 'photo_url', type: 'nullable_text' },
      { name: 'total_stock', type: 'int' },
      { name: 'available_stock', type: 'int' },
      { name: 'borrowed_stock', type: 'int' },
      { name: 'damaged_stock', type: 'int' },
      { name: 'storage_location', type: 'text' },
      { name: 'condition', type: 'text' },
      { name: 'notes', type: 'nullable_text' },
      { name: 'is_consumable', type: 'int' },
      { name: 'is_active', type: 'int' },
      { name: 'min_stock_alert', type: 'int' },
      { name: 'created_at', type: 'text' },
      { name: 'updated_at', type: 'text' },
    ],
  },
  {
    tableName: 'ordering_periods',
    sheetName: 'OrderingPeriods',
    columns: [
      { name: 'id', type: 'int' },
      { name: 'title', type: 'text' },
      { name: 'description', type: 'nullable_text' },
      { name: 'event_type', type: 'text' },
      { name: 'open_date', type: 'text' },
      { name: 'close_deadline', type: 'text' },
      { name: 'eligible_teams', type: 'text' },
      { name: 'is_mandatory', type: 'int' },
      { name: 'allow_late_requests', type: 'int' },
      { name: 'is_reopened', type: 'int' },
      { name: 'is_active', type: 'int' },
      { name: 'created_by_id', type: 'int' },
      { name: 'created_at', type: 'text' },
    ],
  },
  {
    tableName: 'orders',
    sheetName: 'Orders',
    columns: [
      { name: 'id', type: 'int' },
      { name: 'order_number', type: 'text' },
      { name: 'chef_id', type: 'int' },
      { name: 'team_id', type: 'int' },
      { name: 'ordering_period_id', type: 'nullable_int' },
      { name: 'status', type: 'text' },
      { name: 'intended_activity', type: 'text' },
      { name: 'purpose_details', type: 'nullable_text' },
      { name: 'required_date', type: 'text' },
      { name: 'collection_date', type: 'text' },
      { name: 'return_date', type: 'text' },
      { name: 'actual_collected_at', type: 'nullable_text' },
      { name: 'collected_by_id', type: 'nullable_int' },
      { name: 'handed_over_by_id', type: 'nullable_int' },
      { name: 'actual_returned_at', type: 'nullable_text' },
      { name: 'chef_notes', type: 'nullable_text' },
      { name: 'responsable_notes', type: 'nullable_text' },
      { name: 'internal_notes', type: 'nullable_text' },
      { name: 'created_at', type: 'text' },
      { name: 'updated_at', type: 'text' },
    ],
  },
  {
    tableName: 'order_items',
    sheetName: 'OrderItems',
    columns: [
      { name: 'id', type: 'int' },
      { name: 'order_id', type: 'int' },
      { name: 'material_id', type: 'nullable_int' },
      { name: 'custom_item_name', type: 'nullable_text' },
      { name: 'requested_qty', type: 'int' },
      { name: 'approved_qty', type: 'int' },
      { name: 'handed_over_qty', type: 'int' },
      { name: 'returned_qty', type: 'int' },
      { name: 'missing_damaged_qty', type: 'int' },
      { name: 'item_status', type: 'text' },
      { name: 'returned_status', type: 'nullable_text' },
      { name: 'proposed_alternative_id', type: 'nullable_int' },
      { name: 'notes', type: 'nullable_text' },
    ],
  },
  {
    tableName: 'order_history',
    sheetName: 'OrderHistory',
    columns: [
      { name: 'id', type: 'int' },
      { name: 'order_id', type: 'int' },
      { name: 'changed_by_id', type: 'int' },
      { name: 'previous_status', type: 'nullable_text' },
      { name: 'new_status', type: 'nullable_text' },
      { name: 'change_type', type: 'text' },
      { name: 'details', type: 'text' },
      { name: 'created_at', type: 'text' },
    ],
  },
  {
    tableName: 'stock_movements',
    sheetName: 'StockMovements',
    columns: [
      { name: 'id', type: 'int' },
      { name: 'material_id', type: 'int' },
      { name: 'type', type: 'text' },
      { name: 'quantity', type: 'int' },
      { name: 'previous_stock', type: 'int' },
      { name: 'new_stock', type: 'int' },
      { name: 'reason', type: 'text' },
      { name: 'created_by_id', type: 'int' },
      { name: 'order_id', type: 'nullable_int' },
      { name: 'created_at', type: 'text' },
    ],
  },
  {
    tableName: 'warnings',
    sheetName: 'Warnings',
    columns: [
      { name: 'id', type: 'int' },
      { name: 'chef_id', type: 'int' },
      { name: 'reason', type: 'text' },
      { name: 'category', type: 'text' },
      { name: 'explanation', type: 'text' },
      { name: 'order_id', type: 'nullable_int' },
      { name: 'issued_by_id', type: 'int' },
      { name: 'status', type: 'text' },
      { name: 'dispute_notes', type: 'nullable_text' },
      { name: 'dispute_submitted_at', type: 'nullable_text' },
      { name: 'revoked_by_id', type: 'nullable_int' },
      { name: 'revoked_reason', type: 'nullable_text' },
      { name: 'revoked_at', type: 'nullable_text' },
      { name: 'supporting_evidence', type: 'nullable_text' },
      { name: 'created_at', type: 'text' },
    ],
  },
  {
    tableName: 'blacklists',
    sheetName: 'Blacklists',
    columns: [
      { name: 'chef_id', type: 'int' },
      { name: 'is_blacklisted', type: 'int' },
      { name: 'reason', type: 'text' },
      { name: 'auto_triggered', type: 'int' },
      { name: 'overridden_by_id', type: 'nullable_int' },
      { name: 'override_reason', type: 'nullable_text' },
      { name: 'overridden_at', type: 'nullable_text' },
      { name: 'updated_at', type: 'text' },
    ],
  },
  {
    tableName: 'material_suggestions',
    sheetName: 'MaterialSuggestions',
    columns: [
      { name: 'id', type: 'int' },
      { name: 'name', type: 'text' },
      { name: 'sort_order', type: 'int' },
      { name: 'is_active', type: 'int' },
      { name: 'created_at', type: 'text' },
    ],
  },
  {
    tableName: 'visible_notes',
    sheetName: 'VisibleNotes',
    columns: [
      { name: 'id', type: 'int' },
      { name: 'title', type: 'text' },
      { name: 'content', type: 'text' },
      { name: 'priority', type: 'text' },
      { name: 'is_active', type: 'int' },
      { name: 'created_by_id', type: 'int' },
      { name: 'created_at', type: 'text' },
      { name: 'updated_at', type: 'text' },
    ],
  },
  {
    tableName: 'notifications',
    sheetName: 'Notifications',
    columns: [
      { name: 'id', type: 'int' },
      { name: 'user_id', type: 'int' },
      { name: 'title', type: 'text' },
      { name: 'message', type: 'text' },
      { name: 'type', type: 'text' },
      { name: 'link_url', type: 'nullable_text' },
      { name: 'is_read', type: 'int' },
      { name: 'created_at', type: 'text' },
    ],
  },
  {
    tableName: 'audit_logs',
    sheetName: 'AuditLogs',
    columns: [
      { name: 'id', type: 'int' },
      { name: 'user_id', type: 'int' },
      { name: 'action', type: 'text' },
      { name: 'entity_type', type: 'text' },
      { name: 'entity_id', type: 'nullable_text' },
      { name: 'details', type: 'text' },
      { name: 'ip_address', type: 'nullable_text' },
      { name: 'created_at', type: 'text' },
    ],
  },
  {
    tableName: 'system_settings',
    sheetName: 'SystemSettings',
    columns: [
      { name: 'key', type: 'text' },
      { name: 'value', type: 'text' },
      { name: 'updated_at', type: 'text' },
    ],
  },
];

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1];
  }
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export async function verifyGoogleUserToken(accessToken: string): Promise<{
  email: string;
  name?: string;
  verified_email?: boolean;
}> {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error('Google authentication token is invalid or expired. Please sign in with Google again.');
  }
  const data = (await res.json()) as any;
  if (!data.email) {
    throw new Error('Google account email could not be verified.');
  }
  return {
    email: String(data.email).toLowerCase(),
    name: data.name,
    verified_email: Boolean(data.email_verified),
  };
}

export function getDatabaseTableCounts(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const t of SHEET_TABLES) {
    try {
      const row = db.prepare(`SELECT COUNT(*) as c FROM ${t.tableName}`).get() as any;
      counts[t.sheetName] = row ? Number(row.c) : 0;
    } catch {
      counts[t.sheetName] = 0;
    }
  }
  return counts;
}

function buildOverviewRows(syncTargetLabel: string): any[][] {
  const counts = getDatabaseTableCounts();
  const now = new Date().toISOString();
  const rows: any[][] = [
    ['MEJ Salle Matériel — Spreadsheet Database Overview', ''],
    ['Generated / Synced At (UTC)', now],
    ['Target', syncTargetLabel],
    ['', ''],
    ['Database Table / Sheet Tab', 'Record Count'],
  ];
  for (const t of SHEET_TABLES) {
    rows.push([t.sheetName, counts[t.sheetName] ?? 0]);
  }
  rows.push(['', '']);
  rows.push(['Notes', 'Do not rename the column headers in row 1 of any data tab if you plan to sync changes back to the website.']);
  return rows;
}

function buildTableRows(tableDef: SheetTableDef): any[][] {
  const colNames = tableDef.columns.map((c) => c.name);
  const dbRows = db.prepare(`SELECT ${colNames.join(', ')} FROM ${tableDef.tableName}`).all() as any[];
  const matrix: any[][] = [colNames];

  for (const r of dbRows) {
    matrix.push(
      tableDef.columns.map((col) => {
        const val = r[col.name];
        if (val === null || val === undefined) return '';
        return val;
      })
    );
  }
  return matrix;
}

function coerceCellValue(raw: any, col: TableColumnDef): any {
  const isEmpty = raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '');
  if (col.type === 'int') {
    if (isEmpty) return 0;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.trunc(n) : 0;
  }
  if (col.type === 'nullable_int') {
    if (isEmpty) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.trunc(n) : null;
  }
  if (col.type === 'nullable_text') {
    if (isEmpty) return null;
    return String(raw);
  }
  return isEmpty ? '' : String(raw);
}

function normalizeEmailUsername(email: string, existingSet: Set<string>): string {
  const base = (email.split('@')[0] || 'user').toLowerCase().replace(/[^a-z0-9._-]/g, '');
  let candidate = base || 'user';
  let suffix = 1;
  while (existingSet.has(candidate)) {
    candidate = `${base}_${suffix}`;
    suffix++;
  }
  existingSet.add(candidate);
  return candidate;
}

function restoreTablesFromMatrixMap(sheetMatrices: Record<string, any[][]>): Record<string, number> {
  // Validate that at least Teams and Users exist with valid headers and data
  const usersMatrix = sheetMatrices['Users'];
  const teamsMatrix = sheetMatrices['Teams'];

  if (!teamsMatrix || teamsMatrix.length < 2) {
    throw new Error('Spreadsheet is missing the "Teams" tab or has no team rows.');
  }
  if (!usersMatrix || usersMatrix.length < 2) {
    throw new Error('Spreadsheet is missing the "Users" tab or has no user rows.');
  }

  const importedCounts: Record<string, number> = {};

  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN IMMEDIATE;');
  try {
    const usedUsernames = new Set<string>();

    for (const tableDef of SHEET_TABLES) {
      const matrix = sheetMatrices[tableDef.sheetName];
      if (!matrix || matrix.length === 0) {
        // Keep existing data if tab was not present in the imported workbook
        continue;
      }

      const headerRow = (matrix[0] || []).map((h: any) => String(h ?? '').trim());
      const colIndexMap = new Map<string, number>();
      headerRow.forEach((h, idx) => {
        if (h) colIndexMap.set(h, idx);
      });

      // Clear target table before restoring rows from the spreadsheet
      db.prepare(`DELETE FROM ${tableDef.tableName}`).run();

      const colNames = tableDef.columns.map((c) => c.name);
      const placeholders = colNames.map(() => '?').join(', ');
      const insertStmt = db.prepare(
        `INSERT INTO ${tableDef.tableName} (${colNames.join(', ')}) VALUES (${placeholders})`
      );

      let rowCount = 0;
      for (let i = 1; i < matrix.length; i++) {
        const rawRow = matrix[i];
        if (!rawRow || rawRow.every((cell: any) => cell === undefined || cell === null || String(cell).trim() === '')) {
          continue; // Skip blank rows
        }

        const values: Record<string, any> = {};
        for (const col of tableDef.columns) {
          const idx = colIndexMap.get(col.name);
          const rawVal = idx !== undefined ? rawRow[idx] : undefined;
          values[col.name] = coerceCellValue(rawVal, col);
        }

        // Special resilience for Users added/edited directly inside Excel or Google Sheets
        if (tableDef.tableName === 'users') {
          if (!values.email) continue;
          values.email = String(values.email).trim().toLowerCase();
          if (!values.username) {
            values.username = normalizeEmailUsername(values.email, usedUsernames);
          } else {
            usedUsernames.add(String(values.username));
          }
          if (!values.password_hash || !values.salt) {
            const salt = crypto.randomBytes(16).toString('hex');
            values.salt = salt;
            values.password_hash = crypto.scryptSync('mej123456', salt, 64).toString('hex');
          }
          if (!values.role || !['admin', 'materials_responsable', 'chef'].includes(values.role)) {
            values.role = 'chef';
          }
          if (!values.created_at) values.created_at = new Date().toISOString();
          if (!values.updated_at) values.updated_at = new Date().toISOString();
          if (colIndexMap.get('is_active') === undefined) values.is_active = 1;
        }

        if (tableDef.tableName === 'teams') {
          if (!values.code && !values.name) continue;
          if (!values.created_at) values.created_at = new Date().toISOString();
          if (colIndexMap.get('is_active') === undefined) values.is_active = 1;
        }

        if (tableDef.tableName === 'materials') {
          if (!values.name && !values.item_code) continue;
          if (!values.created_at) values.created_at = new Date().toISOString();
          if (!values.updated_at) values.updated_at = new Date().toISOString();
        }

        if (tableDef.tableName === 'orders') {
          if (!values.order_number) continue;
          if (!values.created_at) values.created_at = new Date().toISOString();
          if (!values.updated_at) values.updated_at = new Date().toISOString();
        }

        insertStmt.run(...colNames.map((name) => values[name]));
        rowCount++;
      }

      // Reset autoincrement sequence to max(id)
      const hasId = tableDef.columns.some((c) => c.name === 'id');
      if (hasId) {
        try {
          const maxRow = db.prepare(`SELECT COALESCE(MAX(id), 0) as m FROM ${tableDef.tableName}`).get() as any;
          const maxId = maxRow ? Number(maxRow.m) : 0;
          db.prepare('DELETE FROM sqlite_sequence WHERE name = ?').run(tableDef.tableName);
          db.prepare('INSERT INTO sqlite_sequence (name, seq) VALUES (?, ?)').run(tableDef.tableName, maxId);
        } catch {
          // sqlite_sequence might not exist yet for tables with 0 inserts
        }
      }

      importedCounts[tableDef.sheetName] = rowCount;
    }

    db.exec('COMMIT;');
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {}
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }

  checkpointDatabase();
  return importedCounts;
}

// ============================================================================
// GOOGLE SHEETS API INTEGRATION
// ============================================================================

async function googleSheetsFetch(url: string, accessToken: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    const errText = await res.text();
    let msg = `Google Sheets API error (${res.status})`;
    try {
      const parsed = JSON.parse(errText);
      msg = parsed.error?.message || msg;
    } catch {}
    if (res.status === 401) {
      throw new Error('Google Sheets authorization expired. Please click "Sign in with Google" to reconnect.');
    }
    if (res.status === 403) {
      throw new Error(`Google Sheets permission denied: ${msg}`);
    }
    if (res.status === 404) {
      throw new Error('Google Sheet not found. Verify the Spreadsheet URL or ID and make sure your Google account has access.');
    }
    throw new Error(msg);
  }
  return res.json();
}

function escapeSheetTitleForA1(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

export async function inspectGoogleSheet(accessToken: string, rawInput: string): Promise<{
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  sheets: { title: string; rowCount: number }[];
  recognizedTables: Record<string, number>;
}> {
  const spreadsheetId = extractSpreadsheetId(rawInput);
  if (!spreadsheetId) {
    throw new Error('Invalid Google Spreadsheet URL or ID.');
  }

  const meta = (await googleSheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=properties.title,spreadsheetUrl,sheets.properties`,
    accessToken
  )) as any;

  const existingSheets: { title: string; sheetId: number }[] = (meta.sheets || []).map((s: any) => ({
    title: s.properties.title,
    sheetId: s.properties.sheetId,
  }));

  const recognizedNames = SHEET_TABLES.map((t) => t.sheetName).filter((name) =>
    existingSheets.some((s) => s.title === name)
  );

  const recognizedTables: Record<string, number> = {};
  if (recognizedNames.length > 0) {
    const rangesQuery = recognizedNames
      .map((name) => `ranges=${encodeURIComponent(`${escapeSheetTitleForA1(name)}!A1:Z5000`)}`)
      .join('&');
    const batchRes = (await googleSheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet?${rangesQuery}`,
      accessToken
    )) as any;

    (batchRes.valueRanges || []).forEach((vr: any, idx: number) => {
      const sheetName = recognizedNames[idx];
      const vals = vr.values || [];
      recognizedTables[sheetName] = Math.max(0, vals.length - 1);
    });
  }

  return {
    spreadsheetId,
    spreadsheetUrl: meta.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    title: meta.properties?.title || 'Google Spreadsheet',
    sheets: existingSheets.map((s) => ({
      title: s.title,
      rowCount: recognizedTables[s.title] ?? 0,
    })),
    recognizedTables,
  };
}

let pushLock: Promise<any> = Promise.resolve();

export function pushDatabaseToGoogleSheet(accessToken: string, rawInput: string): Promise<{
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  syncedAt: string;
  counts: Record<string, number>;
}> {
  const run = async () => {
    const spreadsheetId = extractSpreadsheetId(rawInput);
    if (!spreadsheetId) {
      throw new Error('Invalid Google Spreadsheet URL or ID.');
    }

    // 1. Always inspect existing metadata first (never assume sheet names!)
    const meta = (await googleSheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=properties.title,spreadsheetUrl,sheets.properties`,
      accessToken
    )) as any;

    const existingSheets = new Map<string, number>();
    for (const s of meta.sheets || []) {
      existingSheets.set(s.properties.title, s.properties.sheetId);
    }

    const desiredTabs = ['Overview', ...SHEET_TABLES.map((t) => t.sheetName)];
    const missingTabs = desiredTabs.filter((name) => !existingSheets.has(name));

    // 2. Create any missing tabs and freeze/style header row
    if (missingTabs.length > 0) {
      const addRes = (await googleSheetsFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({
            requests: missingTabs.map((title) => ({
              addSheet: {
                properties: {
                  title,
                  gridProperties: { frozenRowCount: title === 'Overview' ? 0 : 1 },
                },
              },
            })),
          }),
        }
      )) as any;

      const formatRequests: any[] = [];
      for (const reply of addRes.replies || []) {
        const addedId = reply.addSheet?.properties?.sheetId;
        const addedTitle = reply.addSheet?.properties?.title;
        if (addedId !== undefined && addedTitle !== 'Overview') {
          formatRequests.push({
            repeatCell: {
              range: { sheetId: addedId, startRowIndex: 0, endRowIndex: 1 },
              cell: {
                userEnteredFormat: {
                  backgroundColor: { red: 0.06, green: 0.09, blue: 0.16 },
                  textFormat: { foregroundColor: { red: 1, green: 1, blue: 1 }, bold: true },
                },
              },
              fields: 'userEnteredFormat(backgroundColor,textFormat)',
            },
          });
        }
      }
      if (formatRequests.length > 0) {
        await googleSheetsFetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
          accessToken,
          { method: 'POST', body: JSON.stringify({ requests: formatRequests }) }
        ).catch(() => {});
      }
    }

    // 3. Clear all target tabs before writing updated values
    await googleSheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchClear`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          ranges: desiredTabs.map((tab) => `${escapeSheetTitleForA1(tab)}!A1:Z50000`),
        }),
      }
    );

    // 4. Write Overview + all 15 database tables
    const syncedAt = new Date().toISOString();
    setSystemSetting('google_spreadsheet_id', spreadsheetId);
    setSystemSetting('last_sheets_sync_at', syncedAt);

    const dataPayload: { range: string; values: any[][] }[] = [
      {
        range: `${escapeSheetTitleForA1('Overview')}!A1`,
        values: buildOverviewRows(`Google Sheet (${spreadsheetId})`),
      },
    ];

    const counts: Record<string, number> = {};
    for (const tableDef of SHEET_TABLES) {
      const rows = buildTableRows(tableDef);
      counts[tableDef.sheetName] = Math.max(0, rows.length - 1);
      dataPayload.push({
        range: `${escapeSheetTitleForA1(tableDef.sheetName)}!A1`,
        values: rows,
      });
    }

    await googleSheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          valueInputOption: 'RAW',
          data: dataPayload,
        }),
      }
    );

    return {
      spreadsheetId,
      spreadsheetUrl: meta.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
      title: meta.properties?.title || 'MEJ Materials Database',
      syncedAt,
      counts,
    };
  };

  const next = pushLock.then(run, run);
  pushLock = next.catch(() => {});
  return next;
}

export async function createGoogleSheetDatabase(
  accessToken: string,
  title: string = 'MEJ Salle Matériel Database'
): Promise<{
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  syncedAt: string;
  counts: Record<string, number>;
}> {
  const cleanTitle = (title || '').trim() || 'MEJ Salle Matériel Database';
  const desiredTabs = ['Overview', ...SHEET_TABLES.map((t) => t.sheetName)];

  const created = (await googleSheetsFetch(
    'https://sheets.googleapis.com/v4/spreadsheets',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        properties: { title: cleanTitle },
        sheets: desiredTabs.map((t, index) => ({
          properties: {
            sheetId: index + 1,
            title: t,
            gridProperties: { frozenRowCount: t === 'Overview' ? 0 : 1 },
          },
        })),
      }),
    }
  )) as any;

  const spreadsheetId = created.spreadsheetId;

  // Format header rows on all data tabs
  const formatRequests = desiredTabs
    .filter((t) => t !== 'Overview')
    .map((_t, idx) => ({
      repeatCell: {
        range: { sheetId: idx + 2, startRowIndex: 0, endRowIndex: 1 },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.06, green: 0.09, blue: 0.16 },
            textFormat: { foregroundColor: { red: 1, green: 1, blue: 1 }, bold: true },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    }));

  if (formatRequests.length > 0) {
    await googleSheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
      accessToken,
      { method: 'POST', body: JSON.stringify({ requests: formatRequests }) }
    ).catch(() => {});
  }

  return pushDatabaseToGoogleSheet(accessToken, spreadsheetId);
}

export async function pullDatabaseFromGoogleSheet(
  accessToken: string,
  rawInput: string
): Promise<{
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  syncedAt: string;
  counts: Record<string, number>;
}> {
  const spreadsheetId = extractSpreadsheetId(rawInput);
  if (!spreadsheetId) {
    throw new Error('Invalid Google Spreadsheet URL or ID.');
  }

  const meta = (await googleSheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=properties.title,spreadsheetUrl,sheets.properties`,
    accessToken
  )) as any;

  const existingTabTitles = new Set<string>((meta.sheets || []).map((s: any) => s.properties.title));
  const tabsToRead = SHEET_TABLES.map((t) => t.sheetName).filter((name) => existingTabTitles.has(name));

  if (!tabsToRead.includes('Users') || !tabsToRead.includes('Teams')) {
    throw new Error('This Google Sheet does not contain valid "Teams" and "Users" tabs for MEJ Materials.');
  }

  const rangesQuery = tabsToRead
    .map((name) => `ranges=${encodeURIComponent(`${escapeSheetTitleForA1(name)}!A1:Z50000`)}`)
    .join('&');

  const batchRes = (await googleSheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet?${rangesQuery}`,
    accessToken
  )) as any;

  const matrices: Record<string, any[][]> = {};
  (batchRes.valueRanges || []).forEach((vr: any, idx: number) => {
    matrices[tabsToRead[idx]] = vr.values || [];
  });

  const counts = restoreTablesFromMatrixMap(matrices);
  const syncedAt = new Date().toISOString();
  setSystemSetting('google_spreadsheet_id', spreadsheetId);
  setSystemSetting('last_sheets_sync_at', syncedAt);

  return {
    spreadsheetId,
    spreadsheetUrl: meta.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    title: meta.properties?.title || 'Google Spreadsheet',
    syncedAt,
    counts,
  };
}

// ============================================================================
// EXCEL (.XLSX) WORKBOOK EXPORT & IMPORT
// ============================================================================

export function exportDatabaseToXlsxBuffer(): Buffer {
  const wb = XLSX.utils.book_new();

  const overviewSheet = XLSX.utils.aoa_to_sheet(buildOverviewRows('Microsoft Excel (.xlsx) Workbook'));
  XLSX.utils.book_append_sheet(wb, overviewSheet, 'Overview');

  for (const tableDef of SHEET_TABLES) {
    const matrix = buildTableRows(tableDef);
    const ws = XLSX.utils.aoa_to_sheet(matrix);
    XLSX.utils.book_append_sheet(wb, ws, tableDef.sheetName);
  }

  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

export function previewXlsxBuffer(buffer: Buffer): {
  sheets: { name: string; rowCount: number; recognized: boolean }[];
} {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const recognizedSet = new Set(SHEET_TABLES.map((t) => t.sheetName));
  const sheets = wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) as any[][];
    const nonEmptyRows = rows.filter((r) => r.some((c) => c !== '' && c !== null && c !== undefined));
    return {
      name,
      rowCount: Math.max(0, nonEmptyRows.length - 1),
      recognized: recognizedSet.has(name),
    };
  });
  return { sheets };
}

export function importDatabaseFromXlsxBuffer(buffer: Buffer): {
  counts: Record<string, number>;
} {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const matrices: Record<string, any[][]> = {};
  for (const tableDef of SHEET_TABLES) {
    const ws = wb.Sheets[tableDef.sheetName];
    if (ws) {
      matrices[tableDef.sheetName] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) as any[][];
    }
  }
  const counts = restoreTablesFromMatrixMap(matrices);
  return { counts };
}
