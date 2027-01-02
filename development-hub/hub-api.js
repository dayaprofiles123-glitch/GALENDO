/* GALENDO Hub backend adapter.
 * Load after supabase-config.js and the Supabase JS v2 CDN script.
 * The UI must use this adapter instead of storing confidential records in localStorage.
 */
(function () {
  const cfg = window.GALENDO_SUPABASE_CONFIG || {};
  let client = null;
  function getClient() {
    if (client) return client;
    if (!cfg.url || !cfg.anonKey || !window.supabase?.createClient) {
      throw new Error("Supabase is not configured. The Hub is in local preview mode.");
    }
    client = window.supabase.createClient(cfg.url, cfg.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    return client;
  }
  async function requireAdmin() {
    const supabase = getClient();
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !sessionData.session) throw new Error("Please sign in.");
    const { data, error } = await supabase.rpc("is_hub_admin");
    if (error || data !== true) throw new Error("Administrator permission required.");
    return supabase;
  }
  async function checked(query) {
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return data;
  }
  const tables = {
    projects: "hub_projects", tasks: "hub_tasks", clients: "hub_clients",
    products: "hub_products", assets: "hub_assets", tests: "hub_test_runs",
    bugs: "hub_bugs", roadmap: "hub_roadmap_progress", notifications: "hub_notifications",
    timeEntries: "hub_time_entries", milestones: "hub_project_milestones", auditLogs: "hub_activity_logs"
  };
  const api = {
    checkReadiness: async () => {
      const supabase = getClient();
      const checks = [];
      const add = (label, ok, detail) => checks.push({ label, ok: Boolean(ok), detail: String(detail || "") });
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session) {
        add("Admin session", false, "Sign in to the Hub administrator account.");
        return { checks, checkedAt: new Date().toISOString() };
      }
      add("Admin session", true, "A Supabase session is active.");
      const { data: admin, error: adminError } = await supabase.rpc("is_hub_admin");
      add("Hub administrator approval", !adminError && admin === true, adminError ? adminError.message : (admin ? "Account is on the Hub admin allow-list." : "This account is not listed in hub_admins."));
      if (adminError || admin !== true) return { checks, checkedAt: new Date().toISOString() };
      const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      const aal2 = !assuranceError && assurance?.currentLevel === "aal2";
      add("Verified MFA session (AAL2)", aal2, assuranceError ? assuranceError.message : ("Current: " + (assurance?.currentLevel || "unknown") + "; next: " + (assurance?.nextLevel || "unknown")));
      if (!aal2) {
        add("Protected database and storage", false, "Verify the TOTP authenticator challenge, then run this check again.");
        return { checks, checkedAt: new Date().toISOString() };
      }
      const { data: mfaAdmin, error: mfaAdminError } = await supabase.rpc("is_hub_admin_mfa");
      add("MFA admin policy", !mfaAdminError && mfaAdmin === true, mfaAdminError ? mfaAdminError.message : (mfaAdmin ? "MFA administrator policy accepted the session." : "The current session is not accepted by the MFA admin policy."));
      const tables = [
        ["Projects","hub_projects"],["Tasks","hub_tasks"],["Clients","hub_clients"],
        ["Products","hub_products"],["Private asset records","hub_assets"],
        ["Test runs","hub_test_runs"],["Bug reports","hub_bugs"],
        ["Project milestones","hub_project_milestones"],["Roadmap progress","hub_roadmap_progress"],
        ["Notifications","hub_notifications"],["Time entries","hub_time_entries"],
        ["Audit log","hub_activity_logs"]
      ];
      for (const [label, table] of tables) {
        const { error } = await supabase.from(table).select("id", { head: true, count: "exact" }).limit(1);
        add(label + " table", !error, error ? error.message : "Table is reachable under the current admin policies.");
      }
      const { data: objects, error: storageError } = await supabase.storage.from("galendo-hub-private").list("", { limit: 1 });
      add("Private file storage", !storageError && Array.isArray(objects), storageError ? storageError.message : "Private storage bucket is reachable.");
      return { checks, checkedAt: new Date().toISOString() };
    },
    configured: () => Boolean(cfg.url && cfg.anonKey && window.supabase?.createClient),
    signIn: async (email, password) => checked(await getClient().auth.signInWithPassword({ email, password })),
    signOut: async () => checked(await getClient().auth.signOut()),
    currentUser: async () => {
      const supabase = await requireAdmin();
      return checked(await supabase.auth.getUser());
    },
    changePassword: async (password) => {
      if (typeof password !== "string" || password.length < 12) throw new Error("Use at least 12 characters for the new password.");
      const supabase = await requireAdmin();
      return checked(await supabase.auth.updateUser({ password }));
    },
    requestPasswordReset: async (email) => {
      if (!email || typeof email !== "string") throw new Error("Enter the admin email address.");
      return checked(await getClient().auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + window.location.pathname
      }));
    },
    listMfaFactors: async () => {
      const supabase = await requireAdmin();
      return checked(await supabase.auth.mfa.listFactors());
    },
    enrollMfaFactor: async () => {
      const supabase = await requireAdmin();
      return checked(await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "GALENDO Development Hub"
      }));
    },
    verifyMfaFactor: async (factorId, code) => {
      const supabase = await requireAdmin();
      const challenge = checked(await supabase.auth.mfa.challenge({ factorId }));
      return checked(await supabase.auth.mfa.verify({ factorId, challengeId: challenge.id, code: String(code).trim() }));
    },
    removeMfaFactor: async (factorId) => {
      const supabase = await requireAdmin();
      return checked(await supabase.auth.mfa.unenroll({ factorId }));
    },
    list: async (kind, options = {}) => {
      const table = tables[kind]; if (!table) throw new Error("Unknown record type.");
      const supabase = await requireAdmin();
      let q = supabase.from(table).select("*").order("created_at", { ascending: false });
      if (options.projectId) q = q.eq("project_id", options.projectId);
      if (options.limit) q = q.limit(Math.min(200, Math.max(1, options.limit)));
      return checked(await q);
    },
    create: async (kind, record) => {
      const table = tables[kind]; if (!table) throw new Error("Unknown record type.");
      const supabase = await requireAdmin();
      return checked(await supabase.from(table).insert(record).select().single());
    },
    update: async (kind, id, patch) => {
      const table = tables[kind]; if (!table) throw new Error("Unknown record type.");
      const supabase = await requireAdmin();
      return checked(await supabase.from(table).update(patch).eq("id", id).select().single());
    },
    remove: async (kind, id) => {
      const table = tables[kind]; if (!table) throw new Error("Unknown record type.");
      const supabase = await requireAdmin();
      return checked(await supabase.from(table).delete().eq("id", id));
    },
    githubWrite: async (action, payload = {}) => {
      const supabase = await requireAdmin();
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session) throw new Error("Please sign in.");
      const base = cfg.functionsBaseUrl || (cfg.url + "/functions/v1");
      const response = await fetch(base + "/github-integration", {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + sessionData.session.access_token,
          "apikey": cfg.anonKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ action, ...payload })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "GitHub write action failed.");
      return result;
    },
    githubRead: async (action, repository = "", limit = 15, path = "") => {
      const supabase = await requireAdmin();
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session) throw new Error("Please sign in.");
      const base = cfg.functionsBaseUrl || (cfg.url + "/functions/v1");
      const response = await fetch(base + "/github-integration", {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + sessionData.session.access_token,
          "apikey": cfg.anonKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ action, repository, limit, path })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "GitHub request failed.");
      return result;
    },
    askAI: async (messages) => {
      const supabase = await requireAdmin();
      const { data: sessionData } = await supabase.auth.getSession();
      const base = cfg.functionsBaseUrl || (cfg.url + "/functions/v1");
      const response = await fetch(base + "/ai-assistant", {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + sessionData.session.access_token,
          "apikey": cfg.anonKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ messages })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "AI request failed.");
      return result.reply;
    },
    saveRoadmapItem: async (phaseIndex, itemIndex, itemText, completed) => {
      const supabase = await requireAdmin();
      return checked(await supabase.from("hub_roadmap_progress").upsert({
        phase_index: phaseIndex, item_index: itemIndex, item_text: itemText,
        completed: Boolean(completed), updated_at: new Date().toISOString()
      }, { onConflict: "phase_index,item_index" }).select().single());
    },
    createSignedAssetUrl: async (storagePath) => {
      const supabase = await requireAdmin();
      const { data, error } = await supabase.storage.from("galendo-hub-private").createSignedUrl(storagePath, 60);
      if (error) throw new Error(error.message);
      return data.signedUrl;
    },
    removeAsset: async (id, storagePath) => {
      const supabase = await requireAdmin();
      const { error: storageError } = await supabase.storage.from("galendo-hub-private").remove([storagePath]);
      if (storageError) throw new Error(storageError.message);
      return checked(await supabase.from("hub_assets").delete().eq("id", id));
    },
    uploadPrivateFile: async (file, projectId) => {
      if (!file || typeof file.size !== "number" || file.size < 1) throw new Error("Choose a non-empty file.");
      if (file.size > 10 * 1024 * 1024) throw new Error("Files must be 10 MB or smaller.");
      const allowedTypes = new Set([
        "application/pdf", "text/plain", "text/markdown", "text/csv",
        "image/png", "image/jpeg", "image/webp",
        "application/zip", "application/json"
      ]);
      const contentType = file.type || "application/octet-stream";
      if (!allowedTypes.has(contentType)) throw new Error("This file type is not allowed.");
      if (projectId && !/^[0-9a-f-]{36}$/i.test(projectId)) throw new Error("Project ID must be a valid project UUID.");
      const supabase = await requireAdmin();
      const safeName = String(file.name || "upload").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
      const path = (projectId || "general") + "/" + crypto.randomUUID() + "-" + safeName;
      const { error: storageError } = await supabase.storage.from("galendo-hub-private").upload(path, file, {
        cacheControl: "3600", upsert: false, contentType
      });
      if (storageError) throw new Error(storageError.message);
      const { data: asset, error: recordError } = await supabase.from("hub_assets").insert({
        project_id: projectId || null, file_name: safeName, storage_path: path, content_type: contentType
      }).select().single();
      if (recordError) {
        const { error: cleanupError } = await supabase.storage.from("galendo-hub-private").remove([path]);
        throw new Error(recordError.message + (cleanupError ? " Storage cleanup also failed; ask an administrator to check the private bucket." : " The uploaded object was rolled back."));
      }
      return asset;
    }
  };
  window.GALENDO_HUB_API = Object.freeze(api);
})();
