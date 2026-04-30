const express = require('express');
const cors = require('cors');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'shopmind-secret-change-in-prod';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@shopmind.ai';
const ADMIN_PASS  = process.env.ADMIN_PASS  || 'admin123';

app.use(cors());
app.use(express.json());
app.use(express.static('.'));

// Initialize Gemini
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// ─── DB Connection ─────────────────────────────────────────────────────────────
const db = require('./db');

async function dbQuery(sql, params = []) {
    try {
        return await db.query(sql, params);
    } catch (e) {
        console.error('[DB] Query failed:', e.message);
        throw e;
    }
}

// ─── ENSURE DB SCHEMA & SEED DATA ─────────────────────────────────────────────
async function ensureSchema() {
    // Users table
    await dbQuery(`
        CREATE TABLE IF NOT EXISTS users (
            id VARCHAR(50) PRIMARY KEY,
            name VARCHAR(255) NOT NULL,
            email VARCHAR(255) UNIQUE NOT NULL,
            password_hash VARCHAR(255) NOT NULL,
            role ENUM('customer','admin','salesman','delivery') DEFAULT 'customer',
            account_status ENUM('active', 'pending', 'rejected') DEFAULT 'active',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    try {
        await dbQuery(`ALTER TABLE users MODIFY COLUMN role ENUM('customer','admin','salesman','delivery') DEFAULT 'customer'`);
    } catch(_) {}
    
    // Add account_status to users if missing
    const [userCols] = await dbQuery('SHOW COLUMNS FROM users');
    const userColNames = userCols.map(c => c.Field);
    if (!userColNames.includes('account_status')) {
        await dbQuery(`ALTER TABLE users ADD COLUMN account_status ENUM('active', 'pending', 'rejected') DEFAULT 'active'`);
        console.log('[DB] users.account_status column added.');
    }

    // Support tickets table
    await dbQuery(`
        CREATE TABLE IF NOT EXISTS support_tickets (
            id INT AUTO_INCREMENT PRIMARY KEY,
            ticket_ref VARCHAR(20) UNIQUE NOT NULL,
            user_id VARCHAR(50) DEFAULT NULL,
            session_id VARCHAR(255),
            reason TEXT,
            message TEXT NOT NULL,
            status ENUM('open','in_progress','resolved') DEFAULT 'open',
            assigned_to VARCHAR(50) DEFAULT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // Fraud logs table
    await dbQuery(`
        CREATE TABLE IF NOT EXISTS fraud_logs (
            id INT AUTO_INCREMENT PRIMARY KEY,
            session_id VARCHAR(255),
            user_id VARCHAR(50) DEFAULT NULL,
            flag_type VARCHAR(100) NOT NULL,
            message_snippet TEXT,
            ip_address VARCHAR(50) DEFAULT NULL,
            severity ENUM('low','medium','high') DEFAULT 'low',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    console.log('[DB] fraud_logs table verified.');

    // Products table
    await dbQuery(`
        CREATE TABLE IF NOT EXISTS products (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(255) NOT NULL,
            category VARCHAR(100),
            emoji VARCHAR(20),
            price DECIMAL(10,2),
            original_price DECIMAL(10,2),
            rating DECIMAL(3,1),
            reviews INT,
            badge VARCHAR(50),
            description TEXT,
            stock INT DEFAULT 100,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // Orders table
    await dbQuery(`
        CREATE TABLE IF NOT EXISTS orders (
            id VARCHAR(50) PRIMARY KEY,
            user_id VARCHAR(50) DEFAULT NULL,
            total DECIMAL(10,2),
            status INT DEFAULT 1,
            order_date DATE,
            eta DATE,
            coupon_code VARCHAR(50) DEFAULT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // Order items table
    await dbQuery(`
        CREATE TABLE IF NOT EXISTS order_items (
            id INT AUTO_INCREMENT PRIMARY KEY,
            order_id VARCHAR(50),
            product_id INT DEFAULT NULL,
            product_name VARCHAR(255),
            emoji VARCHAR(20),
            price DECIMAL(10,2),
            quantity INT DEFAULT 1,
            FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // Chat history table
    await dbQuery(`
        CREATE TABLE IF NOT EXISTS chat_history (
            id INT AUTO_INCREMENT PRIMARY KEY,
            session_id VARCHAR(255),
            user_id VARCHAR(50) DEFAULT NULL,
            role ENUM('user','model','system'),
            message TEXT,
            timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    // Add user_id column if it was missing in existing table
    const [chCols] = await dbQuery('SHOW COLUMNS FROM chat_history');
    const chColNames = chCols.map(c => c.Field);
    if (!chColNames.includes('user_id')) {
        await dbQuery('ALTER TABLE chat_history ADD COLUMN user_id VARCHAR(50) DEFAULT NULL');
        console.log('[DB] chat_history.user_id column added.');
    }

    // Add user_id to orders if missing
    const [ordCols] = await dbQuery('SHOW COLUMNS FROM orders');
    const ordColNames = ordCols.map(c => c.Field);
    if (!ordColNames.includes('user_id')) {
        await dbQuery('ALTER TABLE orders ADD COLUMN user_id VARCHAR(50) DEFAULT NULL');
        console.log('[DB] orders.user_id column added.');
    }
    if (!ordColNames.includes('coupon_code')) {
        await dbQuery('ALTER TABLE orders ADD COLUMN coupon_code VARCHAR(50) DEFAULT NULL');
        console.log('[DB] orders.coupon_code column added.');
    }
    if (!ordColNames.includes('delivery_person_id')) {
        await dbQuery('ALTER TABLE orders ADD COLUMN delivery_person_id VARCHAR(50) DEFAULT NULL');
        console.log('[DB] orders.delivery_person_id column added.');
    }
    if (!ordColNames.includes('delivery_address')) {
        await dbQuery('ALTER TABLE orders ADD COLUMN delivery_address VARCHAR(500) DEFAULT NULL');
        console.log('[DB] orders.delivery_address column added.');
    }

    // Add missing columns to order_items
    const [oiCols] = await dbQuery('SHOW COLUMNS FROM order_items');
    const oiColNames = oiCols.map(c => c.Field);
    if (!oiColNames.includes('emoji')) {
        await dbQuery('ALTER TABLE order_items ADD COLUMN emoji VARCHAR(20) DEFAULT NULL');
        console.log('[DB] order_items.emoji column added.');
    }
    if (!oiColNames.includes('product_id')) {
        await dbQuery('ALTER TABLE order_items ADD COLUMN product_id INT DEFAULT NULL');
        console.log('[DB] order_items.product_id column added.');
    }

    // Add stock to products if missing
    const [prodCols] = await dbQuery('SHOW COLUMNS FROM products');
    const prodColNames = prodCols.map(c => c.Field);
    if (!prodColNames.includes('stock')) {
        await dbQuery('ALTER TABLE products ADD COLUMN stock INT DEFAULT 100');
        console.log('[DB] products.stock column added.');
    }

    console.log('[DB] All tables verified.');

    // Seed admin user if not exists
    const [adminRows] = await dbQuery('SELECT id FROM users WHERE email = ?', [ADMIN_EMAIL]);
    if (adminRows.length === 0) {
        const passwordHash = await bcrypt.hash(ADMIN_PASS, 10);
        await dbQuery(
            'INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)',
            ['admin-1', 'Admin', ADMIN_EMAIL, passwordHash, 'admin']
        );
        console.log(`[DB] Admin user seeded: ${ADMIN_EMAIL}`);
    }

    // Seed salesman demo account
    const [[{ sc }]] = await dbQuery('SELECT COUNT(*) as sc FROM users WHERE email = ?', ['sales@shopmind.ai']);
    if (parseInt(sc) === 0) {
        const salesHash = await bcrypt.hash('sales123', 10);
        await dbQuery('INSERT INTO users (id,name,email,password_hash,role) VALUES (?,?,?,?,?)',
            ['sales-1','Alex Sales','sales@shopmind.ai', salesHash,'salesman']);
        console.log('[DB] Salesman demo account seeded: sales@shopmind.ai / sales123');
    }

    // Seed delivery demo account
    const [[{ dc }]] = await dbQuery('SELECT COUNT(*) as dc FROM users WHERE email = ?', ['delivery@shopmind.ai']);
    if (parseInt(dc) === 0) {
        const delivHash = await bcrypt.hash('deliver123', 10);
        await dbQuery('INSERT INTO users (id,name,email,password_hash,role) VALUES (?,?,?,?,?)',
            ['delivery-1','Sam Driver','delivery@shopmind.ai', delivHash,'delivery']);
        console.log('[DB] Delivery demo account seeded: delivery@shopmind.ai / deliver123');
    }

    // Assign demo orders to delivery person if unassigned
    await dbQuery(`UPDATE orders SET delivery_person_id='delivery-1' WHERE status IN (3,4) AND (delivery_person_id IS NULL OR delivery_person_id='')`);
    // Set demo addresses if missing
    await dbQuery(`UPDATE orders SET delivery_address='123 Main St, Springfield, IL 62701' WHERE delivery_address IS NULL`);

    // Seed products if empty
    const [[{ pc }]] = await dbQuery('SELECT COUNT(*) as pc FROM products');
    if (parseInt(pc) === 0) {
        await dbQuery(`
            INSERT INTO products (name,category,emoji,price,original_price,rating,reviews,badge,description,stock) VALUES
            ('Wireless Noise-Cancelling Headphones','Electronics','🎧',149.99,199.99,4.8,2341,'sale','Premium over-ear headphones with 30-hour battery life and adaptive noise cancellation. Perfect for travel, work, or music.',85),
            ('Mechanical Gaming Keyboard','Electronics','⌨️',89.99,NULL,4.7,1876,'new','Tactile switches with anti-ghosting technology, RGB per-key lighting, and a sleek aluminum frame.',120),
            ('Smart Fitness Tracker Pro','Wearables','⌚',79.99,99.99,4.6,3120,'sale','Advanced heart rate monitor, SpO2 tracking, built-in GPS, and 7-day battery. Water resistant to 50m.',60),
            ('Ergonomic Office Chair','Furniture','🪑',349.99,499.99,4.9,892,NULL,'Adjustable lumbar support, breathable mesh back, 4D armrests, and 360-degree swivel. Supports up to 300 lbs.',30),
            ('Portable Bluetooth Speaker','Electronics','🔊',59.99,79.99,4.5,4210,'sale','IPX7 waterproof rated, deep 360-degree stereo sound, 12 hours playtime on a single charge.',150),
            ('Running Sneakers Ultra','Footwear','👟',129.99,NULL,4.7,1567,'new','Engineered mesh upper with responsive foam sole. Lightweight at just 220g. Available in 8 colors.',95),
            ('Stainless Steel Water Bottle','Kitchen','🫙',34.99,NULL,4.8,6730,NULL,'Triple-wall vacuum insulation keeps drinks cold 24h/hot 12h. Leak-proof lid, BPA-free. 1L capacity.',200),
            ('Laptop Stand with USB Hub','Electronics','💻',49.99,69.99,4.6,2890,'sale','Adjustable aluminum stand with 4-port USB hub, SD card reader, and cable management. Fits laptops 10-17 inch.',75),
            ('Non-Stick Cookware Set','Kitchen','🍳',119.99,159.99,4.4,1023,'sale','5-piece granite-coated non-stick cookware set. Oven safe to 450F, dishwasher safe, PFOA free.',45),
            ('Succulent Plant Collection','Home & Garden','🌵',24.99,NULL,4.9,8912,NULL,'Set of 6 hand-picked mini succulents in ceramic pots. Easy to care for, perfect for desks and windowsills.',180),
            ('Yoga Mat Premium','Sports','🧘',44.99,59.99,4.7,3412,'sale','6mm thick non-slip natural rubber base with alignment lines. Includes carrying strap. 183cm x 61cm.',110),
            ('Smart LED Desk Lamp','Electronics','💡',39.99,NULL,4.5,1789,'new','Touch-sensitive dimmer with 5 brightness levels, 3 color temperatures, USB-A charging port, and auto-off timer.',130)
        `);
        console.log('[DB] 12 products seeded.');
    }

    // Seed demo orders if empty
    const [[{ oc }]] = await dbQuery('SELECT COUNT(*) as oc FROM orders');
    if (parseInt(oc) === 0) {
        await dbQuery(`
            INSERT INTO orders (id,total,status,order_date,eta) VALUES
            ('ORD-7823',199.98,3,'2025-03-22','2025-03-29'),
            ('ORD-7651',79.99,4,'2025-03-18','2025-03-25'),
            ('ORD-7442',154.98,5,'2025-03-10','2025-03-16'),
            ('ORD-7201',89.99,2,'2025-03-25','2025-04-01'),
            ('ORD-7099',84.98,1,'2025-03-27','2025-04-03')
        `);
        console.log('[DB] 5 demo orders seeded.');
    }

    console.log('[DB] Database ready.\n');
}

// ─── AUTH MIDDLEWARE ──────────────────────────────────────────────────────────
function authenticate(req, res, next) {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });
    try { req.user = jwt.verify(auth.slice(7), JWT_SECRET); next(); }
    catch (_) { res.status(401).json({ error: 'Invalid or expired token' }); }
}

function requireAdmin(req, res, next) {
    authenticate(req, res, () => {
        if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
        next();
    });
}

function requireSalesman(req, res, next) {
    authenticate(req, res, () => {
        if (!['admin','salesman'].includes(req.user?.role)) return res.status(403).json({ error: 'Salesman access required' });
        next();
    });
}

function requireDelivery(req, res, next) {
    authenticate(req, res, () => {
        if (!['admin','delivery'].includes(req.user?.role)) return res.status(403).json({ error: 'Delivery access required' });
        next();
    });
}

// ─── FRAUD DETECTION ──────────────────────────────────────────────────────────
const fraudTracker = {};
const SUSPICIOUS_KW = ['sql','script','hack','exploit','bypass','unlimited coupon','free money','bot','ddos','injection','xss','drop table'];
const COUPON_KW = ['save15','new10','flash20'];

function computeDelayRisk(orders) {
    const now = Date.now();
    const MAX_DAYS = { 1: 1, 2: 2, 3: 5, 4: 7 };
    return orders.map(o => {
        const daysSince = Math.floor((now - new Date(o.created_at || o.order_date || now).getTime()) / 86400000);
        const delayed = MAX_DAYS[o.status] && daysSince > MAX_DAYS[o.status];
        const label = ['','Placed','Processing','Shipped','Out for Delivery','Delivered'][o.status] || 'Unknown';
        return { ...o, daysSince, delayed, statusLabel: label };
    });
}

async function detectFraud(sessionId, userId, message, ip) {
    const flags = [];
    const key = sessionId || userId || ip || 'anon';
    const now = Date.now();
    if (!fraudTracker[key]) fraudTracker[key] = { count: 0, first: now, couponHits: 0 };
    fraudTracker[key].count++;
    if (now - fraudTracker[key].first > 5 * 60 * 1000) {
        fraudTracker[key] = { count: 1, first: now, couponHits: 0 };
    }
    if (fraudTracker[key].count > 25) flags.push({ type: 'HIGH_FREQUENCY_MESSAGING', severity: 'medium' });

    const lower = (message || '').toLowerCase();
    const badKw = SUSPICIOUS_KW.filter(k => lower.includes(k));
    if (badKw.length) flags.push({ type: `SUSPICIOUS_KEYWORDS:${badKw.join(',')}`, severity: 'high' });

    if (COUPON_KW.some(c => lower.includes(c))) fraudTracker[key].couponHits++;
    if (fraudTracker[key].couponHits > 4) flags.push({ type: 'COUPON_ABUSE_ATTEMPT', severity: 'medium' });

    for (const f of flags) {
        try {
            await dbQuery(
                'INSERT INTO fraud_logs (session_id,user_id,flag_type,message_snippet,ip_address,severity) VALUES (?,?,?,?,?,?)',
                [sessionId||'anon', userId||null, f.type, (message||'').substring(0,200), ip||null, f.severity]
            );
            console.warn(`[FRAUD] ${f.severity.toUpperCase()} — ${f.type}`);
        } catch(_) {}
    }
    return flags;
}


// ─── AUTH ROUTES — fully MySQL ────────────────────────────────────────────────

// POST /api/auth/register
app.post('/api/auth/register', async (req, res) => {
    const { name, email, password, requestedRole } = req.body;
    if (!name || !email || !password) return res.status(400).json({ error: 'All fields are required' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Invalid email address' });

    const role = ['salesman', 'delivery'].includes(requestedRole) ? requestedRole : 'customer';
    const status = (role === 'customer') ? 'active' : 'pending';

    try {
        const [existing] = await dbQuery('SELECT id FROM users WHERE email = ?', [email.toLowerCase().trim()]);
        if (existing.length > 0) return res.status(400).json({ error: 'This email is already registered. Please sign in.' });

        const passwordHash = await bcrypt.hash(password, 10);
        const userId = 'user-' + Date.now();
        await dbQuery(
            'INSERT INTO users (id, name, email, password_hash, role, account_status) VALUES (?, ?, ?, ?, ?, ?)',
            [userId, name.trim(), email.toLowerCase().trim(), passwordHash, role, status]
        );

        if (status === 'pending') {
            console.log(`[Auth] New partner application registered: ${email} (${role})`);
            return res.json({ success: true, pending: true, message: 'Application submitted. Please wait for admin approval.' });
        }

        const token = jwt.sign({ id: userId, email: email.toLowerCase().trim(), role: 'customer', name: name.trim() }, JWT_SECRET, { expiresIn: '7d' });
        console.log(`[Auth] New customer registered in DB: ${email}`);
        res.json({ success: true, token, user: { id: userId, name: name.trim(), email: email.toLowerCase().trim(), role: 'customer' } });
    } catch (err) {
        console.error('[Auth] Register error:', err.message);
        res.status(500).json({ error: 'Registration failed. Please try again.' });
    }
});

// POST /api/auth/login
app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

    try {
        const [rows] = await dbQuery('SELECT * FROM users WHERE email = ?', [email.toLowerCase().trim()]);
        if (rows.length === 0) return res.status(401).json({ error: 'Invalid email or password' });

        const user = rows[0];
        const valid = await bcrypt.compare(password, user.password_hash);
        if (!valid) return res.status(401).json({ error: 'Invalid email or password' });

        if (user.account_status === 'pending') {
            return res.status(403).json({ error: 'Your partner account is pending admin approval.' });
        } else if (user.account_status === 'rejected') {
            return res.status(403).json({ error: 'Your application to be a partner was rejected.' });
        }

        const token = jwt.sign({ id: user.id, email: user.email, role: user.role, name: user.name }, JWT_SECRET, { expiresIn: '7d' });
        console.log(`[Auth] Login from DB: ${user.email} (${user.role})`);
        res.json({ success: true, token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
    } catch (err) {
        console.error('[Auth] Login error:', err.message);
        res.status(500).json({ error: 'Login failed. Please try again.' });
    }
});

// GET /api/auth/me
app.get('/api/auth/me', authenticate, async (req, res) => {
    try {
        const [rows] = await dbQuery('SELECT id, name, email, role FROM users WHERE id = ?', [req.user.id]);
        if (rows.length === 0) return res.status(404).json({ error: 'User not found' });
        res.json(rows[0]);
    } catch (err) {
        res.status(500).json({ error: 'Could not fetch user' });
    }
});

// POST /api/auth/logout
app.post('/api/auth/logout', (req, res) => res.json({ success: true }));

// ─── ADMIN: GET ALL USERS ─────────────────────────────────────────────────────
app.get('/api/admin/users', requireAdmin, async (req, res) => {
    try {
        const [rows] = await dbQuery('SELECT id, name, email, role, account_status, created_at FROM users ORDER BY created_at DESC');
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: 'Could not fetch users' });
    }
});

// PATCH /api/admin/user/:id/status
app.patch('/api/admin/user/:id/status', requireAdmin, async (req, res) => {
    const { status } = req.body; // 'active', 'pending', or 'rejected'
    if (!['active', 'pending', 'rejected'].includes(status)) {
        return res.status(400).json({ error: 'Invalid status' });
    }
    try {
        await dbQuery('UPDATE users SET account_status=? WHERE id=?', [status, req.params.id]);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Could not update user status' });
    }
});

// ─── PRODUCT ROUTES ───────────────────────────────────────────────────────────

app.get('/api/products', async (req, res) => {
    try {
        const [rows] = await dbQuery('SELECT * FROM products ORDER BY id');
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: 'Could not fetch products' });
    }
});

// ─── ORDER ROUTES ─────────────────────────────────────────────────────────────

app.get('/api/orders', async (req, res) => {
    try {
        const [rows] = await dbQuery('SELECT * FROM orders ORDER BY created_at DESC');
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: 'Could not fetch orders' });
    }
});

// GET /api/orders/my — orders belonging to the logged-in user
app.get('/api/orders/my', authenticate, async (req, res) => {
    try {
        const [rows] = await dbQuery('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: 'Could not fetch your orders' });
    }
});

// POST /api/order — place a new order (saved to DB)
app.post('/api/order', async (req, res) => {
    const { id, total, status, order_date, eta, items, coupon_code, user_id } = req.body;
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        await connection.query(
            'INSERT INTO orders (id, user_id, total, status, order_date, eta, coupon_code) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [id, user_id || null, total, status || 1, order_date, eta, coupon_code || null]
        );
        for (const item of (items || [])) {
            await connection.query(
                'INSERT INTO order_items (order_id, product_id, product_name, emoji, price, quantity) VALUES (?, ?, ?, ?, ?, ?)',
                [id, item.product_id || null, item.name, item.emoji || null, item.price, item.qty || 1]
            );
        }
        await connection.commit();
        console.log(`[Order] Saved to DB: ${id} (user: ${user_id || 'guest'})`);
        res.json({ success: true, orderId: id });
    } catch (err) {
        await connection.rollback();
        console.error('[Order] DB error:', err.message);
        res.status(500).json({ error: 'Could not save order to database' });
    } finally {
        connection.release();
    }
});

// ─── CHAT ROUTE ───────────────────────────────────────────────────────────────
app.post('/api/chat', async (req, res) => {
    const { messages, persona, sessionId, userId, userName, userRole, userOrders } = req.body;
    if (!messages || !Array.isArray(messages) || messages.length === 0)
        return res.status(400).json({ error: 'No messages provided' });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const sendEvent = (data) => res.write(`data: ${JSON.stringify(data)}\n\n`);

    try {
        // Fetch live catalog from DB
        const [dbProducts] = await dbQuery('SELECT name, emoji, price, category, stock FROM products');
        const catalogText = dbProducts.map(p =>
            `- ${p.name} ${p.emoji || ''} ₹${parseFloat(p.price).toFixed(2)} [${p.category}]${p.stock < 10 ? ' ⚠️ Low stock' : ''}`
        ).join('\n');

        // Fetch all store orders for general context
        const [dbOrders] = await dbQuery('SELECT id, status FROM orders');
        const ordersText = dbOrders.map(o => {
            const labels = ['', 'Placed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered'];
            return `- ${o.id}: ${labels[o.status] || 'Unknown'}`;
        }).join('\n');

        // Build user-specific order context from what was sent by the client
        const userOrdersText = (userOrders && userOrders.length)
            ? userOrders.map(o => {
                const labels = ['', 'Placed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered'];
                return `- ${o.id}: ${labels[o.status] || 'Unknown'} | Total: ₹${parseFloat(o.total||0).toFixed(2)} | ETA: ${o.eta || 'TBD'}`;
              }).join('\n')
            : null;

        let roleSpecificContext = '';
        if (userRole === 'delivery' && userId) {
            const [deliveries] = await dbQuery('SELECT id, status, delivery_address, total FROM orders WHERE delivery_person_id=?', [userId]);
            const pendingDels = deliveries.filter(d => [3,4].includes(d.status));
            roleSpecificContext = `\nROLE SPECIFIC CONTEXT: DELIVERY PERSON\n- You have ${pendingDels.length} pending deliveries out of ${deliveries.length} total assigned.\n` + 
                deliveries.map(d => `  - Order ${d.id}: Status=${d.status}, Addr=${d.delivery_address || 'N/A'}, Total=₹${d.total}`).join('\n');
        } else if (userRole === 'salesman' || userRole === 'admin') {
            const [[{ rev }]] = await dbQuery('SELECT SUM(total) as rev FROM orders');
            const [[{ low }]] = await dbQuery('SELECT COUNT(*) as low FROM products WHERE stock < 20');
            const [[{ openTick }]] = await dbQuery("SELECT COUNT(*) as openTick FROM support_tickets WHERE status='open'");
            roleSpecificContext = `\nROLE SPECIFIC CONTEXT: ${userRole.toUpperCase()}\n- Total Global Revenue: \u20b9${rev || 0}\n- Low Stock Products (<20): ${low}\n- Open Support Tickets: ${openTick}\n`;
        }

        // ── Delivery Delay Risk ──────────────────────────
        let delayAlertText = '';
        if (userOrders && userOrders.length) {
            const withDelay = computeDelayRisk(userOrders).filter(o => o.delayed && o.status < 5);
            if (withDelay.length) {
                delayAlertText = `\n\u26a0\ufe0f DELIVERY DELAY ALERTS (proactively inform if relevant):\n` +
                    withDelay.map(o => `- ${o.id}: ${o.statusLabel} for ${o.daysSince} day(s) — possible delay!`).join('\n') + '\n';
            }
        }

        // ── Fraud Detection ──────────────────────────────
        const ip = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || null;
        const lastMsg = messages[messages.length - 1].parts[0].text;
        await detectFraud(sessionId, userId, lastMsg, ip);

        const systemText = buildSystemPrompt(persona, catalogText, ordersText, userName, userRole, userOrdersText, roleSpecificContext + delayAlertText);

        // Save user message to DB
        await dbQuery(
            'INSERT INTO chat_history (session_id, user_id, role, message) VALUES (?, ?, ?, ?)',
            [sessionId || 'anon', userId || null, 'user', lastMsg]
        );

        const history = messages.slice(0, -1).map(m => ({
            role: m.role === 'user' ? 'user' : 'model',
            parts: [{ text: m.parts[0].text }]
        }));

        const MODELS_TO_TRY = ['gemini-2.0-flash-lite', 'gemini-2.0-flash', 'gemini-2.5-flash'];
        let fullText = '';
        let streamed = false;

        for (const modelName of MODELS_TO_TRY) {
            try {
                const model = genAI.getGenerativeModel({
                    model: modelName,
                    systemInstruction: { role: 'user', parts: [{ text: systemText }] }
                });
                const chat = model.startChat({
                    history,
                    generationConfig: { maxOutputTokens: 1024, temperature: 0.8 }
                });
                const result = await chat.sendMessageStream(lastMsg);
                fullText = '';
                for await (const chunk of result.stream) {
                    const text = chunk.text();
                    if (text) { fullText += text; sendEvent({ text }); }
                }
                streamed = true;
                console.log(`[Chat] Success: ${modelName}`);
                break;
            } catch (e) {
                const is429 = e.message && (e.message.includes('429') || e.message.includes('quota') || e.message.includes('RESOURCE_EXHAUSTED'));
                console.warn(`[Chat] ${modelName} failed (${is429 ? '429' : 'error'}):`, e.message.substring(0, 100));
                if (!is429) {
                    sendEvent({ error: `AI error: ${e.message.substring(0, 100)}` });
                    res.write('data: [DONE]\n\n'); res.end(); return;
                }
            }
        }

        if (!streamed) {
            sendEvent({ error: 'All AI models rate-limited. Please wait a moment and try again.' });
            res.write('data: [DONE]\n\n'); res.end(); return;
        }

        // Save AI response to DB
        await dbQuery(
            'INSERT INTO chat_history (session_id, user_id, role, message) VALUES (?, ?, ?, ?)',
            [sessionId || 'anon', userId || null, 'model', fullText]
        );

        res.write('data: [DONE]\n\n');
        res.end();
    } catch (err) {
        console.error('[Chat] Error:', err.message);
        sendEvent({ error: err.message.substring(0, 120) });
        res.write('data: [DONE]\n\n');
        res.end();
    }
});

// ─── VISION: IMAGE-BASED RETURN VERIFICATION ──────────────────────────────────
app.post('/api/chat/vision', async (req, res) => {
    const { imageBase64, mimeType, productName, sessionId, userId } = req.body;
    if (!imageBase64) return res.status(400).json({ error: 'Image data required' });

    try {
        const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
        const prompt = `You are ShopMind AI's product return verification assistant.
A customer has uploaded a photo of a product they wish to return${productName ? ` (${productName})` : ''}.

Carefully analyze the image and provide:
1. PRODUCT CONDITION ASSESSMENT: Describe what you see (damaged/good/used/unopened etc.)
2. RETURN ELIGIBILITY VERDICT: Eligible / Not Eligible / Needs Review
3. REASON: Brief explanation based on visible condition
4. NEXT STEPS: What the customer should do

Keep your response friendly, clear, and under 120 words. Use emojis to make it readable.
Format: Start with the verdict emoji (✅ Eligible / ❌ Not Eligible / 🔍 Needs Review), then give your assessment.`;

        const result = await model.generateContent([
            prompt,
            { inlineData: { mimeType: mimeType || 'image/jpeg', data: imageBase64 } }
        ]);
        const text = result.response.text();

        // Log in chat history
        await dbQuery(
            'INSERT INTO chat_history (session_id, user_id, role, message) VALUES (?, ?, ?, ?)',
            [sessionId || 'anon', userId || null, 'model', `[Return Verification] ${text}`]
        );

        res.json({ success: true, assessment: text });
    } catch (err) {
        console.error('[Vision] Error:', err.message);
        res.status(500).json({ error: 'Image analysis failed. Please try again.' });
    }
});

// ─── ADMIN: FRAUD LOGS ────────────────────────────────────────────────────────
app.get('/api/admin/fraud-logs', requireAdmin, async (req, res) => {
    try {
        const [rows] = await dbQuery(`
            SELECT fl.*, u.name as user_name, u.email as user_email
            FROM fraud_logs fl
            LEFT JOIN users u ON fl.user_id = u.id
            ORDER BY fl.created_at DESC LIMIT 100`);
        res.json(rows);
    } catch (err) { res.status(500).json({ error: 'Could not fetch fraud logs' }); }
});

// ─── ADMIN: CHAT HISTORY ───────────────────────────────────────────────────────
app.get('/api/admin/chats', requireAdmin, async (req, res) => {
    try {
        const [rows] = await dbQuery('SELECT * FROM chat_history ORDER BY timestamp DESC LIMIT 200');
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: 'Could not fetch chat history' });

    }
});

// ─── SYSTEM PROMPT ────────────────────────────────────────────────────────────
function buildSystemPrompt(persona, catalog, allOrders, userName, userRole, userOrdersText, roleSpecificContext) {
    const personaMap = {
        quick:   'You are QuickHelp — a fast, concise e-commerce support bot. Give short bullet-point answers.',
        shopper: 'You are ShopMind AI — a warm, knowledgeable personal shopping assistant. Be conversational, enthusiastic, and helpful.',
        deal:    'You are DealBot — an expert deal hunter. Always highlight value, savings, and coupons.'
    };
    const base = personaMap[persona] || personaMap.shopper;

    // Personalised greeting line
    const greeting = userName
        ? `The user's name is ${userName}. Always address them by name at least once.`
        : 'The user is browsing anonymously.';

    // Role-specific baseline instructions
    const roleCtx = {
        admin:    '\n\nNOTE: This user is an ADMIN. You must assist them with store analytics, order management, and system-level topics.',
        salesman: '\n\nNOTE: This user is a SALESMAN. Assist them with product stock, recent revenue, and managing operations.',
        delivery: '\n\nNOTE: This user is a DELIVERY PERSON. Help them prioritize and navigate their assigned deliveries.',
        customer: '\n\nNOTE: This user is a CUSTOMER.',
        guest:    ''
    };
    const roleNote = roleCtx[userRole] || '';

    // User's own order section
    const myOrdersSection = userOrdersText
        ? `\nCURRENT USER'S OWN ORDERS (prioritise these when user asks about "my order"):\n${userOrdersText}\n`
        : '\nThis user has no orders placed.\n';

    return `${base}

${greeting}${roleNote}
${roleSpecificContext || ''}

PRODUCT CATALOG (always reference these for recommendations/stock):
${catalog}
${myOrdersSection}
ALL STORE ORDERS (for general order lookup):
${allOrders}

STORE POLICIES:
- Free shipping on orders over ₹75
- 30-day hassle-free returns
- Coupon SAVE15 gives 15% off any order
- Coupon NEW10 gives 10% off for new customers
- Coupon FLASH20 gives 20% off Electronics only
- Orders over ₹200 get free gift wrapping

SPECIAL FORMATTING INSTRUCTIONS (very important):
- When recommending a product, wrap it as: [PRODUCT:Product Name:emoji:price]
  Example: [PRODUCT:Wireless Headphones:🎧:149.99]
- When showing order status, wrap it as: [ORDER:ORD-XXXX:status_number]
  Status numbers: 1=Placed, 2=Processing, 3=Shipped, 4=Out for Delivery, 5=Delivered
- When offering a coupon: [COUPON:CODE:description]
  Example: [COUPON:SAVE15:15% off your entire order]
- When escalating to human: [ESCALATE:reason]
- If user seems frustrated, acknowledge them empathetically and offer SAVE15 coupon.
- Always respond in the same language the user writes in.
- Keep all responses friendly, concise, and on-topic for e-commerce only.`;
}

// ─── SUPPORT TICKET ROUTES ────────────────────────────────────────────────────

// POST /api/support-ticket  (any user, anonymous ok)
app.post('/api/support-ticket', async (req, res) => {
    const { message, reason, sessionId, userId } = req.body;
    if (!message) return res.status(400).json({ error: 'Message is required' });
    const ref = 'SM-' + Math.floor(10000 + Math.random() * 90000);
    try {
        await dbQuery(
            'INSERT INTO support_tickets (ticket_ref, user_id, session_id, reason, message) VALUES (?,?,?,?,?)',
            [ref, userId || null, sessionId || 'anon', reason || 'General inquiry', message]
        );
        console.log(`[Ticket] ${ref} created`);
        res.json({ success: true, ticketRef: ref });
    } catch (err) {
        res.status(500).json({ error: 'Could not create ticket' });
    }
});

// GET /api/support-tickets  (admin or salesman)
app.get('/api/support-tickets', requireSalesman, async (req, res) => {
    try {
        const [rows] = await dbQuery(`
            SELECT st.*, u.name as user_name, u.email as user_email
            FROM support_tickets st
            LEFT JOIN users u ON st.user_id = u.id
            ORDER BY st.created_at DESC LIMIT 100`);
        res.json(rows);
    } catch (err) { res.status(500).json({ error: 'Could not fetch tickets' }); }
});

// PATCH /api/support-ticket/:id  (admin)
app.patch('/api/support-ticket/:id', requireAdmin, async (req, res) => {
    const { status } = req.body;
    try {
        await dbQuery('UPDATE support_tickets SET status=? WHERE id=?', [status, req.params.id]);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: 'Could not update ticket' }); }
});

// ─── SALESMAN ROUTES ──────────────────────────────────────────────────────────

// GET /api/salesman/stats
app.get('/api/salesman/stats', requireSalesman, async (req, res) => {
    try {
        const [[{ total_orders }]] = await dbQuery('SELECT COUNT(*) as total_orders FROM orders');
        const [[{ revenue }]]      = await dbQuery('SELECT COALESCE(SUM(total),0) as revenue FROM orders');
        const [[{ open_tickets }]] = await dbQuery("SELECT COUNT(*) as open_tickets FROM support_tickets WHERE status='open'");
        const [[{ low_stock }]]    = await dbQuery('SELECT COUNT(*) as low_stock FROM products WHERE stock < 20');
        const [[{ total_customers }]] = await dbQuery("SELECT COUNT(*) as total_customers FROM users WHERE role='customer'");
        const [recent_orders]      = await dbQuery('SELECT * FROM orders ORDER BY created_at DESC LIMIT 5');
        res.json({ total_orders, revenue, open_tickets, low_stock, total_customers, recent_orders });
    } catch (err) { res.status(500).json({ error: 'Could not fetch stats' }); }
});

// GET /api/salesman/products
app.get('/api/salesman/products', requireSalesman, async (req, res) => {
    try {
        const [rows] = await dbQuery('SELECT * FROM products ORDER BY category, name');
        res.json(rows);
    } catch (err) { res.status(500).json({ error: 'Could not fetch products' }); }
});

// PATCH /api/salesman/product/:id
app.patch('/api/salesman/product/:id', requireSalesman, async (req, res) => {
    const { price, stock, badge, original_price } = req.body;
    try {
        await dbQuery(
            'UPDATE products SET price=COALESCE(?,price), stock=COALESCE(?,stock), badge=?, original_price=COALESCE(?,original_price) WHERE id=?',
            [price ?? null, stock ?? null, badge ?? null, original_price ?? null, req.params.id]
        );
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: 'Could not update product' }); }
});

// GET /api/salesman/orders
app.get('/api/salesman/orders', requireSalesman, async (req, res) => {
    try {
        const [rows] = await dbQuery(`
            SELECT o.*, u.name as customer_name, u.email as customer_email,
                   d.name as delivery_name
            FROM orders o
            LEFT JOIN users u ON o.user_id = u.id
            LEFT JOIN users d ON o.delivery_person_id = d.id
            ORDER BY o.created_at DESC`);
        res.json(rows);
    } catch (err) { res.status(500).json({ error: 'Could not fetch orders' }); }
});

// POST /api/salesman/assign-delivery
app.post('/api/salesman/assign-delivery', requireSalesman, async (req, res) => {
    const { orderId, deliveryPersonId } = req.body;
    try {
        await dbQuery('UPDATE orders SET delivery_person_id=? WHERE id=?', [deliveryPersonId, orderId]);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: 'Could not assign delivery' }); }
});

// GET /api/salesman/delivery-staff
app.get('/api/salesman/delivery-staff', requireSalesman, async (req, res) => {
    try {
        const [rows] = await dbQuery("SELECT id, name, email FROM users WHERE role='delivery'");
        res.json(rows);
    } catch (err) { res.status(500).json({ error: 'Could not fetch delivery staff' }); }
});

// ─── DELIVERY ROUTES ──────────────────────────────────────────────────────────

// GET /api/delivery/orders  — orders assigned to this delivery person
app.get('/api/delivery/orders', requireDelivery, async (req, res) => {
    try {
        const [rows] = await dbQuery(`
            SELECT o.*, u.name as customer_name, u.email as customer_email
            FROM orders o
            LEFT JOIN users u ON o.user_id = u.id
            WHERE o.delivery_person_id = ?
            ORDER BY o.created_at DESC`, [req.user.id]);
        res.json(rows);
    } catch (err) { res.status(500).json({ error: 'Could not fetch your deliveries' }); }
});

// PATCH /api/delivery/order/:id/status  — update to 4 (Out) or 5 (Delivered)
app.patch('/api/delivery/order/:id/status', requireDelivery, async (req, res) => {
    const { status } = req.body;
    if (![4, 5].includes(parseInt(status))) return res.status(400).json({ error: 'Status must be 4 (Out for Delivery) or 5 (Delivered)' });
    try {
        const [check] = await dbQuery('SELECT delivery_person_id FROM orders WHERE id=?', [req.params.id]);
        if (!check.length || check[0].delivery_person_id !== req.user.id)
            return res.status(403).json({ error: 'This order is not assigned to you' });
        await dbQuery('UPDATE orders SET status=? WHERE id=?', [status, req.params.id]);
        console.log(`[Delivery] ${req.user.name} updated ${req.params.id} → status ${status}`);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: 'Could not update order status' }); }
});

// GET /api/delivery/stats
app.get('/api/delivery/stats', requireDelivery, async (req, res) => {
    try {
        const [[{ pending }]]   = await dbQuery("SELECT COUNT(*) as pending FROM orders WHERE delivery_person_id=? AND status IN (3,4)", [req.user.id]);
        const [[{ delivered }]] = await dbQuery("SELECT COUNT(*) as delivered FROM orders WHERE delivery_person_id=? AND status=5", [req.user.id]);
        const [[{ total }]]     = await dbQuery("SELECT COUNT(*) as total FROM orders WHERE delivery_person_id=?", [req.user.id]);
        res.json({ pending, delivered, total });
    } catch (err) { res.status(500).json({ error: 'Could not fetch stats' }); }
});

// ─── ADMIN: UPDATE ANY ORDER STATUS ──────────────────────────────────────────
app.patch('/api/admin/order/:id/status', requireAdmin, async (req, res) => {
    const { status } = req.body;
    const s = parseInt(status);
    if (![1,2,3,4,5].includes(s)) return res.status(400).json({ error: 'Status must be 1-5' });
    try {
        await dbQuery('UPDATE orders SET status=? WHERE id=?', [s, req.params.id]);
        console.log(`[Admin] Order ${req.params.id} → status ${s}`);
        res.json({ success: true });
    } catch (err) { res.status(500).json({ error: 'Could not update order' }); }
});

// ─── USER CONTEXT (for chatbot personalisation) ────────────────────────────────
// GET /api/user/context  — returns orders + name for the logged-in user
app.get('/api/user/context', authenticate, async (req, res) => {
    try {
        const [orders] = await dbQuery(
            'SELECT id, status, total, order_date, eta FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 10',
            [req.user.id]
        );
        res.json({ user: { id: req.user.id, name: req.user.name, email: req.user.email, role: req.user.role }, orders });
    } catch (err) { res.status(500).json({ error: 'Could not fetch context' }); }
});

// ─── START SERVER ─────────────────────────────────────────────────────────────
ensureSchema()
    .then(() => {
        app.listen(port, () => console.log(`✅ ShopMind server running at http://localhost:${port}`));
    })
    .catch(err => {
        console.error('❌ Failed to initialize DB schema:', err.message);
        process.exit(1);
    });

