# BookHaven

Online bookstore built with Node.js, Express.js, EJS and MySQL.

## Implemented features
- Home page, book catalogue and product details
- Category browsing and search
- Customer registration, login and logout
- bcryptjs password hashing (12 rounds)
- Shopping cart: add, update quantity and remove
- Cash on Delivery checkout
- Order and order-item creation using a database transaction
- Stock reduction and cart clearing after successful order placement
- My Account profile update and order history

## Setup
1. Install Node.js and MySQL Server 8.0 or later.
2. Run `bookhaven_schema.sql` in MySQL Workbench.
3. Open this folder in VS Code and run `npm install`.
4. Create a `.env` file in the project root with your own local values:

```env
DB_HOST=localhost
DB_USER=your_mysql_username
DB_PASSWORD=your_mysql_password
DB_NAME=bookhaven_db
SESSION_SECRET=replace_with_a_long_random_secret
PORT=3000
```

5. Start with `npm run dev` (or `npm start`).
6. Open http://localhost:3000.

## Structure
- `server.js` — Express setup and routes
- `config/db.js` — MySQL connection pool
- `views/` — EJS templates and partials
- `public/css/` — stylesheet
- `public/images/` — book covers

## Security
Passwords are hashed with bcryptjs. Database queries use parameter placeholders. Session cookies are configured as httpOnly with a one-hour maximum age. Before public deployment, add HTTPS, a persistent session store, CSRF protection and comprehensive route validation.

## Scope notes
The database contains coupons, reviews and wishlist tables, but the current application does not implement complete coupon redemption, review submission, wishlist or admin workflows. Checkout currently uses Cash on Delivery without coupon application. The account page does not include password changes.

Do not commit `.env`, customer records, password hashes or `node_modules` to GitHub. This package excludes `.env` and `node_modules`; run `npm install` to restore dependencies.
