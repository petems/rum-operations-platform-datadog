// Plain app logic. Nothing here knows about RUM Operations.
const CART_KEY = "doggo-cart";
const getCart = () => JSON.parse(localStorage.getItem(CART_KEY) || "[]");
const setCart = (items) => {
  localStorage.setItem(CART_KEY, JSON.stringify(items));
  renderCartCount();
};
const renderCartCount = () => {
  const el = document.getElementById("cart-count");
  if (el) el.textContent = String(getCart().length);
};
const money = (n) => `£${n.toFixed(2)}`;
const $ = (sel) => document.querySelector(sel);

async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

function productCard(p) {
  return `<article class="card">
    <div class="emoji">${p.emoji}</div>
    <h3>${p.name}</h3>
    <p class="price">${money(p.price)}</p>
    <button class="btn" data-dd-action-name="add_to_cart" data-product-id="${p.id}">Add to cart</button>
  </article>`;
}

async function initHome() {
  const grid = $("#products");
  const render = (items) => {
    grid.innerHTML = items.length ? items.map(productCard).join("") : "<p>No products match.</p>";
  };
  const { data } = await api("GET", "/api/products");
  const products = data;
  render(products);

  grid.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-product-id]");
    if (!btn) return;
    btn.disabled = true;
    btn.textContent = "Adding…";
    const res = await api("POST", "/api/cart", { productId: btn.dataset.productId });
    if (res.ok) {
      setCart([...getCart(), products.find((p) => p.id === btn.dataset.productId)]);
      btn.textContent = "Added ✓";
    } else {
      btn.textContent = "Try again";
      console.error(`Add to cart failed: ${res.data.error || res.status}`);
    }
    setTimeout(() => {
      btn.disabled = false;
      btn.textContent = "Add to cart";
    }, 1200);
  });

  $("#search-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = $("#search-input").value;
    const res = await api("GET", `/api/search?q=${encodeURIComponent(q)}`);
    if (res.ok) render(res.data);
    else {
      grid.innerHTML = "<p class='error'>Search is having a moment. Please retry.</p>";
      console.error(`Search failed: ${res.data.error || res.status}`);
    }
  });
}

function initCart() {
  const items = getCart();
  const list = $("#cart-items");
  if (!items.length) {
    list.innerHTML = "<p>Your cart is empty. <a href='/'>Go shopping</a>.</p>";
    $("#begin-checkout").hidden = true;
    return;
  }
  list.innerHTML = items.map((p) => `<li>${p.emoji} ${p.name} <span>${money(p.price)}</span></li>`).join("");
  $("#cart-total").textContent = money(items.reduce((s, p) => s + p.price, 0));
  $("#empty-cart").addEventListener("click", () => {
    setCart([]);
    initCart();
  });
}

function initCheckout() {
  const items = getCart();
  $("#checkout-total").textContent = money(items.reduce((s, p) => s + p.price, 0));
  $("#checkout-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#pay-button");
    const msg = $("#checkout-message");
    btn.disabled = true;
    btn.textContent = "Processing…";
    msg.textContent = "";
    const res = await api("POST", "/api/checkout/pay", { card: $("#card").value, total: items.length });
    if (res.ok) {
      sessionStorage.setItem("last-order", res.data.orderId);
      setCart([]);
      window.location.href = "/order/confirmation";
      return;
    }
    // A normal console error: RUM auto-collects it as @type:error @error.source:console.
    console.error(`Payment declined: ${res.data.error || res.status}`);
    msg.textContent = "Your payment was declined. Try another card.";
    btn.disabled = false;
    btn.textContent = "Pay now";
  });
}

function initConfirmation() {
  $("#order-id").textContent = sessionStorage.getItem("last-order") || "ORD-UNKNOWN";
}

function initLogin() {
  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const res = await api("POST", "/api/login", { email: $("#email").value, password: $("#password").value });
    if (res.ok) {
      sessionStorage.setItem("user", res.data.user);
      window.location.href = "/account";
    } else {
      $("#login-message").textContent = "Wrong email or password (hint: the password is woof).";
    }
  });
}

function initAccount() {
  $("#account-user").textContent = sessionStorage.getItem("user") || "guest";
}

const INIT = {
  "/": initHome,
  "/cart": initCart,
  "/checkout": initCheckout,
  "/order/confirmation": initConfirmation,
  "/login": initLogin,
  "/account": initAccount,
};

renderCartCount();
(INIT[window.location.pathname] || (() => {}))();
