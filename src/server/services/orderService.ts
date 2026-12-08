import { db, getSystemSetting, setSystemSetting } from '../db';
import { Order, OrderItem, OrderStatus, OrderHistory, User } from '../../types';
import { logAudit, createNotification, notifyAdminsAndResponsables } from './notificationService';
import { isChefBlacklisted } from './warningService';
import { getOrderingPeriodById, isPeriodCurrentlyOpen, isTeamEligible } from './periodService';
import { getMaterialById } from './inventoryService';

export function isOrderingFrozen(): boolean {
  return getSystemSetting('orders_frozen', '0') === '1';
}

export function getOrderingFreezeReason(): string {
  return getSystemSetting('orders_freeze_reason', 'Ordering is currently paused by Administration. Existing orders remain active for pickup and returns.');
}

export function generateOrderNumber(): string {
  const year = new Date().getFullYear();
  const row = db.prepare(`
    SELECT COUNT(*) as count FROM orders WHERE order_number LIKE ?
  `).get(`MEJ-${year}-%`) as any;

  const count = (row ? Number(row.count) : 0) + 1;
  return `MEJ-${year}-${String(count).padStart(4, '0')}`;
}

export function getOrderById(id: number): Order | null {
  const row = db.prepare(`
    SELECT o.*,
           u.full_name as chef_name, u.email as chef_email,
           t.name as team_name,
           p.title as ordering_period_title,
           ho.full_name as handed_over_by_name
    FROM orders o
    JOIN users u ON o.chef_id = u.id
    JOIN teams t ON o.team_id = t.id
    LEFT JOIN ordering_periods p ON o.ordering_period_id = p.id
    LEFT JOIN users ho ON o.handed_over_by_id = ho.id
    WHERE o.id = ?
  `).get(id) as any;

  if (!row) return null;

  const items = db.prepare(`
    SELECT oi.*,
           COALESCE(oi.custom_item_name, m.name, 'Item') as material_name,
           COALESCE(m.item_code, 'ITEM') as material_code,
           COALESCE(m.category, 'General') as material_category,
           m.storage_location,
           COALESCE(m.is_consumable, 0) as is_consumable,
           alt.name as proposed_alternative_name
    FROM order_items oi
    LEFT JOIN materials m ON oi.material_id = m.id
    LEFT JOIN materials alt ON oi.proposed_alternative_id = alt.id
    WHERE oi.order_id = ?
  `).all(id) as any[];

  const history = db.prepare(`
    SELECT oh.*, u.full_name as changed_by_name
    FROM order_history oh
    JOIN users u ON oh.changed_by_id = u.id
    WHERE oh.order_id = ?
    ORDER BY oh.created_at ASC
  `).all(id) as any[];

  return {
    ...row,
    items: items.map((i) => ({
      ...i,
      is_consumable: Boolean(i.is_consumable),
    })),
    history: history as OrderHistory[],
  };
}

export function getOrders(options?: {
  chefId?: number;
  teamId?: number;
  status?: string;
  periodId?: number;
  search?: string;
  startDate?: string;
  endDate?: string;
  collectionDate?: string;
}): Order[] {
  let query = `
    SELECT o.*,
           u.full_name as chef_name, u.email as chef_email,
           t.name as team_name,
           p.title as ordering_period_title,
           ho.full_name as handed_over_by_name
    FROM orders o
    JOIN users u ON o.chef_id = u.id
    JOIN teams t ON o.team_id = t.id
    LEFT JOIN ordering_periods p ON o.ordering_period_id = p.id
    LEFT JOIN users ho ON o.handed_over_by_id = ho.id
    WHERE 1=1
  `;
  const params: any[] = [];

  if (options?.chefId) {
    query += ` AND o.chef_id = ?`;
    params.push(options.chefId);
  }

  if (options?.teamId) {
    query += ` AND o.team_id = ?`;
    params.push(options.teamId);
  }

  if (options?.status && options.status !== 'all') {
    query += ` AND o.status = ?`;
    params.push(options.status);
  }

  if (options?.periodId) {
    query += ` AND o.ordering_period_id = ?`;
    params.push(options.periodId);
  }

  if (options?.search) {
    query += ` AND (o.order_number LIKE ? OR u.full_name LIKE ? OR o.intended_activity LIKE ?)`;
    const s = `%${options.search}%`;
    params.push(s, s, s);
  }

  if (options?.collectionDate) {
    query += ` AND o.collection_date LIKE ?`;
    params.push(`${options.collectionDate}%`);
  }

  if (options?.startDate) {
    query += ` AND o.created_at >= ?`;
    params.push(options.startDate);
  }

  if (options?.endDate) {
    query += ` AND o.created_at <= ?`;
    params.push(options.endDate);
  }

  query += ` ORDER BY o.created_at DESC`;

  const rows = db.prepare(query).all(...params) as any[];

  return rows.map((row) => {
    const items = db.prepare(`
      SELECT oi.*,
             COALESCE(oi.custom_item_name, m.name, 'Item') as material_name,
             COALESCE(m.item_code, 'ITEM') as material_code,
             COALESCE(m.category, 'General') as material_category,
             m.storage_location,
             COALESCE(m.is_consumable, 0) as is_consumable,
             alt.name as proposed_alternative_name
      FROM order_items oi
      LEFT JOIN materials m ON oi.material_id = m.id
      LEFT JOIN materials alt ON oi.proposed_alternative_id = alt.id
      WHERE oi.order_id = ?
    `).all(row.id) as any[];

    return {
      ...row,
      items: items.map((i) => ({
        ...i,
        is_consumable: Boolean(i.is_consumable),
      })),
    };
  });
}

export function createOrder(
  chefUser: User,
  data: {
    ordering_period_id?: number | null;
    intended_activity?: string;
    purpose_details?: string;
    required_date?: string;
    collection_date?: string;
    return_date?: string;
    chef_notes?: string;
    status?: OrderStatus;
    items: {
      material_id?: number | null;
      custom_item_name?: string | null;
      name?: string;
      requested_qty: number;
      notes?: string;
    }[];
  }
): Order {
  // 1. Emergency Freeze: Admin has stopped all new orders
  if (chefUser.role === 'chef' && isOrderingFrozen()) {
    throw new Error(getOrderingFreezeReason());
  }

  // 2. Role verification
  if (chefUser.role === 'chef') {
    if (!chefUser.team_id) {
      throw new Error('You must be assigned to an active MEJ team to submit orders.');
    }

    // Blacklist verification
    if (isChefBlacklisted(chefUser.id)) {
      throw new Error('Action blocked: Your account is blacklisted due to active warnings. You cannot submit new orders.');
    }
  }

  const teamId = chefUser.team_id || 1;

  // 3. Ordering windows removed: chefs can place orders freely anytime
  // (ordering_period_id is kept optional for historical reference if any)

  if (!data.items || data.items.length === 0) {
    throw new Error('Please enter at least one item for your order.');
  }

  // 4. Dates handling (return date is no longer required - chef can return at any time)
  const collectionDate = data.collection_date || data.required_date || new Date().toISOString().split('T')[0];
  const returnDate = data.return_date && data.return_date.trim() ? data.return_date.trim() : 'Open return';
  if (data.return_date && data.return_date.trim() && data.return_date !== 'Open return') {
    const reqD = new Date(collectionDate);
    const retD = new Date(data.return_date);
    if (!isNaN(retD.getTime()) && !isNaN(reqD.getTime()) && retD < reqD) {
      throw new Error('Return date must be on or after the pickup date.');
    }
  }

  const intendedActivity = (data.intended_activity && data.intended_activity.trim())
    ? data.intended_activity.trim()
    : 'Materials Order';

  // 5. ACID Transaction without stock blocking (chefs can write items freely)
  db.exec('BEGIN IMMEDIATE');
  try {
    const orderNumber = generateOrderNumber();
    const initialStatus = data.status || 'submitted';

    const orderRes = db.prepare(`
      INSERT INTO orders (
        order_number, chef_id, team_id, ordering_period_id, status,
        intended_activity, purpose_details, required_date, collection_date, return_date,
        chef_notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
    `).run(
      orderNumber,
      chefUser.id,
      teamId,
      data.ordering_period_id || null,
      initialStatus,
      intendedActivity,
      data.purpose_details || '',
      collectionDate,
      collectionDate,
      returnDate,
      data.chef_notes || null
    );

    const orderId = Number(orderRes.lastInsertRowid);

    const insertItem = db.prepare(`
      INSERT INTO order_items (
        order_id, material_id, custom_item_name, requested_qty, approved_qty, handed_over_qty, returned_qty, missing_damaged_qty,
        item_status, returned_status, notes
      ) VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?, 'not_returned', ?)
    `);

    for (const it of data.items) {
      const qty = Math.max(1, it.requested_qty || 1);
      const catMat = it.material_id ? getMaterialById(it.material_id) : null;
      const itemName = it.custom_item_name || it.name || catMat?.name || 'Item';

      insertItem.run(
        orderId,
        it.material_id || null,
        itemName,
        qty,
        qty, // Approved qty initially matches requested
        initialStatus === 'submitted' ? 'pending' : 'draft',
        it.notes || null
      );
    }

    // Record initial history
    db.prepare(`
      INSERT INTO order_history (order_id, changed_by_id, previous_status, new_status, change_type, details, created_at)
      VALUES (?, ?, NULL, ?, 'creation', ?, datetime('now'))
    `).run(orderId, chefUser.id, initialStatus, `Order ${orderNumber} created with ${data.items.length} items`);

    logAudit(
      chefUser.id,
      'CREATE_ORDER',
      'order',
      orderId,
      `Order ${orderNumber} created for activity: ${data.intended_activity}`
    );

    if (initialStatus === 'submitted') {
      notifyAdminsAndResponsables(
        'New Materials Order Submitted',
        `Order ${orderNumber} was submitted by ${chefUser.full_name} for ${data.intended_activity}.`,
        'order',
        `/orders/${orderId}`
      );
    }

    db.exec('COMMIT');
    return getOrderById(orderId)!;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function updateOrder(
  orderId: number,
  currentUser: User,
  data: {
    status?: OrderStatus;
    responsable_notes?: string;
    internal_notes?: string;
    chef_notes?: string;
    intended_activity?: string;
    purpose_details?: string;
    required_date?: string;
    collection_date?: string;
    return_date?: string;
    items?: {
      id?: number;
      material_id?: number | null;
      custom_item_name?: string | null;
      requested_qty?: number;
      approved_qty?: number;
      item_status?: string;
      proposed_alternative_id?: number | null;
      notes?: string;
      isDeleted?: boolean;
    }[];
  }
): Order {
  const current = getOrderById(orderId);
  if (!current) throw new Error('Order not found');

  // Permission validation
  if (currentUser.role === 'chef') {
    if (current.chef_id !== currentUser.id) {
      throw new Error('Forbidden: You can only edit your own orders');
    }
    // Chefs can always add or update notes to their orders as long as order is not completed/cancelled
    const updatingOnlyNotes = Object.keys(data).every((k) => k === 'chef_notes');
    if (!updatingOnlyNotes && current.status !== 'draft' && current.status !== 'submitted' && current.status !== 'changes_requested') {
      throw new Error('Chefs can only modify order items before preparation.');
    }
    if (current.status === 'returned_completed' || current.status === 'cancelled') {
      throw new Error('Cannot update notes on a completed or cancelled order.');
    }
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const prevStatus = current.status;
    const newStatus = data.status || prevStatus;
    const resolvedChefNotes = data.chef_notes !== undefined ? (data.chef_notes ?? null) : (current.chef_notes ?? null);

    db.prepare(`
      UPDATE orders SET
        status = ?,
        responsable_notes = COALESCE(?, responsable_notes),
        internal_notes = COALESCE(?, internal_notes),
        chef_notes = ?,
        intended_activity = COALESCE(?, intended_activity),
        purpose_details = COALESCE(?, purpose_details),
        required_date = COALESCE(?, required_date),
        collection_date = COALESCE(?, collection_date),
        return_date = COALESCE(?, return_date),
        updated_at = datetime('now')
      WHERE id = ?
    `).run(
      newStatus,
      data.responsable_notes ?? null,
      data.internal_notes ?? null,
      resolvedChefNotes,
      data.intended_activity ?? null,
      data.purpose_details ?? null,
      data.required_date ?? null,
      data.collection_date ?? null,
      data.return_date ?? null,
      orderId
    );

    if (data.chef_notes !== undefined && data.chef_notes !== current.chef_notes) {
      db.prepare(`
        INSERT INTO order_history (order_id, changed_by_id, change_type, details, created_at)
        VALUES (?, ?, 'chef_note_updated', ?, datetime('now'))
      `).run(orderId, currentUser.id, `Chef updated order note`);
    }

    // Update, add, or remove items if provided
    if (data.items) {
      let anyItemModified = false;
      for (const item of data.items) {
        if (item.isDeleted && item.id) {
          // Delete item
          const prevItem = current.items?.find((i) => i.id === item.id);
          db.prepare('DELETE FROM order_items WHERE id = ? AND order_id = ?').run(item.id, orderId);
          anyItemModified = true;
          db.prepare(`
            INSERT INTO order_history (order_id, changed_by_id, change_type, details, created_at)
            VALUES (?, ?, 'item_removed', ?, datetime('now'))
          `).run(orderId, currentUser.id, `Removed "${prevItem?.material_name || 'Item'}" from order`);
        } else if (!item.id) {
          // Add new item to order
          const qty = Math.max(1, item.requested_qty || item.approved_qty || 1);
          const itemName = item.custom_item_name || 'Custom Item';
          db.prepare(`
            INSERT INTO order_items (
              order_id, material_id, custom_item_name, requested_qty, approved_qty, handed_over_qty, returned_qty, missing_damaged_qty,
              item_status, returned_status, notes
            ) VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?, 'not_returned', ?)
          `).run(
            orderId,
            item.material_id || null,
            itemName,
            qty,
            item.approved_qty !== undefined ? item.approved_qty : qty,
            item.item_status || 'approved',
            item.notes || null
          );
          anyItemModified = true;
          db.prepare(`
            INSERT INTO order_history (order_id, changed_by_id, change_type, details, created_at)
            VALUES (?, ?, 'item_added', ?, datetime('now'))
          `).run(orderId, currentUser.id, `Added "${itemName}" (qty: ${qty}) to order`);
        } else if (item.id) {
          // Existing item update
          const prevItem = current.items?.find((i) => i.id === item.id);
          db.prepare(`
            UPDATE order_items SET
              approved_qty = COALESCE(?, approved_qty),
              item_status = COALESCE(?, item_status),
              proposed_alternative_id = ?,
              notes = COALESCE(?, notes)
            WHERE id = ? AND order_id = ?
          `).run(
            item.approved_qty ?? null,
            item.item_status ?? null,
            item.proposed_alternative_id !== undefined ? item.proposed_alternative_id : null,
            item.notes ?? null,
            item.id,
            orderId
          );

          if (prevItem && item.approved_qty !== undefined && item.approved_qty !== prevItem.approved_qty) {
            anyItemModified = true;
            db.prepare(`
              INSERT INTO order_history (order_id, changed_by_id, change_type, details, created_at)
              VALUES (?, ?, 'quantity_change', ?, datetime('now'))
            `).run(
              orderId,
              currentUser.id,
              `Changed approved quantity of "${prevItem.material_name}" from ${prevItem.approved_qty} to ${item.approved_qty}`
            );
          }

          if (item.item_status && item.item_status === 'unavailable') {
            anyItemModified = true;
            const altMat = item.proposed_alternative_id ? getMaterialById(item.proposed_alternative_id) : null;
            db.prepare(`
              INSERT INTO order_history (order_id, changed_by_id, change_type, details, created_at)
              VALUES (?, ?, 'alternative_proposed', ?, datetime('now'))
            `).run(
              orderId,
              currentUser.id,
              `Marked "${prevItem?.material_name}" as unavailable.${altMat ? ` Suggested alternative: ${altMat.name}` : ''}`
            );
          }
        }
      }

      if (anyItemModified && currentUser.role !== 'chef') {
        createNotification(
          current.chef_id,
          'Order Items Adjusted',
          `Materials Responsable has updated items or quantities in your order ${current.order_number}.`,
          'order',
          `/orders/${orderId}`
        );
      }
    }

    // Status transition tracking
    if (prevStatus !== newStatus) {
      db.prepare(`
        INSERT INTO order_history (order_id, changed_by_id, previous_status, new_status, change_type, details, created_at)
        VALUES (?, ?, ?, ?, 'status_change', ?, datetime('now'))
      `).run(
        orderId,
        currentUser.id,
        prevStatus,
        newStatus,
        `Status changed from ${prevStatus} to ${newStatus}`
      );

      logAudit(currentUser.id, 'CHANGE_ORDER_STATUS', 'order', orderId, `${current.order_number}: ${prevStatus} -> ${newStatus}`);

      // High-priority notification when order is ready for collection!
      if (newStatus === 'ready_for_collection') {
        createNotification(
          current.chef_id,
          'Order Ready for Collection! 📦',
          `Your order ${current.order_number} has been prepared and is ready for collection at the materials storage depot.`,
          'order',
          `/orders/${orderId}`
        );
      } else if (newStatus === 'rejected') {
        createNotification(
          current.chef_id,
          'Order Rejected',
          `Your order ${current.order_number} could not be approved. Reason: ${data.responsable_notes || 'Please consult the materials manager.'}`,
          'order',
          `/orders/${orderId}`
        );
      } else if (newStatus === 'partially_available') {
        createNotification(
          current.chef_id,
          'Order Partially Available',
          `Some items in your order ${current.order_number} are unavailable or have adjusted quantities.`,
          'order',
          `/orders/${orderId}`
        );
      }
    }

    db.exec('COMMIT');
    return getOrderById(orderId)!;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function checkoutOrder(
  orderId: number,
  responsableUser: User,
  itemHandovers?: { itemId: number; handedOverQty: number }[],
  notes?: string
): Order {
  const current = getOrderById(orderId);
  if (!current) throw new Error('Order not found');

  const handovers = (itemHandovers && itemHandovers.length > 0)
    ? itemHandovers
    : (current.items || []).map((i) => ({
        itemId: i.id,
        handedOverQty: (i.approved_qty && i.approved_qty > 0) ? i.approved_qty : i.requested_qty,
      }));

  db.exec('BEGIN IMMEDIATE');
  try {
    for (const handover of handovers) {
      const item = current.items?.find((i) => i.id === handover.itemId);
      if (!item) continue;

      const fallbackQty = (item.approved_qty && item.approved_qty > 0) ? item.approved_qty : item.requested_qty;
      const qty = Math.max(0, handover.handedOverQty > 0 ? handover.handedOverQty : fallbackQty);

      db.prepare(`
        UPDATE order_items SET
          approved_qty = CASE WHEN approved_qty > 0 THEN approved_qty ELSE ? END,
          handed_over_qty = ?,
          item_status = 'collected'
        WHERE id = ? AND order_id = ?
      `).run(qty, qty, item.id, orderId);

      const mat = item.material_id ? getMaterialById(item.material_id) : null;
      if (mat) {
        if (mat.is_consumable) {
          // Consumable materials are permanently deducted
          const newTotal = Math.max(0, mat.total_stock - qty);
          const newAvail = Math.max(0, mat.available_stock - qty);
          db.prepare(`
            UPDATE materials SET
              total_stock = ?,
              available_stock = ?,
              updated_at = datetime('now')
            WHERE id = ?
          `).run(newTotal, newAvail, mat.id);

          db.prepare(`
            INSERT INTO stock_movements (
              material_id, type, quantity, previous_stock, new_stock, reason, created_by_id, order_id, created_at
            ) VALUES (?, 'check_out', ?, ?, ?, 'Consumable material issued for order', ?, ?, datetime('now'))
          `).run(mat.id, qty, mat.available_stock, newAvail, responsableUser.id, orderId);
        } else {
          // Returnable equipment: moves from available into borrowed stock!
          const newAvail = Math.max(0, mat.available_stock - qty);
          const newBorrowed = mat.borrowed_stock + qty;
          db.prepare(`
            UPDATE materials SET
              available_stock = ?,
              borrowed_stock = ?,
              updated_at = datetime('now')
            WHERE id = ?
          `).run(newAvail, newBorrowed, mat.id);

          db.prepare(`
            INSERT INTO stock_movements (
              material_id, type, quantity, previous_stock, new_stock, reason, created_by_id, order_id, created_at
            ) VALUES (?, 'check_out', ?, ?, ?, 'Borrowed material handed over to chef', ?, ?, datetime('now'))
          `).run(mat.id, qty, mat.available_stock, newAvail, responsableUser.id, orderId);
        }
      }
    }

    const prevStatus = current.status;
    db.prepare(`
      UPDATE orders SET
        status = 'collected',
        actual_collected_at = datetime('now'),
        handed_over_by_id = ?,
        responsable_notes = COALESCE(?, responsable_notes),
        updated_at = datetime('now')
      WHERE id = ?
    `).run(responsableUser.id, notes || null, orderId);

    db.prepare(`
      INSERT INTO order_history (order_id, changed_by_id, previous_status, new_status, change_type, details, created_at)
      VALUES (?, ?, ?, 'collected', 'collection', ?, datetime('now'))
    `).run(orderId, responsableUser.id, prevStatus, `Materials confirmed and collected by chef (Handed over by ${responsableUser.full_name})`);

    logAudit(
      responsableUser.id,
      'CHECKOUT_ORDER',
      'order',
      orderId,
      `Materials handed over for order ${current.order_number}`
    );

    createNotification(
      current.chef_id,
      'Materials Collected Successfully',
      `You have collected materials for order ${current.order_number}. Please ensure all borrowed equipment is returned by ${current.return_date}.`,
      'order',
      `/orders/${orderId}`
    );

    db.exec('COMMIT');
    return getOrderById(orderId)!;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function chefAcknowledgeReceipt(orderId: number, chefUser: User): Order {
  const current = getOrderById(orderId);
  if (!current) throw new Error('Order not found');
  if (current.chef_id !== chefUser.id) throw new Error('Forbidden: Only the ordering chef can acknowledge receipt');

  db.prepare(`
    UPDATE orders SET
      collected_by_id = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(chefUser.id, orderId);

  db.prepare(`
    INSERT INTO order_history (order_id, changed_by_id, change_type, details, created_at)
    VALUES (?, ?, 'receipt_acknowledged', 'Chef confirmed receipt of handed over materials', datetime('now'))
  `).run(orderId, chefUser.id);

  logAudit(chefUser.id, 'ACKNOWLEDGE_RECEIPT', 'order', orderId, `Chef confirmed receipt for ${current.order_number}`);

  return getOrderById(orderId)!;
}

export function returnOrderItems(
  orderId: number,
  responsableUser: User,
  returnData: {
    itemId: number;
    returnedQty: number;
    damagedQty?: number;
    missingQty?: number;
    conditionNotes?: string;
  }[],
  finalNotes?: string
): Order {
  const current = getOrderById(orderId);
  if (!current) throw new Error('Order not found');

  db.exec('BEGIN IMMEDIATE');
  try {
    for (const entry of returnData) {
      const item = current.items?.find((i) => i.id === entry.itemId);
      if (!item) continue;
      if (item.is_consumable) continue; // Consumables are not returnable

      const returned = Math.max(0, entry.returnedQty || 0);
      const damaged = Math.max(0, entry.damagedQty || 0);
      const missing = Math.max(0, entry.missingQty || 0);
      const missingOrDamaged = damaged + missing;

      const totalAccountedForThisTurn = returned + missingOrDamaged;
      const newTotalReturned = item.returned_qty + returned;
      const newTotalMissingDamaged = item.missing_damaged_qty + missingOrDamaged;

      const mat = item.material_id ? getMaterialById(item.material_id) : null;
      if (mat) {
        // Return undamaged equipment back to available stock
        const newBorrowed = Math.max(0, mat.borrowed_stock - totalAccountedForThisTurn);
        const newAvail = mat.available_stock + returned;
        const newDamagedStock = mat.damaged_stock + damaged;
        // Missing items reduce total stock permanently
        const newTotalStock = Math.max(0, mat.total_stock - missing);

        db.prepare(`
          UPDATE materials SET
            available_stock = ?,
            borrowed_stock = ?,
            damaged_stock = ?,
            total_stock = ?,
            updated_at = datetime('now')
          WHERE id = ?
        `).run(newAvail, newBorrowed, newDamagedStock, newTotalStock, mat.id);

        if (returned > 0) {
          db.prepare(`
            INSERT INTO stock_movements (
              material_id, type, quantity, previous_stock, new_stock, reason, created_by_id, order_id, created_at
            ) VALUES (?, 'return', ?, ?, ?, 'Material returned in good condition', ?, ?, datetime('now'))
          `).run(mat.id, returned, mat.available_stock, newAvail, responsableUser.id, orderId);
        }

        if (damaged > 0) {
          db.prepare(`
            INSERT INTO stock_movements (
              material_id, type, quantity, previous_stock, new_stock, reason, created_by_id, order_id, created_at
            ) VALUES (?, 'damaged', ?, ?, ?, 'Material returned damaged: ' || ?, ?, ?, datetime('now'))
          `).run(mat.id, damaged, mat.available_stock, newAvail, entry.conditionNotes || 'Damaged upon return', responsableUser.id, orderId);
        }

        if (missing > 0) {
          db.prepare(`
            INSERT INTO stock_movements (
              material_id, type, quantity, previous_stock, new_stock, reason, created_by_id, order_id, created_at
            ) VALUES (?, 'lost', ?, ?, ?, 'Material lost/missing from return', ?, ?, datetime('now'))
          `).run(mat.id, missing, mat.available_stock, newAvail, responsableUser.id, orderId);
        }
      }

      const itemStatus = (newTotalReturned + newTotalMissingDamaged >= item.handed_over_qty)
        ? (newTotalMissingDamaged > 0 ? 'damaged_missing' : 'returned')
        : 'partially_approved';

      db.prepare(`
        UPDATE order_items SET
          returned_qty = ?,
          missing_damaged_qty = ?,
          item_status = ?,
          notes = COALESCE(?, notes)
        WHERE id = ? AND order_id = ?
      `).run(newTotalReturned, newTotalMissingDamaged, itemStatus, entry.conditionNotes || null, item.id, orderId);
    }

    // Refresh items to calculate outstanding balances
    const updatedItems = db.prepare(`
      SELECT oi.*, COALESCE(m.is_consumable, 0) as is_consumable
      FROM order_items oi
      LEFT JOIN materials m ON oi.material_id = m.id
      WHERE oi.order_id = ?
    `).all(orderId) as any[];

    // Calculate if any non-consumable item still has outstanding unreturned quantities
    let allAccountedFor = true;
    let anyOutstanding = false;

    for (const it of updatedItems) {
      if (Boolean(it.is_consumable)) continue; // Consumables don't block return
      const handed = it.handed_over_qty;
      const returned = it.returned_qty + it.missing_damaged_qty;
      if (returned < handed) {
        allAccountedFor = false;
        anyOutstanding = true;
      }
    }

    const nextStatus: OrderStatus = allAccountedFor ? 'returned_completed' : 'partially_returned';

    db.prepare(`
      UPDATE orders SET
        status = ?,
        actual_returned_at = datetime('now'),
        responsable_notes = COALESCE(?, responsable_notes),
        updated_at = datetime('now')
      WHERE id = ?
    `).run(nextStatus, finalNotes || null, orderId);

    db.prepare(`
      INSERT INTO order_history (order_id, changed_by_id, previous_status, new_status, change_type, details, created_at)
      VALUES (?, ?, 'collected', ?, 'return', ?, datetime('now'))
    `).run(
      orderId,
      responsableUser.id,
      nextStatus,
      nextStatus === 'returned_completed'
        ? 'All borrowed materials fully returned / accounted for.'
        : 'Partial return recorded. Outstanding items remain flagged.'
    );

    logAudit(
      responsableUser.id,
      'RETURN_ORDER_ITEMS',
      'order',
      orderId,
      `Recorded return for order ${current.order_number}: Status is now ${nextStatus}`
    );

    createNotification(
      current.chef_id,
      nextStatus === 'returned_completed' ? 'Materials Return Completed' : 'Partial Materials Return Recorded',
      nextStatus === 'returned_completed'
        ? `Your return for order ${current.order_number} has been completed and verified.`
        : `A partial return was recorded for order ${current.order_number}. Outstanding items remain on your account.`,
      'order',
      `/orders/${orderId}`
    );

    db.exec('COMMIT');
    return getOrderById(orderId)!;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function quickMarkReturned(
  orderId: number,
  responsableUser: User,
  outcome: 'all_good' | 'missing_items' | 'not_returned',
  notes?: string,
  itemIssues?: { itemId: number; missingQty?: number; damagedQty?: number; conditionNotes?: string }[]
): Order {
  const current = getOrderById(orderId);
  if (!current) throw new Error('Order not found');

  db.exec('BEGIN IMMEDIATE');
  try {
    if (outcome === 'all_good') {
      db.prepare(`
        UPDATE order_items SET
          returned_qty = CASE WHEN handed_over_qty > 0 THEN handed_over_qty ELSE approved_qty END,
          missing_damaged_qty = 0,
          item_status = 'returned',
          returned_status = 'returned'
        WHERE order_id = ?
      `).run(orderId);

      db.prepare(`
        UPDATE orders SET
          status = 'returned_completed',
          actual_returned_at = datetime('now'),
          responsable_notes = COALESCE(?, responsable_notes),
          updated_at = datetime('now')
        WHERE id = ?
      `).run(notes || 'All materials returned in good condition', orderId);

      db.prepare(`
        INSERT INTO order_history (order_id, changed_by_id, previous_status, new_status, change_type, details, created_at)
        VALUES (?, ?, ?, 'returned_completed', 'return', 'All materials marked returned in good order', datetime('now'))
      `).run(orderId, responsableUser.id, current.status);

      logAudit(responsableUser.id, 'RETURN_ALL_GOOD', 'order', orderId, `Order ${current.order_number} marked fully returned`);
      createNotification(current.chef_id, 'Materials Return Completed', `Your materials for order ${current.order_number} have been marked as fully returned. Thank you!`, 'order', `/orders/${orderId}`);
    } else if (outcome === 'missing_items') {
      if (itemIssues && itemIssues.length > 0) {
        for (const it of current.items || []) {
          const issue = itemIssues.find((iss) => iss.itemId === it.id);
          const handed = it.handed_over_qty > 0 ? it.handed_over_qty : it.approved_qty;
          const missing = issue ? (issue.missingQty || 0) : 0;
          const damaged = issue ? (issue.damagedQty || 0) : 0;
          const missingTotal = missing + damaged;
          const returnedGood = Math.max(0, handed - missingTotal);

          // Update material inventory stock
          if (it.material_id) {
            const mat = getMaterialById(it.material_id);
            if (mat) {
              const newBorrowed = Math.max(0, mat.borrowed_stock - handed);
              const newAvail = mat.available_stock + returnedGood;
              const newTotal = Math.max(0, mat.total_stock - missing);
              db.prepare(`
                UPDATE materials SET
                  available_stock = ?,
                  borrowed_stock = ?,
                  total_stock = ?,
                  updated_at = datetime('now')
                WHERE id = ?
              `).run(newAvail, newBorrowed, newTotal, mat.id);
            }
          }

          if (issue && missingTotal > 0) {
            // Retain ONLY the missing portion as the outstanding item on this order
            db.prepare(`
              UPDATE order_items SET
                requested_qty = ?,
                approved_qty = ?,
                handed_over_qty = ?,
                returned_qty = 0,
                missing_damaged_qty = ?,
                item_status = 'damaged_missing',
                returned_status = 'missing',
                notes = COALESCE(?, notes)
              WHERE id = ? AND order_id = ?
            `).run(missingTotal, missingTotal, missingTotal, missingTotal, issue.conditionNotes || 'Missing material', it.id, orderId);
          } else {
            // Remove all non-missing items completely: only leave the missing things!
            db.prepare(`
              DELETE FROM order_items
              WHERE id = ? AND order_id = ?
            `).run(it.id, orderId);
          }
        }
      }

      db.prepare(`
        UPDATE orders SET
          status = 'partially_returned',
          actual_returned_at = datetime('now'),
          responsable_notes = ?,
          updated_at = datetime('now')
        WHERE id = ?
      `).run(notes || 'Returned with missing or damaged items', orderId);

      db.prepare(`
        INSERT INTO order_history (order_id, changed_by_id, previous_status, new_status, change_type, details, created_at)
        VALUES (?, ?, ?, 'partially_returned', 'return_issue', ?, datetime('now'))
      `).run(orderId, responsableUser.id, current.status, notes || 'Materials returned with missing/damaged items');

      logAudit(responsableUser.id, 'RETURN_ISSUE', 'order', orderId, `Order ${current.order_number} returned with issues: ${notes}`);
      createNotification(current.chef_id, 'Return Issue Noted', `Return noted for order ${current.order_number} with remarks: ${notes || 'Please verify missing items with materials manager.'}`, 'order', `/orders/${orderId}`);
    } else {
      db.prepare(`
        UPDATE orders SET
          status = 'collected',
          updated_at = datetime('now')
        WHERE id = ?
      `).run(orderId);

      db.prepare(`
        INSERT INTO order_history (order_id, changed_by_id, previous_status, new_status, change_type, details, created_at)
        VALUES (?, ?, ?, 'collected', 'status_change', ?, datetime('now'))
      `).run(orderId, responsableUser.id, current.status, notes || 'Marked as awaiting return (not yet returned)');
    }

    db.exec('COMMIT');
    return getOrderById(orderId)!;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getOutstandingReturns(): {
  order_id: number;
  order_number: string;
  chef_id: number;
  chef_name: string;
  chef_email: string;
  team_name: string;
  required_date: string;
  return_date: string;
  days_overdue: number;
  outstanding_items: {
    material_id: number;
    material_name: string;
    handed_over_qty: number;
    returned_qty: number;
    missing_damaged_qty: number;
    outstanding_qty: number;
  }[];
}[] {
  const activeOrders = db.prepare(`
    SELECT o.id as order_id, o.order_number, o.chef_id, o.return_date, o.required_date,
           u.full_name as chef_name, u.email as chef_email,
           t.name as team_name
    FROM orders o
    JOIN users u ON o.chef_id = u.id
    JOIN teams t ON o.team_id = t.id
    WHERE o.status IN ('collected', 'partially_returned')
    ORDER BY
      CASE WHEN date(o.return_date) < date('now') THEN 0 ELSE 1 END,
      o.return_date ASC,
      LOWER(u.full_name) ASC,
      o.id ASC
  `).all() as any[];

  const now = new Date();
  const results = [];

  for (const ord of activeOrders) {
    const items = db.prepare(`
      SELECT oi.*, COALESCE(oi.custom_item_name, m.name, 'Item') as material_name, COALESCE(m.is_consumable, 0) as is_consumable
      FROM order_items oi
      LEFT JOIN materials m ON oi.material_id = m.id
      WHERE oi.order_id = ? AND COALESCE(m.is_consumable, 0) = 0
    `).all(ord.order_id) as any[];

    const outstandingItems = [];
    for (const it of items) {
      const outstandingQty = it.handed_over_qty - (it.returned_qty + it.missing_damaged_qty);
      if (outstandingQty > 0) {
        outstandingItems.push({
          item_id: it.id,
          material_id: it.material_id,
          material_name: it.material_name,
          handed_over_qty: it.handed_over_qty,
          returned_qty: it.returned_qty,
          missing_damaged_qty: it.missing_damaged_qty,
          outstanding_qty: outstandingQty,
        });
      }
    }

    if (outstandingItems.length > 0) {
      const returnDateObj = new Date(ord.return_date);
      const diffMs = now.getTime() - returnDateObj.getTime();
      const daysOverdue = diffMs > 0 ? Math.floor(diffMs / (1000 * 60 * 60 * 24)) : 0;

      results.push({
        order_id: ord.order_id,
        order_number: ord.order_number,
        chef_id: ord.chef_id,
        chef_name: ord.chef_name,
        chef_email: ord.chef_email,
        team_name: ord.team_name,
        required_date: ord.required_date,
        return_date: ord.return_date,
        days_overdue: daysOverdue,
        outstanding_items: outstandingItems,
      });
    }
  }

  return results;
}

export interface SmartSuggestion {
  name: string;
  typical_qty: number;
  frequency: number;
  label: string;
}

export function getSmartOrderSuggestions(): SmartSuggestion[] {
  const rows = db.prepare(`
    SELECT 
      COALESCE(oi.custom_item_name, m.name) as item_name,
      COUNT(*) as frequency,
      CAST(ROUND(AVG(oi.requested_qty)) AS INTEGER) as typical_qty
    FROM order_items oi
    LEFT JOIN materials m ON oi.material_id = m.id
    WHERE (oi.custom_item_name IS NOT NULL AND TRIM(oi.custom_item_name) != '')
       OR (m.name IS NOT NULL AND TRIM(m.name) != '')
    GROUP BY LOWER(TRIM(COALESCE(oi.custom_item_name, m.name)))
    ORDER BY frequency DESC, typical_qty DESC
    LIMIT 35
  `).all() as any[];

  const seen = new Map<string, SmartSuggestion>();

  for (const row of rows) {
    let rawName = String(row.item_name || '').trim();
    let qty = Math.max(1, Number(row.typical_qty) || 1);

    // Normalize if item name in past orders started with a quantity like "5 tents" or "20 folding chairs"
    const leadingQty = rawName.match(/^(\d+)\s*x?\s+(.+)$/i);
    if (leadingQty) {
      qty = parseInt(leadingQty[1], 10) || qty;
      rawName = leadingQty[2].trim();
    }

    // Clean out extra qualifiers
    rawName = rawName.replace(/^[\s*•\-–—\d\.\)]+/, '').trim();
    if (!rawName) continue;
    const cleanName = rawName.charAt(0).toUpperCase() + rawName.slice(1);
    const key = cleanName.toLowerCase();

    // Sanitize reasonable quantity (avoid absurd demo numbers if any)
    const sensibleQty = Math.min(qty > 0 ? qty : 1, 50);

    if (!seen.has(key)) {
      seen.set(key, {
        name: cleanName,
        typical_qty: sensibleQty,
        frequency: Number(row.frequency) || 1,
        label: `${sensibleQty} ${cleanName}`,
      });
    } else {
      const existing = seen.get(key)!;
      existing.frequency += Number(row.frequency) || 1;
    }
  }

  // Ensure common staple suggestions exist
  const staples = [
    { name: 'Tents', typical_qty: 5, frequency: 3, label: '5 Tents' },
    { name: 'Cooking pots', typical_qty: 2, frequency: 3, label: '2 Cooking pots' },
    { name: 'Gas stove', typical_qty: 1, frequency: 2, label: '1 Gas stove' },
    { name: 'Portable Sound System', typical_qty: 1, frequency: 2, label: '1 Portable Sound System' },
    { name: 'Megaphone', typical_qty: 1, frequency: 2, label: '1 Megaphone' },
    { name: 'Folding chairs', typical_qty: 15, frequency: 2, label: '15 Folding chairs' },
    { name: 'Folding tables', typical_qty: 3, frequency: 1, label: '3 Folding tables' },
    { name: 'First Aid Kit', typical_qty: 1, frequency: 1, label: '1 First Aid Kit' },
    { name: 'Camping lanterns', typical_qty: 4, frequency: 1, label: '4 Camping lanterns' },
    { name: 'Extension cord reel', typical_qty: 1, frequency: 1, label: '1 Extension cord reel' },
  ];

  for (const st of staples) {
    const key = st.name.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, st);
    }
  }

  return Array.from(seen.values())
    .sort((a, b) => b.frequency - a.frequency)
    .slice(0, 24);
}
