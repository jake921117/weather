// 獨立會員驗證與安全模組（Cloudflare Workers + D1）
// 密碼與 8 碼西元生日一律採 PBKDF2-SHA256 單向雜湊保存，不存明文。
// 登入安全機制：
// 1. 伺服器端即時 6 碼動態驗證碼（限時 120 秒、單次有效、防重放）。
// 2. 階梯式暴力破解封鎖：
//    第 1 次連續錯 3 次 -> 封鎖 5 分鐘
//    第 2 次連續錯 3 次 -> 封鎖 10 分鐘
//    第 3 次連續錯 3 次 -> 封鎖 30 分鐘
//    第 4 次連續錯 3 次 -> 封鎖 60 分鐘，並發出最後警告（再錯將自動註銷帳號）
//    第 4 階段解鎖後再輸入錯誤密碼 -> 自動註銷該帳號並清除憑證與帳目

export const PBKDF2_ITERATIONS = 100000;
export const FAILURES_PER_STAGE = 3;
export const LOCK_DURATIONS_MINUTES = [5, 10, 30, 60];
export const RESET_MAX_FAILS = 5;
export const RESET_LOCKOUT_MS = 15 * 60 * 1000;
export const CHALLENGE_TTL_MS = 120 * 1000; // 動態驗證碼有效 120 秒
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 天有效，登出即失效
export const SESSION_COOKIE_NAME = "asset_session";

const WEAK_PASSWORDS = new Set([
  "12345678", "123456789", "1234567890", "00000000", "11111111",
  "88888888", "password", "password123", "qwertyui", "abcdefgh", "admin123"
]);

const RESERVED_USERNAMES = new Set([
  "admin", "administrator", "root", "system", "support", "null", "undefined"
]);

function bytesToHex(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function hexToBytes(hex) {
  const len = hex.length / 2;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function timingSafeEqualStr(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const enc = new TextEncoder();
  const ba = enc.encode(a);
  const bb = enc.encode(b);
  if (ba.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i++) {
    diff |= ba[i] ^ bb[i];
  }
  return diff === 0;
}

export function randomTokenHex(byteLen = 32) {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export function randomDynamicCode6() {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(buf[0] % 1000000).padStart(6, "0");
}

export async function sha256Hex(text) {
  const data = new TextEncoder().encode(String(text));
  const hashBuf = await crypto.subtle.digest("SHA-256", data);
  return bytesToHex(new Uint8Array(hashBuf));
}

export async function hashSecret(secret) {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const keyMat = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(String(secret)),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    keyMat,
    256
  );
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(bits))}`;
}

export async function verifySecret(secret, storedHash) {
  if (typeof storedHash !== "string") return false;
  const parts = storedHash.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2_sha256") return false;
  const iterations = parseInt(parts[1], 10);
  if (!Number.isFinite(iterations) || iterations < 10000 || iterations > 200000) return false;
  const salt = hexToBytes(parts[2]);
  const expectedHex = parts[3];

  const keyMat = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(String(secret)),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    keyMat,
    256
  );
  const actualHex = bytesToHex(new Uint8Array(bits));
  return timingSafeEqualStr(actualHex, expectedHex);
}

export function normalizeHalfWidth(str) {
  if (typeof str !== "string") return "";
  return str
    .replace(/[０-９Ａ-Ｚａ-ｚ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .trim();
}

export function validateUsername(raw) {
  const username = normalizeHalfWidth(raw);
  if (username.length < 3 || username.length > 24) {
    return { ok: false, error: "帳號長度須為 3 至 24 個字元（限英文字母、數字、底線 _ 或連字號 -）。" };
  }
  if (!/^[a-zA-Z][a-zA-Z0-9_-]{2,23}$/.test(username)) {
    return { ok: false, error: "帳號須以英文字母開頭，僅可使用英文字母、數字、底線 _ 或連字號 -。" };
  }
  const lower = username.toLowerCase();
  if (RESERVED_USERNAMES.has(lower)) {
    return { ok: false, error: "此帳號名稱為系統保留字，請改用其他名稱。" };
  }
  return { ok: true, username, lower };
}

export function validatePassword(pwd) {
  if (typeof pwd !== "string" || pwd.length < 8) {
    return { ok: false, error: "密碼長度至少需要 8 個字元（建議 12 字元以上英數混合）。" };
  }
  if (pwd.length > 128) {
    return { ok: false, error: "密碼長度不可超過 128 個字元。" };
  }
  if (WEAK_PASSWORDS.has(pwd.toLowerCase()) || /^(.)\1+$/.test(pwd)) {
    return { ok: false, error: "這組密碼過於常見或單調，請改用較不容易被猜到的組合。" };
  }
  return { ok: true };
}

export function validateBirthday8(raw) {
  const digits = normalizeHalfWidth(raw).replace(/[\s\/\-\.]/g, "");
  if (!/^\d{8}$/.test(digits)) {
    return { ok: false, error: "請輸入 8 碼西元出生年月日（純數字），例：19920518。" };
  }
  const y = parseInt(digits.slice(0, 4), 10);
  const m = parseInt(digits.slice(4, 6), 10);
  const d = parseInt(digits.slice(6, 8), 10);
  const nowYear = new Date().getFullYear();
  if (y < 1900 || y > nowYear || m < 1 || m > 12 || d < 1 || d > 31) {
    return { ok: false, error: "生日日期不合理，請確認為 8 碼西元出生年月日，例：19920518。" };
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return { ok: false, error: "這一天在日曆上不存在，請重新檢查西元生日 8 碼。" };
  }
  if (dt.getTime() > Date.now()) {
    return { ok: false, error: "出生日期不可晚於今天，請重新檢查。" };
  }
  return { ok: true, birthday: digits };
}

// 當帳號已被使用時，產生並從資料庫確認最類似且可用的推薦帳號
export async function suggestAvailableUsernames(db, desiredUsername, count = 4) {
  const clean = normalizeHalfWidth(desiredUsername).replace(/[^a-zA-Z0-9_-]/g, "");
  let base = clean.length >= 3 && /^[a-zA-Z]/.test(clean) ? clean : "user" + clean;
  base = base.slice(0, 18);

  const candidates = [];
  const seen = new Set([base.toLowerCase()]);

  function addCand(c) {
    const trimmed = c.slice(0, 24);
    const low = trimmed.toLowerCase();
    if (trimmed.length >= 3 && /^[a-zA-Z][a-zA-Z0-9_-]{2,23}$/.test(trimmed) && !RESERVED_USERNAMES.has(low) && !seen.has(low)) {
      seen.add(low);
      candidates.push(trimmed);
    }
  }

  const numTail = base.match(/^(.*?)(\d+)$/);
  if (numTail && numTail[1].length >= 2) {
    const prefix = numTail[1];
    const startNum = parseInt(numTail[2], 10);
    const padLen = numTail[2].length;
    for (let step = 1; step <= 6; step++) {
      addCand(prefix + String(startNum + step).padStart(padLen, "0"));
    }
    addCand(base + "_1");
    addCand(base + "_01");
  } else {
    for (const suf of ["1", "2", "3", "88", "99", "_01", "_tw", "2026", "_1", "_88"]) {
      addCand(base + suf);
    }
  }

  const randBuf = new Uint16Array(4);
  crypto.getRandomValues(randBuf);
  for (let i = 0; i < randBuf.length; i++) {
    const n = 100 + (randBuf[i] % 900);
    addCand(base.slice(0, 20) + String(n));
  }

  if (candidates.length === 0) return [];

  const lowers = candidates.map((c) => c.toLowerCase());
  const placeholders = lowers.map(() => "?").join(", ");
  const existingRows = await db
    .prepare(`SELECT username_lower FROM users WHERE username_lower IN (${placeholders})`)
    .bind(...lowers)
    .all();

  const taken = new Set((existingRows.results || []).map((r) => String(r.username_lower)));
  const available = [];
  for (const c of candidates) {
    if (!taken.has(c.toLowerCase())) {
      available.push(c);
      if (available.length >= count) break;
    }
  }
  return available;
}

export function getClientIp(request) {
  return (
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "local"
  );
}

// --- 登入即時 6 碼動態驗證碼（伺服器簽發、限時 120 秒、單次有效） ---

export async function createLoginChallenge(db) {
  const now = Date.now();
  await db.prepare("DELETE FROM login_challenges WHERE expires_at <= ?").bind(now).run();

  const challengeId = randomTokenHex(16);
  const code = randomDynamicCode6();
  const codeHash = await sha256Hex(`${challengeId}:${code}`);
  const expiresAt = now + CHALLENGE_TTL_MS;

  await db
    .prepare("INSERT INTO login_challenges (challenge_id, code_hash, expires_at, used, created_at) VALUES (?, ?, ?, 0, ?)")
    .bind(challengeId, codeHash, expiresAt, now)
    .run();

  return {
    challengeId,
    code,
    expiresInSec: Math.floor(CHALLENGE_TTL_MS / 1000),
    expiresAt
  };
}

export async function verifyAndConsumeLoginChallenge(db, challengeId, rawCode) {
  const id = typeof challengeId === "string" ? challengeId.trim() : "";
  const code = normalizeHalfWidth(rawCode).replace(/\s+/g, "");
  if (!id || !/^[0-9a-f]{32}$/.test(id)) {
    return { ok: false, error: "動態驗證碼已失效，請重新輸入畫面上新的 6 碼動態驗證碼。" };
  }
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, error: "請輸入畫面上顯示的 6 碼數字動態驗證碼。" };
  }

  const row = await db
    .prepare("SELECT challenge_id, code_hash, expires_at, used FROM login_challenges WHERE challenge_id = ?")
    .bind(id)
    .first();

  if (!row || Number(row.used) === 1) {
    return { ok: false, error: "動態驗證碼已使用過或已失效，請輸入新產生的 6 碼動態驗證碼。" };
  }

  // 不論對錯立即作廢，防止同一組驗證碼重複暴力測試
  await db.prepare("UPDATE login_challenges SET used = 1 WHERE challenge_id = ?").bind(id).run();

  if (Number(row.expires_at) <= Date.now()) {
    return { ok: false, error: "動態驗證碼已逾時（超過 120 秒），請輸入新產生的 6 碼動態驗證碼。" };
  }

  const expectedHash = await sha256Hex(`${id}:${code}`);
  if (!timingSafeEqualStr(expectedHash, String(row.code_hash))) {
    return { ok: false, error: "動態驗證碼輸入不正確，已自動更換新的一組，請重新輸入。" };
  }

  return { ok: true };
}

// --- 階梯式登入封鎖（5 -> 10 -> 30 -> 60 分鐘＋最後警告 -> 再錯自動註銷） ---

export async function checkEscalatingLockout(db, attemptKey) {
  const row = await db
    .prepare("SELECT fail_count, lock_stage, locked_until FROM auth_attempts WHERE attempt_key = ?")
    .bind(attemptKey)
    .first();
  if (!row) return { locked: false, failCount: 0, lockStage: 0, remainMinutes: 0, remainSeconds: 0 };
  const now = Date.now();
  const lockedUntil = Number(row.locked_until) || 0;
  const lockStage = Number(row.lock_stage) || 0;
  if (lockedUntil > now) {
    const remainSeconds = Math.max(1, Math.ceil((lockedUntil - now) / 1000));
    const remainMinutes = Math.max(1, Math.ceil(remainSeconds / 60));
    return {
      locked: true,
      failCount: Number(row.fail_count) || 0,
      lockStage,
      remainMinutes,
      remainSeconds,
      finalWarning: lockStage >= LOCK_DURATIONS_MINUTES.length
    };
  }
  return {
    locked: false,
    failCount: Number(row.fail_count) || 0,
    lockStage,
    remainMinutes: 0,
    remainSeconds: 0,
    finalWarning: lockStage >= LOCK_DURATIONS_MINUTES.length
  };
}

export async function recordEscalatingLoginFailure(db, attemptKey, hasExistingUser) {
  const now = Date.now();
  const row = await db
    .prepare("SELECT fail_count, lock_stage, locked_until FROM auth_attempts WHERE attempt_key = ?")
    .bind(attemptKey)
    .first();

  const currentStage = Number(row?.lock_stage) || 0;
  const currentFail = Number(row?.fail_count) || 0;

  // 若已歷經 60 分鐘封鎖（stage 4），解除封鎖後再輸入錯誤密碼 -> 自動註銷帳號
  if (hasExistingUser && currentStage >= LOCK_DURATIONS_MINUTES.length) {
    return {
      shouldRevoke: true,
      locked: false,
      lockMinutes: 0,
      lockStage: currentStage + 1,
      failCount: 0,
      remainingTries: 0,
      finalWarning: false
    };
  }

  const nextFail = currentFail + 1;
  if (nextFail >= FAILURES_PER_STAGE) {
    const nextStage = Math.min(currentStage + 1, LOCK_DURATIONS_MINUTES.length);
    const lockMinutes = LOCK_DURATIONS_MINUTES[nextStage - 1];
    const lockedUntil = now + lockMinutes * 60 * 1000;
    const isFinalWarning = nextStage === LOCK_DURATIONS_MINUTES.length;

    await db
      .prepare(
        `INSERT INTO auth_attempts (attempt_key, fail_count, lock_stage, locked_until, updated_at)
         VALUES (?, 0, ?, ?, ?)
         ON CONFLICT(attempt_key) DO UPDATE SET
           fail_count = 0,
           lock_stage = excluded.lock_stage,
           locked_until = excluded.locked_until,
           updated_at = excluded.updated_at`
      )
      .bind(attemptKey, nextStage, lockedUntil, now)
      .run();

    return {
      shouldRevoke: false,
      locked: true,
      lockMinutes,
      lockStage: nextStage,
      failCount: 0,
      remainingTries: 0,
      finalWarning: isFinalWarning
    };
  }

  await db
    .prepare(
      `INSERT INTO auth_attempts (attempt_key, fail_count, lock_stage, locked_until, updated_at)
       VALUES (?, ?, ?, 0, ?)
       ON CONFLICT(attempt_key) DO UPDATE SET
         fail_count = excluded.fail_count,
         lock_stage = excluded.lock_stage,
         locked_until = 0,
         updated_at = excluded.updated_at`
    )
    .bind(attemptKey, nextFail, currentStage, now)
    .run();

  const nextLockMinutes = LOCK_DURATIONS_MINUTES[Math.min(currentStage, LOCK_DURATIONS_MINUTES.length - 1)];
  return {
    shouldRevoke: false,
    locked: false,
    lockMinutes: 0,
    nextLockMinutes,
    lockStage: currentStage,
    failCount: nextFail,
    remainingTries: FAILURES_PER_STAGE - nextFail,
    finalWarning: false
  };
}

// 忘記密碼重設用鎖定（5 次鎖 15 分鐘）
export async function checkResetLockout(db, attemptKey) {
  const row = await db
    .prepare("SELECT fail_count, locked_until FROM auth_attempts WHERE attempt_key = ?")
    .bind(attemptKey)
    .first();
  if (!row) return { locked: false, failCount: 0, remainMinutes: 0 };
  const now = Date.now();
  if (Number(row.locked_until) > now) {
    return {
      locked: true,
      failCount: Number(row.fail_count) || 0,
      remainMinutes: Math.max(1, Math.ceil((Number(row.locked_until) - now) / 60000))
    };
  }
  return { locked: false, failCount: Number(row.fail_count) || 0, remainMinutes: 0 };
}

export async function recordResetFailure(db, attemptKey) {
  const now = Date.now();
  const row = await db
    .prepare("SELECT fail_count, locked_until FROM auth_attempts WHERE attempt_key = ?")
    .bind(attemptKey)
    .first();

  let newCount = 1;
  if (row && (Number(row.locked_until) === 0 || Number(row.locked_until) > now)) {
    newCount = (Number(row.fail_count) || 0) + 1;
  }
  const lockedUntil = newCount >= RESET_MAX_FAILS ? now + RESET_LOCKOUT_MS : 0;

  await db
    .prepare(
      `INSERT INTO auth_attempts (attempt_key, fail_count, lock_stage, locked_until, updated_at)
       VALUES (?, ?, 0, ?, ?)
       ON CONFLICT(attempt_key) DO UPDATE SET
         fail_count = excluded.fail_count,
         locked_until = excluded.locked_until,
         updated_at = excluded.updated_at`
    )
    .bind(attemptKey, newCount, lockedUntil, now)
    .run();

  return {
    failCount: newCount,
    locked: lockedUntil > now,
    remainingTries: Math.max(0, RESET_MAX_FAILS - newCount)
  };
}

export async function clearAuthFailures(db, attemptKey) {
  await db.prepare("DELETE FROM auth_attempts WHERE attempt_key = ?").bind(attemptKey).run();
}

export async function revokeUserAccount(db, userId) {
  const nowIso = new Date().toISOString();
  await db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId).run();
  await db.prepare("DELETE FROM records WHERE user_id = ?").bind(userId).run();
  await db
    .prepare("UPDATE users SET is_revoked = 1, revoked_at = ?, updated_at = ? WHERE id = ?")
    .bind(nowIso, nowIso, userId)
    .run();
}

export function parseCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  const pairs = header.split(";");
  for (const part of pairs) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    if (k === name) return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return "";
}

export function buildSessionCookie(rawToken, requestUrl, clear = false) {
  const u = new URL(requestUrl);
  const attrs = [
    `${SESSION_COOKIE_NAME}=${clear ? "" : encodeURIComponent(rawToken)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    clear ? "Max-Age=0" : `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
  ];
  if (u.protocol === "https:") attrs.push("Secure");
  return attrs.join("; ");
}

export async function createSession(db, userId) {
  const rawToken = randomTokenHex(32);
  const tokenHash = await sha256Hex(rawToken);
  const csrfToken = randomTokenHex(24);
  const nowIso = new Date().toISOString();
  const expiresAt = Date.now() + SESSION_TTL_MS;

  await db
    .prepare("INSERT INTO sessions (token_hash, user_id, csrf_token, expires_at, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(tokenHash, userId, csrfToken, expiresAt, nowIso)
    .run();

  return { rawToken, csrfToken, expiresAt };
}

export async function getAuthenticatedSession(db, request) {
  const rawToken = parseCookie(request, SESSION_COOKIE_NAME);
  if (!rawToken) return null;
  const tokenHash = await sha256Hex(rawToken);
  const row = await db
    .prepare(
      `SELECT s.token_hash, s.user_id, s.csrf_token, s.expires_at,
              u.username, u.username_lower, u.field_defs_json, u.is_revoked
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .bind(tokenHash)
    .first();

  if (!row || Number(row.is_revoked) === 1) return null;
  if (Number(row.expires_at) <= Date.now()) {
    await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }
  return {
    tokenHash: row.token_hash,
    userId: row.user_id,
    username: row.username,
    usernameLower: row.username_lower,
    fieldDefsJson: row.field_defs_json,
    csrfToken: row.csrf_token
  };
}

export async function revokeCurrentSession(db, request) {
  const rawToken = parseCookie(request, SESSION_COOKIE_NAME);
  if (!rawToken) return;
  const tokenHash = await sha256Hex(rawToken);
  await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
}

export async function revokeAllUserSessions(db, userId) {
  await db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId).run();
}

export function verifyCsrfToken(session, request) {
  if (!session) return false;
  const headerToken = request.headers.get("X-CSRF-Token") || "";
  return timingSafeEqualStr(headerToken, session.csrfToken);
}

export async function writeAuditLog(db, { userId = null, username = "", action, sourceIp = "", detail = "" }) {
  try {
    await db
      .prepare(
        "INSERT INTO audit_logs (user_id, username, action, source_ip, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)"
      )
      .bind(userId, username, action, sourceIp, detail.slice(0, 200), new Date().toISOString())
      .run();
  } catch {
    // 紀錄寫入失敗不中斷主流程
  }
}
