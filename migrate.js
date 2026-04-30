/**
 * ShopMind AI — Database Migration Script
 * Run: node migrate.js
 * Creates all tables, adds missing columns, seeds initial data
 */

const mysql = require('mysql2/promise');
require('dotenv').config();

const DB_CONFIG = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'shopmind_db',
};

async function migrate() {
    console.log('\n🚀 ShopMind AI — Database Migration\n');
    let conn;

    try {
        // Connect (without selecting DB first, so we can CREATE it if needed)
        conn = await mysql.createConnection({
            host: DB_CONFIG.host,
            user: DB_CONFIG.user,
            password: DB_CONFIG.password,
        });

        // Create DB
        await conn.query(`CREATE DATABASE IF NOT EXISTS ${DB_CONFIG.database} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
        await conn.query(`USE ${DB_CONFIG.database}`);
        console.log(`✅ Database "${DB_CONFIG.database}" ready`);

        // ── USERS TABLE ──────────────────────────────────────────────────────
        await conn.query(`
            CREATE TABLE IF NOT EXISTS users (
                id VARCHAR(50) PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                email VARCHAR(255) UNIQUE NOT NULL,
                password_hash VARCHAR(255) NOT NULL,
                role ENUM('customer','admin') DEFAULT 'customer',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        `);
        console.log('✅ users table ready');

        // ── PRODUCTS TABLE ───────────────────────────────────────────────────
        await conn.query(`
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
        console.log('✅ products table ready');

        // Add stock column if missing
        const [productCols] = await conn.query('SHOW COLUMNS FROM products');
        const productColNames = productCols.map(c => c.Field);
        if (!productColNames.includes('stock')) {
            await conn.query('ALTER TABLE products ADD COLUMN stock INT DEFAULT 100');
            console.log('   → Added products.stock column');
        }

        // ── ORDERS TABLE ─────────────────────────────────────────────────────
        await conn.query(`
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
        console.log('✅ orders table ready');

        // Add missing columns to existing orders table
        const [orderCols] = await conn.query('SHOW COLUMNS FROM orders');
        const orderColNames = orderCols.map(c => c.Field);
        if (!orderColNames.includes('user_id')) {
            await conn.query('ALTER TABLE orders ADD COLUMN user_id VARCHAR(50) DEFAULT NULL');
            console.log('   → Added orders.user_id column');
        }
        if (!orderColNames.includes('coupon_code')) {
            await conn.query('ALTER TABLE orders ADD COLUMN coupon_code VARCHAR(50) DEFAULT NULL');
            console.log('   → Added orders.coupon_code column');
        }

        // ── ORDER ITEMS TABLE ────────────────────────────────────────────────
        await conn.query(`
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
        console.log('✅ order_items table ready');

        // Add missing columns to order_items
        const [oiCols] = await conn.query('SHOW COLUMNS FROM order_items');
        const oiColNames = oiCols.map(c => c.Field);
        if (!oiColNames.includes('emoji')) {
            await conn.query('ALTER TABLE order_items ADD COLUMN emoji VARCHAR(20) DEFAULT NULL');
            console.log('   → Added order_items.emoji column');
        }
        if (!oiColNames.includes('product_id')) {
            await conn.query('ALTER TABLE order_items ADD COLUMN product_id INT DEFAULT NULL');
            console.log('   → Added order_items.product_id column');
        }

        // ── CHAT HISTORY TABLE ───────────────────────────────────────────────
        await conn.query(`
            CREATE TABLE IF NOT EXISTS chat_history (
                id INT AUTO_INCREMENT PRIMARY KEY,
                session_id VARCHAR(255),
                user_id VARCHAR(50) DEFAULT NULL,
                role ENUM('user','model','system'),
                message TEXT,
                timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        `);
        console.log('✅ chat_history table ready');

        // Add user_id to chat_history if missing
        const [chCols] = await conn.query('SHOW COLUMNS FROM chat_history');
        const chColNames = chCols.map(c => c.Field);
        if (!chColNames.includes('user_id')) {
            await conn.query('ALTER TABLE chat_history ADD COLUMN user_id VARCHAR(50) DEFAULT NULL');
            console.log('   → Added chat_history.user_id column');
        }

        // ── SEED PRODUCTS ────────────────────────────────────────────────────
        const [[{ pc }]] = await conn.query('SELECT COUNT(*) as pc FROM products');
        if (parseInt(pc) === 0) {
            await conn.query(`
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
            console.log('✅ 12 products seeded');
        } else {
            console.log(`ℹ️  Products: ${pc} rows (skipping seed)`);
        }

        // ── SEED ORDERS ──────────────────────────────────────────────────────
        const [[{ oc }]] = await conn.query('SELECT COUNT(*) as oc FROM orders');
        if (parseInt(oc) === 0) {
            await conn.query(`
                INSERT INTO orders (id,total,status,order_date,eta) VALUES
                ('ORD-7823',199.98,3,'2025-03-22','2025-03-29'),
                ('ORD-7651',79.99,4,'2025-03-18','2025-03-25'),
                ('ORD-7442',154.98,5,'2025-03-10','2025-03-16'),
                ('ORD-7201',89.99,2,'2025-03-25','2025-04-01'),
                ('ORD-7099',84.98,1,'2025-03-27','2025-04-03')
            `);
            console.log('✅ 5 demo orders seeded');
        } else {
            console.log(`ℹ️  Orders: ${oc} rows (skipping seed)`);
        }

        // ── FINAL CHECK ──────────────────────────────────────────────────────
        console.log('\n📊 Final table counts:');
        const tableList = ['users', 'products', 'orders', 'order_items', 'chat_history'];
        for (const t of tableList) {
            const [[{ n }]] = await conn.query(`SELECT COUNT(*) as n FROM ${t}`);
            console.log(`   ${t}: ${n} rows`);
        }

        console.log('\n✅ Migration complete! Database is fully ready.\n');
    } catch (err) {
        console.error('\n❌ Migration failed:', err.message);
        process.exit(1);
    } finally {
        if (conn) await conn.end();
    }
}

migrate();
