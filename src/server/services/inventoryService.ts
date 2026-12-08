import { db } from '../db';
import { Material, StockMovement } from '../../types';
import { logAudit } from './notificationService';

export function getMaterials(options?: {
  category?: string;
  search?: string;
  includeArchived?: boolean;
  lowStockOnly?: boolean;
}): Material[] {
  let query = `SELECT * FROM materials WHERE 1=1`;
  const params: any[] = [];

  if (!options?.includeArchived) {
    query += ` AND is_active = 1`;
  }

  if (options?.category && options.category !== 'all') {
    query += ` AND category = ?`;
    params.push(options.category);
  }

  if (options?.search) {
    query += ` AND (name LIKE ? OR item_code LIKE ? OR description LIKE ? OR storage_location LIKE ?)`;
    const term = `%${options.search}%`;
    params.push(term, term, term, term);
  }

  if (options?.lowStockOnly) {
    query += ` AND available_stock <= min_stock_alert`;
  }

  query += ` ORDER BY category ASC, name ASC`;

  const rows = db.prepare(query).all(...params) as any[];
  return rows.map((r) => ({
    ...r,
    is_consumable: Boolean(r.is_consumable),
    is_active: Boolean(r.is_active),
  }));
}

export function getMaterialById(id: number): Material | null {
  const row = db.prepare('SELECT * FROM materials WHERE id = ?').get(id) as any;
  if (!row) return null;
  return {
    ...row,
    is_consumable: Boolean(row.is_consumable),
    is_active: Boolean(row.is_active),
  };
}

export function createMaterial(data: {
  item_code: string;
  name: string;
  category: string;
  description?: string;
  photo_url?: string;
  total_stock: number;
  storage_location: string;
  condition?: string;
  notes?: string;
  is_consumable?: boolean;
  min_stock_alert?: number;
  userId: number;
}): Material {
  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = db.prepare('SELECT id FROM materials WHERE item_code = ?').get(data.item_code);
    if (existing) {
      throw new Error(`Item code ${data.item_code} already exists.`);
    }

    const totalStock = Math.max(0, data.total_stock || 0);
    const availableStock = totalStock;

    const result = db.prepare(`
      INSERT INTO materials (
        item_code, name, category, description, photo_url,
        total_stock, available_stock, borrowed_stock, damaged_stock,
        storage_location, condition, notes, is_consumable, is_active, min_stock_alert,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, 1, ?, datetime('now'), datetime('now'))
    `).run(
      data.item_code.trim().toUpperCase(),
      data.name.trim(),
      data.category,
      data.description || '',
      data.photo_url || null,
      totalStock,
      availableStock,
      data.storage_location.trim(),
      data.condition || 'Good',
      data.notes || null,
      data.is_consumable ? 1 : 0,
      data.min_stock_alert ?? 2
    );

    const newId = Number(result.lastInsertRowid);

    // Record initial movement
    if (totalStock > 0) {
      db.prepare(`
        INSERT INTO stock_movements (
          material_id, type, quantity, previous_stock, new_stock, reason, created_by_id, created_at
        ) VALUES (?, 'purchase', ?, 0, ?, 'Initial catalog stock entry', ?, datetime('now'))
      `).run(newId, totalStock, totalStock, data.userId);
    }

    logAudit(data.userId, 'CREATE_MATERIAL', 'material', newId, `Created material ${data.name} (${data.item_code})`);

    db.exec('COMMIT');
    return getMaterialById(newId)!;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function updateMaterial(
  id: number,
  data: Partial<Material>,
  userId: number
): Material {
  const current = getMaterialById(id);
  if (!current) throw new Error('Material not found');

  db.prepare(`
    UPDATE materials SET
      name = COALESCE(?, name),
      category = COALESCE(?, category),
      description = COALESCE(?, description),
      photo_url = COALESCE(?, photo_url),
      storage_location = COALESCE(?, storage_location),
      condition = COALESCE(?, condition),
      notes = COALESCE(?, notes),
      is_consumable = COALESCE(?, is_consumable),
      is_active = COALESCE(?, is_active),
      min_stock_alert = COALESCE(?, min_stock_alert),
      updated_at = datetime('now')
    WHERE id = ?
  `).run(
    data.name ?? null,
    data.category ?? null,
    data.description ?? null,
    data.photo_url ?? null,
    data.storage_location ?? null,
    data.condition ?? null,
    data.notes ?? null,
    data.is_consumable !== undefined ? (data.is_consumable ? 1 : 0) : null,
    data.is_active !== undefined ? (data.is_active ? 1 : 0) : null,
    data.min_stock_alert ?? null,
    id
  );

  logAudit(userId, 'UPDATE_MATERIAL', 'material', id, `Updated material properties for ${current.name}`);
  return getMaterialById(id)!;
}

export function adjustStock(
  materialId: number,
  type: 'purchase' | 'donation' | 'damaged' | 'lost' | 'adjustment',
  quantity: number,
  reason: string,
  userId: number,
  orderId?: number
): Material {
  if (quantity <= 0) throw new Error('Quantity must be greater than 0');

  db.exec('BEGIN IMMEDIATE');
  try {
    const item = getMaterialById(materialId);
    if (!item) throw new Error('Material not found');

    const prevAvailable = item.available_stock;
    let newTotal = item.total_stock;
    let newAvailable = item.available_stock;
    let newDamaged = item.damaged_stock;

    if (type === 'purchase' || type === 'donation') {
      newTotal += quantity;
      newAvailable += quantity;
    } else if (type === 'adjustment') {
      // Reason tells if increase or decrease; if reason indicates negative adjustment
      // or we accept signed quantity
      newTotal += quantity;
      newAvailable += quantity;
    } else if (type === 'damaged' || type === 'lost') {
      if (item.available_stock < quantity) {
        throw new Error(`Cannot mark ${quantity} as ${type}; only ${item.available_stock} available.`);
      }
      newAvailable -= quantity;
      newDamaged += quantity;
      newTotal -= quantity;
    }

    if (newAvailable < 0 || newTotal < 0) {
      throw new Error('Resulting stock cannot be negative');
    }

    db.prepare(`
      UPDATE materials SET
        total_stock = ?,
        available_stock = ?,
        damaged_stock = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(newTotal, newAvailable, newDamaged, materialId);

    db.prepare(`
      INSERT INTO stock_movements (
        material_id, type, quantity, previous_stock, new_stock, reason, created_by_id, order_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `).run(materialId, type, quantity, prevAvailable, newAvailable, reason, userId, orderId || null);

    logAudit(userId, 'ADJUST_STOCK', 'material', materialId, `Stock movement ${type} of ${quantity} units: ${reason}`);

    db.exec('COMMIT');
    return getMaterialById(materialId)!;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getStockMovements(materialId?: number, limit = 100): StockMovement[] {
  let query = `
    SELECT sm.*, m.name as material_name, u.full_name as created_by_name
    FROM stock_movements sm
    JOIN materials m ON sm.material_id = m.id
    JOIN users u ON sm.created_by_id = u.id
  `;
  const params: any[] = [];

  if (materialId) {
    query += ` WHERE sm.material_id = ?`;
    params.push(materialId);
  }

  query += ` ORDER BY sm.created_at DESC LIMIT ?`;
  params.push(limit);

  return db.prepare(query).all(...params) as unknown as StockMovement[];
}
