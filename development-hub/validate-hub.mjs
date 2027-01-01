import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync("development-hub/index.html", "utf8");
const api = readFileSync("development-hub/hub-api.js", "utf8");
const config = readFileSync("development-hub/supabase-config.js", "utf8");
const migration = readFileSync("supabase/migrations/20270101010100_galendo_hub_schema.sql", "utf8");
const edge = readFileSync("supabase/functions/ai-assistant/index.ts", "utf8");

const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

check(/<!doctype html>/i.test(html), "Hub HTML document is missing its doctype.");
check(html.includes('src="./supabase-config.js"'), "Supabase browser config is not loaded.");
check(html.includes('src="./hub-api.js"'), "Hub backend adapter is not loaded.");
check(html.includes("PREVIEW MODE"), "Preview-only warning is missing.");
check(!/(?:anonKey|key)\\s*:\\s*["\\x27][^"\\x27]*service_role/i.test(config) && !/sk-[A-Za-z0-9]{20,}/i.test(config), "A server-only key appears in browser config.");
check(/enable row level security/i.test(migration), "RLS is not enabled in the migration.");
check(/public\.is_hub_admin\(\)/i.test(migration), "Admin policy helper is missing.");
check(/galendo-hub-private/i.test(migration), "Private storage bucket is missing.");
check(/auth\.getUser\(\)/.test(edge), "AI Edge Function does not validate the signed-in user.");
check(/is_hub_admin/.test(edge), "AI Edge Function does not verify admin membership.");
check(/AI_PROVIDER_API_KEY/.test(edge), "AI provider secret is not read server-side.");

const inlineScripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
check(inlineScripts.length > 0, "No inline application scripts were found.");
inlineScripts.forEach((match, index) => {
  try { new vm.Script(match[1], { filename: `index-inline-${index + 1}.js` }); }
  catch (error) { failures.push(`Inline script ${index + 1} has a syntax error: ${error.message}`); }
});
try { new vm.Script(api, { filename: "hub-api.js" }); }
catch (error) { failures.push(`Backend adapter syntax error: ${error.message}`); }

if (failures.length) {
  console.error("GALENDO Hub validation failed:");
  for (const failure of failures) console.error(" - " + failure);
  process.exitCode = 1;
} else {
  console.log(`GALENDO Hub validation passed. Checked ${inlineScripts.length} inline script(s), backend adapter, config safety, RLS and AI authorization guards.`);
}
