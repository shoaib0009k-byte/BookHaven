
const express = require('express');
const session = require('express-session');
const flash = require('connect-flash');
const path = require('path');
require('dotenv').config();

const db = require('./config/db');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        maxAge: 1000 * 60 * 60
    }
}));

app.use(flash());

app.get('/test-db', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT COUNT(*) AS total FROM products');
        res.send(`Database connected! Total books: ${rows[0].total}`);
    } catch (error) {
        console.error(error);
        res.status(500).send('Database connection failed.');
    }
});

app.get('/', async (req, res) => {
    try {
        const [books] = await db.query(`
            SELECT products.*, categories.name AS category_name
            FROM products
            LEFT JOIN categories
            ON products.category_id = categories.id
            ORDER BY products.id DESC
        `);

        const [categories] = await db.query(
            'SELECT * FROM categories ORDER BY name'
        );

        res.render('home', {
            title: 'BookHaven',
            books,
            categories,
            user: req.session.user || null
        });
    } catch (error) {
        console.error(error);
        res.status(500).send('Unable to load the bookstore.');
    }
});

app.get('/product/:id', async (req, res) => {
    try {
        const [products] = await db.query(`
            SELECT products.*, categories.name AS category_name
            FROM products
            LEFT JOIN categories
            ON products.category_id = categories.id
            WHERE products.id = ?
        `, [req.params.id]);

        if (products.length === 0) {
            return res.status(404).send('Book not found.');
        }

        const product = products[0];

        const [reviews] = await db.query(`
            SELECT reviews.*, users.name
            FROM reviews
            JOIN users ON reviews.user_id = users.id
            WHERE reviews.product_id = ?
            ORDER BY reviews.created_at DESC
        `, [product.id]);

        const [related] = await db.query(`
            SELECT id, name, author, price, image_url
            FROM products
            WHERE category_id = ? AND id != ?
            LIMIT 4
        `, [product.category_id, product.id]);

        res.render('product', {
            product,
            reviews,
            related,
            user: req.session.user || null
        });

    } catch (error) {
        console.error(error);
        res.status(500).send('Unable to load book details.');
    }
});

app.get('/category/:name', async (req, res) => {
    try {
        const categoryName = req.params.name;

        const [categories] = await db.query(
            'SELECT * FROM categories ORDER BY name'
        );

        const [category] = await db.query(
            'SELECT * FROM categories WHERE name = ?',
            [categoryName]
        );

        if (category.length === 0) {
            return res.status(404).send('Category not found.');
        }

        const [books] = await db.query(`
            SELECT products.*, categories.name AS category_name
            FROM products
            LEFT JOIN categories
            ON products.category_id = categories.id
            WHERE categories.name = ?
            ORDER BY products.name
        `, [categoryName]);

        res.render('listing', {
            title: categoryName + ' Books | BookHaven',
            heading: categoryName + ' Books',
            books,
            categories,
            searchTerm: '',
            user: req.session.user || null
        });

    } catch (error) {
        console.error(error);
        res.status(500).send('Unable to load category.');
    }
});


app.get('/search', async (req, res) => {
    try {
        const searchTerm = (req.query.q || '').trim();

        const [categories] = await db.query(
            'SELECT * FROM categories ORDER BY name'
        );

        let books = [];

        if (searchTerm) {
            const searchValue = `%${searchTerm}%`;

            const [results] = await db.query(`
                SELECT products.*, categories.name AS category_name
                FROM products
                LEFT JOIN categories
                ON products.category_id = categories.id
                WHERE products.name LIKE ?
                   OR products.author LIKE ?
                   OR products.description LIKE ?
                ORDER BY products.name
            `, [searchValue, searchValue, searchValue]);

            books = results;
        }

        res.render('listing', {
            title: 'Search Results | BookHaven',
            heading: 'Search Results',
            books,
            categories,
            searchTerm,
            user: req.session.user || null
        });

    } catch (error) {
        console.error(error);
        res.status(500).send('Unable to search books.');
    }
});


const bcrypt = require('bcryptjs');

app.get('/register', (req, res) => {
    res.render('register', {
        user: req.session.user || null,
        error: null
    });
});

app.post('/register', async (req, res) => {
    try {
        const { name, email, password, confirmPassword, address, phone } = req.body;

        if (!name || !email || !password || !confirmPassword || !address || !phone) {
            return res.status(400).render('register', {
                user: null,
                error: 'Please complete all fields.'
            });
        }

        if (password.length < 8) {
            return res.status(400).render('register', {
                user: null,
                error: 'Password must contain at least 8 characters.'
            });
        }

        if (password !== confirmPassword) {
            return res.status(400).render('register', {
                user: null,
                error: 'Passwords do not match.'
            });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).render('register', {
                user: null,
                error: 'Please enter a valid email address.'
            });
        }

        const cleanEmail = email.trim().toLowerCase();

        const [existing] = await db.query(
            'SELECT id FROM users WHERE email = ?',
            [cleanEmail]
        );

        if (existing.length > 0) {
            return res.status(400).render('register', {
                user: null,
                error: 'This email is already registered.'
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        await db.query(
            `INSERT INTO users (name, email, password, address, phone, role)
             VALUES (?, ?, ?, ?, ?, 'user')`,
            [name.trim(), cleanEmail, hashedPassword, address.trim(), phone.trim()]
        );

        res.redirect('/login?registered=1');

    } catch (error) {
        console.error(error);
        res.status(500).render('register', {
            user: null,
            error: 'Registration failed. Please try again.'
        });
    }
});

app.get('/login', (req, res) => {
    res.render('login', {
        user: req.session.user || null,
        error: null,
        success: req.query.registered === '1'
            ? 'Registration successful! You can now log in.'
            : null
    });
});

app.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).render('login', {
                user: null,
                error: 'Please enter your email and password.',
                success: null
            });
        }

        const cleanEmail = email.trim().toLowerCase();

        const [users] = await db.query(
            'SELECT * FROM users WHERE email = ?',
            [cleanEmail]
        );

        if (users.length === 0) {
            return res.status(401).render('login', {
                user: null,
                error: 'Invalid email or password.',
                success: null
            });
        }

        const account = users[0];

        const passwordMatches = await bcrypt.compare(
            password,
            account.password
        );

        if (!passwordMatches) {
            return res.status(401).render('login', {
                user: null,
                error: 'Invalid email or password.',
                success: null
            });
        }

        req.session.regenerate((err) => {
            if (err) {
                console.error(err);
                return res.status(500).send('Unable to start your session.');
            }

            req.session.user = {
                id: account.id,
                name: account.name,
                email: account.email,
                role: account.role
            };

            res.redirect('/');
        });

    } catch (error) {
        console.error(error);
        res.status(500).send('Login failed. Please try again.');
    }
});

app.get('/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).send('Unable to log out.');
        }

        res.clearCookie('connect.sid');
        res.redirect('/');
    });
});


app.post('/cart/add', async (req, res) => {
    try {
        if (!req.session.user) {
            return res.redirect('/login');
        }

        const userId = req.session.user.id;
        const productId = Number(req.body.product_id);
        const quantity = Number(req.body.quantity) || 1;

        if (!Number.isInteger(productId) || productId <= 0 ||
            !Number.isInteger(quantity) || quantity <= 0) {
            return res.status(400).send('Invalid book or quantity.');
        }

        const [products] = await db.query(
            'SELECT id, stock FROM products WHERE id = ?',
            [productId]
        );

        if (products.length === 0) {
            return res.status(404).send('Book not found.');
        }

        if (products[0].stock < quantity) {
            return res.status(400).send('Not enough stock available.');
        }

        const [existing] = await db.query(
            'SELECT id, quantity FROM cart_items WHERE user_id = ? AND product_id = ?',
            [userId, productId]
        );

        if (existing.length > 0) {
            const newQuantity = existing[0].quantity + quantity;

            if (newQuantity > products[0].stock) {
                return res.status(400).send('Not enough stock available.');
            }

            await db.query(
                'UPDATE cart_items SET quantity = ? WHERE id = ?',
                [newQuantity, existing[0].id]
            );
        } else {
            await db.query(
                'INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)',
                [userId, productId, quantity]
            );
        }

        res.redirect('/cart');

    } catch (error) {
        console.error(error);
        res.status(500).send('Unable to add book to cart.');
    }
});

app.get('/cart', async (req, res) => {
    try {
        if (!req.session.user) {
            return res.redirect('/login');
        }

        const userId = req.session.user.id;

        const [cartItems] = await db.query(`
            SELECT
                cart_items.id,
                cart_items.quantity,
                products.id AS product_id,
                products.name,
                products.author,
                products.price,
                products.image_url,
                products.stock
            FROM cart_items
            JOIN products
                ON cart_items.product_id = products.id
            WHERE cart_items.user_id = ?
            ORDER BY cart_items.id DESC
        `, [userId]);

        const total = cartItems.reduce((sum, item) => {
            return sum + (Number(item.price) * item.quantity);
        }, 0);

        res.render('cart', {
            title: 'Shopping Cart | BookHaven',
            cartItems,
            total,
            user: req.session.user
        });

    } catch (error) {
        console.error(error);
        res.status(500).send('Unable to load shopping cart.');
    }
});

app.post('/cart/update', async (req, res) => {
    try {
        if (!req.session.user) {
            return res.redirect('/login');
        }

        const userId = req.session.user.id;
        const cartId = Number(req.body.cart_id);
        const quantity = Number(req.body.quantity);

        if (!Number.isInteger(cartId) || cartId <= 0 ||
            !Number.isInteger(quantity) || quantity <= 0) {
            return res.status(400).send('Invalid cart item or quantity.');
        }

        const [items] = await db.query(`
            SELECT cart_items.id, products.stock
            FROM cart_items
            JOIN products ON cart_items.product_id = products.id
            WHERE cart_items.id = ? AND cart_items.user_id = ?
        `, [cartId, userId]);

        if (items.length === 0) {
            return res.status(404).send('Cart item not found.');
        }

        if (quantity > items[0].stock) {
            return res.status(400).send('Requested quantity exceeds available stock.');
        }

        await db.query(
            'UPDATE cart_items SET quantity = ? WHERE id = ? AND user_id = ?',
            [quantity, cartId, userId]
        );

        res.redirect('/cart');

    } catch (error) {
        console.error(error);
        res.status(500).send('Unable to update cart quantity.');
    }
});

app.post('/cart/remove', async (req, res) => {
    try {
        if (!req.session.user) {
            return res.redirect('/login');
        }

        const userId = req.session.user.id;
        const cartId = Number(req.body.cart_id);

        if (!Number.isInteger(cartId) || cartId <= 0) {
            return res.status(400).send('Invalid cart item.');
        }

        await db.query(
            'DELETE FROM cart_items WHERE id = ? AND user_id = ?',
            [cartId, userId]
        );

        res.redirect('/cart');

    } catch (error) {
        console.error(error);
        res.status(500).send('Unable to remove book from cart.');
    }
});

app.get('/checkout', async (req, res) => {
    try {
        if (!req.session.user) {
            return res.redirect('/login');
        }

        const [cartItems] = await db.query(`
            SELECT cart_items.quantity, products.name, products.price
            FROM cart_items
            JOIN products ON cart_items.product_id = products.id
            WHERE cart_items.user_id = ?
        `, [req.session.user.id]);

        if (cartItems.length === 0) {
            return res.redirect('/cart');
        }

        const total = cartItems.reduce((sum, item) => {
            return sum + Number(item.price) * item.quantity;
        }, 0);

        res.render('checkout', {
            title: 'Checkout | BookHaven',
            cartItems,
            total,
            user: req.session.user
        });

    } catch (error) {
        console.error(error);
        res.status(500).send('Unable to load checkout.');
    }
});


app.post('/checkout', async (req, res) => {
    if (!req.session.user) {
        return res.redirect('/login');
    }

    const userId = req.session.user.id;
    const address = req.body.shipping_address.trim();
    const phone = req.body.phone.trim();

    if (!address || !phone) {
        return res.status(400).send('Please enter your address and phone number.');
    }

    let connection;

    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [cartItems] = await connection.query(`
            SELECT cart_items.product_id, cart_items.quantity,
                   products.name, products.price, products.stock
            FROM cart_items
            JOIN products ON cart_items.product_id = products.id
            WHERE cart_items.user_id = ?
        `, [userId]);

        if (cartItems.length === 0) {
            await connection.rollback();
            return res.redirect('/cart');
        }

        for (const item of cartItems) {
            if (item.quantity > item.stock) {
                throw new Error(`Not enough stock for ${item.name}.`);
            }
        }

        const total = cartItems.reduce((sum, item) => {
            return sum + Number(item.price) * item.quantity;
        }, 0);

        const [orderResult] = await connection.query(`
            INSERT INTO orders
            (user_id, total_amount, discount_amount, shipping_address, phone, payment_method)
            VALUES (?, ?, 0.00, ?, ?, 'Cash on Delivery')
        `, [userId, total, address, phone]);

        const orderId = orderResult.insertId;

        for (const item of cartItems) {
            await connection.query(`
                INSERT INTO order_items
                (order_id, product_id, product_name, quantity, price)
                VALUES (?, ?, ?, ?, ?)
            `, [
                orderId,
                item.product_id,
                item.name,
                item.quantity,
                item.price
            ]);

            await connection.query(
                'UPDATE products SET stock = stock - ? WHERE id = ?',
                [item.quantity, item.product_id]
            );
        }

        await connection.query(
            'DELETE FROM cart_items WHERE user_id = ?',
            [userId]
        );

        await connection.commit();

        res.render('order-success', {
            title: 'Order Placed | BookHaven',
            orderId,
            total,
            user: req.session.user
        });

    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error(error);
        res.status(500).send(error.message || 'Unable to place order.');

    } finally {
        if (connection) {
            connection.release();
        }
    }
});

// Display My Account page
app.get('/account', async (req, res) => {
    try {
        if (!req.session.user) {
            return res.redirect('/login');
        }

        const userId = req.session.user.id;

        const [users] = await db.query(
            'SELECT id, name, email, phone, address FROM users WHERE id = ?',
            [userId]
        );

        if (users.length === 0) {
            return res.redirect('/logout');
        }

        const [orders] = await db.query(`
            SELECT id, total_amount, status, created_at
            FROM orders
            WHERE user_id = ?
            ORDER BY created_at DESC
        `, [userId]);

        res.render('account', {
            title: 'My Account | BookHaven',
            account: users[0],
            orders,
            user: req.session.user
        });

    } catch (error) {
        console.error(error);
        res.status(500).send('Unable to load account.');
    }
});

app.post('/account/update', async (req, res) => {
    try {
        if (!req.session.user) {
            return res.redirect('/login');
        }

        const { name, phone, address } = req.body;

        if (!name.trim() || !phone.trim() || !address.trim()) {
            return res.status(400).send('Please complete all fields.');
        }

        await db.query(
            'UPDATE users SET name = ?, phone = ?, address = ? WHERE id = ?',
            [name.trim(), phone.trim(), address.trim(), req.session.user.id]
        );

        req.session.user.name = name.trim();

        res.redirect('/account');

    } catch (error) {
        console.error(error);
        res.status(500).send('Unable to update account.');
    }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`BookHaven running at http://localhost:${PORT}`);
});
