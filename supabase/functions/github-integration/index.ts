import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

function getSupabasePublishableKey(): string {
  const raw = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "";
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const preferred = parsed.default;
    if (typeof preferred === "string" && preferred) return preferred;
    const first = Object.values(parsed).find((value) => typeof value === "string" && value);
    if (typeof first === "string") return first;
  } catch {
    // Fall back to the legacy key during Supabase's API-key migration.
  }
  return Deno.env.get("SUPABASE_ANON_KEY") || "";
}

const GH_API = "https://api.github.com";
const GH_VERSION = "2022-11-28";

function json(body: unknown, status = 200, origin = "") {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Vary": "Origin",
      ...(origin ? { "Access-Control-Allow-Origin": origin } : {}),
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
    },
  });
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function derLength(length: number): Uint8Array {
  if (length < 128) return new Uint8Array([length]);
  const bytes: number[] = [];
  let value = length;
  while (value > 0) {
    bytes.unshift(value & 255);
    value >>>= 8;
  }
  return new Uint8Array([0x80 | bytes.length, ...bytes]);
}

function der(tag: number, value: Uint8Array): Uint8Array {
  return new Uint8Array([tag, ...derLength(value.length), ...value]);
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function decodePrivateKey(pemValue: string): Uint8Array {
  const pem = pemValue.replaceAll("\\n", "\n").trim();
  const match = pem.match(/-----BEGIN ([A-Z ]+)-----([\s\S]+?)-----END \1-----/);
  if (!match) throw new Error("GitHub App private key is invalid.");
  const bytes = Uint8Array.from(atob(match[2].replace(/\s/g, "")), c => c.charCodeAt(0));
  if (match[1] === "PRIVATE KEY") return bytes; // PKCS#8
  if (match[1] !== "RSA PRIVATE KEY") throw new Error("Use an RSA GitHub App private key.");
  const rsaOid = new Uint8Array([0x30,0x0d,0x06,0x09,0x2a,0x86,0x48,0x86,0xf7,0x0d,0x01,0x01,0x01,0x05,0x00]);
  return der(0x30, concat(
    der(0x02, new Uint8Array([0])),
    rsaOid,
    der(0x04, bytes),
  ));
}

async function createAppJwt(appId: string, privateKeyPem: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(new TextEncoder().encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const payload = base64Url(new TextEncoder().encode(JSON.stringify({ iss: appId, iat: now - 60, exp: now + 540 })));
  const input = header + "." + payload;
  const keyBytes = decodePrivateKey(privateKeyPem);
  const key = await crypto.subtle.importKey(
    "pkcs8", keyBytes,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false, ["sign"],
  );
  const signature = new Uint8Array(await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(input),
  ));
  return input + "." + base64Url(signature);
}

async function githubRequest(path: string, token: string, method = "GET", body?: unknown) {
  const response = await fetch(GH_API + path, {
    method,
    headers: {
      "Accept": "application/vnd.github+json",
      "Authorization": "Bearer " + token,
      "X-GitHub-Api-Version": GH_VERSION,
      "User-Agent": "GALENDO-Development-Hub",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const status = response.status === 404 ? 404 : response.status === 403 ? 403 : 502;
    throw Object.assign(new Error("GitHub request failed. Check App installation and the permissions required for this action."), { status });
  }
  return data;
}

Deno.serve(async (req: Request) => {
  const allowedOrigin = Deno.env.get("HUB_APP_ORIGIN") || "";
  const origin = req.headers.get("Origin") || "";
  if (!allowedOrigin) return json({ error: "HUB_APP_ORIGIN must be configured on the server." }, 503);
  if (!origin || origin !== allowedOrigin) return json({ error: "Origin is not allowed." }, 403);
  const corsOrigin = allowedOrigin;

  if (req.method === "OPTIONS") return json({ ok: true }, 200, corsOrigin);
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405, corsOrigin);

  try {
    const authorization = req.headers.get("Authorization");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = getSupabasePublishableKey();
    if (!authorization || !supabaseUrl || !anonKey) {
      return json({ error: "Admin authentication is not configured." }, 503, corsOrigin);
    }
    const supabase = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) return json({ error: "Sign in required." }, 401, corsOrigin);
    const { data: isAdmin, error: adminError } = await supabase.rpc("is_hub_admin_mfa");
    if (adminError || isAdmin !== true) return json({ error: "Admin access required." }, 403, corsOrigin);

    const appId = Deno.env.get("GITHUB_APP_ID") || "";
    const privateKey = Deno.env.get("GITHUB_APP_PRIVATE_KEY") || "";
    const installationId = Deno.env.get("GITHUB_APP_INSTALLATION_ID") || "";
    if (!appId || !privateKey || !installationId) {
      return json({ error: "GitHub App is not configured on the server." }, 503, corsOrigin);
    }

    let body: { action?: unknown; repository?: unknown; path?: unknown; limit?: unknown; branch?: unknown; source_branch?: unknown; title?: unknown; head?: unknown; base?: unknown; body?: unknown; draft?: unknown };
    try { body = await req.json(); }
    catch { return json({ error: "Request body must be valid JSON." }, 400, corsOrigin); }

    const action = body.action;
    const allowedActions = new Set(["repositories", "branches", "commits", "workflow_runs", "file_contents", "issues", "pull_requests", "create_branch", "create_pull_request", "create_issue"]);
    if (typeof action !== "string" || !allowedActions.has(action)) {
      return json({ error: "Unsupported GitHub action." }, 400, corsOrigin);
    }

    const appJwt = await createAppJwt(appId, privateKey);
    const installation = await githubRequest(
      "/app/installations/" + encodeURIComponent(installationId) + "/access_tokens",
      appJwt, "POST", {},
    );
    const token = installation.token;
    if (typeof token !== "string" || !token) return json({ error: "GitHub installation token was not issued." }, 502, corsOrigin);

    if (action === "repositories") {
      const result = await githubRequest("/installation/repositories?per_page=100", token);
      const repositories = (result.repositories || []).map((r: any) => ({
        full_name: r.full_name, private: Boolean(r.private), default_branch: r.default_branch,
        description: r.description || "", html_url: r.html_url,
      }));
      return json({ repositories }, 200, corsOrigin);
    }

    const repository = typeof body.repository === "string" ? body.repository.trim() : "";
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) {
      return json({ error: "Enter a repository as owner/name." }, 400, corsOrigin);
    }
    const safeRepo = repository.split("/").map(encodeURIComponent).join("/");
    const limit = Number.isInteger(body.limit) ? Math.min(30, Math.max(1, Number(body.limit))) : 15;

    if (action === "create_branch") {
      const branchName = typeof body.branch === "string" ? body.branch.trim() : "";
      const sourceBranch = typeof body.source_branch === "string" ? body.source_branch.trim() : "";
      if (!/^[A-Za-z0-9._/-]{1,180}$/.test(branchName) || branchName.startsWith("/") ||
          branchName.endsWith("/") || branchName.includes("..") || branchName.includes("//") ||
          branchName.endsWith(".lock") || /[ ~^:?*\\[\\]\\\\]/.test(branchName) ||
          /^(main|master|gh-pages)$/i.test(branchName)) {
        return json({ error: "Enter a valid new branch name. Protected default branch names cannot be used." }, 400, corsOrigin);
      }
      if (!/^[A-Za-z0-9._/-]{1,180}$/.test(sourceBranch) || sourceBranch.includes("..") || sourceBranch.startsWith("/") || sourceBranch.endsWith("/")) {
        return json({ error: "Enter a valid existing source branch." }, 400, corsOrigin);
      }
      const source = await githubRequest("/repos/" + safeRepo + "/branches/" + encodeURIComponent(sourceBranch), token);
      const created = await githubRequest("/repos/" + safeRepo + "/git/refs", token, "POST", {
        ref: "refs/heads/" + branchName, sha: source.commit.sha,
      });
      return json({ branch: { name: branchName, sha: created.object?.sha || source.commit.sha, html_url: "https://github.com/" + repository + "/tree/" + branchName } }, 201, corsOrigin);
    }

    if (action === "create_issue") {
      const title = typeof body.title === "string" ? body.title.trim() : "";
      const issueBody = typeof body.body === "string" ? body.body : "";
      if (!title || title.length > 180 || issueBody.length > 5000) {
        return json({ error: "Provide an issue title and a description under 5,000 characters." }, 400, corsOrigin);
      }
      const created = await githubRequest("/repos/" + safeRepo + "/issues", token, "POST", {
        title, body: issueBody,
      });
      return json({ issue: {
        number: created.number, title: created.title, state: created.state,
        html_url: created.html_url,
      } }, 201, corsOrigin);
    }

    if (action === "create_pull_request") {
      const title = typeof body.title === "string" ? body.title.trim() : "";
      const head = typeof body.head === "string" ? body.head.trim() : "";
      const base = typeof body.base === "string" ? body.base.trim() : "";
      const prBody = typeof body.body === "string" ? body.body : "";
      if (!title || title.length > 180 || !head || !base || head === base ||
          !/^[A-Za-z0-9._/-]{1,180}$/.test(head) || !/^[A-Za-z0-9._/-]{1,180}$/.test(base) ||
          head.includes("..") || base.includes("..") || prBody.length > 5000) {
        return json({ error: "Provide a valid title, different head/base branches and a description under 5,000 characters." }, 400, corsOrigin);
      }
      const created = await githubRequest("/repos/" + safeRepo + "/pulls", token, "POST", {
        title, head, base, body: prBody, draft: Boolean(body.draft),
      });
      return json({ pull_request: {
        number: created.number, title: created.title, state: created.state,
        html_url: created.html_url, draft: Boolean(created.draft),
      } }, 201, corsOrigin);
    }

    if (action === "file_contents") {
      const filePath = typeof body.path === "string" ? body.path.trim() : "";
      const segments = filePath.split("/");
      if (!filePath || filePath.length > 500 || filePath.includes("\\\\") ||
          segments.some((part) => !part || part === "." || part === "..")) {
        return json({ error: "Enter a safe repository-relative file path." }, 400, corsOrigin);
      }
      const safePath = segments.map(encodeURIComponent).join("/");
      const file = await githubRequest("/repos/" + safeRepo + "/contents/" + safePath, token);
      if (file.type !== "file" || file.encoding !== "base64" || Number(file.size) > 150000) {
        return json({ error: "Only text files up to 150 KB are supported in the code viewer." }, 413, corsOrigin);
      }
      const encoded = String(file.content || "").replace(/\\s/g, "");
      const binary = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
      const content = new TextDecoder("utf-8", { fatal: false }).decode(binary);
      return json({
        file: {
          path: file.path, name: file.name, sha: file.sha,
          size: file.size, html_url: file.html_url, content
        }
      }, 200, corsOrigin);
    }

    if (action === "branches") {
      const result = await githubRequest("/repos/" + safeRepo + "/branches?per_page=" + limit, token);
      return json({ branches: result.map((b: any) => ({
        name: b.name, protected: Boolean(b.protected), commit_sha: b.commit?.sha || "",
      })) }, 200, corsOrigin);
    }
    if (action === "commits") {
      const result = await githubRequest("/repos/" + safeRepo + "/commits?per_page=" + limit, token);
      return json({ commits: result.map((c: any) => ({
        sha: c.sha, message: c.commit?.message || "", author: c.commit?.author?.name || "",
        date: c.commit?.author?.date || "", html_url: c.html_url,
      })) }, 200, corsOrigin);
    }
    if (action === "issues") {
      const result = await githubRequest("/repos/" + safeRepo + "/issues?state=all&per_page=" + limit, token);
      return json({ issues: result.filter((item: any) => !item.pull_request).map((item: any) => ({
        number: item.number, title: item.title, state: item.state,
        created_at: item.created_at, html_url: item.html_url,
        labels: (item.labels || []).map((label: any) => label.name).slice(0, 10),
      })) }, 200, corsOrigin);
    }
    if (action === "pull_requests") {
      const result = await githubRequest("/repos/" + safeRepo + "/pulls?state=all&per_page=" + limit, token);
      return json({ pull_requests: result.map((item: any) => ({
        number: item.number, title: item.title, state: item.state,
        draft: Boolean(item.draft), created_at: item.created_at,
        html_url: item.html_url, head: item.head?.ref || "", base: item.base?.ref || "",
      })) }, 200, corsOrigin);
    }
    const result = await githubRequest("/repos/" + safeRepo + "/actions/runs?per_page=" + limit, token);
    return json({ workflow_runs: (result.workflow_runs || []).map((run: any) => ({
      name: run.name, status: run.status, conclusion: run.conclusion,
      branch: run.head_branch, created_at: run.created_at, html_url: run.html_url,
    })) }, 200, corsOrigin);
  } catch (error) {
    const status = Number((error as { status?: number }).status) || 500;
    const message = error instanceof Error ? error.message : "Unexpected server error.";
    return json({ error: message }, status, Deno.env.get("HUB_APP_ORIGIN") || req.headers.get("Origin") || "*");
  }
});
