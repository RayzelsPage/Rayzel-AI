/**
 * Rayzel AI — Full-featured starter server
 * - Express API (chat, upload, image-gen placeholder)
 * - Auth (JWT + bcrypt) backed by SQLite (better-sqlite3)
 * - WebSocket streaming via socket.io (token-based)
 * - Simple vector memory stored in SQLite (embeddings table)
 * - Stripe billing stubs (webhook endpoint placeholder)
 *
 * Fill .env with OPENAI_API_KEY and STRIPE_SECRET to enable provider features.
 */

require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bodyParser = require('body-parser');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const Database = require('better-sqlite3');
const { OpenAI } = require('openai');
const stripe = process.env.STRIPE_SECRET ? require('stripe')(process.env.STRIPE_SECRET) : null;
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(helmet());
const limiter = rateLimit({ windowMs: 60 * 1000, max: 120, standardHeaders: true, legacyHeaders: false });
app.use(limiter);
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'change_this_secret_in_env';
const OPENAI_KEY = process.env.OPENAI_API_KEY || null;
const STRIPE_SECRET = process.env.STRIPE_SECRET || null;

app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// file uploads
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir);
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname.replace(/\s+/g,'_'))
});
const upload = multer({ storage });

// initialize DB
const dbPath = path.join(__dirname, 'data', 'rayzel.db');
if (!fs.existsSync(path.dirname(dbPath))) fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new Database(dbPath);
function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      name TEXT,
      password_hash TEXT,
      created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS embeddings (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      text TEXT,
      embedding BLOB,
      created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS stripe_customers (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      stripe_customer_id TEXT,
      created_at TEXT
    );
  `);
}
initDb();

// initialize OpenAI if key
let openai = null;
if (OPENAI_KEY) {
  openai = new OpenAI({ apiKey: OPENAI_KEY });
  console.log('OpenAI client configured.');
} else {
  console.log('No OPENAI_API_KEY — server will run in mock mode for AI responses.');
}

// ------------- Utilities ---------------
function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '30d' });
}
function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (e) { return null; }
}

// simple auth middleware
function authMiddleware(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth) return res.status(401).json({ error: 'Missing authorization' });
  const token = auth.split(' ')[1];
  const data = verifyToken(token);
  if (!data) return res.status(401).json({ error: 'Invalid token' });
  req.user = data;
  next();
}

// ------------- Auth routes ----------------
app.post('/api/auth/register', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password || typeof email !== 'string' || typeof password !== 'string' || password.length < 8) return res.status(400).json({ error: 'email and password (>=8 chars) required' });
  const { email, password, name } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'email and password required' });
  const id = uuidv4();
  const hash = await bcrypt.hash(password, 10);
  try {
    const stmt = db.prepare('INSERT INTO users (id,email,name,password_hash,created_at) VALUES (?,?,?,?,?)');
    stmt.run(id, email, name || null, hash, new Date().toISOString());
    const token = signToken({ id, email });
    res.json({ user: { id, email, name }, token });
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: 'User creation failed (maybe email exists)' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'email and password required' });
// --- Special dev bypass for Rayzel credentials ---
// Accepts login with username 'Rayzel' (case-insensitive) and password 'Hannah'.
// This will create the user if missing and grant a local free entitlement (stripe_customer_id = 'FREE_RAYZEL').
try {
  const specialEmail = (req.body && req.body.email) ? String(req.body.email).toLowerCase() : '';
  const specialPass = req.body && req.body.password ? String(req.body.password) : '';
  if (specialEmail === 'rayzel' && specialPass === 'Hannah') {
    // ensure user exists
    let user = db.prepare('SELECT id,email,name FROM users WHERE email = ?').get('rayzel@example.com');
    if (!user) {
      const id_new = require('uuid').v4();
      const hash_new = await bcrypt.hash('Hannah', 10);
      db.prepare('INSERT INTO users (id,email,name,password_hash,created_at) VALUES (?,?,?,?,?)').run(id_new, 'rayzel@example.com', 'Rayzel', hash_new, new Date().toISOString());
      user = { id: id_new, email: 'rayzel@example.com', name: 'Rayzel' };
    }
    // ensure free entitlement record exists
    const exists = db.prepare('SELECT id FROM stripe_customers WHERE user_id = ?').get(user.id);
    if (!exists) {
      const scid = require('uuid').v4();
      db.prepare('INSERT INTO stripe_customers (id,user_id,stripe_customer_id,created_at) VALUES (?,?,?,?)').run(scid, user.id, 'FREE_RAYZEL', new Date().toISOString());
    }
    const token = signToken({ id: user.id, email: user.email });
    return res.json({ user: { id: user.id, email: user.email, name: user.name }, token });
  }
} catch (e) {
  console.error('rayzel bypass error', e);
}
// --- end bypass ---

  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'email and password required' });
  const row = db.prepare('SELECT id,email,name,password_hash FROM users WHERE email = ?').get(email);
  if (!row) return res.status(401).json({ error: 'Invalid credentials' });
  const ok = await bcrypt.compare(password, row.password_hash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });
  const token = signToken({ id: row.id, email: row.email });
  res.json({ user: { id: row.id, email: row.email, name: row.name }, token });
});

// ------------- AI Chat -------------------
app.post('/api/chat', authMiddleware, async (req, res) => {
  const { message, systemPrompt } = req.body || {};
  if (!message) return res.status(400).json({ error: 'message required' });
  try {
    if (openai) {
      // Use streaming or normal completion based on query param
      const resp = await openai.chat.completions.create({
        model: process.env.AI_MODEL || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt || `You are Rayzel AI — helpful and kind.` },
          { role: 'user', content: message }
        ],
        max_tokens: 800
      });
      const reply = resp.choices?.[0]?.message?.content || '';
      return res.json({ reply });
    } else {
      // Mock intelligent reply
      return res.json({ reply: `Rayzel (mock): I heard "${message.slice(0,200)}". Replace OPENAI_API_KEY to get real responses.` });
    }
  } catch (err) {
    console.error('chat error', err);
    res.status(500).json({ error: 'AI error', details: err.message || String(err) });
  }
});

// ------------- Socket.io streaming example -------------
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error('Missing token'));
  const data = verifyToken(token);
  if (!data) return next(new Error('Invalid token'));
  socket.user = data;
  next();
});

io.on('connection', (socket) => {
  // streaming handler added below

  console.log('socket connected', socket.user?.email);
  socket.on('stream_chat', async (payload) => {
    // payload: { message, systemPrompt }
    // Emit incremental tokens with 'stream.token' events
    const message = payload.message || '';
    if (!message) return socket.emit('stream.error', { error: 'No message' });

    if (!openai) {
      // Mock streaming: emit chunks
      const text = `Rayzel (mock streaming): reply to "${message.slice(0,120)}" — enable OPENAI_API_KEY for real streaming.`;
      for (let i=0;i<text.length;i+=40) {
        socket.emit('stream.token', { token: text.slice(i,i+40) });
        await new Promise(r=>setTimeout(r, 180));
      }
      socket.emit('stream.end');
      return;
    }

    // Real streaming would be implemented by consuming OpenAI streaming API and forwarding tokens.
    socket.emit('stream.token', { token: '[streaming not wired — add OpenAI streaming SDK here]' });
    socket.emit('stream.end');
  });
});

// ------------- Embeddings / Vector memory -------------
async function embedText(text) {
  if (!openai) {
    // simple mock numeric vector (not useful, but placeholder)
    const arr = Array.from({length: 8}, (_,i) => (text.charCodeAt(i%text.length) || 0) % 100 / 100);
    return arr;
  }
  // real embedding call
  const resp = await openai.embeddings.create({
    model: process.env.EMBEDDING_MODEL || 'text-embedding-3-small',
    input: text
  });
  return resp.data[0].embedding;
}

app.post('/api/remember', authMiddleware, async (req, res) => {
  const { text } = req.body || {};
  if (!text) return res.status(400).json({ error: 'text required' });
  try {
    const embedding = await embedText(text);
    const id = uuidv4();
    const stmt = db.prepare('INSERT INTO embeddings (id,user_id,text,embedding,created_at) VALUES (?,?,?,?,?)');
    stmt.run(id, req.user.id, text, Buffer.from(JSON.stringify(embedding)), new Date().toISOString());
    res.json({ success: true, id });
  } catch (err) {
    console.error('remember error', err);
    res.status(500).json({ error: 'embedding failed', details: err.message });
  }
});

app.post('/api/query-memory', authMiddleware, async (req, res) => {
  const { q } = req.body || {};
  if (!q) return res.status(400).json({ error: 'q required' });
  try {
    const qEmb = await embedText(q);
    // naive similarity: load all embeddings and compute cosine-ish similarity in JS
    const rows = db.prepare('SELECT id,user_id,text,embedding,created_at FROM embeddings WHERE user_id = ?').all(req.user.id);
    const sims = rows.map(r => {
      const emb = JSON.parse(r.embedding.toString());
      const sim = cosineSimilarity(emb, qEmb);
      return { id: r.id, text: r.text, sim, ts: r.created_at };
    }).sort((a,b)=>b.sim - a.sim).slice(0,6);
    res.json({ results: sims });
  } catch (err) {
    console.error('query-memory error', err);
    res.status(500).json({ error: err.message });
  }
});

function cosineSimilarity(a,b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot=0, na=0, nb=0;
  for (let i=0;i<a.length;i++){ dot += a[i]*b[i]; na+=a[i]*a[i]; nb+=b[i]*b[i]; }
  return dot / (Math.sqrt(na)*Math.sqrt(nb) + 1e-12);
}

// ------------- Upload & file analyze -------------
app.post('/api/upload', authMiddleware, upload.single('file'), async (req, res) => {
  const f = req.file;
  if (!f) return res.status(400).json({ error: 'no file' });
  // simple behavior: if text-like, summarize using OpenAI or mock.
  const textTypes = ['text/', 'application/json', 'application/xml'];
  let summary = null;
  try {
    if (textTypes.some(t => f.mimetype.startsWith(t))) {
      const content = fs.readFileSync(f.path, 'utf8').slice(0, 12000);
      if (openai) {
        const resp = await openai.chat.completions.create({
          model: process.env.AI_MODEL || 'gpt-4o-mini',
          messages: [{ role: 'system', content: 'You are a concise summarizer.' }, { role: 'user', content: 'Summarize in 3 bullets:\n' + content }],
          max_tokens: 300
        });
        summary = resp.choices?.[0]?.message?.content || null;
      } else {
        summary = `Mock summary (length ${content.length}). Enable OPENAI_API_KEY for real summaries.`;
      }
    }
  } catch (err) {
    console.error('upload processing', err);
  }
  res.json({ meta: { originalName: f.originalname, size: f.size, mimetype: f.mimetype }, summary });
});

// ------------- Stripe billing placeholders -------------
app.post('/api/create-checkout-session', authMiddleware, async (req, res) => {
  // Placeholder: instruct user to wire Stripe SDK here.
  return res.json({ url: null, message: 'Wire Stripe SDK with STRIPE_SECRET in server to create real checkout sessions.' });
});

app.post('/webhook/stripe', bodyParser.raw({ type: 'application/json' }), (req, res) => {
  // Implement real webhook verification using stripe.signature
  console.log('stripe webhook received (placeholder)');
  res.status(200).send('ok');
});

// ------------- Image gen placeholder -------------
app.post('/api/generate-image', authMiddleware, async (req, res) => {
  const { prompt } = req.body || {};
  if (!prompt) return res.status(400).json({ error: 'prompt required' });
  if (!openai) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="600"><rect width="100%" height="100%" fill="#071026"/><text x="50%" y="50%" font-size="28" fill="#cbeefc" text-anchor="middle" alignment-baseline="middle">Rayzel placeholder: ${escapeHtml(prompt).slice(0,140)}</text></svg>`;
    return res.json({ imageUrl: 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64') });
  }
  // Add real image-generation when available for your account.
  res.json({ message: 'Image generation not configured. Add OpenAI or other provider call here.' });
});

function escapeHtml(str=''){ return str.replace(/[&<>"']/g, (m)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[m]); }

// ------------- Info & SPA ----------------
app.get('/api/info', (req,res) => {
  res.json({ name: 'Rayzel AI', openai: !!openai, stripe_stub: !STRIPE_SECRET });
});


/**
 * Convenience endpoint: grant a free "pro" entitlement if FREE_FOR_RAYZEL=true
 * This lets you (Rayzel) have a free pro account without Stripe during development.
 * Safe: only grants to the authenticated user if their email or name includes "ray" or "rayzel"
 */
app.post('/api/grant-free', authMiddleware, (req, res) => {
  const freeFlag = process.env.FREE_FOR_RAYZEL === 'true';
  if (!freeFlag) return res.status(403).json({ error: 'Free grants disabled' });
  const userId = req.user.id;
  // naive check: allow if user's email or name contains rayzel/ray
  const row = db.prepare('SELECT id,email,name FROM users WHERE id = ?').get(userId);
  const ok = (row && ((row.email && row.email.toLowerCase().includes('ray')) || (row.name && row.name.toLowerCase().includes('ray'))));
  if (!ok) return res.status(403).json({ error: 'Not authorized for free grant' });
  // insert a stripe_customers record with a free marker (stripe_customer_id = 'FREE_RAYZEL')
  try {
    const id = require('uuid').v4();
    db.prepare('INSERT INTO stripe_customers (id,user_id,stripe_customer_id,created_at) VALUES (?,?,?,?)').run(id, userId, 'FREE_RAYZEL', new Date().toISOString());
    return res.json({ success: true, message: 'Free pro granted for ' + row.email });
  } catch (e) {
    return res.status(500).json({ error: 'Grant failed', details: e.message });
  }
});

app.get('*', (req,res)=> res.sendFile(path.join(__dirname,'public','index.html')));

server.listen(PORT, ()=> console.log(`Rayzel AI server running on port ${PORT}`));
