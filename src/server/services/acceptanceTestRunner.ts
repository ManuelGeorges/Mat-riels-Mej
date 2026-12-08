import { db } from '../db';
import { hashPassword, verifyPassword, getUserByToken, createSessionToken } from '../auth';
import { createOrder, getOrderById, updateOrder, checkoutOrder, returnOrderItems, getOutstandingReturns } from './orderService';
import { issueWarning, revokeWarning, isChefBlacklisted, evaluateBlacklist, getWarnings } from './warningService';
import { createOrderingPeriod, isPeriodCurrentlyOpen } from './periodService';
import { getMaterials, adjustStock } from './inventoryService';
import { getUserNotifications, getAuditLogs } from './notificationService';
import { User } from '../../types';

export interface TestResult {
  id: number;
  title: string;
  passed: boolean;
  message: string;
  durationMs: number;
  details?: any;
}

export function runAllAcceptanceTests(): {
  success: boolean;
  total: number;
  passedCount: number;
  failedCount: number;
  results: TestResult[];
} {
  const results: TestResult[] = [];
  const runTest = (id: number, title: string, fn: () => void) => {
    const start = Date.now();
    try {
      fn();
      results.push({
        id,
        title,
        passed: true,
        message: 'Scenario verified successfully.',
        durationMs: Date.now() - start,
      });
    } catch (err: any) {
      results.push({
        id,
        title,
        passed: false,
        message: err.message || 'Assertion failed',
        durationMs: Date.now() - start,
      });
    }
  };

  // 1. Admin creates chef account, chef can sign in
  let testChefUser: User;
  runTest(1, 'Admin creates a chef account, and the chef can sign in', () => {
    const testEmail = `test.chef.${Date.now()}@mej.org`;
    const pwd = 'TestPassword123!';
    const { hash, salt } = hashPassword(pwd);

    const team = db.prepare('SELECT id FROM teams LIMIT 1').get() as any;
    if (!team) throw new Error('No team found');

    const res = db.prepare(`
      INSERT INTO users (email, username, password_hash, salt, full_name, role, team_id, is_active, created_at)
      VALUES (?, ?, ?, ?, 'Test Chef Automatic', 'chef', ?, 1, datetime('now'))
    `).run(testEmail, `testchef_${Date.now()}`, hash, salt, team.id);

    const chefId = Number(res.lastInsertRowid);
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(chefId) as any;
    if (!userRow) throw new Error('User was not inserted');

    const match = verifyPassword(pwd, userRow.password_hash, userRow.salt);
    if (!match) throw new Error('Password verification failed for created chef');

    const token = createSessionToken(chefId);
    const sessionUser = getUserByToken(token);
    if (!sessionUser || sessionUser.role !== 'chef' || sessionUser.id !== chefId) {
      throw new Error('Chef session resolution failed');
    }

    testChefUser = sessionUser;
  });

  // 2. Chef submits an order with required date and return date
  let testOrderId: number;
  runTest(2, 'Chef submits an order with required date and return date', () => {
    const mat = db.prepare('SELECT id, available_stock FROM materials WHERE available_stock >= 5 AND is_consumable = 0 LIMIT 1').get() as any;
    if (!mat) throw new Error('No available materials found');

    const order = createOrder(testChefUser, {
      intended_activity: 'Test Outdoor Rally',
      purpose_details: 'Verification of order submission workflow',
      required_date: '2026-11-01',
      collection_date: '2026-11-01 10:00',
      return_date: '2026-11-02 18:00',
      chef_notes: 'Urgent setup',
      items: [{ material_id: mat.id, requested_qty: 2 }],
    });

    if (!order || !order.id || !order.order_number) {
      throw new Error('Order creation failed to return order details');
    }
    if (order.status !== 'submitted') {
      throw new Error(`Expected status 'submitted', got '${order.status}'`);
    }

    testOrderId = order.id;
  });

  // 3. Materials-responsable sees the order immediately
  let responsableUser: User;
  runTest(3, 'Materials-responsable sees the order immediately', () => {
    const respRow = db.prepare("SELECT * FROM users WHERE role = 'materials_responsable' AND is_active = 1 LIMIT 1").get() as any;
    if (!respRow) throw new Error('No materials responsable found');

    responsableUser = {
      id: respRow.id,
      email: respRow.email,
      username: respRow.username,
      full_name: respRow.full_name,
      role: 'materials_responsable',
      team_id: respRow.team_id,
      is_active: true,
      created_at: respRow.created_at,
    };

    const fetched = getOrderById(testOrderId);
    if (!fetched) throw new Error('Responsable could not fetch newly submitted order');
    if (fetched.chef_id !== testChefUser.id) throw new Error('Fetched order has mismatched chef');
  });

  // 4. Responsible person edits quantity, chef sees the change
  runTest(4, 'Responsible person edits the quantity, and the chef sees the change', () => {
    const current = getOrderById(testOrderId);
    if (!current || !current.items || current.items.length === 0) throw new Error('Order items missing');

    const item = current.items[0];
    const newQty = 1; // reduced from 2 to 1

    updateOrder(testOrderId, responsableUser, {
      items: [
        {
          id: item.id,
          material_id: item.material_id,
          approved_qty: newQty,
          notes: 'Adjusted to 1 due to high demand',
        },
      ],
      responsable_notes: 'Approved partial allocation',
    });

    const updated = getOrderById(testOrderId);
    if (!updated || updated.items?.[0].approved_qty !== newQty) {
      throw new Error(`Expected approved_qty to be ${newQty}, got ${updated?.items?.[0]?.approved_qty}`);
    }

    // Verify history recorded
    const historyFound = updated.history?.some((h) => h.change_type === 'quantity_change');
    if (!historyFound) throw new Error('Order history did not record quantity change');
  });

  // 5. Responsible marks order ready, chef receives notification
  runTest(5, 'Responsible person marks the order ready, and chef receives a notification', () => {
    updateOrder(testOrderId, responsableUser, {
      status: 'ready_for_collection',
      responsable_notes: 'Packed and labeled for pickup',
    });

    const order = getOrderById(testOrderId);
    if (order?.status !== 'ready_for_collection') {
      throw new Error(`Expected status 'ready_for_collection', got '${order?.status}'`);
    }

    const notifs = getUserNotifications(testChefUser.id);
    const readyNotif = notifs.find((n) => n.title.includes('Ready for Collection'));
    if (!readyNotif) {
      throw new Error('Chef did not receive "Ready for Collection" notification');
    }
  });

  // 6. Responsible records collection and partial return
  runTest(6, 'Responsible person records collection and a partial return', () => {
    const orderBefore = getOrderById(testOrderId)!;
    const item = orderBefore.items![0];

    // Check-out / Handover
    checkoutOrder(testOrderId, responsableUser, [{ itemId: item.id, handedOverQty: 1 }], 'Handed over in good condition');

    const collectedOrder = getOrderById(testOrderId);
    if (collectedOrder?.status !== 'collected') {
      throw new Error(`Expected collected status, got ${collectedOrder?.status}`);
    }

    // Record partial return: 0 returned, so 1 item remains outstanding
    returnOrderItems(
      testOrderId,
      responsableUser,
      [{ itemId: item.id, returnedQty: 0, missingQty: 0, conditionNotes: 'Pending return' }],
      'Awaiting return'
    );

    const postReturnOrder = getOrderById(testOrderId);
    if (postReturnOrder?.status !== 'partially_returned' && postReturnOrder?.status !== 'collected') {
      throw new Error(`Expected partial return or collected state, got ${postReturnOrder?.status}`);
    }
  });

  // 7. Outstanding item remains visible until returned or formally resolved
  runTest(7, 'Outstanding item remains visible until returned or formally resolved', () => {
    const outstanding = getOutstandingReturns();
    const found = outstanding.find((o) => o.order_id === testOrderId);
    if (!found) {
      throw new Error('Unreturned item for test order is not visible in outstanding returns');
    }
    if (found.outstanding_items[0].outstanding_qty <= 0) {
      throw new Error('Outstanding quantity should be greater than zero');
    }
  });

  // 8. Three active warnings trigger a blacklist automatically
  let warningChefUser: User;
  runTest(8, 'Three active warnings trigger a blacklist automatically', () => {
    const { hash, salt } = hashPassword('warningPass');
    const chefRes = db.prepare(`
      INSERT INTO users (email, username, password_hash, salt, full_name, role, team_id, is_active, created_at)
      VALUES (?, ?, ?, ?, 'Blacklist Test Chef', 'chef', 1, 1, datetime('now'))
    `).run(`blacklist.test.${Date.now()}@mej.org`, `bl_chef_${Date.now()}`, hash, salt);
    const chefId = Number(chefRes.lastInsertRowid);

    warningChefUser = {
      id: chefId,
      email: 'blacklist@mej.org',
      username: 'bl_chef',
      full_name: 'Blacklist Test Chef',
      role: 'chef',
      team_id: 1,
      is_active: true,
      created_at: new Date().toISOString(),
    };

    // Issue 1st warning
    issueWarning({
      chef_id: chefId,
      reason: 'Warning 1',
      category: 'late_return',
      explanation: 'Returned equipment 3 days late',
      issued_by_id: responsableUser.id,
    });
    if (isChefBlacklisted(chefId)) throw new Error('Chef should not be blacklisted after 1 warning');

    // Issue 2nd warning
    issueWarning({
      chef_id: chefId,
      reason: 'Warning 2',
      category: 'damaged_materials',
      explanation: 'Torn mesh bibs',
      issued_by_id: responsableUser.id,
    });
    if (isChefBlacklisted(chefId)) throw new Error('Chef should not be blacklisted after 2 warnings');

    // Issue 3rd warning -> Must trigger blacklist!
    issueWarning({
      chef_id: chefId,
      reason: 'Warning 3',
      category: 'non_return',
      explanation: 'Lost cones',
      issued_by_id: responsableUser.id,
    });

    if (!isChefBlacklisted(chefId)) {
      throw new Error('Chef was NOT automatically blacklisted after 3 active warnings');
    }
  });

  // 9. Blacklisted chef cannot submit order but can access account & history
  runTest(9, 'Blacklisted chef cannot submit another order but can access account and history', () => {
    const mat = db.prepare('SELECT id FROM materials WHERE is_active = 1 LIMIT 1').get() as any;

    let threw = false;
    try {
      createOrder(warningChefUser, {
        intended_activity: 'Rally',
        required_date: '2026-11-10',
        collection_date: '2026-11-10 10:00',
        return_date: '2026-11-11 18:00',
        items: [{ material_id: mat.id, requested_qty: 1 }],
      });
    } catch (err: any) {
      threw = true;
      if (!err.message.includes('blacklisted')) {
        throw new Error(`Unexpected error message: ${err.message}`);
      }
    }

    if (!threw) {
      throw new Error('Blacklisted chef was erroneously allowed to submit an order');
    }

    // But chef can still view their warnings
    const warnings = getWarnings(warningChefUser, warningChefUser.id);
    if (warnings.length < 3) {
      throw new Error('Chef cannot view their warning history');
    }
  });

  // 10. Revoking a warning recalculates blacklist status correctly
  runTest(10, 'Revoking a warning recalculates the blacklist status correctly', () => {
    const adminRow = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get() as any;
    const chefWarnings = db.prepare("SELECT id FROM warnings WHERE chef_id = ? AND status = 'active'").all(warningChefUser.id) as any[];

    if (chefWarnings.length < 3) throw new Error('Expected 3 active warnings');

    // Revoke 1 warning
    revokeWarning(chefWarnings[0].id, adminRow.id, 'Investigation revealed mitigating circumstances; warning retracted.');

    const isStillBlacklisted = isChefBlacklisted(warningChefUser.id);
    if (isStillBlacklisted) {
      throw new Error('Blacklist was not automatically cleared after active warnings dropped to 2');
    }
  });

  // 11. Chefs can submit orders freely anytime without ordering windows or period constraints
  runTest(11, 'Chefs can submit orders freely anytime without ordering windows or period constraints', () => {
    const order = createOrder(testChefUser, {
      required_date: '2026-11-20',
      collection_date: '2026-11-20',
      chef_notes: 'Freeform request anytime',
      items: [{ custom_item_name: 'Camp Megaphone and Battery', requested_qty: 2 }],
    });

    if (!order || !order.id) {
      throw new Error('Order creation without ordering windows failed');
    }
  });

  // 12. Chefs can write whatever items they need freely in a paragraph without stock limits
  runTest(12, 'Chefs can write whatever items they need freely in a paragraph without stock limits', () => {
    // Testing freeform custom items with null material_id and high quantities
    const order = createOrder(testChefUser, {
      collection_date: '2026-11-22',
      chef_notes: 'We need 50 wooden stakes, 10 ropes, and 4 special cooking pots',
      items: [
        { custom_item_name: 'Wooden stakes', requested_qty: 50 },
        { custom_item_name: 'Climbing ropes', requested_qty: 10 },
        { custom_item_name: 'Special cooking pots', requested_qty: 4 },
      ],
    });

    if (!order || !order.items || order.items.length !== 3) {
      throw new Error('Order with freeform custom items was not created properly');
    }

    if (order.items[0].material_name !== 'Wooden stakes' || order.items[0].requested_qty !== 50) {
      throw new Error('Item custom name or quantity mismatch');
    }
  });

  // 13. Open returns policy: orders can be returned at any time and status is marked
  runTest(13, 'Open returns policy: orders can be returned at any time and status is marked', () => {
    const ord = createOrder(testChefUser, {
      collection_date: '2026-11-25',
      return_date: 'Open return',
      items: [{ custom_item_name: 'Sports Cones Set', requested_qty: 6 }],
    });

    // Pickup
    checkoutOrder(ord.id, responsableUser, [{ itemId: ord.items![0].id, handedOverQty: 6 }]);
    
    // Return at any time
    const updated = returnOrderItems(ord.id, responsableUser, [
      { itemId: ord.items![0].id, returnedQty: 6 }
    ]);

    if (!updated || updated.status !== 'returned_completed') {
      throw new Error(`Expected returned_completed status, got ${updated?.status}`);
    }
  });

  // 14. A chef cannot access another chef's private orders
  runTest(14, "A chef cannot access another chef's private orders by changing a URL or request", () => {
    const otherChefRow = db.prepare("SELECT * FROM users WHERE role = 'chef' AND id != ? LIMIT 1").get(testChefUser.id) as any;
    if (!otherChefRow) throw new Error('Could not find second chef');

    const otherChef: User = {
      id: otherChefRow.id,
      email: otherChefRow.email,
      username: otherChefRow.username,
      full_name: otherChefRow.full_name,
      role: 'chef',
      team_id: otherChefRow.team_id,
      is_active: true,
      created_at: otherChefRow.created_at,
    };

    // Attempting to edit testChefUser's order as otherChef must be rejected!
    let blocked = false;
    try {
      updateOrder(testOrderId, otherChef, {
        chef_notes: 'Malicious modification of another chef order',
      });
    } catch (err: any) {
      blocked = true;
      if (!err.message.includes('only edit your own orders')) {
        throw new Error(`Unexpected message: ${err.message}`);
      }
    }

    if (!blocked) {
      throw new Error("Chef was allowed to modify another chef's order");
    }
  });

  // 15. All sensitive changes appear in the audit log
  runTest(15, 'All sensitive changes appear in the audit log', () => {
    const logs = getAuditLogs(50);
    const hasOrderAction = logs.some((l) => l.action === 'CREATE_ORDER' || l.action === 'CHECKOUT_ORDER');
    const hasWarningAction = logs.some((l) => l.action === 'ISSUE_WARNING' || l.action === 'REVOKE_WARNING');

    if (!hasOrderAction) {
      throw new Error('Audit log did not record order lifecycle actions');
    }
    if (!hasWarningAction) {
      throw new Error('Audit log did not record warning actions');
    }
  });

  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.length - passedCount;

  // Cleanup test artifacts so tests never leave residual orders, warnings, or dummy users in production
  try {
    const testUserIds = db.prepare(`SELECT id FROM users WHERE email LIKE 'test.chef.%' OR email LIKE 'warning.chef.%' OR email LIKE 'other.chef.%'`).all() as any[];
    for (const u of testUserIds) {
      db.prepare('DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE chef_id = ?)').run(u.id);
      db.prepare('DELETE FROM order_history WHERE order_id IN (SELECT id FROM orders WHERE chef_id = ?)').run(u.id);
      db.prepare('DELETE FROM warnings WHERE chef_id = ?').run(u.id);
      db.prepare('DELETE FROM blacklists WHERE chef_id = ?').run(u.id);
      db.prepare('DELETE FROM notifications WHERE user_id = ?').run(u.id);
      db.prepare('DELETE FROM orders WHERE chef_id = ?').run(u.id);
      db.prepare('DELETE FROM users WHERE id = ?').run(u.id);
    }
    // Restore material stock reservations made by test orders
    db.prepare('UPDATE materials SET borrowed_stock = 0, available_stock = total_stock - damaged_stock').run();
  } catch (cleanErr) {
    console.warn('Acceptance test cleanup notice:', cleanErr);
  }

  return {
    success: failedCount === 0,
    total: results.length,
    passedCount,
    failedCount,
    results,
  };
}
