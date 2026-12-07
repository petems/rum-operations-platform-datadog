// Dummy ecommerce app ("Doggo Supplies") for exercising platform-side RUM Operations.
//
// The frontend loads the Datadog Browser RUM SDK with default auto-instrumentation only.
// It never calls startOperation / succeedOperation / failOperation: every operation is
// defined in Datadog (see ../terraform/operations) against the views, actions, resources
// and errors this app emits naturally.
//
// Zero dependencies. Run with: node --env-file-if-exists=.env server.js

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const PORT = Number(process.env.PORT || 3000);
const rate = (name, dflt) => Number(process.env[name] ?? dflt);

// Chaos knobs, so operations see a realistic mix of success and failure.
const CHAOS = {
  paymentDeclineRate: rate("PAYMENT_DECLINE_RATE", 0.2),
  searchErrorRate: rate("SEARCH_ERROR_RATE", 0.05),
  cartErrorRate: rate("CART_ERROR_RATE", 0.03),
  cartLatencyMs: rate("CART_LATENCY_MS", 300),
  paymentLatencyMs: rate("PAYMENT_LATENCY_MS", 1200),
};

const RUM = {
  applicationId: process.env.DD_APPLICATION_ID || "",
  clientToken: process.env.DD_CLIENT_TOKEN || "",
  site: process.env.DD_SITE || "datadoghq.com",
  service: process.env.DD_SERVICE || "doggo-supplies-web",
  env: process.env.DD_ENV || "sandbox",
  version: process.env.DD_VERSION || "1.0.0",
};

// The CDN bundle path is region-specific.
const CDN_REGION = {
  "datadoghq.com": "us1",
  "us3.datadoghq.com": "us3",
  "us5.datadoghq.com": "us5",
  "datadoghq.eu": "eu1",
  "ap1.datadoghq.com": "ap1",
  "ap2.datadoghq.com": "ap2",
  "uk1.datadoghq.com": "uk1",
};

const PRODUCTS = [
  { id: "squeaky-bone", name: "Squeaky Bone", price: 7.99, emoji: "🦴" },
  { id: "tennis-ball-3pk", name: "Tennis Balls (3 pack)", price: 5.49, emoji: "🎾" },
  { id: "cosy-bed", name: "Extra Cosy Bed", price: 49.0, emoji: "🛏️" },
  { id: "rain-coat", name: "Waterproof Rain Coat", price: 24.5, emoji: "🧥" },
  { id: "treat-jar", name: "Treat Jar", price: 12.0, emoji: "🍪" },
  { id: "lead", name: "Reflective Lead", price: 15.75, emoji: "🦮" },
];

const PUBLIC_DIR = path.join(__dirname, "public");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jitter = (ms) => Math.round(ms * (0.5 + Math.random()));

function send(res, status, body, type = "application/json") {
  const payload = typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve({});
      }
    });
  });
}

const layout = fs.readFileSync(path.join(PUBLIC_DIR, "layout.html"), "utf8");
const pages = Object.fromEntries(
  ["home", "cart", "checkout", "confirmation", "login", "account"].map((p) => [
    p,
    fs.readFileSync(path.join(PUBLIC_DIR, "pages", `${p}.html`), "utf8"),
  ]),
);

function renderPage(name, title) {
  const rumConfig = { ...RUM, cdnRegion: CDN_REGION[RUM.site] || "us1" };
  return layout
    .replace("{{TITLE}}", title)
    .replace("{{RUM_CONFIG}}", JSON.stringify(rumConfig))
    .replace("{{CONTENT}}", pages[name]);
}

const ROUTES = {
  "/": ["home", "Shop"],
  "/cart": ["cart", "Your cart"],
  "/checkout": ["checkout", "Checkout"],
  "/order/confirmation": ["confirmation", "Order confirmed"],
  "/login": ["login", "Sign in"],
  "/account": ["account", "Your account"],
};

async function handleApi(req, res, url) {
  const route = `${req.method} ${url.pathname}`;
  switch (route) {
    case "GET /api/products":
      return send(res, 200, PRODUCTS);

    case "GET /api/search": {
      await sleep(jitter(250));
      if (Math.random() < CHAOS.searchErrorRate) {
        return send(res, 503, { error: "search_unavailable" });
      }
      const q = (url.searchParams.get("q") || "").toLowerCase();
      return send(res, 200, PRODUCTS.filter((p) => p.name.toLowerCase().includes(q)));
    }

    case "POST /api/cart": {
      const body = await readBody(req);
      await sleep(jitter(CHAOS.cartLatencyMs));
      if (!PRODUCTS.find((p) => p.id === body.productId)) {
        return send(res, 404, { error: "unknown_product" });
      }
      if (Math.random() < CHAOS.cartErrorRate) {
        return send(res, 500, { error: "cart_service_error" });
      }
      return send(res, 200, { ok: true, productId: body.productId });
    }

    case "POST /api/checkout/pay": {
      const body = await readBody(req);
      await sleep(jitter(CHAOS.paymentLatencyMs));
      // Card number ending 0002 always declines, which is handy for demos.
      const forced = String(body.card || "").endsWith("0002");
      if (forced || Math.random() < CHAOS.paymentDeclineRate) {
        return send(res, 402, { error: "card_declined" });
      }
      return send(res, 200, { orderId: `ORD-${crypto.randomBytes(3).toString("hex").toUpperCase()}` });
    }

    case "POST /api/login": {
      const body = await readBody(req);
      await sleep(jitter(400));
      if (body.password !== "woof") {
        return send(res, 401, { error: "invalid_credentials" });
      }
      return send(res, 200, { user: body.email || "demo@example.com" });
    }

    default:
      return send(res, 404, { error: "not_found" });
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname.startsWith("/api/")) return await handleApi(req, res, url);

    if (url.pathname.startsWith("/static/")) {
      const file = path.normalize(path.join(PUBLIC_DIR, url.pathname));
      if (!file.startsWith(path.join(PUBLIC_DIR, "static"))) return send(res, 403, "forbidden", "text/plain");
      const types = { ".js": "text/javascript", ".css": "text/css" };
      return fs.readFile(file, (err, data) =>
        err ? send(res, 404, "not found", "text/plain") : send(res, 200, data.toString(), types[path.extname(file)] || "text/plain"),
      );
    }

    const page = ROUTES[url.pathname];
    if (page) return send(res, 200, renderPage(...page), "text/html; charset=utf-8");
    return send(res, 404, "not found", "text/plain");
  } catch (err) {
    console.error(err);
    return send(res, 500, { error: "internal" });
  }
});

server.listen(PORT, () => {
  console.log(`Doggo Supplies listening on http://localhost:${PORT}`);
  if (!RUM.applicationId || !RUM.clientToken) {
    console.warn("DD_APPLICATION_ID / DD_CLIENT_TOKEN not set: RUM SDK will not initialise. Run `make app-env` after `make apply`.");
  }
  console.log("Chaos:", CHAOS);
});
