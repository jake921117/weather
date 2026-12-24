import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WRANGLER_CONFIG = path.join(__dirname, "wrangler.jsonc");
const DB_NAME = "personal-asset-db";
const PLACEHOLDER = "REPLACE_WITH_YOUR_D1_DATABASE_ID";

function runWrangler(args, { inherit = true } = {}) {
  const isWin = process.platform === "win32";
  const bin = isWin ? "cmd.exe" : "npx";
  const fullArgs = isWin ? ["/c", "npx", "wrangler", ...args] : ["wrangler", ...args];
  return spawnSync(bin, fullArgs, {
    cwd: __dirname,
    encoding: "utf8",
    stdio: inherit ? "inherit" : "pipe",
    env: { ...process.env, WRANGLER_HIDE_BANNER: "true" }
  });
}

function findChromePath() {
  const candidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    path.join(process.env.LOCALAPPDATA || "", "Google\\Chrome\\Application\\chrome.exe")
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

function openUrlInChrome(url) {
  const chromeExe = findChromePath();
  if (chromeExe) {
    const child = spawn(chromeExe, [url], { detached: true, stdio: "ignore" });
    child.unref();
    return true;
  }
  if (process.platform === "win32") {
    const child = spawn("cmd.exe", ["/c", "start", "", "chrome", url], { detached: true, stdio: "ignore" });
    child.unref();
    return true;
  }
  return false;
}

function loginViaChrome() {
  return new Promise((resolve) => {
    const isWin = process.platform === "win32";
    const bin = isWin ? "cmd.exe" : "npx";
    const fullArgs = isWin
      ? ["/c", "npx", "wrangler", "login", "--browser=false"]
      : ["wrangler", "login", "--browser=false"];

    const child = spawn(bin, fullArgs, {
      cwd: __dirname,
      stdio: ["inherit", "pipe", "pipe"],
      env: { ...process.env, WRANGLER_HIDE_BANNER: "true" }
    });

    let opened = false;
    let buffer = "";

    function handleChunk(chunk, targetStream) {
      const text = chunk.toString("utf8");
      targetStream.write(text);
      if (opened) return;
      buffer += text;
      const match = buffer.match(/https:\/\/dash\.cloudflare\.com\/oauth2\/auth[^\s"'<>]+/);
      if (match) {
        opened = true;
        const authUrl = match[0];
        console.log("\n已自動以 Chrome 開啟 Cloudflare 授權頁面，請在 Chrome 按下「Allow（同意授權）」...\n");
        openUrlInChrome(authUrl);
      }
    }

    child.stdout.on("data", (c) => handleChunk(c, process.stdout));
    child.stderr.on("data", (c) => handleChunk(c, process.stderr));
    child.on("close", (code) => resolve(code === 0));
    child.on("error", () => resolve(false));
  });
}

function isLoggedIn() {
  const res = runWrangler(["whoami"], { inherit: false });
  const combined = `${res.stdout || ""}\n${res.stderr || ""}`;
  if (res.status !== 0) return false;
  if (/not authenticated|please run.*login/i.test(combined)) return false;
  return /logged in|account id/i.test(combined);
}

function findExistingDbId() {
  const res = runWrangler(["d1", "list", "--json"], { inherit: false });
  if (res.status !== 0) return null;
  try {
    const start = (res.stdout || "").indexOf("[");
    if (start === -1) return null;
    const list = JSON.parse(res.stdout.slice(start));
    const found = list.find((item) => item && item.name === DB_NAME && item.uuid);
    return found ? String(found.uuid) : null;
  } catch {
    return null;
  }
}

function createD1Db() {
  const res = runWrangler(
    ["d1", "create", DB_NAME, "--location", "apac", "--update-config=false"],
    { inherit: false }
  );
  const combined = `${res.stdout || ""}\n${res.stderr || ""}`;
  const match =
    combined.match(/"database_id"\s*:\s*"([0-9a-f-]{36})"/i) ||
    combined.match(/database_id\s*=\s*"([0-9a-f-]{36})"/i) ||
    combined.match(/\b([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/i);
  if (res.status === 0 && match) {
    return { ok: true, id: match[1] };
  }
  const existing = findExistingDbId();
  if (existing) {
    return { ok: true, id: existing };
  }
  return { ok: false, output: combined };
}

async function main() {
  console.log("=== 個人雲端資產紀錄系統：Cloudflare 部署輔助工具 ===\n");

  console.log("步驟 1／3：檢查 Cloudflare 登入狀態...");
  if (!isLoggedIn()) {
    console.log("尚未登入 Cloudflare，即將自動以 Chrome 開啟授權頁面...");
    const ok = await loginViaChrome();
    if (!ok || !isLoggedIn()) {
      console.error("\nCloudflare 登入尚未完成，請確認 Chrome 已按下同意授權後再重新點兩下執行。");
      process.exit(1);
    }
    console.log("Cloudflare 登入授權成功。");
  } else {
    console.log("已確認登入 Cloudflare 帳號。");
  }

  console.log("\n步驟 2／3：確認雲端資料庫（D1）綁定設定...");
  let cfgText = fs.readFileSync(WRANGLER_CONFIG, "utf8");
  if (cfgText.includes(PLACEHOLDER)) {
    let dbId = findExistingDbId();
    if (dbId) {
      console.log(`已找到既有雲端資料庫「${DB_NAME}」（識別碼：${dbId}）。`);
    } else {
      console.log(`正在為您建立免費的 Cloudflare D1 雲端資料庫「${DB_NAME}」（亞太節點）...`);
      const created = createD1Db();
      if (!created.ok) {
        console.error("\n建立資料庫失敗，系統回傳訊息如下：");
        console.error(created.output);
        process.exit(1);
      }
      dbId = created.id;
      console.log(`雲端資料庫已建立完成（識別碼：${dbId}）。`);
    }
    cfgText = cfgText.replace(PLACEHOLDER, dbId);
    fs.writeFileSync(WRANGLER_CONFIG, cfgText, "utf8");
    console.log("已自動將資料庫識別碼寫入 wrangler.jsonc。");
  } else {
    console.log("wrangler.jsonc 已完成資料庫綁定設定。");
  }

  console.log("\n步驟 3／3：開始部署程式至 Cloudflare Workers...\n");
  const deployRes = runWrangler(["deploy"], { inherit: true });
  if (deployRes.status !== 0) {
    console.error("\n部署失敗，請檢查上方錯誤訊息後再試。");
    process.exit(1);
  }

  console.log("\n=== 部署完成 ===");
  console.log("請複製上方顯示的 https://...workers.dev 網址，在手機 Safari 開啟即可註冊登入使用。");
}

main();
