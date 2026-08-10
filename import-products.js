const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const db = new Database('./data/neskar.db');

// Read from main.js instead of JSON files
const mainJs = fs.readFileSync(path.join(__dirname, '..', 'js', 'main.js'), 'utf8');
const match = mainJs.match(/const products = (\[[\s\S]*?\]);/);

if (!match) {
    console.error('❌ Could not find products in main.js');
    process.exit(1);
}

const products = eval(match[1]);
console.log(`📦 Found ${products.length} products in main.js`);

// Clear and import
db.prepare('DELETE FROM products').run();
const insert = db.prepare(`
    INSERT INTO products (name, category, description, price, image, featured, available)
    VALUES (?, ?, ?, ?, ?, ?, ?)
`);

let count = 0;
for (const p of products) {
    insert.run(p.name, p.category, p.description || '', p.price || 0, p.image || '', p.featured || 0, 1);
    count++;
}

console.log(`✅ Imported ${count} products`);
const result = db.prepare('SELECT COUNT(*) as count FROM products').get();
console.log(`📊 Database now has ${result.count} products`);