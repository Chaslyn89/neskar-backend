// =========================================================
// DATABASE SETUP - SQLite
// =========================================================

const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

// Ensure data directory exists
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir);
}

// Connect to database (creates file if it doesn't exist)
const dbPath = path.join(dataDir, 'neskar.db');
const db = new Database(dbPath);

// =========================================================
// CREATE TABLES
// =========================================================

// Products table
db.exec(`
    CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        description TEXT,
        price REAL,
        image TEXT,
        featured BOOLEAN DEFAULT 0,
        available BOOLEAN DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
`);

// Categories table
db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        slug TEXT NOT NULL UNIQUE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
`);

// =========================================================
// INSERT CATEGORIES (if not already present)
// =========================================================

const categories = [
    { name: 'Beds', slug: 'beds' },
    { name: 'TV Stands', slug: 'tv-stands' },
    { name: 'Lockers', slug: 'lockers' },
    { name: 'Tables and Side Tables', slug: 'tables-side' },
    { name: 'Tables and Stools', slug: 'tables-stools' },
    { name: 'Coffee Tables', slug: 'coffee-tables' },
    { name: 'Assorted', slug: 'assorted' }
];

const insertCategory = db.prepare(`
    INSERT OR IGNORE INTO categories (name, slug) VALUES (?, ?)
`);

for (const cat of categories) {
    insertCategory.run(cat.name, cat.slug);
}

// =========================================================
// INSERT SAMPLE PRODUCTS (if no products exist)
// =========================================================

const countProducts = db.prepare('SELECT COUNT(*) as count FROM products').get();

if (countProducts.count === 0) {
    const sampleProducts = [
        {
            name: 'Wooden Bed',
            category: 'Beds',
            description: 'Quality wooden furniture for your bedroom.',
            price: 8000,
            image: '/images/products/beds/bed-1.jpg',
            featured: 0,
            available: 1
        },
        {
            name: 'Classic Wooden Bed',
            category: 'Beds',
            description: 'Quality wooden furniture for your bedroom.',
            price: 8000,
            image: '/images/products/beds/bed-2.jpg',
            featured: 0,
            available: 1
        },
        {
            name: 'Modern TV Stand',
            category: 'TV Stands',
            description: 'Quality wooden furniture for your living space.',
            price: null,
            image: '/images/products/tv-stands/tv-1.jpg',
            featured: 0,
            available: 1
        }
    ];

    const insertProduct = db.prepare(`
        INSERT INTO products (name, category, description, price, image, featured, available)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    for (const p of sampleProducts) {
        insertProduct.run(
            p.name,
            p.category,
            p.description,
            p.price,
            p.image,
            p.featured,
            p.available
        );
    }

    console.log('✅ Sample products inserted');
}

console.log('✅ Database setup complete!');
console.log(`📁 Database location: ${dbPath}`);

// Export database connection
module.exports = db;