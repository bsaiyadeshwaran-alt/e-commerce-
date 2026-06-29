const state = {
  view: "home",
  user: JSON.parse(localStorage.getItem("user") || "null"),
  token: localStorage.getItem("token") || "",
  products: [],
  categories: [],
  coupons: [],
  wishlist: [],
  cart: JSON.parse(localStorage.getItem("cart") || "[]"),
  orders: [],
  stats: null,
  search: "",
  category: "",
  couponCode: ""
};

const app = document.getElementById("app");

function money(value) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
}

function saveSession(data) {
  state.user = data.user;
  state.token = data.token;
  localStorage.setItem("user", JSON.stringify(data.user));
  localStorage.setItem("token", data.token);
}

function saveCart() {
  localStorage.setItem("cart", JSON.stringify(state.cart));
}

function notify(message, error = false) {
  const old = document.querySelector(".notice");
  if (old) old.remove();
  const node = document.createElement("div");
  node.className = `notice${error ? " error" : ""}`;
  node.textContent = message;
  document.body.appendChild(node);
  setTimeout(() => node.remove(), 3200);
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...(options.headers || {})
    }
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "Request failed");
  return data;
}

async function loadProducts() {
  const query = new URLSearchParams();
  if (state.search) query.set("search", state.search);
  if (state.category) query.set("category", state.category);
  const data = await api(`/api/products?${query}`);
  state.products = data.products;
  state.categories = data.categories;
}

async function loadWishlist() {
  if (!state.user) return;
  const data = await api("/api/wishlist");
  state.wishlist = data.products.map(item => item.id);
}

async function loadCoupons() {
  const data = await api("/api/coupons");
  state.coupons = data.coupons;
}

async function loadOrders() {
  if (!state.user) return;
  const data = await api("/api/orders");
  state.orders = data.orders;
}

async function loadDashboard() {
  if (!state.user) return;
  const data = await api("/api/dashboard");
  state.stats = data.stats;
}

function cartTotal() {
  return state.cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
}

function cartCount() {
  return state.cart.reduce((sum, item) => sum + item.quantity, 0);
}

function setView(view) {
  state.view = view;
  render();
}

function header() {
  const nav = [
    ["home", "Home"],
    ["catalog", "Catalog"],
    ["cart", `Cart (${cartCount()})`],
    ...(state.user ? [["wishlist", "Wishlist"]] : []),
    ...(state.user ? [["orders", "Orders"]] : []),
    ...(state.user?.role === "admin" ? [["admin", "Admin"]] : []),
    ...(state.user?.role === "seller" ? [["seller", "Seller"]] : [])
  ];

  return `
    <header class="topbar">
      <div class="brand"><span class="brand-mark">CB</span><span>CommerceBoard</span></div>
      <nav class="nav">
        ${nav.map(([key, label]) => `<button class="${state.view === key ? "active" : ""}" onclick="setView('${key}')">${label}</button>`).join("")}
      </nav>
      <div class="userbar">
        ${
          state.user
            ? `<span class="role-pill">${state.user.role}</span><span>${state.user.name}</span><button class="ghost" onclick="logout()">Logout</button>`
            : `<button class="primary" onclick="setView('login')">Login</button>`
        }
      </div>
    </header>
  `;
}

function homeView() {
  return `
    <section class="hero">
      <div class="hero-copy">
        <h1>Online store management made simple.</h1>
        <p>Browse products, add items to cart, checkout securely, and track orders. Admins can manage product stock and update order status from one dashboard.</p>
        <div class="actions">
          <button class="primary" onclick="setView('catalog')">Shop Products</button>
          <button class="ghost" onclick="setView('${state.user ? "orders" : "login"}')">Track Orders</button>
        </div>
      </div>
      <div class="hero-panel">
        <div class="section-title"><h2>Demo Access</h2></div>
        <div class="stack">
          <p class="muted">Admin: <strong>admin@store.com</strong> / <strong>admin123</strong></p>
          <p class="muted">User: <strong>user@store.com</strong> / <strong>user123</strong></p>
          <p class="muted">This project includes frontend pages, backend REST APIs, JWT-style authentication, role-based access, persistent storage, and database schemas.</p>
        </div>
      </div>
    </section>
    ${catalogView(true)}
  `;
}

function catalogView(compact = false) {
  const products = compact ? state.products.slice(0, 4) : state.products;
  return `
    <section>
      <div class="section-title">
        <h2>${compact ? "Featured Products" : "Product Catalog"}</h2>
        ${compact ? `<button class="ghost" onclick="setView('catalog')">View All</button>` : ""}
      </div>
      ${
        compact
          ? ""
          : `<div class="toolbar">
              <input class="input" placeholder="Search products" value="${escapeHtml(state.search)}" oninput="updateSearch(this.value)" />
              <select class="select" onchange="updateCategory(this.value)">
                <option value="">All categories</option>
                ${state.categories.map(category => `<option ${state.category === category ? "selected" : ""}>${escapeHtml(category)}</option>`).join("")}
              </select>
            </div>`
      }
      <div class="grid">
        ${products.map(productCard).join("") || `<div class="empty full">No products found.</div>`}
      </div>
    </section>
  `;
}

function productCard(product) {
  const isWishlisted = state.wishlist.includes(product.id);
  return `
    <article class="product-card">
      <img src="${escapeHtml(product.image || fallbackImage(product.category))}" alt="${escapeHtml(product.name)}" />
      <div class="product-content">
        <span class="status-pill">${escapeHtml(product.category)}</span>
        <h3>${escapeHtml(product.name)}</h3>
        <p>${escapeHtml(product.description || "No description available.")}</p>
        <div class="price-row">
          <span class="price">${money(product.price)}</span>
          <span class="stock">${product.stock} left</span>
        </div>
        <div class="actions">
          <button class="primary" ${product.stock < 1 ? "disabled" : ""} onclick="addToCart('${product.id}')">Add to Cart</button>
          <button class="ghost" onclick="toggleWishlist('${product.id}')">${isWishlisted ? "★ Saved" : "☆ Save"}</button>
        </div>
      </div>
    </article>
  `;
}

function loginView() {
  return `
    <section class="auth-layout">
      <div class="hero-copy">
        <h1>Sign in to manage shopping and orders.</h1>
        <p>Use admin access for product management and order updates, or user access for cart checkout and order tracking.</p>
      </div>
      <div class="auth-card">
        <div class="section-title"><h2>Login</h2></div>
        <form class="stack" onsubmit="login(event)">
          <input class="input" name="email" type="email" placeholder="Email" value="user@store.com" required />
          <input class="input" name="password" type="password" placeholder="Password" value="user123" required />
          <button class="primary">Login</button>
          <button class="ghost" type="button" onclick="showRegister()">Create User Account</button>
        </form>
      </div>
    </section>
  `;
}

function registerView() {
  return `
    <section class="auth-layout">
      <div class="hero-copy">
        <h1>Create a customer account.</h1>
        <p>Registered users can checkout products, view previous orders, and track delivery status.</p>
      </div>
      <div class="auth-card">
        <div class="section-title"><h2>Register</h2></div>
        <form class="stack" onsubmit="register(event)">
          <input class="input" name="name" placeholder="Full name" required />
          <input class="input" name="email" type="email" placeholder="Email" required />
          <input class="input" name="password" type="password" placeholder="Password" minlength="6" required />
          <button class="primary">Create Account</button>
          <button class="ghost" type="button" onclick="setView('login')">Back to Login</button>
        </form>
      </div>
    </section>
  `;
}

function cartView() {
  const subtotal = cartTotal();
  const couponDiscount = state.couponCode ? Math.max(0, Math.round(subtotal * 0.1)) : 0;
  const total = Math.max(0, subtotal - couponDiscount);
  return `
    <section class="panel">
      <div class="section-title"><h2>Shopping Cart</h2><strong>${money(subtotal)}</strong></div>
      <div class="cart-list">
        ${
          state.cart.length
            ? state.cart.map(item => `
                <div class="cart-item">
                  <div><strong>${escapeHtml(item.name)}</strong><div class="muted">${money(item.price)} each</div></div>
                  <div class="qty">
                    <button onclick="changeQty('${item.productId}', -1)">-</button>
                    <strong>${item.quantity}</strong>
                    <button onclick="changeQty('${item.productId}', 1)">+</button>
                  </div>
                  <button class="ghost" onclick="removeFromCart('${item.productId}')">Remove</button>
                </div>
              `).join("")
            : `<div class="empty">Your cart is empty.</div>`
        }
      </div>
      ${
        state.cart.length
          ? `<form class="stack" style="margin-top:16px" onsubmit="checkout(event)">
              <input class="input" name="couponCode" placeholder="Coupon code" value="${escapeHtml(state.couponCode)}" onchange="state.couponCode=this.value.toUpperCase(); render();" />
              <textarea class="textarea" name="shippingAddress" placeholder="Shipping address" required></textarea>
              <div class="panel" style="padding:12px">
                <div class="muted">Subtotal: ${money(subtotal)}</div>
                <div class="muted">Discount: ${money(couponDiscount)}</div>
                <div><strong>Total: ${money(total)}</strong></div>
              </div>
              <button class="primary">Checkout</button>
            </form>`
          : ""
      }
    </section>
  `;
}

function ordersView() {
  if (!state.user) return loginView();
  return `
    <section>
      <div class="section-title"><h2>${state.user.role === "admin" ? "Order Management" : "My Orders"}</h2></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${
              state.orders.map(order => `
                <tr>
                  <td><strong>${order.id}</strong><br><span class="muted">${new Date(order.createdAt).toLocaleString()}</span></td>
                  <td>${escapeHtml(order.customerName || "Customer")}</td>
                  <td>${order.items.map(item => `${escapeHtml(item.name)} x ${item.quantity}`).join("<br>")}</td>
                  <td><strong>${money(order.total)}</strong></td>
                  <td><span class="status-pill">${escapeHtml(order.status)}</span></td>
                  <td>${state.user.role === "admin" ? statusSelect(order) : timeline(order)}</td>
                </tr>
              `).join("") || `<tr><td colspan="6" class="empty">No orders yet.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function statusSelect(order) {
  const statuses = ["Placed", "Packed", "Shipped", "Delivered", "Cancelled"];
  return `
    <select class="select" onchange="updateOrderStatus('${order.id}', this.value)">
      ${statuses.map(status => `<option ${order.status === status ? "selected" : ""}>${status}</option>`).join("")}
    </select>
  `;
}

function timeline(order) {
  const last = order.timeline?.[order.timeline.length - 1];
  return last ? `<span class="muted">${new Date(last.at).toLocaleString()}</span>` : "";
}

function adminView() {
  if (state.user?.role !== "admin") return loginView();
  const stats = state.stats || { products: 0, orders: 0, revenue: 0, lowStock: 0 };
  return `
    <section>
      <div class="metrics">
        <div class="metric"><span>Products</span><strong>${stats.products}</strong></div>
        <div class="metric"><span>Orders</span><strong>${stats.orders}</strong></div>
        <div class="metric"><span>Revenue</span><strong>${money(stats.revenue)}</strong></div>
        <div class="metric"><span>Low Stock</span><strong>${stats.lowStock}</strong></div>
      </div>
      <div class="panel">
        <div class="section-title"><h2>Product Management</h2></div>
        <form class="form-grid" onsubmit="saveProduct(event)">
          <input type="hidden" name="id" />
          <input class="input" name="name" placeholder="Product name" required />
          <input class="input" name="category" placeholder="Category" required />
          <input class="input" name="price" type="number" min="1" placeholder="Price" required />
          <input class="input" name="stock" type="number" min="0" placeholder="Stock" required />
          <input class="input full" name="image" placeholder="Image URL" />
          <textarea class="textarea full" name="description" placeholder="Description"></textarea>
          <button class="primary">Save Product</button>
          <button class="ghost" type="reset">Clear</button>
        </form>
      </div>
      <div style="height:16px"></div>
      <div class="panel">
        <div class="section-title"><h2>Coupon Management</h2></div>
        <form class="form-grid" onsubmit="createCoupon(event)">
          <input class="input" name="code" placeholder="Coupon code" required />
          <input class="input" name="value" type="number" min="1" placeholder="Value" required />
          <input class="input" name="minAmount" type="number" min="0" placeholder="Minimum amount" required />
          <select class="select" name="type">
            <option value="percent">Percent</option>
            <option value="fixed">Fixed</option>
          </select>
          <button class="primary full">Create Coupon</button>
        </form>
      </div>
      <div style="height:16px"></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Category</th><th>Price</th><th>Stock</th><th>Actions</th></tr></thead>
          <tbody>
            ${state.products.map(product => `
              <tr>
                <td><strong>${escapeHtml(product.name)}</strong></td>
                <td>${escapeHtml(product.category)}</td>
                <td>${money(product.price)}</td>
                <td>${product.stock}</td>
                <td class="actions">
                  <button class="ghost" onclick='editProduct(${JSON.stringify(product)})'>Edit</button>
                  <button class="danger" onclick="deleteProduct('${product.id}')">Delete</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function sellerView() {
  if (state.user?.role !== "seller") return loginView();
  return `
    <section>
      <div class="panel">
        <div class="section-title"><h2>Seller Workspace</h2></div>
        <p class="muted">Sellers can add new products, manage stock, and respond to order status changes from this lightweight workspace.</p>
        <form class="form-grid" onsubmit="saveProduct(event)">
          <input type="hidden" name="id" />
          <input class="input" name="name" placeholder="Product name" required />
          <input class="input" name="category" placeholder="Category" required />
          <input class="input" name="price" type="number" min="1" placeholder="Price" required />
          <input class="input" name="stock" type="number" min="0" placeholder="Stock" required />
          <input class="input full" name="image" placeholder="Image URL" />
          <textarea class="textarea full" name="description" placeholder="Description"></textarea>
          <button class="primary">Save Product</button>
          <button class="ghost" type="reset">Clear</button>
        </form>
      </div>
      <div style="height:16px"></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th></tr></thead>
          <tbody>
            ${state.products.map(product => `
              <tr>
                <td><strong>${escapeHtml(product.name)}</strong></td>
                <td>${escapeHtml(product.category)}</td>
                <td>${money(product.price)}</td>
                <td>${product.stock}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function wishlistView() {
  if (!state.user) return loginView();
  return `
    <section class="panel">
      <div class="section-title"><h2>Wishlist</h2></div>
      <div class="grid">
        ${state.wishlist.length
          ? state.wishlist.map(productId => {
              const product = state.products.find(item => item.id === productId);
              return product ? productCard(product) : "";
            }).join("")
          : `<div class="empty full">No saved items yet.</div>`}
      </div>
    </section>
  `;
}

function fallbackImage(category) {
  const label = encodeURIComponent(category || "Product");
  return `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 600'%3E%3Crect width='800' height='600' fill='%23d9e2ec'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%2318212f' font-family='Arial' font-size='54'%3E${label}%3C/text%3E%3C/svg%3E`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function render() {
  try {
    await Promise.all([loadProducts(), loadCoupons()]);
    if (state.user) {
      await Promise.all([loadOrders(), loadDashboard(), loadWishlist()]);
    }
  } catch (error) {
    notify(error.message, true);
  }

  const views = {
    home: homeView,
    catalog: () => catalogView(false),
    login: loginView,
    register: registerView,
    cart: cartView,
    wishlist: wishlistView,
    orders: ordersView,
    admin: adminView,
    seller: sellerView
  };

  app.innerHTML = `
    <div class="app-shell">
      ${header()}
      <main class="main">${(views[state.view] || homeView)()}</main>
    </div>
  `;
}

async function updateSearch(value) {
  state.search = value;
  await render();
}

async function updateCategory(value) {
  state.category = value;
  await render();
}

async function login(event) {
  event.preventDefault();
  const form = new FormData(event.target);
  try {
    const data = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(Object.fromEntries(form))
    });
    saveSession(data);
    state.view = data.user.role === "admin" ? "admin" : "catalog";
    notify(`Welcome, ${data.user.name}`);
    render();
  } catch (error) {
    notify(error.message, true);
  }
}

async function register(event) {
  event.preventDefault();
  const form = new FormData(event.target);
  try {
    const data = await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(Object.fromEntries(form))
    });
    saveSession(data);
    state.view = "catalog";
    notify("Account created");
    render();
  } catch (error) {
    notify(error.message, true);
  }
}

function showRegister() {
  state.view = "register";
  render();
}

function logout() {
  state.user = null;
  state.token = "";
  localStorage.removeItem("user");
  localStorage.removeItem("token");
  state.view = "home";
  render();
}

function addToCart(productId) {
  const product = state.products.find(item => item.id === productId);
  if (!product) return;
  const existing = state.cart.find(item => item.productId === productId);
  if (existing) {
    if (existing.quantity >= product.stock) return notify("No more stock available", true);
    existing.quantity += 1;
  } else {
    state.cart.push({ productId, name: product.name, price: product.price, quantity: 1 });
  }
  saveCart();
  notify(`${product.name} added to cart`);
  render();
}

async function toggleWishlist(productId) {
  if (!state.user) {
    state.view = "login";
    notify("Login to save items", true);
    return render();
  }
  try {
    if (state.wishlist.includes(productId)) {
      await api(`/api/wishlist/${productId}`, { method: "DELETE" });
      state.wishlist = state.wishlist.filter(item => item !== productId);
      notify("Removed from wishlist");
    } else {
      await api("/api/wishlist", { method: "POST", body: JSON.stringify({ productId }) });
      state.wishlist.push(productId);
      notify("Added to wishlist");
    }
    render();
  } catch (error) {
    notify(error.message, true);
  }
}

function changeQty(productId, delta) {
  const item = state.cart.find(item => item.productId === productId);
  if (!item) return;
  item.quantity += delta;
  if (item.quantity < 1) state.cart = state.cart.filter(cartItem => cartItem.productId !== productId);
  saveCart();
  render();
}

function removeFromCart(productId) {
  state.cart = state.cart.filter(item => item.productId !== productId);
  saveCart();
  render();
}

async function checkout(event) {
  event.preventDefault();
  if (!state.user) {
    state.view = "login";
    notify("Login before checkout", true);
    return render();
  }
  const form = new FormData(event.target);
  const shippingAddress = form.get("shippingAddress");
  const couponCode = String(form.get("couponCode") || "").trim().toUpperCase();
  try {
    await api("/api/orders", {
      method: "POST",
      body: JSON.stringify({ shippingAddress, couponCode, items: state.cart.map(({ productId, quantity }) => ({ productId, quantity })) })
    });
    state.cart = [];
    state.couponCode = "";
    saveCart();
    state.view = "orders";
    notify("Order placed successfully");
    render();
  } catch (error) {
    notify(error.message, true);
  }
}

async function saveProduct(event) {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.target));
  const payload = {
    name: data.name,
    category: data.category,
    price: Number(data.price),
    stock: Number(data.stock),
    image: data.image,
    description: data.description
  };
  try {
    await api(data.id ? `/api/products/${data.id}` : "/api/products", {
      method: data.id ? "PUT" : "POST",
      body: JSON.stringify(payload)
    });
    event.target.reset();
    notify("Product saved");
    render();
  } catch (error) {
    notify(error.message, true);
  }
}

function editProduct(product) {
  const form = document.querySelector("form");
  for (const [key, value] of Object.entries(product)) {
    if (form.elements[key]) form.elements[key].value = value;
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function createCoupon(event) {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.target));
  try {
    await api("/api/coupons", {
      method: "POST",
      body: JSON.stringify({
        code: data.code,
        type: data.type,
        value: Number(data.value),
        minAmount: Number(data.minAmount)
      })
    });
    event.target.reset();
    notify("Coupon created");
    render();
  } catch (error) {
    notify(error.message, true);
  }
}

async function deleteProduct(productId) {
  if (!confirm("Delete this product?")) return;
  try {
    await api(`/api/products/${productId}`, { method: "DELETE" });
    notify("Product deleted");
    render();
  } catch (error) {
    notify(error.message, true);
  }
}

async function updateOrderStatus(orderId, status) {
  try {
    await api(`/api/orders/${orderId}/status`, {
      method: "PUT",
      body: JSON.stringify({ status })
    });
    notify("Order status updated");
    render();
  } catch (error) {
    notify(error.message, true);
  }
}

render();
