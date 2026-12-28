// Site backend: session fallback routes, legacy direct Google sign-in, and
// Stripe fulfillment shared by /api/pay/webhook (verified here) and
// /api/pay/relay (verified by lib/shipsite-relay.mjs).
import { handleShipsiteAuth } from "../lib/shipsite-auth.mjs";

const encoder = new TextEncoder();
const SESSION_COOKIE = "shipsite_session";
const HINT_COOKIE = "shipsite_session_hint";
const STATE_COOKIE = "shipsite_oauth_state";
const SESSION_DAYS = 14;

function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extraHeaders },
  });
}

function isBrowserNav(request, acceptHeader) {
  const mode = request.headers.get("sec-fetch-mode");
  return mode === "navigate" || (acceptHeader || "").includes("text/html");
}

function cookieValue(request, name) {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(/;\s*/)) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}

function clearCookie(name) {
  return `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(text));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomHex(bytes) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return Array.from(buf).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function ensureSessionsTable(db) {
  await db.execute(
    `CREATE TABLE IF NOT EXISTS shipsite_sessions (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      user_sub TEXT NOT NULL,
      user_email TEXT NOT NULL,
      user_name TEXT,
      user_picture TEXT,
      expires_at TEXT NOT NULL
    )`
  );
}

async function ensureOrderTables(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_orders (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      mode TEXT NOT NULL,
      tier TEXT NOT NULL,
      buyer_sub TEXT,
      buyer_email TEXT,
      amount_total INTEGER,
      currency TEXT,
      amount_usd REAL,
      stripe_session_id TEXT UNIQUE,
      stripe_subscription_id TEXT,
      stripe_event_id TEXT,
      status TEXT NOT NULL DEFAULT 'paid',
      granted_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_entitlements (
      id TEXT PRIMARY KEY,
      buyer_sub TEXT NOT NULL,
      buyer_email TEXT,
      tier TEXT NOT NULL,
      order_id TEXT,
      subscription INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      granted_at TEXT NOT NULL
    )`),
  ]);
}

async function readSession(request, env) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token || !env.DB) return null;
  const tokenHash = await sha256Hex(token);
  try {
    await ensureSessionsTable(env.DB);
  } catch {
    return null;
  }
  try {
    const row = await env.DB.prepare("SELECT * FROM shipsite_sessions WHERE token_hash=? AND expires_at > ?")
      .bind(tokenHash, new Date().toISOString())
      .first();
    return row || null;
  } catch {
    return null;
  }
}

function planOf(row) {
  return typeof row.tier === "string" && row.tier && row.tier !== "free" ? row.tier : "free";
}

async function handleMe(request, env) {
  const row = await readSession(request, env);
  if (!row) return json({ signedIn: false }, 401);
  const email = String(row.user_email || "");
  const name = String(row.user_name || email);
  const picture = row.user_picture ? String(row.user_picture) : null;
  let subscription = false;
  let tier = planOf({ tier: "free" });
  try {
    const ent = row.user_sub
      ? await env.DB.prepare("SELECT tier, subscription FROM shipsite_entitlements WHERE buyer_sub=? AND active=1 ORDER BY subscription DESC, granted_at DESC LIMIT 1")
          .bind(row.user_sub).first()
      : null;
    if (ent) {
      tier = planOf(ent);
      subscription = Boolean(ent.subscription);
    }
  } catch {}
  return json({ signedIn: true, user: { email, name, picture }, plan: tier, subscription });
}

async function handleLogout(request, env, acceptHeader) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (token && env.DB) {
    try {
      const tokenHash = await sha256Hex(token);
      await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash=?").bind(tokenHash).run();
    } catch {}
  }
  const headers = { "Set-Cookie": `${clearCookie(SESSION_COOKIE)}, ${clearCookie(HINT_COOKIE)}, ${clearCookie(STATE_COOKIE)}` };
  if (isBrowserNav(request, acceptHeader)) {
    return new Response(null, { status: 303, headers: { Location: "/", ...headers } });
  }
  return json({ signedOut: true }, 200, headers);
}

function googleConfigured(env) {
  return typeof env.GOOGLE_CLIENT_ID === "string" && env.GOOGLE_CLIENT_ID.length > 0 &&
    typeof env.GOOGLE_CLIENT_SECRET === "string" && env.GOOGLE_CLIENT_SECRET.length > 0;
}

// Legacy direct Google flow. Only reached when the platform auth module did
// not answer. Without a configured provider it shows sign-in unavailable,
// never a dead end, and a failed callback never creates a session.
async function handleGoogleStart(request, env, acceptHeader) {
  const url = new URL(request.url);
  if (!googleConfigured(env)) {
    if (isBrowserNav(request, acceptHeader)) return new Response(null, { status: 302, headers: { Location: "/" } });
    return json({ error: "google_auth_not_configured" }, 409);
  }
  const state = randomHex(16);
  const redirectUri = `${url.origin}/api/auth/google/callback`;
  const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  auth.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  auth.searchParams.set("redirect_uri", redirectUri);
  auth.searchParams.set("response_type", "code");
  auth.searchParams.set("scope", "openid email profile");
  auth.searchParams.set("state", state);
  auth.searchParams.set("prompt", "select_account");
  return new Response(null, {
    status: 302,
    headers: {
      Location: auth.toString(),
      "Set-Cookie": `${STATE_COOKIE}=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
    },
  });
}

async function handleGoogleCallback(request, env, acceptHeader) {
  const url = new URL(request.url);
  const fail = () =>
    isBrowserNav(request, acceptHeader)
      ? new Response(null, { status: 302, headers: { Location: "/" } })
      : json({ error: "google_auth_failed" }, 401);
  if (!googleConfigured(env)) {
    return isBrowserNav(request, acceptHeader)
      ? new Response(null, { status: 302, headers: { Location: "/" } })
      : json({ error: "google_auth_not_configured" }, 409);
  }
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieState = cookieValue(request, STATE_COOKIE);
  if (!code || !state || !cookieState || state !== cookieState) return fail();
  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${url.origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });
    if (!tokenResponse.ok) return fail();
    const tokens = await tokenResponse.json();
    if (!tokens || typeof tokens.id_token !== "string") return fail();
    const claimsPart = tokens.id_token.split(".")[1];
    if (!claimsPart) return fail();
    const claims = JSON.parse(atob(claimsPart.replace(/-/g, "+").replace(/_/g, "/")));
    if (!claims || !claims.sub || !claims.email) return fail();
    const db = env.DB;
    if (!db) return fail();
    await ensureSessionsTable(db);
    const token = randomHex(32);
    const expires = new Date(Date.now() + SESSION_DAYS * 86400_000).toISOString();
    await db.batch([
      db.prepare(
        "INSERT INTO shipsite_sessions (id,token_hash,user_sub,user_email,user_name,user_picture,expires_at) VALUES (?,?,?,?,?,?,?)"
      ).bind(`sess_${randomHex(8)}`, await sha256Hex(token), String(claims.sub), String(claims.email),
        claims.name ? String(claims.name) : null, claims.picture ? String(claims.picture) : null, expires),
      db.prepare("DELETE FROM shipsite_sessions WHERE user_sub=? AND expires_at <= ?").bind(String(claims.sub), expires),
    ]);
    const sessionCookie = `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`;
    const hintCookie = `${HINT_COOKIE}=${encodeURIComponent(String(claims.email))}; Path=/; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`;
    if (isBrowserNav(request, acceptHeader)) {
      return new Response(null, { status: 303, headers: { Location: "/", "Set-Cookie": `${sessionCookie}, ${hintCookie}` } });
    }
    return json({ signedIn: true, user: { email: String(claims.email), name: claims.name ? String(claims.name) : String(claims.email), picture: claims.picture ? String(claims.picture) : null }, plan: "free", subscription: false }, 200, { "Set-Cookie": `${sessionCookie}, ${hintCookie}` });
  } catch {
    return fail();
  }
}

// --- Stripe fulfillment -----------------------------------------------------
// fulfillStripeEvent receives an ALREADY VERIFIED Stripe event: no
// Stripe-Signature or OWNER_RELAY_SECRET check inside. Shared by the direct
// webhook and the relay. Dedupes by Stripe event id (shipsite_relay_events,
// also written by the relay) and by order/business effect (orders row).

async function ensureRelayEventTable(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_relay_events (
    event_id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    processed_at_ms INTEGER NOT NULL
  )`).run();
}

async function eventAlreadyProcessed(db, eventId) {
  await ensureRelayEventTable(db);
  const row = await db.prepare("SELECT event_id FROM shipsite_relay_events WHERE event_id=?").bind(eventId).first();
  return Boolean(row);
}

async function markEventProcessed(db, eventId, eventType) {
  await db.prepare("INSERT OR IGNORE INTO shipsite_relay_events (event_id,event_type,processed_at_ms) VALUES (?,?,?)")
    .bind(eventId, String(eventType || "").slice(0, 120), Date.now()).run();
}

function amountUsd(amountTotal, currency) {
  const usd = (amountTotal || 0) / 100;
  return String(currency || "").toLowerCase() === "usd" ? usd : null;
}

async function fulfillCheckoutSession(session, env) {
  const db = env.DB;
  const projectId = env.SHIPSITE_PROJECT_ID;
  const metadata = session.metadata || {};
  if (metadata.shipsite_project_id && String(metadata.shipsite_project_id) !== String(projectId)) {
    throw new Error("project_mismatch");
  }
  const paid = session.payment_status === "paid";
  if (!paid) return { received: true, pending: true };

  const orderId = metadata.order_id || `ord_${session.id}`;
  const existing = await db.prepare("SELECT id, status FROM shipsite_orders WHERE id=?").bind(orderId).first();
  if (existing && existing.status === "paid") {
    return { received: true, duplicate: true };
  }
  const tier = metadata.shipsite_tier_id || "free";
  const isSubscription = session.mode === "subscription";
  const buyerSub = metadata.buyer_sub || session.client_reference_id || null;
  const buyerEmail = session.customer_details?.email || session.customer_email || metadata.buyer_email || null;
  const now = new Date().toISOString();
  await db.batch([
    db.prepare(
      `INSERT INTO shipsite_orders (id,provider,mode,tier,buyer_sub,buyer_email,amount_total,currency,amount_usd,
        stripe_session_id,stripe_subscription_id,stripe_event_id,status,granted_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET
        status=excluded.status, stripe_event_id=excluded.stripe_event_id,
        stripe_subscription_id=excluded.stripe_subscription_id, granted_at=excluded.granted_at`
    ).bind(
      orderId, "stripe", session.livemode ? "live" : "test", tier, buyerSub, buyerEmail,
      session.amount_total ?? null, session.currency || null, amountUsd(session.amount_total, session.currency),
      session.id || null, session.subscription || null, null, "paid", now
    ),
  ]);
  if (buyerSub || buyerEmail) {
    const entId = `${buyerSub || buyerEmail}:${tier}`;
    await db.prepare(
      `INSERT INTO shipsite_entitlements (id,buyer_sub,buyer_email,tier,order_id,subscription,active,granted_at)
       VALUES (?,?,?,?,?,?,1,?)
       ON CONFLICT(id) DO UPDATE SET active=1, order_id=excluded.order_id, granted_at=excluded.granted_at`
    ).bind(entId, buyerSub || "", buyerEmail, tier, orderId, isSubscription ? 1 : 0, 1, now).run();
  }
  return { received: true };
}

async function fulfillRefund(refund, env, eventId) {
  const db = env.DB;
  const refundId = refund.id || eventId;
  const existingRefund = await db.prepare(
    "SELECT event_id FROM shipsite_relay_events WHERE event_id=?"
  ).bind(`refund:${refundId}`).first().catch(() => null);
  if (existingRefund) return { received: true, duplicate: true };
  const intent = refund.payment_intent || refund.charge || null;
  const order = intent
    ? await db.prepare("SELECT id, tier, buyer_sub, buyer_email FROM shipsite_orders WHERE id=? OR stripe_session_id=?")
        .bind(intent, intent).first().catch(() => null)
    : null;
  const now = new Date().toISOString();
  if (order) {
    await db.batch([
      db.prepare("UPDATE shipsite_orders SET status='refunded' WHERE id=?").bind(order.id),
      db.prepare("UPDATE shipsite_entitlements SET active=0 WHERE order_id=?").bind(order.id),
    ]);
  }
  await db.prepare("INSERT OR IGNORE INTO shipsite_relay_events (event_id,event_type,processed_at_ms) VALUES (?,?,?)")
    .bind(`refund:${refundId}`, "refund", Date.now()).run();
  return { received: true, refunded: Boolean(order) };
}

export async function fulfillStripeEvent(event, env) {
  if (!env.DB) return false;
  const session = event.data?.object;
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      if (await eventAlreadyProcessed(env.DB, event.id)) return { received: true, duplicate: true };
      const outcome = await fulfillCheckoutSession(session, env);
      await markEventProcessed(env.DB, event.id, event.type);
      return outcome;
    }
    case "charge.refunded":
    case "charge.refund.updated":
      return fulfillRefund(session, env, event.id);
    case "customer.subscription.deleted": {
      const subscriptionId = session?.id;
      if (!subscriptionId) return { received: true };
      await env.DB.batch([
        env.DB.prepare("UPDATE shipsite_orders SET status='canceled' WHERE stripe_subscription_id=?").bind(subscriptionId),
        env.DB.prepare("UPDATE shipsite_entitlements SET active=0 WHERE order_id IN (SELECT id FROM shipsite_orders WHERE stripe_subscription_id=?)").bind(subscriptionId),
      ]);
      return { received: true };
    }
    default:
      // Acknowledge unrelated notifications without side effects.
      return { received: true, ignored: true };
  }
}

async function verifyStripeSignature(header, rawBody, secret, nowSec = Math.floor(Date.now() / 1000)) {
  if (typeof header !== "string" || typeof secret !== "string" || secret.length < 16) return false;
  const fields = header.split(",").map((p) => p.trim());
  const timestamps = fields.filter((p) => /^t=\d+$/.test(p)).map((p) => Number(p.slice(2)));
  if (timestamps.length !== 1 || Math.abs(nowSec - timestamps[0]) > 300) return false;
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const payload = encoder.encode(`${timestamps[0]}.${rawBody}`);
  const signatures = fields.filter((p) => /^v1=[a-f0-9]{64}$/i.test(p)).map((p) => p.slice(3));
  for (const sig of signatures) {
    const bytes = Uint8Array.from(sig.match(/../g), (pair) => parseInt(pair, 16));
    if (await crypto.subtle.verify("HMAC", key, bytes, payload)) return true;
  }
  return false;
}

async function handlePayWebhook(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, { Allow: "POST" });
  const secret = env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return json({ error: "webhook_secret_not_configured" }, 503);
  const raw = await request.text();
  const header = request.headers.get("stripe-signature");
  if (!(await verifyStripeSignature(header, raw, secret))) return json({ error: "invalid_signature" }, 400);
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  if (!event || typeof event !== "object" || typeof event.type !== "string") return json({ error: "invalid_json" }, 400);
  await ensureOrderTables(env.DB);
  try {
    const outcome = await fulfillStripeEvent(event, env);
    if (outcome === false) return json({ error: "fulfillment_unconfirmed" }, 500);
    return json(outcome && typeof outcome === "object" ? outcome : { received: true });
  } catch (error) {
    return json({ error: String(error && error.message ? error.message : "fulfillment_failed") }, 400);
  }
}

async function handlePayPlan(request, env) {
  if (request.method === "POST") return json({ error: "sales_closed" }, 403);
  return json({ salesOpen: false, plans: [], project: env.SHIPSITE_PROJECT_ID || null });
}

async function handlePayStatus(request, env) {
  const key = env.STRIPE_SECRET_KEY || "";
  const live = key.startsWith("sk_live_") || key.startsWith("rk_live_");
  const test = key.startsWith("sk_test_") || key.startsWith("rk_test_");
  return json({
    keysBound: Boolean(key),
    mode: live ? "live" : test ? "test" : "setup",
    ready: Boolean(key) && Boolean(env.STRIPE_WEBHOOK_SECRET),
    project: env.SHIPSITE_PROJECT_ID || null,
    products: [],
  });
}

// Dispatcher: every route here runs only after handleShipsiteAuth and
// handleShipsiteRelay returned null for this request.
export async function handleShipsiteApi(request, env) {
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, "") || "/";
  const acceptHeader = request.headers.get("accept") || "";

  if (pathname === "/api/auth/me" && request.method === "GET") return handleMe(request, env);
  if (pathname === "/api/auth/logout" && (request.method === "POST" || request.method === "GET")) {
    return handleLogout(request, env, acceptHeader);
  }
  if (pathname === "/api/auth/config" && request.method === "GET") {
    // The platform auth module (handleShipsiteAuth) answers first when the
    // bridge is bound; this legacy config only reports the direct client.
    return json({ sign_in_ready: googleConfigured(env), provider: "google" });
  }
  if (pathname === "/api/auth/google/start" && request.method === "GET") {
    return handleGoogleStart(request, env, acceptHeader);
  }
  if (pathname === "/api/auth/google/callback" && request.method === "GET") {
    return handleGoogleCallback(request, env, acceptHeader);
  }
  if (pathname === "/api/pay/webhook") return handlePayWebhook(request, env);
  if (pathname === "/api/pay/plan") return handlePayPlan(request, env);
  if (pathname === "/api/pay/status" && request.method === "GET") return handlePayStatus(request, env);
  if (pathname === "/api/pay/checkout" && request.method === "POST") return json({ error: "sales_closed" }, 403);
  return null;
}

// Re-export so worker.mjs can mount the platform auth module alongside.
export { handleShipsiteAuth };
