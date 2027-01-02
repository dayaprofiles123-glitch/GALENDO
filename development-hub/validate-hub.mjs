import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync("development-hub/index.html", "utf8");
const api = readFileSync("development-hub/hub-api.js", "utf8");
const config = readFileSync("development-hub/supabase-config.js", "utf8");
const migration = readFileSync("supabase/migrations/20270101010100_galendo_hub_schema.sql", "utf8");
const edge = readFileSync("supabase/functions/ai-assistant/index.ts", "utf8");
const githubEdge = readFileSync("supabase/functions/github-integration/index.ts", "utf8");
const doc = readFileSync("development-hub/SUPABASE-SETUP.md", "utf8");
const ghDoc = readFileSync("development-hub/GITHUB-APP-SETUP.md", "utf8");

const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

check(/id="menuToggle"/.test(html) && /function closeMobileNavigation\(\)/.test(html), "Accessible hamburger navigation controls are missing.");
check(/id="navBackdrop"/.test(html) && /\$\('#navBackdrop'\)\.onclick=closeMobileNavigation/.test(html), "Mobile navigation backdrop does not close the sidebar.");
check(/overflow-y:auto/.test(html) && /overscroll-behavior-y:contain/.test(html), "Sidebar scrolling support is missing.");
check(/document\.addEventListener\('keydown',[\s\S]*?closeMobileNavigation\(\)/.test(html), "Escape key does not close mobile navigation.");
check(/setAttribute\('aria-expanded',String\(opened\)\)/.test(html), "Hamburger menu expanded state is not announced accessibly.");
check(/<!doctype html>/i.test(html), "Hub HTML document is missing its doctype.");
check(html.includes('src="./supabase-config.js"'), "Supabase browser config is not loaded.");
check(html.includes('src="./hub-api.js"'), "Hub backend adapter is not loaded.");
check(html.includes("PREVIEW MODE"), "Preview-only warning is missing.");
check(!/(?:anonKey|key)\\s*:\\s*["\\x27][^"\\x27]*service_role/i.test(config) && !/sk-[A-Za-z0-9]{20,}/i.test(config), "A server-only key appears in browser config.");
check(/enable row level security/i.test(migration), "RLS is not enabled in the migration.");
check(/public\.is_hub_admin\(\)/i.test(migration), "Admin policy helper is missing.");
check(migration.includes("public.is_hub_admin_mfa()"), "Database policies do not require verified MFA.");
check(migration.includes("with check (bucket_id = 'galendo-hub-private' and public.is_hub_admin_mfa())"), "Private storage writes do not require verified MFA.");
check(/is_hub_admin_mfa/.test(edge) && /is_hub_admin_mfa/.test(githubEdge), "AI and GitHub Edge Functions do not require verified MFA.");
check(/getAuthenticatorAssuranceLevel/.test(html) && /hubMfaVerify/.test(html), "Sign-in does not enforce authenticator challenges.");
check(html.includes("!/^\\d{6}$/.test(code)"), "MFA challenge must accept exactly six numeric digits.");
check(/galendo-hub-private/i.test(migration), "Private storage bucket is missing.");
check(/auth\.getUser\(\)/.test(edge), "AI Edge Function does not validate the signed-in user.");
check(/SUPABASE_PUBLISHABLE_KEYS/.test(edge) && /SUPABASE_PUBLISHABLE_KEYS/.test(githubEdge), "Edge Functions do not support Supabase publishable key environment variables.");
check(/is_hub_admin/.test(edge), "AI Edge Function does not verify admin membership.");
check(/AI_PROVIDER_API_KEY/.test(edge), "AI provider secret is not read server-side.");
check(/consume_hub_ai_quota/.test(edge) && /consume_hub_ai_quota/.test(migration) && /request_count < 30/.test(migration) && /input_chars \+ excluded\.input_chars <= 100000/.test(migration), "AI daily usage quota is missing or does not enforce its limits.");
check(/if \(!configuredOrigin\)/.test(edge) && /if \(!allowedOrigin\)/.test(githubEdge) && /Boolean\(requestOrigin\) && requestOrigin === configuredOrigin/.test(edge) && /!origin \|\| origin !== allowedOrigin/.test(githubEdge), "Edge Functions do not require an exact configured application origin.");
check(/anthropic-version/.test(edge) && /api\.anthropic\.com\/v1\/messages/.test(edge) && /api\.openai\.com\/v1\/chat\/completions/.test(edge), "OpenAI and Anthropic provider adapters are incomplete.");
check(/AI_PROVIDER/.test(doc) && /parent\/guardian/.test(doc), "AI provider setup or billing supervision guidance is missing.");
check(/id="uploadAsset"/.test(html) && /uploadPrivateFile/.test(html), "Private asset upload UI is not connected to the adapter.");
check(/10 \* 1024 \* 1024/.test(api), "Private uploads do not enforce the 10 MB limit.");
check(/allowedTypes/.test(api), "Private uploads do not enforce an allow-list of file types.");
check(/Storage cleanup also failed/.test(api) && /remove\(\[path\]\)/.test(api), "Private upload failures do not attempt storage rollback.");
check(!/image\/svg\+xml/.test(api), "Active SVG uploads should not be allowed in the private asset uploader.");
check(/Hub admins read activity logs/.test(migration), "Audit log read-only policy is missing.");
check(/revoke insert, update, delete on public\.hub_activity_logs from anon, authenticated/i.test(migration), "Authenticated browser roles can modify audit logs.");
check(/Array\.isArray\(saved\.clients\)/.test(html), "Local demo client records are not restored from browser storage.");
check(/if\(state\.backendMode\)/.test(html) && /cloudCacheCleared:true/.test(html) && /localStorage\.setItem\(STORE,JSON\.stringify\(safeState\)\)/.test(html), "Cloud-mode persistence may cache private cloud records in browser localStorage.");
check(/id="clientSearch"/.test(html) && /data-client-delete/.test(html), "Client directory search or delete controls are missing.");
check(/data-page="tasks"/.test(html) && /id="hubTaskList"/.test(html), "Task Manager navigation or list is missing.");
check(/data-task-edit/.test(html), "Task editing controls are missing.");
check(/data-product-edit/.test(html), "Product editing controls are missing.");
check(/data-client-edit/.test(html), "Client editing controls are missing.");
check(/id="bugList"/.test(html) && /id="saveBug"/.test(html), "Quality Lab bug tracker controls are missing.");
check(/data-bug-status/.test(html) && /data-bug-edit/.test(html) && /data-bug-delete/.test(html), "Bug tracker status/edit/delete actions are missing.");
check(/hub_bugs/.test(migration) && /alter table public\.hub_bugs enable row level security/i.test(migration), "Secure bug tracker database table is missing.");
check(/bugs: "hub_bugs"/.test(api) && /loadCloudBugs/.test(html), "Bug tracker cloud adapter or loader is missing.");
check(/clientProjectInput/.test(html) && /clientNotesInput/.test(html) && /project_id/.test(html), "Project-linked client requirements fields are missing.");
check(/add column if not exists project_id uuid references public\.hub_projects/i.test(migration), "Client-to-project database link is missing.");
check(/id="taskSearch"/.test(html) && /id="taskStatusFilter"/.test(html) && /id="taskPriorityFilter"/.test(html), "Task filters are missing.");
check(/Tasks Due Soon/.test(html) && /Upcoming task deadlines/.test(html), "Dashboard deadline overview is missing.");
check(/bugs:\[\]/.test(html), "Demo reset does not clear bug records.");

check(/id="testRunList"/.test(html) && /create\('tests'/.test(html), "Test run history is not wired.");
check(/id="saveTimeEntry"/.test(html) && /create\('timeEntries'/.test(html), "Time tracking is not wired.");
check(/loadCloudRoadmap/.test(html) && /saveRoadmapItem/.test(html), "Cloud roadmap sync is missing.");
check(/data-asset-open/.test(html) && /createSignedAssetUrl/.test(api) && /removeAsset/.test(api), "Private asset open/delete actions are missing.");
check(/hub_roadmap_progress/.test(migration) && /hub_notifications/.test(migration) && /hub_time_entries/.test(migration), "Workflow database tables are missing.");
const migrationLines = migration.split(/\\r?\\n/).map(line => line.trim());
const sqlDollarOpenCount = migrationLines.filter(line => line === "as $" || line === "do $").length;
const sqlDollarCloseCount = migrationLines.filter(line => line === "$;" || line === "end $;").length;
check(sqlDollarOpenCount === sqlDollarCloseCount, "SQL dollar-quote opening and closing delimiters do not balance.");
check(!migrationLines.some(line => ["as $", "do $", "$;", "end $;"].includes(line)), "A malformed single-dollar SQL delimiter remains.");

check(/create\('projects'/.test(html) && /update\('projects'/.test(html) && /remove\('projects'/.test(html), "Project cloud CRUD is not wired.");
check(/create\('clients'/.test(html) && /remove\('clients'/.test(html), "Client cloud create/delete is not wired.");
check(/create\('products'/.test(html) && /remove\('products'/.test(html), "Product cloud create/delete is not wired.");
check(/create\('tasks'/.test(html) && /update\('tasks'/.test(html) && /remove\('tasks'/.test(html), "Task cloud CRUD is not wired.");
check(/loadCloudProjects/.test(html) && /loadCloudClients/.test(html) && /loadCloudProducts/.test(html) && /loadCloudTasks/.test(html), "Cloud module loaders are missing.");
check(/data-milestone-delete/.test(html) && /loadProjectMilestones/.test(html), "Project milestone management is missing.");
check(/priority text not null default 'medium'/.test(migration) && /newTaskPriority/.test(html), "Task priority is not persisted or exposed.");
check(/projectTargetDate/.test(html) && /target_date/.test(migration), "Project target-date controls are missing.");
check(/projectVersion/.test(html) && /app_version/.test(migration), "App version tracking is missing.");
check(/projectBuild/.test(html) && /build_number/.test(migration), "App build tracking is missing.");
check(/projectRelease/.test(html) && /release_status/.test(migration), "App release tracking is missing.");
check(/projectRepository/.test(html) && /repository_url/.test(migration), "Project repository URL tracking is missing.");
check(/projectDeployment/.test(html) && /deployment_url/.test(migration), "Project deployment URL tracking is missing.");
check(/id="exportTimeReport"/.test(html) && /galendo-development-time-report\.csv/.test(html), "Analytics CSV export is missing.");
check(/cloudRecords/.test(html) && /api\.list\(kind/.test(html), "Connected-cloud manual backup export is missing.");
check(/auditLogs: "hub_activity_logs"/.test(api) && /loadCloudAuditLogs/.test(html), "Dashboard audit log integration is missing.");

check(/id="timeEntryList"/.test(html) && /create\('timeEntries'/.test(html), "Time entry history is missing.");
check(/data-notification-read/.test(html) && /create\('notifications'/.test(html), "Notification create/read controls are missing.");
check(/Array\.isArray\(saved\.notifications\)/.test(html) && /Array\.isArray\(saved\.timeEntries\)/.test(html), "Local reminder or time-entry persistence is missing.");
check(/listMfaFactors/.test(api) && /verifyMfaFactor/.test(api) && /id="enrollMfa"/.test(html), "Admin MFA controls are missing.");
check(/checkReadiness/.test(api) && /id="runBackendCheck"/.test(html) && /id="backendCheckResults"/.test(html), "Read-only backend readiness diagnostics are missing.");
check(/hub_activity_logs/.test(api) && /galendo-hub-private/.test(api), "Backend readiness diagnostics do not cover audit data and private storage.");
check(/changePassword/.test(api) && /id="changeAdminPassword"/.test(html), "Admin password update control is missing.");
check(/githubRead/.test(api) && /id="githubAction"/.test(html), "GitHub read-only connection UI is missing.");
check(/auth\.getUser\(\)/.test(githubEdge) && /is_hub_admin/.test(githubEdge), "GitHub Edge Function does not enforce admin authorization.");
check(/GITHUB_APP_PRIVATE_KEY/.test(githubEdge) && /access_tokens/.test(githubEdge), "GitHub App installation token handling is missing.");
check(/workflow_runs/.test(githubEdge) && /branches/.test(githubEdge) && /commits/.test(githubEdge), "GitHub read-only repository actions are incomplete.");
check(/action === "issues"/.test(githubEdge) && /action === "pull_requests"/.test(githubEdge) && /value="issues"/.test(html) && /value="pull_requests"/.test(html), "GitHub issues or pull request read-only integration is missing.");
check(/action === "create_branch"/.test(githubEdge) && /action === "create_pull_request"/.test(githubEdge) && /githubWrite/.test(api), "GitHub branch or pull request write action is missing.");
check(/action === "create_issue"/.test(githubEdge) && /value="create_issue"/.test(html) && /githubIssueFields/.test(html), "GitHub issue creation controls are missing.");
check(/is_hub_admin_mfa\(\)/.test(ghDoc) && /Read and write/.test(ghDoc), "GitHub App permissions or MFA requirements are not documented.");
check(/legally authorized adult/.test(doc) && /Reddit Data API Terms/.test(doc), "Reddit legal eligibility and migration blockers are not documented.");
check(/window\.confirm\(confirmation/.test(html) && /githubBranchFields/.test(html) && /githubPrFields/.test(html), "GitHub write actions lack explicit confirmation or input controls.");
check(/is_hub_admin_mfa/.test(githubEdge), "GitHub integration is missing MFA admin authorization.");
check(/file_contents/.test(githubEdge) && /150000/.test(githubEdge), "GitHub read-only text code viewer is missing or lacks size limit.");
check(/id="githubFilePath"/.test(html) && /action==='file_contents'/.test(html), "GitHub text file viewer UI is missing.");
check(/log_hub_activity/.test(migration) && /hub_audit_activity/.test(migration), "Automatic append-only audit event triggers are missing.");
check(/auditLogs: "hub_activity_logs"/.test(api) && /loadCloudAuditLogs/.test(html), "Dashboard audit log integration is missing.");
check(/state\.auditLogs\.slice\(0,5\)/.test(html), "Dashboard does not display recent cloud audit events.");
check(/file_contents/.test(githubEdge) && /githubFilePath/.test(html), "GitHub repository source viewer is missing.");


check(!/GITHUB_APP_PRIVATE_KEY/.test(config) && !/GITHUB_APP_PRIVATE_KEY/.test(html), "A GitHub private key appears in browser files.");
check(/\[functions\.github-integration\][\s\S]*verify_jwt = true/.test(readFileSync("supabase/config.toml", "utf8")), "GitHub Edge Function JWT verification is not enabled.");


const inlineScripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
check(inlineScripts.length > 0, "No inline application scripts were found.");
inlineScripts.forEach((match, index) => {
  try { new vm.Script(match[1], { filename: `index-inline-${index + 1}.js` }); }
  catch (error) { failures.push(`Inline script ${index + 1} has a syntax error: ${error.stack || error.message}`); }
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
