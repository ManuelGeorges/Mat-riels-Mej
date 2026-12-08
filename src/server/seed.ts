import { db } from './db';
import crypto from 'node:crypto';

function hash(pwd: string, salt: string): string {
  return crypto.scryptSync(pwd, salt, 64).toString('hex');
}

export function seedDatabase(force: boolean = false) {
  const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get() as any;
  if (!force && userCount && userCount.c > 0) {
    return; // Already initialized
  }

  console.log('Seeding clean production MEJ Materials database...');

  // Clean out existing data if force reset
  if (force) {
    db.exec(`
      DELETE FROM order_items;
      DELETE FROM order_history;
      DELETE FROM warnings;
      DELETE FROM blacklists;
      DELETE FROM notifications;
      DELETE FROM audit_logs;
      DELETE FROM stock_movements;
      DELETE FROM orders;
      DELETE FROM materials;
      DELETE FROM users;
      DELETE FROM teams;
    `);
  }

  // 1. Authentic MEJ Legions (ETL, FN, JTC, TA, EA)
  const teams = [
    { name: 'ETL', code: 'ETL', description: 'Legion ETL', age_group: 'ETL' },
    { name: 'FN', code: 'FN', description: 'Legion FN (Feu Nouveau)', age_group: 'FN' },
    { name: 'JTC', code: 'JTC', description: 'Legion JTC', age_group: 'JTC' },
    { name: 'TA', code: 'TA', description: 'Legion TA', age_group: 'TA' },
    { name: 'EA', code: 'EA', description: 'Legion EA', age_group: 'EA' },
  ];

  const insertTeam = db.prepare(`
    INSERT INTO teams (name, code, description, age_group, is_active, created_at)
    VALUES (?, ?, ?, ?, 1, datetime('now'))
  `);

  const teamMap: Record<string, number> = {};
  for (const t of teams) {
    const res = insertTeam.run(t.name, t.code, t.description, t.age_group);
    teamMap[t.code] = Number(res.lastInsertRowid);
  }

  // 2. Official Administration Accounts & Authentic Chefs
  const salt = 'mej_secure_salt_2026';
  const users = [
    // Administrators
    {
      email: 'johnramsis8@gmail.com',
      username: 'john.ramsis',
      pwd: 'admin123',
      name: 'John Ramsis',
      role: 'admin',
      teamCode: null,
      locations: 'All Locations (Dépôt Central, Local Paroissial, Dépôt Camp)',
    },
    {
      email: 'william.ashraf@mej.org',
      username: 'william.ashraf',
      pwd: 'admin123',
      name: 'William Ashraf',
      role: 'admin',
      teamCode: null,
      locations: 'All Locations (Dépôt Central, Local Paroissial, Dépôt Camp)',
    },

    // Authentic Chefs from Google Form / Excel
    {
      email: 'rafi.es.sedik@gmail.com',
      username: 'chef.rafi',
      pwd: 'chef123',
      name: 'Rafi Esmat',
      role: 'chef',
      teamCode: 'JTC',
      locations: null,
    },
    {
      email: 'anthonyrafik911@gmail.com',
      username: 'chef.anthony',
      pwd: 'chef123',
      name: 'Anthony Rafik',
      role: 'chef',
      teamCode: 'FN',
      locations: null,
    },
    {
      email: 'marcmina251@gmail.com',
      username: 'chef.marc.k',
      pwd: 'chef123',
      name: 'Marc Khallaf',
      role: 'chef',
      teamCode: 'ETL',
      locations: null,
    },
    {
      email: 'marc.samir55@gmail.com',
      username: 'chef.marc.s',
      pwd: 'chef123',
      name: 'Marc Samir',
      role: 'chef',
      teamCode: 'TA',
      locations: null,
    },
    {
      email: 'tikasamer6@gmail.com',
      username: 'chef.patrick',
      pwd: 'chef123',
      name: 'Patrick',
      role: 'chef',
      teamCode: 'FN',
      locations: null,
    },
    {
      email: 'alfredossbes@gmail.com',
      username: 'chef.alfred',
      pwd: 'chef123',
      name: 'Alfred',
      role: 'chef',
      teamCode: 'FN',
      locations: null,
    },
    {
      email: 'danybaher2010@gmail.com',
      username: 'chef.dany',
      pwd: 'chef123',
      name: 'Dany',
      role: 'chef',
      teamCode: 'FN',
      locations: null,
    },
    {
      email: 'markonfire716@gmail.com',
      username: 'chef.mark.y',
      pwd: 'chef123',
      name: 'Mark Youssef',
      role: 'chef',
      teamCode: 'ETL',
      locations: null,
    },
    {
      email: 'ramymegallaa@gmail.com',
      username: 'chef.ramy',
      pwd: 'chef123',
      name: 'Ramy Magdy',
      role: 'chef',
      teamCode: 'JTC',
      locations: null,
    },
    {
      email: 'michaelmina1412007@gmail.com',
      username: 'chef.michael',
      pwd: 'chef123',
      name: 'Michael Mina',
      role: 'chef',
      teamCode: 'JTC',
      locations: null,
    },
    {
      email: 'youka0135@gmail.com',
      username: 'chef.youssef.h',
      pwd: 'chef123',
      name: 'Youssef Hani',
      role: 'chef',
      teamCode: 'ETL',
      locations: null,
    },
    {
      email: 'ys883476@gmail.com',
      username: 'chef.youssef.s',
      pwd: 'chef123',
      name: 'Youssef Samir',
      role: 'chef',
      teamCode: 'ETL',
      locations: null,
    },
    {
      email: 'kikoezzat99@gmail.com',
      username: 'chef.kero',
      pwd: 'chef123',
      name: 'Kero Ezzat',
      role: 'chef',
      teamCode: 'FN',
      locations: null,
    },
    {
      email: 'manuel.georges2009@gmail.com',
      username: 'chef.mano',
      pwd: 'chef123',
      name: 'Mano (Manuel Georges)',
      role: 'chef',
      teamCode: 'ETL',
      locations: null,
    },
    {
      email: 'armeyanaim7@gmail.com',
      username: 'chef.armeya',
      pwd: 'chef123',
      name: 'Armeya',
      role: 'chef',
      teamCode: 'JTC',
      locations: null,
    },
  ];

  const insertUser = db.prepare(`
    INSERT INTO users (email, username, password_hash, salt, full_name, role, team_id, assigned_locations, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now'), datetime('now'))
  `);

  const userMap: Record<string, number> = {};
  for (const u of users) {
    const pwdHash = hash(u.pwd, salt);
    const teamId = u.teamCode ? teamMap[u.teamCode] : null;
    const res = insertUser.run(u.email, u.username, pwdHash, salt, u.name, u.role, teamId, u.locations);
    userMap[u.email] = Number(res.lastInsertRowid);
  }

  // 3. Materials Catalog
  const materials = [
    // Audio and Visual
    { code: 'AV-001', name: 'Rechargeable Megaphone (50W)', cat: 'Audio and visual equipment', desc: 'Powerful siren and voice megaphone with shoulder strap and USB rechargeable battery.', total: 6, loc: 'Cabinet A-1 (Tech)', cond: 'Excellent', cons: 0, alert: 1 },
    { code: 'AV-002', name: 'Portable PA Speaker with 2 Wireless Mics', cat: 'Audio and visual equipment', desc: 'Mobile sound system on wheels with Bluetooth and wireless microphones.', total: 4, loc: 'Cabinet A-2 (Tech)', cond: 'Good', cons: 0, alert: 1 },
    { code: 'AV-003', name: 'Video Projector (Full HD 3500 Lumens)', cat: 'Audio and visual equipment', desc: 'HDMI & VGA compatible projector for spiritual films and presentations.', total: 3, loc: 'Tech Safe Shelf 3', cond: 'Good', cons: 0, alert: 1 },
    { code: 'AV-004', name: 'Projector Screen (Tripod 100-inch)', cat: 'Audio and visual equipment', desc: 'Portable pull-up projection screen with sturdy folding stand.', total: 3, loc: 'Storage Rack AV', cond: 'Good', cons: 0, alert: 1 },

    // Craft & Activity Materials
    { code: 'CR-010', name: 'Photohall / Carton', cat: 'Craft supplies', desc: 'Large white and colored posterboard sheets (Photohall / Wara2 carton) for reunions.', total: 50, loc: 'Paper Rack 1', cond: 'New', cons: 1, alert: 10 },
    { code: 'CR-011', name: 'Mokas / Ma2as (Craft Scissors)', cat: 'Craft and workshop tools', desc: 'Heavy duty scissors for cutting cardboard, paper, and craft fabric.', total: 25, loc: 'Craft Cabinet A', cond: 'Good', cons: 0, alert: 4 },
    { code: 'CR-006', name: '8era / Col (Craft Glue)', cat: 'Craft supplies', desc: 'Liquid adhesive and craft glue (Cole / 8era) for reunions and brico.', total: 40, loc: 'Craft Cabinet B', cond: 'New', cons: 1, alert: 5 },
    { code: 'ST-010', name: 'Aklam / E2lam (Pens & Pencils)', cat: 'Stationery', desc: 'Ballpoint pens and graphite pencils (Aklam Gaf & Rosas) for meeting activities.', total: 100, loc: 'Stationery Drawer 1', cond: 'New', cons: 1, alert: 20 },
    { code: 'ST-011', name: 'Patafix / Bata fex (Sticky Tack)', cat: 'Stationery', desc: 'Reusable adhesive putty (Patafix / Mastique) for posters and walls.', total: 30, loc: 'Stationery Drawer 2', cond: 'New', cons: 1, alert: 5 },
    { code: 'ST-012', name: 'Sticky Notes (ورق ملون صغير)', cat: 'Stationery', desc: 'Assorted color square sticky note pads for spiritual acts (Acte) and games.', total: 50, loc: 'Stationery Drawer 1', cond: 'New', cons: 1, alert: 10 },
    { code: 'ST-013', name: 'Dosiers & Transparent Files (فايل شفاف)', cat: 'Stationery', desc: 'A4 transparent sheet protectors and document dosiers for activities.', total: 60, loc: 'Stationery Shelf 2', cond: 'New', cons: 1, alert: 15 },
    { code: 'CR-012', name: 'Alwan Flomaster (Marker Pens)', cat: 'Craft supplies', desc: 'Washable broad-tip marker pens in assorted vibrant colors.', total: 30, loc: 'Art Cabinet A', cond: 'Good', cons: 1, alert: 5 },
    { code: 'CR-001', name: 'Alwan Maya (Watercolor & Acrylics)', cat: 'Craft supplies', desc: 'Washable non-toxic watercolor paints and bottles for posters.', total: 20, loc: 'Art Cabinet A', cond: 'Good', cons: 1, alert: 3 },
    { code: 'CR-013', name: 'Alwan 5ashab (Colored Pencils)', cat: 'Craft supplies', desc: 'Packs of 12 & 24 durable colored pencils.', total: 25, loc: 'Art Cabinet A', cond: 'Good', cons: 1, alert: 4 },
    { code: 'CR-003', name: 'Mosadas Shame3 (Hot Glue Gun)', cat: 'Craft and workshop tools', desc: 'Safe trigger glue guns with silicone nozzles + spare glue sticks.', total: 10, loc: 'Art Cabinet B', cond: 'Good', cons: 0, alert: 2 },
    { code: 'GS-010', name: 'Kobayat Plastic (Plastic Cups)', cat: 'Games and sports equipment', desc: 'Durable plastic cups for team games and challenges.', total: 80, loc: 'Sports Chest 1', cond: 'Good', cons: 1, alert: 15 },
    { code: 'GS-011', name: 'Kowar Ping Pong (Table Tennis Balls)', cat: 'Games and sports equipment', desc: 'Lightweight table tennis balls for relay games and fun activities.', total: 40, loc: 'Sports Chest 1', cond: 'Good', cons: 0, alert: 8 },
    { code: 'ST-014', name: 'Mastra Tawila (Long Rulers)', cat: 'Stationery', desc: '30cm and 50cm acrylic and wooden measuring rulers.', total: 15, loc: 'Stationery Drawer 2', cond: 'Good', cons: 0, alert: 2 },
    { code: 'CR-014', name: 'Scotch Alwan / Shaker-tape (Colored Tape)', cat: 'Craft supplies', desc: 'Assorted colored adhesive vinyl tapes (red, green, yellow, blue).', total: 35, loc: 'Craft Cabinet B', cond: 'New', cons: 1, alert: 6 },
    { code: 'ST-015', name: 'Basama (Fingerprint Ink Pad)', cat: 'Stationery', desc: 'Non-toxic quick-drying fingerprint ink stamp pads.', total: 12, loc: 'Stationery Drawer 2', cond: 'Good', cons: 0, alert: 2 },
    { code: 'CR-015', name: 'Toothpicks (خلة سنان)', cat: 'Craft supplies', desc: 'Wooden craft toothpicks for models and building games.', total: 20, loc: 'Craft Cabinet B', cond: 'New', cons: 1, alert: 3 },
    { code: 'ST-016', name: 'Wara2 Abyad A4 Paper', cat: 'Stationery', desc: 'White 80gsm paper reams for activity sheets and coloring.', total: 20, loc: 'Paper Rack 2', cond: 'New', cons: 1, alert: 4 },
    { code: 'CR-016', name: 'Dbast 54b (Wood Stapler Gun)', cat: 'Craft and workshop tools', desc: 'Heavy duty staple gun for wood, frames, and exhibition boards.', total: 5, loc: 'Toolbox Shelf', cond: 'Good', cons: 0, alert: 1 },
    { code: 'CR-017', name: 'M4m3 (Protective Plastic Cover)', cat: 'Craft supplies', desc: 'Large waterproof plastic tablecloth and floor protector for brico.', total: 10, loc: 'Craft Cabinet A', cond: 'Good', cons: 0, alert: 2 },

    // Games and Sports
    { code: 'GS-001', name: 'Giant Play Parachute (6 meters diameter)', cat: 'Games and sports equipment', desc: 'Rainbow 16-handle cooperative parachute for games.', total: 4, loc: 'Sports Chest 1', cond: 'Good', cons: 0, alert: 1 },
    { code: 'GS-002', name: 'Training Agility Cones (Set of 20)', cat: 'Games and sports equipment', desc: 'Stackable high-visibility traffic/marker cones.', total: 12, loc: 'Sports Rack B', cond: 'Good', cons: 0, alert: 2 },
    { code: 'GS-003', name: 'Tug of War Hemp Rope (15 meters)', cat: 'Games and sports equipment', desc: 'Heavy duty natural jute rope with center marker.', total: 3, loc: 'Sports Chest 2', cond: 'Good', cons: 0, alert: 1 },
    { code: 'GS-004', name: 'Chasubles / Team Bibs (4 Colors x 6)', cat: 'Games and sports equipment', desc: 'Breathable mesh pinnies in Red, Blue, Yellow, and Green.', total: 10, loc: 'Sports Locker 3', cond: 'Good', cons: 0, alert: 2 },
    { code: 'GS-005', name: 'Soft Foam Dodgeballs (Pack of 6)', cat: 'Games and sports equipment', desc: 'Non-sting coated foam balls for active games.', total: 8, loc: 'Sports Chest 1', cond: 'Good', cons: 0, alert: 2 },

    // Camp and Liturgical
    { code: 'CP-001', name: 'Dome Camping Tent (6-person waterproof)', cat: 'Camp equipment', desc: 'Double layer dome tent with fiberglass poles.', total: 8, loc: 'Camp Shed Shelf 1', cond: 'Good', cons: 0, alert: 2 },
    { code: 'CP-002', name: 'Rechargeable LED Camping Lanterns', cat: 'Camp equipment', desc: 'Solar and USB charging lanterns with dimmable light.', total: 14, loc: 'Camp Shed Shelf 2', cond: 'Good', cons: 0, alert: 3 },
    { code: 'CP-004', name: 'Certified First Aid Trauma Kit', cat: 'Camp equipment', desc: 'MEJ certified comprehensive medical kit with supplies.', total: 6, loc: 'Medical Cabinet Front', cond: 'New', cons: 0, alert: 2 },
    { code: 'PR-001', name: 'Hand-carved Olive Wood Altar Cross', cat: 'Prayer and activity materials', desc: 'Handcrafted cross from Bethlehem for team prayer altars.', total: 5, loc: 'Prayer Room Cabinet 1', cond: 'Excellent', cons: 0, alert: 1 },
  ];

  const insertMat = db.prepare(`
    INSERT INTO materials (
      item_code, name, category, description, total_stock, available_stock, borrowed_stock, damaged_stock,
      storage_location, condition, is_consumable, is_active, min_stock_alert, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, 1, ?, datetime('now'), datetime('now'))
  `);

  for (const m of materials) {
    insertMat.run(
      m.code,
      m.name,
      m.cat,
      m.desc,
      m.total,
      m.total,
      m.loc,
      m.cond,
      m.cons,
      m.alert
    );
  }

  // Initial audit log
  const adminId = userMap['johnramsis8@gmail.com'] || 1;
  db.prepare(`
    INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, ip_address, created_at)
    VALUES (?, 'SYSTEM_INIT', 'system', '0', 'MEJ Materials database initialized for production deployment.', '127.0.0.1', datetime('now'))
  `).run(adminId);

  console.log('Seeding completed successfully: Zero mock orders, zero mock warnings, clean inventory catalog, official administration and authentic chefs.');
}
