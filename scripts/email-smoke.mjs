#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";

const envFile = process.argv[2] ?? ".env.local";

function parseEnvFile(path) {
  if (!existsSync(path)) {
    return {};
  }

  const env = {};
  const content = readFileSync(path, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator < 0) continue;

    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

const env = { ...parseEnvFile(envFile), ...process.env };
const provider = env.SOUNDSOURCE_EMAIL_PROVIDER || "sandbox";
const from = env.SOUNDSOURCE_EMAIL_FROM || "SoundSource <orders@soundsource.store>";
const to = env.SOUNDSOURCE_EMAIL_TEST_TO || env.SOUNDSOURCE_EMAIL_TEST_RECIPIENT;

if (provider === "sandbox") {
  console.log("PASS email provider is sandbox; no external email sent.");
  process.exit(0);
}

if (provider !== "resend") {
  console.error(`FAIL unsupported SOUNDSOURCE_EMAIL_PROVIDER=${provider}`);
  process.exit(1);
}

if (!env.RESEND_API_KEY) {
  console.error("FAIL RESEND_API_KEY is required for live Resend email delivery.");
  process.exit(1);
}

if (!to) {
  console.error("FAIL set SOUNDSOURCE_EMAIL_TEST_TO to receive the smoke email.");
  process.exit(1);
}

const response = await fetch("https://api.resend.com/emails", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${env.RESEND_API_KEY}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    from,
    to: [to],
    subject: "SoundSource transactional email smoke test",
    text: "SoundSource transactional email delivery is configured.",
    html: "<p>SoundSource transactional email delivery is configured.</p>",
  }),
});

const payload = await response.json().catch(() => ({}));
if (!response.ok) {
  console.error(`FAIL Resend returned ${response.status}: ${payload.message || "unknown error"}`);
  process.exit(1);
}

console.log(`PASS Resend accepted smoke email ${payload.id || ""}`.trim());
