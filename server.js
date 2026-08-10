const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 5000;

// ============================================================
// MIDDLEWARE
// ============================================================
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Get absolute path to project root
const PROJECT_ROOT = path.resolve(__dirname, '..');
console.log('📁 Project root:', PROJECT_ROOT);

// Serve static files
app.use('/images', express.static(path.join(PROJECT_ROOT, 'images')));

// ============================================================
// FILE UPLOAD CONFIGURATION
// ============================================================

// Allowed categories - loaded from database on startup
let allowedCategories = [];

// Function to load categories from database
function loadCategoriesFromDB() {
    try {
        const cats = db.prepare('SELECT name FROM categories').all();
        allowedCategories = cats.map(c => c.name);
        console.log('📂 Loaded categories from DB:', allowedCategories);
    } catch (error) {
        console.error('⚠️ Could not load categories from DB:', error.message);
        allowedCategories = [
            'beds',
            'tv-stands',
            'lockers',
            'tables-side',
            'tables-stools',
            'coffee-tables',
            'assorted'
        ];
    }
}

// Create temp upload folder
const tempDir = path.join(PROJECT_ROOT, 'uploads', 'temp');
if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
    console.log('📁 Created temp folder:', tempDir);
}

// Create category folders in images/
function ensureCategoryFolders() {
    loadCategoriesFromDB();
    allowedCategories.forEach(cat => {
        const catDir = path.join(PROJECT_ROOT, 'images', 'products', cat);
        if (!fs.existsSync(catDir)) {
            fs.mkdirSync(catDir, { recursive: true });
            console.log('📁 Created folder:', catDir);
        }
    });
}

ensureCategoryFolders();

// Multer storage - always saves to temp folder first
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, tempDir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname);
        const filename = 'upload-' + uniqueSuffix + ext;
        console.log('📄 Temp filename:', filename);
        cb(null, filename);
    }
});

// File filter - only images
const fileFilter = (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
    if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new Error('Only JPG, JPEG, PNG, WebP and GIF images are allowed.'), false);
    }
};

const upload = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: fileFilter
});

// ============================================================
// HELPER: Move image to images/ folder
// ============================================================

function moveImageToCategory(file, category) {
    // Case-insensitive check
    const categoryExists = allowedCategories.some(c => c.toLowerCase() === category.toLowerCase());
    if (!categoryExists) {
        throw new Error(`Invalid category: ${category}`);
    }

    // Find the actual category name (case-insensitive)
    const actualCategory = allowedCategories.find(c => c.toLowerCase() === category.toLowerCase()) || category;

    const categoryDir = path.join(PROJECT_ROOT, 'images', 'products', actualCategory);
    
    if (!fs.existsSync(categoryDir)) {
        fs.mkdirSync(categoryDir, { recursive: true });
    }

    const newPath = path.join(categoryDir, file.filename);
    fs.renameSync(file.path, newPath);
    console.log('📁 Moved file to images/:', newPath);

    return `images/products/${actualCategory}/${file.filename}`;
}

// ============================================================
// HELPER: Delete image file
// ============================================================

function deleteImageFile(imagePath) {
    if (!imagePath || imagePath === 'images/placeholder.jpg') {
        return false;
    }

    const fullPath = path.join(PROJECT_ROOT, imagePath);
    
    if (fs.existsSync(fullPath)) {
        try {
            fs.unlinkSync(fullPath);
            console.log('🗑️ Deleted image:', fullPath);
            return true;
        } catch (error) {
            console.error('❌ Error deleting image:', error);
            return false;
        }
    }
    return false;
}

// ============================================================
// HELPER: Move image when category changes
// ============================================================

function moveImageToNewCategory(imagePath, oldCategory, newCategory) {
    if (!imagePath || imagePath === 'images/placeholder.jpg') {
        return imagePath;
    }

    const filename = path.basename(imagePath);
    const oldFullPath = path.join(PROJECT_ROOT, imagePath);

    if (!fs.existsSync(oldFullPath)) {
        console.log('⚠️ Image file not found, skipping move:', oldFullPath);
        return imagePath;
    }

    // Case-insensitive check for new category
    const categoryExists = allowedCategories.some(c => c.toLowerCase() === newCategory.toLowerCase());
    if (!categoryExists) {
        console.log('⚠️ New category not found:', newCategory);
        return imagePath;
    }

    const actualNewCategory = allowedCategories.find(c => c.toLowerCase() === newCategory.toLowerCase()) || newCategory;

    const newCategoryDir = path.join(PROJECT_ROOT, 'images', 'products', actualNewCategory);
    if (!fs.existsSync(newCategoryDir)) {
        fs.mkdirSync(newCategoryDir, { recursive: true });
    }

    const newFullPath = path.join(newCategoryDir, filename);
    const newImagePath = `images/products/${actualNewCategory}/${filename}`;

    try {
        fs.renameSync(oldFullPath, newFullPath);
        console.log('📁 Moved image from', oldCategory, 'to', actualNewCategory);
        return newImagePath;
    } catch (error) {
        console.error('❌ Error moving image:', error);
        return imagePath;
    }
}

// ============================================================
// IMAGE UPLOAD ENDPOINT
// ============================================================

app.post('/api/upload', upload.single('image'), (req, res) => {
    let tempFilePath = null;

    try {
        console.log('📤 Upload request received');
        console.log('📤 Body:', req.body);
        console.log('📤 File:', req.file);

        if (!req.file) {
            console.log('❌ No file uploaded');
            return res.status(400).json({ error: 'No file uploaded' });
        }

        tempFilePath = req.file.path;

        let category = req.body.category || 'assorted';
        category = category.toLowerCase().replace(/[^a-z0-9-]/g, '-');

        console.log('📁 Category from body:', req.body.category);
        console.log('📁 Normalized category:', category);

        // Case-insensitive category check
        const categoryExists = allowedCategories.some(c => c.toLowerCase() === category.toLowerCase());
        if (!categoryExists) {
            console.log('❌ Invalid category:', category);
            if (fs.existsSync(tempFilePath)) {
                fs.unlinkSync(tempFilePath);
            }
            return res.status(400).json({
                error: `Invalid category. Allowed: ${allowedCategories.join(', ')}`
            });
        }

        // Use the actual category name from allowedCategories
        const actualCategory = allowedCategories.find(c => c.toLowerCase() === category.toLowerCase()) || category;

        const imagePath = moveImageToCategory(req.file, actualCategory);

        console.log('✅ File saved successfully!');
        console.log('🌐 Web path:', imagePath);

        res.json({
            success: true,
            message: 'File uploaded successfully',
            imagePath: imagePath,
            filename: req.file.filename,
            category: actualCategory
        });

    } catch (error) {
        console.error('❌ Upload error:', error);

        if (tempFilePath && fs.existsSync(tempFilePath)) {
            try {
                fs.unlinkSync(tempFilePath);
                console.log('🧹 Cleaned up temp file:', tempFilePath);
            } catch (cleanupError) {
                console.error('❌ Cleanup error:', cleanupError);
            }
        }

        res.status(500).json({ error: error.message });
    }
});

// ============================================================
// PRODUCT ROUTES
// ============================================================

app.get('/api/products', (req, res) => {
    try {
        const products = db.prepare('SELECT * FROM products ORDER BY name ASC').all();
        res.json(products);
    } catch (error) {
        console.error('Error fetching products:', error);
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/products/:id', (req, res) => {
    try {
        const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
        if (!product) {
            return res.status(404).json({ error: 'Product not found' });
        }
        res.json(product);
    } catch (error) {
        console.error('Error fetching product:', error);
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/products', (req, res) => {
    try {
        const { name, category, description, price, image, featured, available } = req.body;

        const stmt = db.prepare(`
            INSERT INTO products (name, category, description, price, image, featured, available)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `);

        const result = stmt.run(
            name,
            category,
            description || '',
            price || null,
            image || 'images/placeholder.jpg',
            featured ? 1 : 0,
            available !== undefined ? (available ? 1 : 0) : 1
        );

        const newProduct = db.prepare('SELECT * FROM products WHERE id = ?').get(result.lastInsertRowid);
        res.status(201).json(newProduct);
    } catch (error) {
        console.error('Error adding product:', error);
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/products/:id', (req, res) => {
    try {
        const { id } = req.params;
        const { name, category, description, price, image, featured, available } = req.body;

        const currentProduct = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
        if (!currentProduct) {
            return res.status(404).json({ error: 'Product not found' });
        }

        let finalImage = image || currentProduct.image || 'images/placeholder.jpg';

        if (category && category !== currentProduct.category) {
            const oldCategory = currentProduct.category;
            const imagePath = currentProduct.image;
            
            if (imagePath && imagePath !== 'images/placeholder.jpg') {
                const newImagePath = moveImageToNewCategory(imagePath, oldCategory, category);
                if (newImagePath !== imagePath) {
                    finalImage = newImagePath;
                }
            }
        }

        if (image && image !== currentProduct.image) {
            if (currentProduct.image && currentProduct.image !== 'images/placeholder.jpg') {
                deleteImageFile(currentProduct.image);
            }
            finalImage = image;
        }

        const stmt = db.prepare(`
            UPDATE products
            SET name = ?, category = ?, description = ?, price = ?, image = ?, featured = ?, available = ?
            WHERE id = ?
        `);

        const result = stmt.run(
            name,
            category,
            description || '',
            price || null,
            finalImage || 'images/placeholder.jpg',
            featured ? 1 : 0,
            available !== undefined ? (available ? 1 : 0) : 1,
            id
        );

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Product not found' });
        }

        const updatedProduct = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
        res.json(updatedProduct);
    } catch (error) {
        console.error('Error updating product:', error);
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/products/:id', (req, res) => {
    try {
        const { id } = req.params;

        const product = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
        if (!product) {
            return res.status(404).json({ error: 'Product not found' });
        }

        if (product.image && product.image !== 'images/placeholder.jpg') {
            deleteImageFile(product.image);
        }

        const stmt = db.prepare('DELETE FROM products WHERE id = ?');
        const result = stmt.run(id);

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Product not found' });
        }

        res.json({ message: 'Product deleted successfully' });
    } catch (error) {
        console.error('Error deleting product:', error);
        res.status(500).json({ error: error.message });
    }
});

// ============================================================
// CATEGORY ROUTES
// ============================================================

app.get('/api/categories', (req, res) => {
    try {
        const categories = db.prepare('SELECT * FROM categories ORDER BY name ASC').all();
        res.json(categories);
    } catch (error) {
        console.error('Error fetching categories:', error);
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/categories/:category/products', (req, res) => {
    try {
        const { category } = req.params;
        
        const catExists = db.prepare('SELECT id FROM categories WHERE name = ? OR slug = ?').get(category, category);
        if (!catExists) {
            return res.status(404).json({ 
                error: `Category "${category}" not found` 
            });
        }

        const products = db.prepare(
            'SELECT * FROM products WHERE category = ? ORDER BY name ASC'
        ).all(category);
        res.json(products);
    } catch (error) {
        console.error('Error fetching products by category:', error);
        res.status(500).json({ error: error.message });
    }
});

// POST - Add category
app.post('/api/categories', (req, res) => {
    try {
        const { name, slug, display_name, description } = req.body;

        if (!name || !name.trim()) {
            return res.status(400).json({
                error: 'Category name is required'
            });
        }

        const normalizedName = name
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');

        const normalizedSlug = (slug || normalizedName)
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');

        if (!normalizedSlug) {
            return res.status(400).json({
                error: 'Could not generate a valid category slug'
            });
        }

        const existingCategory = db.prepare(`
            SELECT id FROM categories WHERE slug = ? OR name = ?
        `).get(normalizedSlug, name.trim());

        if (existingCategory) {
            return res.status(409).json({
                error: 'A category with this name already exists'
            });
        }

        const finalDisplayName = display_name && display_name.trim()
            ? display_name.trim()
            : name.trim();

        const catDir = path.join(PROJECT_ROOT, 'images', 'products', normalizedSlug);
        if (!fs.existsSync(catDir)) {
            fs.mkdirSync(catDir, { recursive: true });
            console.log('📁 Created category folder:', catDir);
        }

        if (!allowedCategories.includes(normalizedSlug)) {
            allowedCategories.push(normalizedSlug);
        }

        const stmt = db.prepare(`
            INSERT INTO categories (name, slug, display_name, description)
            VALUES (?, ?, ?, ?)
        `);

        const result = stmt.run(
            name.trim(),
            normalizedSlug,
            finalDisplayName,
            description && description.trim() ? description.trim() : null
        );

        const newCategory = db.prepare(`
            SELECT * FROM categories WHERE id = ?
        `).get(result.lastInsertRowid);

        console.log('✅ Category created:', newCategory);

        res.status(201).json(newCategory);

    } catch (error) {
        console.error('❌ Error adding category:', error);
        res.status(500).json({
            error: error.message
        });
    }
});

// PUT - Update category
app.put('/api/categories/:name', (req, res) => {
    try {
        const oldName = req.params.name;

        const { name, slug, display_name, description } = req.body;

        const currentCategory = db.prepare(`
            SELECT * FROM categories WHERE name = ? OR slug = ?
        `).get(oldName, oldName);

        if (!currentCategory) {
            return res.status(404).json({
                error: 'Category not found'
            });
        }

        const finalName = name && name.trim()
            ? name.trim()
            : currentCategory.name;

        const generatedSlug = finalName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');

        const finalSlug = slug && slug.trim()
            ? slug.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
            : generatedSlug;

        const finalDisplayName = display_name && display_name.trim()
            ? display_name.trim()
            : finalName;

        const duplicate = db.prepare(`
            SELECT id FROM categories WHERE slug = ? AND id != ?
        `).get(finalSlug, currentCategory.id);

        if (duplicate) {
            return res.status(409).json({
                error: 'Another category already uses this slug'
            });
        }

        if (currentCategory.slug && currentCategory.slug !== finalSlug) {
            const oldDir = path.join(PROJECT_ROOT, 'images', 'products', currentCategory.slug);
            const newDir = path.join(PROJECT_ROOT, 'images', 'products', finalSlug);

            if (fs.existsSync(oldDir)) {
                if (!fs.existsSync(newDir)) {
                    fs.renameSync(oldDir, newDir);
                    console.log(`📁 Renamed category folder: ${currentCategory.slug} → ${finalSlug}`);
                }
            } else if (!fs.existsSync(newDir)) {
                fs.mkdirSync(newDir, { recursive: true });
            }
        }

        const categoryDir = path.join(PROJECT_ROOT, 'images', 'products', finalSlug);
        if (!fs.existsSync(categoryDir)) {
            fs.mkdirSync(categoryDir, { recursive: true });
        }

        if (currentCategory.slug && currentCategory.slug !== finalSlug) {
            db.prepare(`
                UPDATE products SET category = ? WHERE category = ?
            `).run(finalSlug, currentCategory.slug);
        }

        const stmt = db.prepare(`
            UPDATE categories
            SET name = ?, slug = ?, display_name = ?, description = ?
            WHERE id = ?
        `);

        stmt.run(
            finalName,
            finalSlug,
            finalDisplayName,
            description && description.trim() ? description.trim() : null,
            currentCategory.id
        );

        if (!allowedCategories.includes(finalSlug)) {
            allowedCategories.push(finalSlug);
        }

        const updatedCategory = db.prepare(`
            SELECT * FROM categories WHERE id = ?
        `).get(currentCategory.id);

        console.log('✅ Category updated:', updatedCategory);

        res.json(updatedCategory);

    } catch (error) {
        console.error('❌ Error updating category:', error);
        res.status(500).json({
            error: error.message
        });
    }
});

// DELETE - Delete category
app.delete('/api/categories/:name', (req, res) => {
    try {
        const { name } = req.params;
        
        const category = db.prepare('SELECT * FROM categories WHERE name = ? OR slug = ?').get(name, name);
        if (!category) {
            return res.status(404).json({ error: 'Category not found' });
        }

        const products = db.prepare('SELECT COUNT(*) as count FROM products WHERE category = ?').get(category.slug);
        if (products.count > 0) {
            return res.status(400).json({ 
                error: `Cannot delete category "${category.display_name || category.name}". It has ${products.count} products.` 
            });
        }

        const index = allowedCategories.indexOf(category.slug);
        if (index > -1) {
            allowedCategories.splice(index, 1);
        }

        const catDir = path.join(PROJECT_ROOT, 'images', 'products', category.slug);
        if (fs.existsSync(catDir)) {
            const files = fs.readdirSync(catDir);
            if (files.length === 0) {
                fs.rmdirSync(catDir);
                console.log('🗑️ Removed empty category folder:', catDir);
            }
        }

        const stmt = db.prepare('DELETE FROM categories WHERE id = ?');
        const result = stmt.run(category.id);

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Category not found' });
        }

        res.json({ message: 'Category deleted successfully' });
    } catch (error) {
        console.error('Error deleting category:', error);
        res.status(500).json({ error: error.message });
    }
});

// ============================================================
// HEALTH CHECK
// ============================================================

app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
});

// ============================================================
// START SERVER
// ============================================================

app.listen(PORT, () => {
    loadCategoriesFromDB();
    
    console.log(`✅ NESKAR API Server running on http://localhost:${PORT}`);
    console.log('📦 API endpoints:');
    console.log('   GET    /api/products');
    console.log('   GET    /api/products/:id');
    console.log('   POST   /api/products');
    console.log('   PUT    /api/products/:id');
    console.log('   DELETE /api/products/:id');
    console.log('   GET    /api/categories');
    console.log('   GET    /api/categories/:category/products');
    console.log('   POST   /api/categories');
    console.log('   PUT    /api/categories/:name');
    console.log('   DELETE /api/categories/:name');
    console.log('   POST   /api/upload  (Image upload)');
    console.log('   GET    /api/health');
    console.log('');
    console.log('📁 Upload folders:');
    console.log(`   Temp: ${tempDir}`);
    console.log(`   Products: ${path.join(PROJECT_ROOT, 'images', 'products')}`);
    console.log(`   Categories: ${allowedCategories.join(', ')}`);
});