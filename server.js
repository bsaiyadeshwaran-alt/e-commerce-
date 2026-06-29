const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || "change-this-secret-before-production";
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DB_FILE = path.join(ROOT, "data", "db.json");

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg"
};

function now() {
  return new Date().toISOString();
}

function id(prefix) {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

function base64url(input) {
  return Buffer.from(input).toString("base64url");
}

function sign(data) {
  return crypto.createHmac("sha256", JWT_SECRET).update(data).digest("base64url");
}

function createToken(payload) {
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = base64url(JSON.stringify({ ...payload, exp: Date.now() + 1000 * 60 * 60 * 8 }));
  return `${header}.${body}.${sign(`${header}.${body}`)}`;
}

function verifyToken(token) {
  if (!token || !token.includes(".")) return null;
  const [header, body, signature] = token.split(".");
  if (sign(`${header}.${body}`) !== signature) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 32, "sha256").toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt] = stored.split(":");
  return hashPassword(password, salt) === stored;
}

function applyCoupon(amount, code, db) {
  const normalized = String(code || "").trim().toUpperCase();
  if (!normalized) return { discount: 0, total: amount, coupon: null };

  const coupon = (db.coupons || []).find(item => item.active && item.code.toUpperCase() === normalized);
  if (!coupon) return { discount: 0, total: amount, coupon: null };
  if (amount < (coupon.minAmount || 0)) return { discount: 0, total: amount, coupon: null };

  const discount = coupon.type === "percent"
    ? Math.round(amount * (coupon.value / 100))
    : Math.min(coupon.value, amount);

  return {
    discount,
    total: Math.max(0, amount - discount),
    coupon: { id: coupon.id, code: coupon.code, type: coupon.type, value: coupon.value }
  };
}

function seedDb() {
  return {
    users: [
      {
        id: "usr_admin",
        name: "Store Admin",
        email: "admin@store.com",
        role: "admin",
        passwordHash: hashPassword("admin123"),
        createdAt: now()
      },
      {
        id: "usr_user",
        name: "Demo User",
        email: "user@store.com",
        role: "user",
        passwordHash: hashPassword("user123"),
        createdAt: now()
      },
      {
        id: "usr_seller",
        name: "Demo Seller",
        email: "seller@store.com",
        role: "seller",
        passwordHash: hashPassword("seller123"),
        createdAt: now()
      }
    ],
    products: [
      {
        id: "prd_headphones",
        name: "Wireless Headphones",
        category: "Electronics",
        price: 2499,
        stock: 18,
        description: "Comfortable wireless headphones with long battery life.",
        image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80",
        createdAt: now()
      },
      {
        id: "prd_backpack",
        name: "Travel Backpack",
        category: "Accessories",
        price: 1699,
        stock: 22,
        description: "Durable everyday backpack with laptop storage.",
        image: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=80",
        createdAt: now()
      },
      {
        id: "prd_watch",
        name: "Smart Watch",
        category: "Wearables",
        price: 3299,
        stock: 12,
        description: "Fitness tracking, notifications, and all-day activity stats.",
        image: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80",
        createdAt: now()
      },
      {
        id: "prd_sneakers",
        name: "Running Sneakers",
        category: "Footwear",
        price: 2199,
        stock: 30,
        description: "Lightweight sneakers for daily training and casual wear.",
        image: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=80",
        createdAt: now()
      }
    ],
    coupons: [
      {
        id: "cp_save10",
        code: "SAVE10",
        type: "percent",
        value: 10,
        minAmount: 1000,
        active: true,
        createdAt: now()
      }
    ],
    wishlists: [],
    orders: []
  };
}

function readDb() {
  if (!fs.existsSync(DB_FILE)) {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    fs.writeFileSync(DB_FILE, JSON.stringify(seedDb(), null, 2));
  }
  const db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  db.users = db.users || [];
  db.products = db.products || [];
  db.orders = db.orders || [];
  db.coupons = db.coupons || [];
  db.wishlists = db.wishlists || [];
  return db;
}

function writeDb(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function send(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 1_000_000) {
        req.destroy();
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
  });
}

function getAuth(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return verifyToken(token);
}

function requireUser(req, res) {
  const user = getAuth(req);
  if (!user) {
    send(res, 401, { message: "Authentication required" });
    return null;
  }
  return user;
}

function requireAdmin(req, res) {
  const user = requireUser(req, res);
  if (!user) return null;
  if (user.role !== "admin") {
    send(res, 403, { message: "Admin access required" });
    return null;
  }
  return user;
}

function requireRole(req, res, roles) {
  const user = requireUser(req, res);
  if (!user) return null;
  if (!roles.includes(user.role)) {
    send(res, 403, { message: "Insufficient access" });
    return null;
  }
  return user;
}

function stripUser(user) {
  const { passwordHash, ...safe } = user;
  return safe;
}

function route(method, url, pattern) {
  if (method !== pattern.method) return null;
  const match = url.match(pattern.regex);
  return match ? match.groups || {} : null;
}

async function handleApi(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const db = readDb();

  if (req.method === "POST" && url.pathname === "/api/auth/login") {
    const body = await parseBody(req);
    const user = db.users.find(item => item.email.toLowerCase() === String(body.email || "").toLowerCase());
    if (!user || !verifyPassword(body.password || "", user.passwordHash)) {
      return send(res, 401, { message: "Invalid email or password" });
    }
    return send(res, 200, {
      token: createToken({ id: user.id, email: user.email, role: user.role, name: user.name }),
      user: stripUser(user)
    });
  }

  if (req.method === "POST" && url.pathname === "/api/auth/register") {
    const body = await parseBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    if (!body.name || !email || !body.password) return send(res, 400, { message: "Name, email, and password are required" });
    if (db.users.some(user => user.email.toLowerCase() === email)) return send(res, 409, { message: "Email already exists" });
    const user = {
      id: id("usr"),
      name: String(body.name).trim(),
      email,
      role: "user",
      passwordHash: hashPassword(String(body.password)),
      createdAt: now()
    };
    db.users.push(user);
    writeDb(db);
    return send(res, 201, {
      token: createToken({ id: user.id, email: user.email, role: user.role, name: user.name }),
      user: stripUser(user)
    });
  }

  if (req.method === "GET" && url.pathname === "/api/auth/me") {
    const auth = requireUser(req, res);
    if (!auth) return;
    const user = db.users.find(item => item.id === auth.id);
    return send(res, 200, { user: stripUser(user) });
  }

  if (req.method === "GET" && url.pathname === "/api/products") {
    const search = String(url.searchParams.get("search") || "").toLowerCase();
    const category = String(url.searchParams.get("category") || "");
    const products = db.products.filter(product => {
      const matchesSearch = !search || `${product.name} ${product.description} ${product.category}`.toLowerCase().includes(search);
      const matchesCategory = !category || product.category === category;
      return matchesSearch && matchesCategory;
    });
    return send(res, 200, { products, categories: [...new Set(db.products.map(product => product.category))] });
  }

  if (req.method === "GET" && url.pathname === "/api/coupons") {
    return send(res, 200, { coupons: (db.coupons || []).filter(coupon => coupon.active) });
  }

  if (req.method === "POST" && url.pathname === "/api/coupons") {
    if (!requireAdmin(req, res)) return;
    const body = await parseBody(req);
    const coupon = {
      id: id("cp"),
      code: String(body.code || "").trim().toUpperCase(),
      type: String(body.type || "percent"),
      value: Number(body.value || 0),
      minAmount: Number(body.minAmount || 0),
      active: true,
      createdAt: now()
    };
    db.coupons.push(coupon);
    writeDb(db);
    return send(res, 201, { coupon });
  }

  if (req.method === "GET" && url.pathname === "/api/wishlist") {
    const auth = requireUser(req, res);
    if (!auth) return;
    const productIds = db.wishlists.filter(item => item.userId === auth.id).map(item => item.productId);
    const products = db.products.filter(product => productIds.includes(product.id));
    return send(res, 200, { products });
  }

  if (req.method === "POST" && url.pathname === "/api/wishlist") {
    const auth = requireUser(req, res);
    if (!auth) return;
    const body = await parseBody(req);
    const productId = String(body.productId || "").trim();
    if (!productId) return send(res, 400, { message: "Product id is required" });
    const exists = db.wishlists.some(item => item.userId === auth.id && item.productId === productId);
    if (!exists) {
      db.wishlists.push({ id: id("wish"), userId: auth.id, productId, createdAt: now() });
      writeDb(db);
    }
    return send(res, 201, { message: "Added to wishlist" });
  }

  const wishlistDelete = route(req.method, url.pathname, { method: "DELETE", regex: /^\/api\/wishlist\/(?<id>[^/]+)$/ });
  if (wishlistDelete) {
    const auth = requireUser(req, res);
    if (!auth) return;
    const nextItems = db.wishlists.filter(item => !(item.userId === auth.id && item.productId === wishlistDelete.id));
    if (nextItems.length === db.wishlists.length) return send(res, 404, { message: "Wishlist item not found" });
    db.wishlists = nextItems;
    writeDb(db);
    return send(res, 200, { message: "Removed from wishlist" });
  }

  const productId = route(req.method, url.pathname, { method: req.method, regex: /^\/api\/products\/(?<id>[^/]+)$/ });
  if (productId && req.method === "GET") {
    const product = db.products.find(item => item.id === productId.id);
    return product ? send(res, 200, { product }) : send(res, 404, { message: "Product not found" });
  }

  if (req.method === "POST" && url.pathname === "/api/products") {
    if (!requireRole(req, res, ["admin", "seller"])) return;
    const body = await parseBody(req);
    if (!body.name || !body.category || Number(body.price) <= 0) return send(res, 400, { message: "Valid name, category, and price are required" });
    const product = {
      id: id("prd"),
      name: String(body.name).trim(),
      category: String(body.category).trim(),
      price: Number(body.price),
      stock: Number(body.stock || 0),
      description: String(body.description || "").trim(),
      image: String(body.image || "").trim(),
      createdAt: now()
    };
    db.products.unshift(product);
    writeDb(db);
    return send(res, 201, { product });
  }

  const productUpdate = route(req.method, url.pathname, { method: req.method, regex: /^\/api\/products\/(?<id>[^/]+)$/ });
  if (productUpdate && req.method === "PUT") {
    if (!requireRole(req, res, ["admin", "seller"])) return;
    const body = await parseBody(req);
    const product = db.products.find(item => item.id === productUpdate.id);
    if (!product) return send(res, 404, { message: "Product not found" });
    Object.assign(product, {
      name: String(body.name || product.name).trim(),
      category: String(body.category || product.category).trim(),
      price: Number(body.price ?? product.price),
      stock: Number(body.stock ?? product.stock),
      description: String(body.description ?? product.description).trim(),
      image: String(body.image ?? product.image).trim(),
      updatedAt: now()
    });
    writeDb(db);
    return send(res, 200, { product });
  }

  const productDelete = route(req.method, url.pathname, { method: req.method, regex: /^\/api\/products\/(?<id>[^/]+)$/ });
  if (productDelete && req.method === "DELETE") {
    if (!requireRole(req, res, ["admin", "seller"])) return;
    const nextProducts = db.products.filter(item => item.id !== productDelete.id);
    if (nextProducts.length === db.products.length) return send(res, 404, { message: "Product not found" });
    db.products = nextProducts;
    writeDb(db);
    return send(res, 200, { message: "Product deleted" });
  }

  if (req.method === "POST" && url.pathname === "/api/orders") {
    const auth = requireUser(req, res);
    if (!auth) return;
    const body = await parseBody(req);
    const items = Array.isArray(body.items) ? body.items : [];
    if (!items.length) return send(res, 400, { message: "Cart is empty" });

    const orderItems = [];
    let subtotal = 0;
    for (const item of items) {
      const product = db.products.find(product => product.id === item.productId);
      const quantity = Number(item.quantity || 0);
      if (!product || quantity < 1) return send(res, 400, { message: "Invalid cart item" });
      if (product.stock < quantity) return send(res, 400, { message: `${product.name} has only ${product.stock} in stock` });
      subtotal += product.price * quantity;
      orderItems.push({
        productId: product.id,
        name: product.name,
        price: product.price,
        quantity,
        subtotal: product.price * quantity
      });
    }

    for (const item of orderItems) {
      const product = db.products.find(product => product.id === item.productId);
      product.stock -= item.quantity;
    }

    const couponSummary = applyCoupon(subtotal, body.couponCode, db);
    const order = {
      id: id("ord"),
      userId: auth.id,
      customerName: auth.name,
      items: orderItems,
      subtotal,
      discount: couponSummary.discount,
      total: couponSummary.total,
      couponCode: couponSummary.coupon ? couponSummary.coupon.code : null,
      status: "Placed",
      shippingAddress: String(body.shippingAddress || "").trim(),
      createdAt: now(),
      timeline: [{ status: "Placed", at: now() }]
    };
    db.orders.unshift(order);
    writeDb(db);
    return send(res, 201, { order });
  }

  if (req.method === "GET" && url.pathname === "/api/orders") {
    const auth = requireUser(req, res);
    if (!auth) return;
    const orders = auth.role === "admin" || auth.role === "seller" ? db.orders : db.orders.filter(order => order.userId === auth.id);
    return send(res, 200, { orders });
  }

  const orderStatus = route(req.method, url.pathname, { method: "PUT", regex: /^\/api\/orders\/(?<id>[^/]+)\/status$/ });
  if (orderStatus) {
    if (!requireRole(req, res, ["admin", "seller"])) return;
    const body = await parseBody(req);
    const order = db.orders.find(item => item.id === orderStatus.id);
    if (!order) return send(res, 404, { message: "Order not found" });
    const allowed = ["Placed", "Packed", "Shipped", "Delivered", "Cancelled"];
    if (!allowed.includes(body.status)) return send(res, 400, { message: "Invalid status" });
    order.status = body.status;
    order.timeline.push({ status: body.status, at: now() });
    writeDb(db);
    return send(res, 200, { order });
  }

  if (req.method === "GET" && url.pathname === "/api/dashboard") {
    const auth = requireUser(req, res);
    if (!auth) return;
    const visibleOrders = auth.role === "admin" || auth.role === "seller" ? db.orders : db.orders.filter(order => order.userId === auth.id);
    return send(res, 200, {
      stats: {
        products: db.products.length,
        orders: visibleOrders.length,
        revenue: visibleOrders.reduce((sum, order) => sum + order.total, 0),
        lowStock: db.products.filter(product => product.stock <= 5).length
      }
    });
  }

  send(res, 404, { message: "API route not found" });
}

function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  let filePath = path.join(PUBLIC_DIR, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(PUBLIC_DIR, "index.html");
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { "Content-Type": mimeTypes[ext] || "application/octet-stream" });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.url.startsWith("/api/")) {
      await handleApi(req, res);
    } else {
      serveStatic(req, res);
    }
  } catch (error) {
    send(res, 500, { message: error.message || "Server error" });
  }
});

if (require.main === module) {
  server.listen(PORT, () => {
    readDb();
    console.log(`E-Commerce app running at http://localhost:${PORT}`);
    console.log("Demo admin: admin@store.com / admin123");
    console.log("Demo user:  user@store.com / user123");
    console.log("Demo seller: seller@store.com / seller123");
  });
}

module.exports = { seedDb, applyCoupon, server };
