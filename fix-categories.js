// ============================================================
// FIX CATEGORIES - Standardize all categories
// ============================================================

const Database = require('better-sqlite3');
const path = require('path');

// Connect to database
const db = new Database('./data/neskar.db');

console.log('========================================');
console.log('🔄 FIXING PRODUCT CATEGORIES');
console.log('========================================\n');

// Show current categories before fixing
console.log('📊 Current categories in database:');
const before = db.prepare("SELECT category, COUNT(*) as count FROM products GROUP BY category ORDER BY category").all();
before.forEach(row => {
    console.log(`   "${row.category}": ${row.count} products`);
});

console.log('\n🔄 Standardizing categories...\n');

// Fix 1: "Tables and Stools" → "tables-stools"
const fix1 = db.prepare("UPDATE products SET category = 'tables-stools' WHERE category = 'Tables and Stools'");
const result1 = fix1.run();
console.log(`✅ Fixed "Tables and Stools" → "tables-stools": ${result1.changes} products updated`);

// Fix 2: "Tables and Side Tables" → "tables-side" (if exists)
const fix2 = db.prepare("UPDATE products SET category = 'tables-side' WHERE category = 'Tables and Side Tables'");
const result2 = fix2.run();
if (result2.changes > 0) {
    console.log(`✅ Fixed "Tables and Side Tables" → "tables-side": ${result2.changes} products updated`);
}

// Fix 3: "Coffee Tables" → "coffee-tables"
const fix3 = db.prepare("UPDATE products SET category = 'coffee-tables' WHERE category = 'Coffee Tables'");
const result3 = fix3.run();
console.log(`✅ Fixed "Coffee Tables" → "coffee-tables": ${result3.changes} products updated`);

// Fix 4: "TV Stands" → "tv-stands" (if exists)
const fix4 = db.prepare("UPDATE products SET category = 'tv-stands' WHERE category = 'TV Stands'");
const result4 = fix4.run();
if (result4.changes > 0) {
    console.log(`✅ Fixed "TV Stands" → "tv-stands": ${result4.changes} products updated`);
}

// Fix 5: "Assorted" → "assorted" (if exists)
const fix5 = db.prepare("UPDATE products SET category = 'assorted' WHERE category = 'Assorted'");
const result5 = fix5.run();
if (result5.changes > 0) {
    console.log(`✅ Fixed "Assorted" → "assorted": ${result5.changes} products updated`);
}

console.log('\n📊 Categories after fixing:');
const after = db.prepare("SELECT category, COUNT(*) as count FROM products GROUP BY category ORDER BY category").all();
after.forEach(row => {
    console.log(`   "${row.category}": ${row.count} products`);
});

console.log('\n========================================');
console.log('✅ Category standardization complete!');
console.log('========================================');

// Close database
db.close();