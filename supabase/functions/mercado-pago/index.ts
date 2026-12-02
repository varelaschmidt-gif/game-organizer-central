import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

const url = Deno.env.get("SUPABASE_URL")!;
const service = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const live = Deno.env.get("MP_ENVIRONMENT") === "production";
const headers = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info",
  "Cache-Control": "no-store",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });
const uuid = (s: unknown): s is string =>
  typeof s === "string" && /^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(s);
function credentials(venue: string) {
  const account = JSON.parse(Deno.env.get("MP_VENUE_ACCOUNTS") || "{}")[venue];
  if (!account?.token || !account.collector) throw Error("account_missing");
  return account as { token: string; collector: string };
}
async function mp(path: string, token: string, options: RequestInit = {}) {
  const result = await fetch("https://api.mercadopago.com" + path, {
    ...options,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  if (!result.ok) throw Error("provider_unavailable");
  return await result.json();
}
async function signed(request: Request, id: string) {
  const secret = Deno.env.get("MP_WEBHOOK_SECRET");
  const req = request.headers.get("x-request-id");
  const fields = Object.fromEntries(
    (request.headers.get("x-signature") || "").split(",").map((p) => p.trim().split("=")),
  );
  if (!secret || !req || !/^\d+$/.test(fields.ts || "") || !/^[0-9a-f]{64}$/i.test(fields.v1 || ""))
    return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const sig = Uint8Array.from(fields.v1.match(/../g)!, (b) => parseInt(b, 16));
  return crypto.subtle.verify(
    "HMAC",
    key,
    sig,
    enc.encode("id:" + id + ";request-id:" + req + ";ts:" + fields.ts + ";"),
  );
}
Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return reply(null);
  if (request.method !== "POST") return reply({}, 405);
  const query = new URL(request.url).searchParams;
  try {
    if (query.has("webhook")) {
      const id = query.get("data.id") || "",
        venue = query.get("venue");
      if (!/^\d+$/.test(id) || !uuid(venue) || !(await signed(request, id))) return reply({}, 401);
      const notification = await request.json();
      if (notification.type !== "payment") return reply({});
      const account = credentials(venue);
      const p = await mp("/v1/payments/" + id, account.token);
      if (
        String(p.id) !== id ||
        String(p.collector_id) !== String(account.collector) ||
        p.live_mode !== live ||
        !uuid(p.external_reference)
      )
        return reply({});
      const { data: a, error: lookup } = await service
        .from("mp_attempts")
        .select("finance_charges!inner(venue_id)")
        .eq("id", p.external_reference)
        .eq("finance_charges.venue_id", venue)
        .maybeSingle();
      if (lookup) throw lookup;
      if (!a) return reply({});
      const amount = Math.round(Number(p.transaction_amount) * 100);
      if (!Number.isSafeInteger(amount) || !p.currency_id || !p.status) return reply({}, 422);
      const { error } = await service.rpc("mp_reconcile", {
        _attempt: p.external_reference,
        _payment: id,
        _collector: String(p.collector_id),
        _amount: amount,
        _currency: p.currency_id,
        _live: live,
        _status: p.status,
        _approved: p.date_approved || null,
        _refunded: Number(p.transaction_amount_refunded) > 0,
      });
      if (error) throw error;
      return reply({});
    }
    const input = await request.json();
    const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: {
        headers: {
          Authorization:
            request.headers.get("Authorization") || "Bearer " + Deno.env.get("SUPABASE_ANON_KEY"),
        },
      },
      auth: { persistSession: false },
    });
    if (input.action === "configure" || input.action === "register") {
      const registering = input.action === "register";
      if (
        !uuid(input.venue) ||
        (registering
          ? typeof input.collector !== "string" || !/^\d{1,20}$/.test(input.collector)
          : typeof input.enabled !== "boolean")
      )
        return reply({}, 400);
      const {
        data: { user },
      } = await caller.auth.getUser();
      if (!user) return reply({}, 401);
      const { error: permission } = await caller.rpc("mp_admin_status", { _venue: input.venue });
      if (permission) return reply({}, 403);
      if (registering) {
        const account = credentials(input.venue);
        const me = await mp("/users/me", account.token);
        if (String(me.id) !== input.collector || String(account.collector) !== input.collector) {
          return reply(
            { error: "O ID informado não corresponde à conta autorizada para esta quadra." },
            422,
          );
        }
        const { error } = await service.from("mp_venues").upsert(
          {
            venue_id: input.venue,
            collector: input.collector,
            configured_by: user.id,
          },
          { onConflict: "venue_id", ignoreDuplicates: true },
        );
        if (error) throw error;
        const { data: saved, error: lookup } = await service
          .from("mp_venues")
          .select("collector")
          .eq("venue_id", input.venue)
          .single();
        if (lookup) throw lookup;
        if (saved.collector !== input.collector)
          return reply({ error: "Já existe outra conta registrada nesta quadra." }, 409);
        return reply({ ok: true });
      }
      if (!input.enabled) {
        const { error } = await service
          .from("mp_venues")
          .update({ enabled: false })
          .eq("venue_id", input.venue);
        if (error) throw error;
      } else {
        const account = credentials(input.venue);
        if (!Deno.env.get("MP_WEBHOOK_SECRET")) throw Error("account_missing");
        const me = await mp("/users/me", account.token);
        if (String(me.id) !== String(account.collector)) throw Error("account_missing");
        const { error } = await service.from("mp_venues").upsert({
          venue_id: input.venue,
          enabled: true,
          collector: String(me.id),
          configured_by: user.id,
        });
        if (error) throw error;
      }
      return reply({ ok: true });
    }
    if (
      !["available", "checkout"].includes(input.action) ||
      Number(uuid(input.charge)) + Number(uuid(input.guest)) !== 1
    )
      return reply({}, 400);
    const { data: context, error: permission } = await caller
      .rpc("mp_checkout_context", { _charge: input.charge || null, _guest: input.guest || null })
      .maybeSingle();
    if (permission) throw permission;
    if (input.action === "available") return reply({ available: !!context });
    if (!context) return reply({}, 403);
    const { venue_id, charge_id } = context;
    const account = credentials(venue_id);
    const { data: a, error } = await service
      .rpc("mp_prepare", { _charge: charge_id, _live: live })
      .single();
    if (error) throw error;
    if (a.collector !== String(account.collector)) throw Error("account_missing");
    if (a.checkout_url) return reply({ url: a.checkout_url });
    const pref = await mp("/checkout/preferences", account.token, {
      method: "POST",
      headers: { "X-Idempotency-Key": a.id },
      body: JSON.stringify({
        items: [
          {
            id: a.id,
            title: "Pagamento da quadra",
            quantity: 1,
            currency_id: "BRL",
            unit_price: Number(a.checkout_total) / 100,
          },
        ],
        external_reference: a.id,
        notification_url:
          url + "/functions/v1/mercado-pago?webhook=1&venue=" + venue_id + "&source_news=webhooks",
        expires: true,
        expiration_date_from: new Date().toISOString(),
        expiration_date_to: new Date(a.expires_at).toISOString(),
        payment_methods: {
          excluded_payment_types: [
            "credit_card",
            "debit_card",
            "prepaid_card",
            "ticket",
            "atm",
          ].map((id) => ({ id })),
        },
      }),
    });
    const checkout = live ? pref.init_point : pref.sandbox_init_point;
    if (!checkout || !/^https:\/\/(www|sandbox)\.mercadopago\.com\.br\//.test(checkout))
      throw Error("provider_unavailable");
    const { error: saved } = await service
      .from("mp_attempts")
      .update({ checkout_url: checkout })
      .eq("id", a.id);
    if (saved) throw saved;
    return reply({ url: checkout });
  } catch (err) {
    return reply(
      {
        error:
          err instanceof Error && err.message === "account_missing"
            ? "Conta recebedora ainda não configurada para esta quadra."
            : "Não foi possível concluir a operação.",
      },
      503,
    );
  }
});
