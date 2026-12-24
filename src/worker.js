import {
  buildSessionCookie,
  checkLockout,
  clearAuthFailures,
  createSession,
  getAuthenticatedSession,
  getClientIp,
  hashSecret,
  recordAuthFailure,
  revokeAllUserSessions,
  revokeCurrentSession,
  suggestAvailableUsernames,
  validateBirthday8,
  validatePassword,
  validateUsername,
  verifyCsrfToken,
  verifySecret,
  writeAuditLog
} from "./auth.js";

const DEFAULT_FIELD_DEFS = [
  { key: "yuanta", label: "元大" },
  { key: "fubonE", label: "富邦e點通" },
  { key: "ctbc", label: "中信" },
  { key: "fubon", label: "富邦" },
  { key: "capital", label: "群益" },
  { key: "shanghai", label: "上海" },
  { key: "cathay", label: "國泰" },
  { key: "taishin", label: "台新" },
  { key: "post", label: "郵局" },
  { key: "cash", label: "現金" },
  { key: "cathaySec", label: "國泰證券" },
  { key: "bitget", label: "Bitget" },
  { key: "bito", label: "Bito" },
  { key: "other", label: "其他" }
];

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    username_lower TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    birthday_hash TEXT NOT NULL,
    field_defs_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    csrf_token TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(expires_at)`,
  `CREATE TABLE IF NOT EXISTS records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    record_date TEXT NOT NULL,
    mode TEXT NOT NULL DEFAULT 'breakdown',
    items_json TEXT NOT NULL,
    item_labels_json TEXT NOT NULL,
    card_fee REAL NOT NULL DEFAULT 0,
    subtotal REAL NOT NULL DEFAULT 0,
    total REAL NOT NULL DEFAULT 0,
    note TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    UNIQUE(user_id, record_date),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_records_user_date ON records(user_id, record_date)`,
  `CREATE TABLE IF NOT EXISTS auth_attempts (
    attempt_key TEXT PRIMARY KEY,
    fail_count INTEGER NOT NULL DEFAULT 0,
    locked_until INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    username TEXT,
    action TEXT NOT NULL,
    source_ip TEXT,
    detail TEXT,
    created_at TEXT NOT NULL
  )`
];

let schemaReadyPromise = null;

async function ensureSchema(db) {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      for (const sql of SCHEMA_STATEMENTS) {
        await db.prepare(sql).run();
      }
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}

function applySecurityHeaders(response, requestUrl, isApi) {
  const headers = new Headers(response.headers);
  headers.set(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
  );
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  if (new URL(requestUrl).protocol === "https:") {
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  if (isApi) {
    headers.set("Cache-Control", "no-store");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

function jsonResponse(data, status = 200, extraHeaders = {}, requestUrl = "https://local") {
  const headers = new Headers({ "Content-Type": "application/json; charset=utf-8", ...extraHeaders });
  const res = new Response(JSON.stringify(data), { status, headers });
  return applySecurityHeaders(res, requestUrl, true);
}

async function readJsonBody(request) {
  try {
    const text = await request.text();
    if (!text || text.length > 2 * 1024 * 1024) return null;
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function isValidYmd(str) {
  if (typeof str !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split("-").map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function sanitizeFieldDefs(rawDefs) {
  if (!Array.isArray(rawDefs) || rawDefs.length === 0) return DEFAULT_FIELD_DEFS;
  const seenKeys = new Set();
  const seenLabels = new Set();
  const clean = [];
  for (const item of rawDefs) {
    if (!item || typeof item !== "object") continue;
    const key = typeof item.key === "string" ? item.key.trim() : "";
    const label = typeof item.label === "string" ? item.label.trim().slice(0, 20) : "";
    if (!key || !label || !/^[a-zA-Z0-9_-]{1,40}$/.test(key)) continue;
    if (seenKeys.has(key) || seenLabels.has(label.toLowerCase())) continue;
    seenKeys.add(key);
    seenLabels.add(label.toLowerCase());
    clean.push({ key, label });
    if (clean.length >= 60) break;
  }
  return clean.length > 0 ? clean : DEFAULT_FIELD_DEFS;
}

function sanitizeRecordInput(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, reason: "紀錄格式不是有效物件" };
  }
  const date = typeof raw.date === "string" ? raw.date.trim() : "";
  if (!isValidYmd(date)) {
    return { ok: false, reason: "日期格式錯誤（須為 YYYY-MM-DD）" };
  }
  const mode = raw.mode === "direct" ? "direct" : "breakdown";
  const note = typeof raw.note === "string" ? raw.note.trim().slice(0, 100) : "";

  const cardFeeRaw = raw.cardFee !== undefined ? raw.cardFee : (raw.debt !== undefined ? raw.debt : 0);
  const cardFeeNum = cardFeeRaw === null ? 0 : Number(cardFeeRaw);
  if (!Number.isFinite(cardFeeNum) || Math.abs(cardFeeNum) > 1e13) {
    return { ok: false, reason: "卡費不是有效數字" };
  }
  const cardFee = Math.round(cardFeeNum * 100) / 100;

  const items = {};
  const itemLabels = {};
  if (raw.itemLabels && typeof raw.itemLabels === "object" && !Array.isArray(raw.itemLabels)) {
    for (const lk of Object.keys(raw.itemLabels)) {
      if (/^[a-zA-Z0-9_-]{1,40}$/.test(lk) && typeof raw.itemLabels[lk] === "string") {
        itemLabels[lk] = raw.itemLabels[lk].trim().slice(0, 20);
      }
    }
  }

  let subtotal = 0;
  if (mode === "breakdown") {
    const src = raw.items && typeof raw.items === "object" && !Array.isArray(raw.items) ? raw.items : {};
    for (const k of Object.keys(src)) {
      if (!/^[a-zA-Z0-9_-]{1,40}$/.test(k)) continue;
      const v = src[k] === undefined || src[k] === null ? 0 : Number(src[k]);
      if (!Number.isFinite(v) || Math.abs(v) > 1e13) {
        return { ok: false, reason: `項目「${itemLabels[k] || k}」包含無效數字` };
      }
      const rounded = Math.round(v * 100) / 100;
      items[k] = rounded;
      subtotal += rounded;
    }
    subtotal = Math.round(subtotal * 100) / 100;
  } else {
    const subRaw = raw.subtotal !== undefined ? raw.subtotal : raw.gross;
    const sNum = Number(subRaw);
    if (!Number.isFinite(sNum) || Math.abs(sNum) > 1e13) {
      return { ok: false, reason: "品項小計不是有效數字" };
    }
    subtotal = Math.round(sNum * 100) / 100;
  }

  // 總共 = 品項小計 - 卡費（卡費正數減、負數加）
  const total = Math.round((subtotal - cardFee) * 100) / 100;
  return {
    ok: true,
    record: { date, mode, items, itemLabels, cardFee, subtotal, total, note }
  };
}

function rowToRecord(row) {
  let items = {};
  let itemLabels = {};
  try { items = JSON.parse(row.items_json || "{}"); } catch {}
  try { itemLabels = JSON.parse(row.item_labels_json || "{}"); } catch {}
  return {
    date: row.record_date,
    mode: row.mode || "breakdown",
    items,
    itemLabels,
    cardFee: Number(row.card_fee) || 0,
    subtotal: Number(row.subtotal) || 0,
    total: Number(row.total) || 0,
    note: row.note || ""
  };
}

async function handleApi(request, env) {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const method = request.method.toUpperCase();
  const ip = getClientIp(request);

  if (!env.DB) {
    return jsonResponse(
      { error: "尚未在 Cloudflare 綁定 D1 資料庫（名稱 DB），請依說明完成資料庫綁定。" },
      503,
      {},
      request.url
    );
  }

  await ensureSchema(env.DB);

  // 1. 取得目前登入狀態
  if (method === "GET" && pathname === "/api/auth/me") {
    const session = await getAuthenticatedSession(env.DB, request);
    if (!session) {
      return jsonResponse({ authenticated: false }, 200, {}, request.url);
    }
    let fieldDefs = DEFAULT_FIELD_DEFS;
    try { fieldDefs = sanitizeFieldDefs(JSON.parse(session.fieldDefsJson)); } catch {}
    return jsonResponse(
      {
        authenticated: true,
        csrfToken: session.csrfToken,
        user: { username: session.username, fieldDefs }
      },
      200,
      {},
      request.url
    );
  }

  // 2. 檢查帳號是否可用，重複時推薦最類似的可用帳號
  if (method === "POST" && pathname === "/api/auth/check-username") {
    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: "請提供有效的請求內容。" }, 400, {}, request.url);
    const check = validateUsername(body.username);
    if (!check.ok) {
      return jsonResponse({ available: false, error: check.error, suggestions: [] }, 400, {}, request.url);
    }
    const exists = await env.DB
      .prepare("SELECT id FROM users WHERE username_lower = ?")
      .bind(check.lower)
      .first();
    if (exists) {
      const suggestions = await suggestAvailableUsernames(env.DB, check.username, 4);
      return jsonResponse(
        {
          available: false,
          error: "這個帳號已經有人使用，請改用其他帳號或直接點選下方推薦的可用帳號。",
          suggestions
        },
        200,
        {},
        request.url
      );
    }
    return jsonResponse({ available: true, username: check.username, suggestions: [] }, 200, {}, request.url);
  }

  // 3. 會員註冊（唯一帳號 + 密碼雜湊 + 8 碼西元生日雜湊）
  if (method === "POST" && pathname === "/api/auth/register") {
    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: "請提供有效的註冊資料。" }, 400, {}, request.url);

    const uCheck = validateUsername(body.username);
    if (!uCheck.ok) return jsonResponse({ error: uCheck.error, field: "username" }, 400, {}, request.url);

    const pCheck = validatePassword(body.password);
    if (!pCheck.ok) return jsonResponse({ error: pCheck.error, field: "password" }, 400, {}, request.url);

    if (body.password !== body.passwordConfirm) {
      return jsonResponse({ error: "兩次輸入的密碼不一致，請重新確認。", field: "passwordConfirm" }, 400, {}, request.url);
    }

    const bCheck = validateBirthday8(body.birthday);
    if (!bCheck.ok) return jsonResponse({ error: bCheck.error, field: "birthday" }, 400, {}, request.url);

    const exists = await env.DB
      .prepare("SELECT id FROM users WHERE username_lower = ?")
      .bind(uCheck.lower)
      .first();

    if (exists) {
      const suggestions = await suggestAvailableUsernames(env.DB, uCheck.username, 4);
      return jsonResponse(
        {
          error: "這個帳號已經有人使用，請改用其他帳號或點選下方推薦的可用帳號。",
          field: "username",
          suggestions
        },
        409,
        {},
        request.url
      );
    }

    const passwordHash = await hashSecret(body.password);
    const birthdayHash = await hashSecret(bCheck.birthday);
    const nowIso = new Date().toISOString();
    const fieldDefsJson = JSON.stringify(DEFAULT_FIELD_DEFS);

    let userId;
    try {
      const insertRes = await env.DB
        .prepare(
          `INSERT INTO users (username, username_lower, password_hash, birthday_hash, field_defs_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(uCheck.username, uCheck.lower, passwordHash, birthdayHash, fieldDefsJson, nowIso, nowIso)
        .run();
      userId = insertRes.meta?.last_row_id;
    } catch {
      const suggestions = await suggestAvailableUsernames(env.DB, uCheck.username, 4);
      return jsonResponse(
        {
          error: "這個帳號剛剛已被註冊，請改用其他帳號或點選下方推薦的可用帳號。",
          field: "username",
          suggestions
        },
        409,
        {},
        request.url
      );
    }

    if (!userId) {
      const row = await env.DB
        .prepare("SELECT id FROM users WHERE username_lower = ?")
        .bind(uCheck.lower)
        .first();
      userId = row?.id;
    }

    const sess = await createSession(env.DB, userId);
    await writeAuditLog(env.DB, { userId, username: uCheck.username, action: "register", sourceIp: ip });

    return jsonResponse(
      {
        authenticated: true,
        csrfToken: sess.csrfToken,
        user: { username: uCheck.username, fieldDefs: DEFAULT_FIELD_DEFS }
      },
      201,
      { "Set-Cookie": buildSessionCookie(sess.rawToken, request.url, false) },
      request.url
    );
  }

  // 4. 會員登入
  if (method === "POST" && pathname === "/api/auth/login") {
    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: "請提供帳號與密碼。" }, 400, {}, request.url);

    const uCheck = validateUsername(body.username);
    const attemptKey = `login:${uCheck.ok ? uCheck.lower : "invalid"}:${ip}`;
    const lock = await checkLockout(env.DB, attemptKey);
    if (lock.locked) {
      return jsonResponse(
        { error: `登入連續失敗已達上限，請稍候約 ${lock.remainMinutes} 分鐘後再試。` },
        429,
        {},
        request.url
      );
    }

    if (!uCheck.ok || typeof body.password !== "string" || !body.password) {
      const fail = await recordAuthFailure(env.DB, attemptKey);
      return jsonResponse(
        {
          error: fail.locked
            ? "帳號或密碼不正確，已連續錯誤 5 次，暫停登入 15 分鐘。"
            : `帳號或密碼不正確，請重新輸入（再錯 ${fail.remainingTries} 次將暫停 15 分鐘）。`
        },
        401,
        {},
        request.url
      );
    }

    const user = await env.DB
      .prepare("SELECT id, username, password_hash, field_defs_json FROM users WHERE username_lower = ?")
      .bind(uCheck.lower)
      .first();

    const ok = user ? await verifySecret(body.password, user.password_hash) : false;
    if (!ok) {
      const fail = await recordAuthFailure(env.DB, attemptKey);
      await writeAuditLog(env.DB, {
        userId: user ? user.id : null,
        username: uCheck.username,
        action: "login_fail",
        sourceIp: ip
      });
      return jsonResponse(
        {
          error: fail.locked
            ? "帳號或密碼不正確，已連續錯誤 5 次，暫停登入 15 分鐘。"
            : `帳號或密碼不正確，請重新輸入（再錯 ${fail.remainingTries} 次將暫停 15 分鐘）。`
        },
        401,
        {},
        request.url
      );
    }

    await clearAuthFailures(env.DB, attemptKey);
    const sess = await createSession(env.DB, user.id);
    await writeAuditLog(env.DB, { userId: user.id, username: user.username, action: "login_ok", sourceIp: ip });

    let fieldDefs = DEFAULT_FIELD_DEFS;
    try { fieldDefs = sanitizeFieldDefs(JSON.parse(user.field_defs_json)); } catch {}

    return jsonResponse(
      {
        authenticated: true,
        csrfToken: sess.csrfToken,
        user: { username: user.username, fieldDefs }
      },
      200,
      { "Set-Cookie": buildSessionCookie(sess.rawToken, request.url, false) },
      request.url
    );
  }

  // 5. 忘記密碼：以帳號 + 8 碼西元生日驗證重設密碼（不洗掉帳號與任何紀錄）
  if (method === "POST" && pathname === "/api/auth/reset-password") {
    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: "請提供重設密碼所需欄位。" }, 400, {}, request.url);

    const uCheck = validateUsername(body.username);
    const attemptKey = `reset:${uCheck.ok ? uCheck.lower : "invalid"}:${ip}`;
    const lock = await checkLockout(env.DB, attemptKey);
    if (lock.locked) {
      return jsonResponse(
        { error: `驗證連續失敗已達上限，請稍候約 ${lock.remainMinutes} 分鐘後再試。` },
        429,
        {},
        request.url
      );
    }

    if (!uCheck.ok) {
      return jsonResponse({ error: uCheck.error, field: "username" }, 400, {}, request.url);
    }

    const bCheck = validateBirthday8(body.birthday);
    if (!bCheck.ok) {
      return jsonResponse({ error: bCheck.error, field: "birthday" }, 400, {}, request.url);
    }

    const pCheck = validatePassword(body.newPassword);
    if (!pCheck.ok) {
      return jsonResponse({ error: pCheck.error, field: "newPassword" }, 400, {}, request.url);
    }

    if (body.newPassword !== body.newPasswordConfirm) {
      return jsonResponse({ error: "兩次輸入的新密碼不一致，請重新確認。", field: "newPasswordConfirm" }, 400, {}, request.url);
    }

    const user = await env.DB
      .prepare("SELECT id, username, birthday_hash FROM users WHERE username_lower = ?")
      .bind(uCheck.lower)
      .first();

    const matched = user ? await verifySecret(bCheck.birthday, user.birthday_hash) : false;
    if (!matched) {
      const fail = await recordAuthFailure(env.DB, attemptKey);
      await writeAuditLog(env.DB, {
        userId: user ? user.id : null,
        username: uCheck.username,
        action: "reset_pwd_fail",
        sourceIp: ip
      });
      return jsonResponse(
        {
          error: fail.locked
            ? "帳號或西元生日不正確，已連續錯誤 5 次，暫停重設 15 分鐘。"
            : `帳號或西元生日不正確，請重新確認（再錯 ${fail.remainingTries} 次將暫停 15 分鐘）。`
        },
        401,
        {},
        request.url
      );
    }

    const newPasswordHash = await hashSecret(body.newPassword);
    const nowIso = new Date().toISOString();
    await env.DB
      .prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?")
      .bind(newPasswordHash, nowIso, user.id)
      .run();

    // 使舊裝置既有登入憑證失效，要求以新密碼重新登入，但帳號與所有帳目紀錄完整保留
    await revokeAllUserSessions(env.DB, user.id);
    await clearAuthFailures(env.DB, attemptKey);
    await writeAuditLog(env.DB, { userId: user.id, username: user.username, action: "reset_pwd_ok", sourceIp: ip });

    return jsonResponse(
      { ok: true, message: "密碼已重設完成，原本的帳號與歷史紀錄皆完整保留，請以新密碼登入。" },
      200,
      { "Set-Cookie": buildSessionCookie("", request.url, true) },
      request.url
    );
  }

  // --- 以下 API 皆須通過登入身分檢查 ---
  const session = await getAuthenticatedSession(env.DB, request);
  if (!session) {
    return jsonResponse({ error: "尚未登入或登入已逾時，請重新登入。" }, 401, {}, request.url);
  }

  // 所有變更狀態請求（POST / PUT / DELETE）皆須驗證 CSRF Token
  if (method !== "GET" && method !== "HEAD") {
    if (!verifyCsrfToken(session, request)) {
      return jsonResponse({ error: "安全驗證碼無效，請重新整理頁面後再試。" }, 403, {}, request.url);
    }
  }

  // 6. 登出（使伺服器端 session 失效）
  if (method === "POST" && pathname === "/api/auth/logout") {
    await revokeCurrentSession(env.DB, request);
    await writeAuditLog(env.DB, { userId: session.userId, username: session.username, action: "logout", sourceIp: ip });
    return jsonResponse(
      { ok: true },
      200,
      { "Set-Cookie": buildSessionCookie("", request.url, true) },
      request.url
    );
  }

  // 7. 登入中變更密碼
  if (method === "POST" && pathname === "/api/auth/change-password") {
    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: "請提供密碼欄位。" }, 400, {}, request.url);

    const pCheck = validatePassword(body.newPassword);
    if (!pCheck.ok) return jsonResponse({ error: pCheck.error, field: "newPassword" }, 400, {}, request.url);
    if (body.newPassword !== body.newPasswordConfirm) {
      return jsonResponse({ error: "兩次輸入的新密碼不一致，請重新確認。", field: "newPasswordConfirm" }, 400, {}, request.url);
    }

    const user = await env.DB
      .prepare("SELECT password_hash FROM users WHERE id = ?")
      .bind(session.userId)
      .first();
    const ok = user ? await verifySecret(body.oldPassword || "", user.password_hash) : false;
    if (!ok) {
      return jsonResponse({ error: "目前密碼不正確，未變更密碼。", field: "oldPassword" }, 401, {}, request.url);
    }

    const newHash = await hashSecret(body.newPassword);
    await env.DB
      .prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?")
      .bind(newHash, new Date().toISOString(), session.userId)
      .run();

    await writeAuditLog(env.DB, { userId: session.userId, username: session.username, action: "change_pwd", sourceIp: ip });
    return jsonResponse({ ok: true }, 200, {}, request.url);
  }

  // 8. 讀取本人全部紀錄與自訂欄位（嚴格強制 WHERE user_id = ?）
  if (method === "GET" && pathname === "/api/data") {
    const userRow = await env.DB
      .prepare("SELECT username, field_defs_json FROM users WHERE id = ?")
      .bind(session.userId)
      .first();
    const recRows = await env.DB
      .prepare("SELECT * FROM records WHERE user_id = ? ORDER BY record_date ASC")
      .bind(session.userId)
      .all();

    let fieldDefs = DEFAULT_FIELD_DEFS;
    try { fieldDefs = sanitizeFieldDefs(JSON.parse(userRow?.field_defs_json || "[]")); } catch {}
    const records = (recRows.results || []).map(rowToRecord);

    return jsonResponse({ username: session.username, fieldDefs, records }, 200, {}, request.url);
  }

  // 9. 更新本人的自訂品項欄位
  if (method === "PUT" && pathname === "/api/fields") {
    const body = await readJsonBody(request);
    if (!body || !Array.isArray(body.fieldDefs) || body.fieldDefs.length === 0) {
      return jsonResponse({ error: "至少需要保留 1 個品項欄位。" }, 400, {}, request.url);
    }
    const cleanDefs = sanitizeFieldDefs(body.fieldDefs);
    await env.DB
      .prepare("UPDATE users SET field_defs_json = ?, updated_at = ? WHERE id = ?")
      .bind(JSON.stringify(cleanDefs), new Date().toISOString(), session.userId)
      .run();
    await writeAuditLog(env.DB, {
      userId: session.userId,
      username: session.username,
      action: "update_fields",
      sourceIp: ip,
      detail: `fields=${cleanDefs.length}`
    });
    return jsonResponse({ ok: true, fieldDefs: cleanDefs }, 200, {}, request.url);
  }

  // 10. 新增或覆蓋本人單日紀錄（支援修改原日期）
  const singleMatch = pathname.match(/^\/api\/records\/(\d{4}-\d{2}-\d{2})$/);
  if (method === "PUT" && singleMatch) {
    const targetDate = singleMatch[1];
    if (!isValidYmd(targetDate)) {
      return jsonResponse({ error: "日期格式不正確。" }, 400, {}, request.url);
    }
    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: "請提供紀錄資料。" }, 400, {}, request.url);

    const check = sanitizeRecordInput({ ...body, date: targetDate });
    if (!check.ok) return jsonResponse({ error: check.reason }, 400, {}, request.url);
    const rec = check.record;
    const nowIso = new Date().toISOString();

    // 若是從另一個日期修改而來，刪除舊日期（僅限本人）
    if (typeof body.oldDate === "string" && isValidYmd(body.oldDate) && body.oldDate !== targetDate) {
      await env.DB
        .prepare("DELETE FROM records WHERE user_id = ? AND record_date = ?")
        .bind(session.userId, body.oldDate)
        .run();
    }

    await env.DB
      .prepare(
        `INSERT INTO records (user_id, record_date, mode, items_json, item_labels_json, card_fee, subtotal, total, note, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, record_date) DO UPDATE SET
           mode = excluded.mode,
           items_json = excluded.items_json,
           item_labels_json = excluded.item_labels_json,
           card_fee = excluded.card_fee,
           subtotal = excluded.subtotal,
           total = excluded.total,
           note = excluded.note,
           updated_at = excluded.updated_at`
      )
      .bind(
        session.userId,
        rec.date,
        rec.mode,
        JSON.stringify(rec.items),
        JSON.stringify(rec.itemLabels),
        rec.cardFee,
        rec.subtotal,
        rec.total,
        rec.note,
        nowIso
      )
      .run();

    await writeAuditLog(env.DB, {
      userId: session.userId,
      username: session.username,
      action: "save_record",
      sourceIp: ip,
      detail: rec.date
    });
    return jsonResponse({ ok: true, record: rec }, 200, {}, request.url);
  }

  // 11. 批次匯入／備份還原（含筆數核對與異常清單）
  if (method === "POST" && pathname === "/api/records/bulk") {
    const body = await readJsonBody(request);
    if (!body || !Array.isArray(body.records)) {
      return jsonResponse({ error: "請提供有效的紀錄清單。" }, 400, {}, request.url);
    }
    if (body.records.length > 2000) {
      return jsonResponse({ error: "單次批次匯入上限為 2,000 筆，請分批匯入。" }, 400, {}, request.url);
    }

    const replaceAll = body.replaceAll === true;
    const valid = [];
    const issues = [];
    for (let i = 0; i < body.records.length; i++) {
      const check = sanitizeRecordInput(body.records[i]);
      if (check.ok) valid.push(check.record);
      else issues.push(`第 ${i + 1} 筆：${check.reason}`);
    }

    if (valid.length === 0) {
      return jsonResponse(
        { error: "沒有可匯入的有效紀錄。", totalRead: body.records.length, imported: 0, issues },
        400,
        {},
        request.url
      );
    }

    if (Array.isArray(body.fieldDefs) && body.fieldDefs.length > 0) {
      const cleanDefs = sanitizeFieldDefs(body.fieldDefs);
      await env.DB
        .prepare("UPDATE users SET field_defs_json = ?, updated_at = ? WHERE id = ?")
        .bind(JSON.stringify(cleanDefs), new Date().toISOString(), session.userId)
        .run();
    }

    if (replaceAll) {
      await env.DB.prepare("DELETE FROM records WHERE user_id = ?").bind(session.userId).run();
    }

    const nowIso = new Date().toISOString();
    const stmt = env.DB.prepare(
      `INSERT INTO records (user_id, record_date, mode, items_json, item_labels_json, card_fee, subtotal, total, note, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, record_date) DO UPDATE SET
         mode = excluded.mode,
         items_json = excluded.items_json,
         item_labels_json = excluded.item_labels_json,
         card_fee = excluded.card_fee,
         subtotal = excluded.subtotal,
         total = excluded.total,
         note = excluded.note,
         updated_at = excluded.updated_at`
    );

    const batchStmts = valid.map((rec) =>
      stmt.bind(
        session.userId,
        rec.date,
        rec.mode,
        JSON.stringify(rec.items),
        JSON.stringify(rec.itemLabels),
        rec.cardFee,
        rec.subtotal,
        rec.total,
        rec.note,
        nowIso
      )
    );
    for (let i = 0; i < batchStmts.length; i += 100) {
      await env.DB.batch(batchStmts.slice(i, i + 100));
    }

    await writeAuditLog(env.DB, {
      userId: session.userId,
      username: session.username,
      action: "bulk_import",
      sourceIp: ip,
      detail: `imported=${valid.length},replace=${replaceAll}`
    });

    return jsonResponse(
      { ok: true, totalRead: body.records.length, imported: valid.length, issues },
      200,
      {},
      request.url
    );
  }

  // 12. 批次勾選刪除本人紀錄
  if (method === "POST" && pathname === "/api/records/delete-batch") {
    const body = await readJsonBody(request);
    const dates = Array.isArray(body?.dates) ? body.dates.filter(isValidYmd) : [];
    if (dates.length === 0) {
      return jsonResponse({ error: "請至少勾選 1 筆有效日期的紀錄。" }, 400, {}, request.url);
    }

    // 分批避免 SQLite 參數上限（每批 50 筆）
    for (let i = 0; i < dates.length; i += 50) {
      const chunk = dates.slice(i, i + 50);
      const placeholders = chunk.map(() => "?").join(", ");
      await env.DB
        .prepare(`DELETE FROM records WHERE user_id = ? AND record_date IN (${placeholders})`)
        .bind(session.userId, ...chunk)
        .run();
    }

    await writeAuditLog(env.DB, {
      userId: session.userId,
      username: session.username,
      action: "delete_records",
      sourceIp: ip,
      detail: `count=${dates.length}`
    });
    return jsonResponse({ ok: true, deleted: dates.length }, 200, {}, request.url);
  }

  // 13. 清除本人全部紀錄
  if (method === "DELETE" && pathname === "/api/records") {
    await env.DB.prepare("DELETE FROM records WHERE user_id = ?").bind(session.userId).run();
    await writeAuditLog(env.DB, {
      userId: session.userId,
      username: session.username,
      action: "delete_all_records",
      sourceIp: ip
    });
    return jsonResponse({ ok: true }, 200, {}, request.url);
  }

  return jsonResponse({ error: "找不到指定的服務路徑。" }, 404, {}, request.url);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith("/api/")) {
        return await handleApi(request, env);
      }
      if (env.ASSETS) {
        const assetRes = await env.ASSETS.fetch(request);
        return applySecurityHeaders(assetRes, request.url, false);
      }
      return jsonResponse({ error: "靜態資源尚未設定。" }, 404, {}, request.url);
    } catch {
      // 不揭露程式錯誤細節或資料庫訊息
      return jsonResponse({ error: "系統暫時無法處理您的請求，請稍後再試。" }, 500, {}, request.url);
    }
  }
};
