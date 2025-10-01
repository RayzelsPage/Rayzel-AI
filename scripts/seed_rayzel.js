/**
 * Seed script to create the Rayzel admin user and grant FREE_RAYZEL entitlement.
 * Run: node scripts/seed_rayzel.js
 */
const Database = require('better-sqlite3');
const bcrypt = require('bcrypt');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, '..', 'data', 'rayzel.db');
if (!fs.existsSync(path.dirname(dbPath))) fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new Database(dbPath);

(async ()=>{
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS users ( id TEXT PRIMARY KEY, email TEXT UNIQUE, name TEXT, password_hash TEXT, created_at TEXT ); CREATE TABLE IF NOT EXISTS stripe_customers ( id TEXT PRIMARY KEY, user_id TEXT, stripe_customer_id TEXT, created_at TEXT );`);
    const email = 'rayzel@example.com';
    const name = 'Rayzel';
    const password = 'Hannah';
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    let userId = existing ? existing.id : null;
    if (!userId) {
      const id = uuidv4();
      const hash = await bcrypt.hash(password, 10);
      db.prepare('INSERT INTO users (id,email,name,password_hash,created_at) VALUES (?,?,?,?,?)').run(id, email, name, hash, new Date().toISOString());
      userId = id;
      console.log('Created user', email);
    } else {
      console.log('User already exists:', email);
    }
    const exists = db.prepare('SELECT id FROM stripe_customers WHERE user_id = ?').get(userId);
    if (!exists) {
      const scid = uuidv4();
      db.prepare('INSERT INTO stripe_customers (id,user_id,stripe_customer_id,created_at) VALUES (?,?,?,?)').run(scid, userId, 'FREE_RAYZEL', new Date().toISOString());
      console.log('Granted FREE_RAYZEL entitlement');
    } else {
      console.log('Entitlement already exists for user');
    }
    console.log('Seeding complete.');
    process.exit(0);
  } catch (e) {
    console.error('Seed failed', e);
    process.exit(1);
  }
})();
