-- ShopMind AI — Database Schema
CREATE DATABASE IF NOT EXISTS shopmind_db;
USE shopmind_db;

-- Users table (customers + admins)
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('customer', 'admin', 'salesman', 'delivery') DEFAULT 'customer',
    account_status ENUM('active', 'pending', 'rejected') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Products table
CREATE TABLE IF NOT EXISTS products (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(100),
    emoji VARCHAR(10),
    price DECIMAL(10, 2),
    original_price DECIMAL(10, 2),
    rating DECIMAL(3, 1),
    reviews INT,
    badge VARCHAR(50),
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Orders table
CREATE TABLE IF NOT EXISTS orders (
    id VARCHAR(50) PRIMARY KEY,
    user_id VARCHAR(50),
    total DECIMAL(10, 2),
    status INT DEFAULT 1, -- 1=Placed, 2=Processing, 3=Shipped, 4=Out, 5=Delivered
    order_date DATE,
    eta DATE,
    coupon_code VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Order Items table
CREATE TABLE IF NOT EXISTS order_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id VARCHAR(50),
    product_name VARCHAR(255),
    price DECIMAL(10, 2),
    quantity INT,
    FOREIGN KEY (order_id) REFERENCES orders(id)
);

-- Chat History table
CREATE TABLE IF NOT EXISTS chat_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    session_id VARCHAR(255),
    role ENUM('user', 'model', 'system'),
    message TEXT,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Seed Initial Products
INSERT INTO products (name, category, emoji, price, original_price, rating, reviews, badge, description) VALUES
('Wireless Noise-Cancelling Headphones', 'Electronics', '🎧', 149.99, 199.99, 4.8, 2341, 'sale', 'Premium over-ear headphones with 30-hour battery life and adaptive noise cancellation. Perfect for travel, work, or music.'),
('Mechanical Gaming Keyboard', 'Electronics', '⌨️', 89.99, NULL, 4.7, 1876, 'new', 'Tactile switches with anti-ghosting technology, RGB per-key lighting, and a sleek aluminum frame.'),
('Smart Fitness Tracker Pro', 'Wearables', '⌚', 79.99, 99.99, 4.6, 3120, 'sale', 'Advanced heart rate monitor, SpO2 tracking, built-in GPS, and 7-day battery. Water resistant to 50m.'),
('Ergonomic Office Chair', 'Furniture', '🪑', 349.99, 499.99, 4.9, 892, NULL, 'Adjustable lumbar support, breathable mesh back, 4D armrests, and 360-degree swivel. Supports up to 300 lbs.'),
('Portable Bluetooth Speaker', 'Electronics', '🔊', 59.99, 79.99, 4.5, 4210, 'sale', 'IPX7 waterproof rated, deep 360-degree stereo sound, 12 hours playtime on a single charge.'),
('Running Sneakers Ultra', 'Footwear', '👟', 129.99, NULL, 4.7, 1567, 'new', 'Engineered mesh upper with responsive foam sole. Lightweight at just 220g. Available in 8 colors.'),
('Stainless Steel Water Bottle', 'Kitchen', '🫙', 34.99, NULL, 4.8, 6730, NULL, 'Triple-wall vacuum insulation keeps drinks cold 24h/hot 12h. Leak-proof lid, BPA-free. 1L capacity.'),
('Laptop Stand with USB Hub', 'Electronics', '💻', 49.99, 69.99, 4.6, 2890, 'sale', 'Adjustable aluminum stand with 4-port USB hub, SD card reader, and cable management. Fits laptops 10-17 inch.'),
('Non-Stick Cookware Set', 'Kitchen', '🍳', 119.99, 159.99, 4.4, 1023, 'sale', '5-piece granite-coated non-stick cookware set. Oven safe to 450°F, dishwasher safe, PFOA free.'),
('Succulent Plant Collection', 'Home & Garden', '🌵', 24.99, NULL, 4.9, 8912, NULL, 'Set of 6 hand-picked mini succulents in ceramic pots. Easy to care for, perfect for desks and windowsills.'),
('Yoga Mat Premium', 'Sports', '🧘', 44.99, 59.99, 4.7, 3412, 'sale', '6mm thick non-slip natural rubber base with alignment lines. Includes carrying strap. 183cm x 61cm.'),
('Smart LED Desk Lamp', 'Electronics', '💡', 39.99, NULL, 4.5, 1789, 'new', 'Touch-sensitive dimmer with 5 brightness levels, 3 color temperatures, USB-A charging port, and auto-off timer.');

-- Seed Initial Orders
INSERT INTO orders (id, total, status, order_date, eta) VALUES
('ORD-7823', 199.98, 3, '2025-03-22', '2025-03-29'),
('ORD-7651', 79.99, 4, '2025-03-18', '2025-03-25'),
('ORD-7442', 154.98, 5, '2025-03-10', '2025-03-16'),
('ORD-7201', 89.99, 2, '2025-03-25', '2025-04-01'),
('ORD-7099', 84.98, 1, '2025-03-27', '2025-04-03');
