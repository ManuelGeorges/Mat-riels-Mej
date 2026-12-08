const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync('data/mej_materials.db');

db.exec('PRAGMA foreign_keys = ON;');

// Insert 8era into materials if not existing
const existing8era = db.prepare("SELECT id FROM materials WHERE name LIKE '%8era%'").get();
let mat8eraId = existing8era ? existing8era.id : null;
if (!mat8eraId) {
  const res = db.prepare(`
    INSERT INTO materials (item_code, name, category, description, total_stock, available_stock, borrowed_stock, damaged_stock, storage_location, condition, is_consumable, is_active, min_stock_alert, created_at, updated_at)
    VALUES ('CR-006', '8era (Craft Glue)', 'Craft and workshop tools', 'Quick-drying multipurpose craft glue and adhesive.', 25, 20, 5, 0, 'Craft Cabinet B', 'New', 1, 1, 3, datetime('now'), datetime('now'))
  `).run();
  mat8eraId = Number(res.lastInsertRowid);
}

// Get chefs
const etlChef = db.prepare("SELECT id, team_id FROM users WHERE username = 'chef.etl'").get();
const fnChef = db.prepare("SELECT id, team_id FROM users WHERE username = 'chef.fn'").get();
const jtcChef = db.prepare("SELECT id, team_id FROM users WHERE username = 'chef.jtc'").get();
const taChef = db.prepare("SELECT id, team_id FROM users WHERE username = 'chef.ta'").get();

// Find material IDs
function getMat(namePart) {
  const row = db.prepare("SELECT id, name FROM materials WHERE name LIKE ?").get(`%${namePart}%`);
  return row ? row.id : null;
}

const matMegaphone = getMat('Megaphone') || 1;
const matBibs = getMat('Chasubles') || 8;
const matParachute = getMat('Parachute') || 5;
const matDodgeballs = getMat('Dodgeball') || 9;
const matCones = getMat('Cones') || 6;
const matTent = getMat('Dome Camping Tent') || 10;
const matLantern = getMat('Camping Lanterns') || 11;
const matRope = getMat('Tug of War') || 7;
const matCord = getMat('Extension Cord') || 14;

// 1. Order 1 - ETL (Submitted / New Incoming)
const ord1 = db.prepare(`
  INSERT INTO orders (order_number, chef_id, team_id, status, intended_activity, purpose_details, required_date, collection_date, return_date, chef_notes, created_at, updated_at)
  VALUES ('ORD-2026-001', ?, ?, 'submitted', 'Legion ETL Activity Day', 'Activity materials', date('now', '+1 day'), date('now', '+1 day'), 'Open return', '5 8era\n2 Rechargeable Megaphone (50W)\n10 Chasubles / Team Bibs (4 Colors x 6)', datetime('now', '-2 hours'), datetime('now', '-2 hours'))
`).run(etlChef.id, etlChef.team_id);
const ord1Id = Number(ord1.lastInsertRowid);

db.prepare(`
  INSERT INTO order_items (order_id, material_id, custom_item_name, requested_qty, approved_qty, handed_over_qty, returned_qty, missing_damaged_qty, item_status, returned_status)
  VALUES (?, ?, '8era', 5, 5, 0, 0, 0, 'pending', 'not_returned'),
         (?, ?, 'Rechargeable Megaphone (50W)', 2, 2, 0, 0, 0, 'pending', 'not_returned'),
         (?, ?, 'Chasubles / Team Bibs (4 Colors x 6)', 10, 10, 0, 0, 0, 'pending', 'not_returned')
`).run(ord1Id, mat8eraId, ord1Id, matMegaphone, ord1Id, matBibs);

// 2. Order 2 - FN (Confirmed / Ready for Collection)
const ord2 = db.prepare(`
  INSERT INTO orders (order_number, chef_id, team_id, status, intended_activity, purpose_details, required_date, collection_date, return_date, chef_notes, responsable_notes, created_at, updated_at)
  VALUES ('ORD-2026-002', ?, ?, 'ready_for_collection', 'FN Games Tournament', 'Sports and games', date('now'), date('now'), 'Open return', '1 Giant Play Parachute (6 meters diameter)\n6 Soft Foam Dodgeballs (Pack of 6)\n10 Training Agility Cones (Set of 20)', 'Items packed and verified at Depot Central', datetime('now', '-6 hours'), datetime('now', '-1 hour'))
`).run(fnChef.id, fnChef.team_id);
const ord2Id = Number(ord2.lastInsertRowid);

db.prepare(`
  INSERT INTO order_items (order_id, material_id, custom_item_name, requested_qty, approved_qty, handed_over_qty, returned_qty, missing_damaged_qty, item_status, returned_status)
  VALUES (?, ?, 'Giant Play Parachute (6 meters diameter)', 1, 1, 0, 0, 0, 'approved', 'not_returned'),
         (?, ?, 'Soft Foam Dodgeballs (Pack of 6)', 6, 6, 0, 0, 0, 'approved', 'not_returned'),
         (?, ?, 'Training Agility Cones (Set of 20)', 10, 10, 0, 0, 0, 'approved', 'not_returned')
`).run(ord2Id, matParachute, ord2Id, matDodgeballs, ord2Id, matCones);

// 3. Order 3 - JTC (Collected / Currently with Chef in field / Not Returned)
const ord3 = db.prepare(`
  INSERT INTO orders (order_number, chef_id, team_id, status, intended_activity, purpose_details, required_date, collection_date, return_date, actual_collected_at, chef_notes, created_at, updated_at)
  VALUES ('ORD-2026-003', ?, ?, 'collected', 'JTC Weekend Camp', 'Camping gear', date('now', '-1 day'), date('now', '-1 day'), 'Open return', datetime('now', '-1 day', '+2 hours'), '4 Dome Camping Tent (6-person waterproof)\n6 Rechargeable LED Camping Lanterns\n1 Tug of War Hemp Rope (15 meters)', datetime('now', '-2 days'), datetime('now', '-1 day'))
`).run(jtcChef.id, jtcChef.team_id);
const ord3Id = Number(ord3.lastInsertRowid);

db.prepare(`
  INSERT INTO order_items (order_id, material_id, custom_item_name, requested_qty, approved_qty, handed_over_qty, returned_qty, missing_damaged_qty, item_status, returned_status)
  VALUES (?, ?, 'Dome Camping Tent (6-person waterproof)', 4, 4, 4, 0, 0, 'collected', 'not_returned'),
         (?, ?, 'Rechargeable LED Camping Lanterns', 6, 6, 6, 0, 0, 'collected', 'not_returned'),
         (?, ?, 'Tug of War Hemp Rope (15 meters)', 1, 1, 1, 0, 0, 'collected', 'not_returned')
`).run(ord3Id, matTent, ord3Id, matLantern, ord3Id, matRope);

// Update stock for borrowed items on ord3
db.prepare("UPDATE materials SET borrowed_stock = borrowed_stock + 4, available_stock = available_stock - 4 WHERE id = ?").run(matTent);
db.prepare("UPDATE materials SET borrowed_stock = borrowed_stock + 6, available_stock = available_stock - 6 WHERE id = ?").run(matLantern);
db.prepare("UPDATE materials SET borrowed_stock = borrowed_stock + 1, available_stock = available_stock - 1 WHERE id = ?").run(matRope);

// 4. Order 4 - TA (Partially Returned / With Missing items)
const ord4 = db.prepare(`
  INSERT INTO orders (order_number, chef_id, team_id, status, intended_activity, purpose_details, required_date, collection_date, return_date, actual_collected_at, actual_returned_at, responsable_notes, chef_notes, created_at, updated_at)
  VALUES ('ORD-2026-004', ?, ?, 'partially_returned', 'TA Workshop Preparation', 'Workshop tools', date('now', '-3 days'), date('now', '-3 days'), 'Open return', datetime('now', '-3 days'), datetime('now', '-1 day'), '1 8era missing during cleanup, chef looking for it', '1 8era\n1 Heavy Duty 25m Extension Cord Reel', datetime('now', '-4 days'), datetime('now', '-1 day'))
`).run(taChef.id, taChef.team_id);
const ord4Id = Number(ord4.lastInsertRowid);

// Only leave the missing item on order 4
db.prepare(`
  INSERT INTO order_items (order_id, material_id, custom_item_name, requested_qty, approved_qty, handed_over_qty, returned_qty, missing_damaged_qty, item_status, returned_status, notes)
  VALUES (?, ?, '8era', 1, 1, 1, 0, 1, 'damaged_missing', 'missing', 'Missing material')
`).run(ord4Id, mat8eraId);

console.log('Seeded 4 realistic example orders:');
console.table(db.prepare("SELECT id, order_number, chef_id, team_id, status, intended_activity FROM orders").all());
