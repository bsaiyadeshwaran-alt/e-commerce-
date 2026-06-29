# E-Commerce Web Application

Basic online store with product catalog, cart checkout, user login, role-based access, backend REST APIs, product management, order tracking, and persistent data storage.

## Run

```bash
npm start
```

Open:

```text
http://localhost:3000
```

## Demo Accounts

```text
Admin: admin@store.com / admin123
User:  user@store.com / user123
```

## Features

- Product catalog with search and category filtering
- Add to cart and checkout
- User login and registration
- Role-based access for Admin and User
- Admin product create, update, and delete
- Admin order status updates
- User order tracking
- REST APIs for products, orders, authentication, and dashboard stats
- Persistent local JSON database at `data/db.json`
- PostgreSQL and MySQL schema files in `schemas/`

## Tech Stack

- Frontend: HTML5, CSS3, vanilla JavaScript SPA
- Backend: Node.js REST API
- Authentication: Signed JWT-style token using Node `crypto`
- Database: Local JSON persistence for demo; PostgreSQL/MySQL schema included

## API Routes

```text
POST /api/auth/login
POST /api/auth/register
GET  /api/auth/me

GET    /api/products
GET    /api/products/:id
POST   /api/products          Admin only
PUT    /api/products/:id      Admin only
DELETE /api/products/:id      Admin only

POST /api/orders              User/Admin
GET  /api/orders              User sees own orders, Admin sees all
PUT  /api/orders/:id/status   Admin only

GET /api/dashboard            User/Admin
```

## Database Upgrade Path

The app is runnable without dependency installation by using `data/db.json`. For a production version:

1. Create PostgreSQL or MySQL tables using the files in `schemas/`.
2. Replace `readDb()` and `writeDb()` in `server.js` with database queries.
3. Keep the same API response shapes so the frontend does not need major changes.

Recommended production stack:

```text
React.js frontend
Node.js + Express.js backend
PostgreSQL database
JWT authentication
Docker deployment
```
