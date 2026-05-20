const baseUrl = (process.env.SOUNDSOURCE_SMOKE_BASE_URL || "https://soundsource.store").replace(
  /\/+$/g,
  "",
);

const publicRoutes = [
  "/",
  "/policies",
  "/cart",
  "/account",
  "/vendor/portal",
];

const protectedPosts = [
  ["/api/checkout", { lines: [], policyAccepted: true }],
  ["/api/logistics/rates", {}],
  ["/api/logistics/labels", {}],
  ["/api/vendor/ship-from", {}],
];

const webhookPosts = [
  ["/api/payments/stripe/webhook", {}, [400, 503]],
  ["/api/logistics/webhooks/shippo", {}, [401, 503]],
];

function hasAppError(body) {
  return /Application error|Unhandled Runtime Error|Internal Server Error/i.test(body);
}

async function readJsonSafe(response) {
  const text = await response.text();
  try {
    return { text, json: JSON.parse(text) };
  } catch {
    return { text, json: null };
  }
}

async function checkPublicRoute(route) {
  const response = await fetch(`${baseUrl}${route}`, { cache: "no-store" });
  const body = await response.text();
  return {
    name: `GET ${route}`,
    ok: response.status === 200 && !hasAppError(body),
    status: response.status,
    detail: response.status === 200 ? "loaded" : body.slice(0, 140),
  };
}

async function checkProtectedPost(route, payload) {
  const response = await fetch(`${baseUrl}${route}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  const { json, text } = await readJsonSafe(response);
  return {
    name: `POST ${route} without auth`,
    ok: response.status === 401,
    status: response.status,
    detail: json?.message || text.slice(0, 140),
  };
}

async function checkWebhookPost(route, payload, allowedStatuses) {
  const response = await fetch(`${baseUrl}${route}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  const { json, text } = await readJsonSafe(response);
  return {
    name: `POST ${route} unsigned`,
    ok: allowedStatuses.includes(response.status),
    status: response.status,
    detail: json?.message || text.slice(0, 140),
  };
}

const results = [];

for (const route of publicRoutes) {
  results.push(await checkPublicRoute(route));
}

for (const [route, payload] of protectedPosts) {
  results.push(await checkProtectedPost(route, payload));
}

for (const [route, payload, allowedStatuses] of webhookPosts) {
  results.push(await checkWebhookPost(route, payload, allowedStatuses));
}

const failures = results.filter((result) => !result.ok);
for (const result of results) {
  const mark = result.ok ? "PASS" : "FAIL";
  console.log(`${mark} ${result.name} -> ${result.status} ${result.detail || ""}`.trim());
}

if (failures.length > 0) {
  console.error(`\n${failures.length} launch smoke check(s) failed for ${baseUrl}.`);
  process.exit(1);
}

console.log(`\nAll launch smoke checks passed for ${baseUrl}.`);
