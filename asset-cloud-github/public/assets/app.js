(function () {
  "use strict";

  var DEFAULT_FIELD_DEFS = [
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

  var DEFAULT_LABEL_MAP = {};
  DEFAULT_FIELD_DEFS.forEach(function (f) { DEFAULT_LABEL_MAP[f.key] = f.label; });

  var BUILTIN_ALIASES = [
    { pattern: /^富邦\s*e\s*點通|^富邦\s*e(?=$|[\s:：+\-\d０-９＋－])/i, key: "fubonE" },
    { pattern: /^國泰\s*證[券卷]/, key: "cathaySec" },
    { pattern: /^bitget/i, key: "bitget" },
    { pattern: /^bito(?:pro)?/i, key: "bito" },
    { pattern: /^台新|^臺新/, key: "taishin" },
    { pattern: /^郵局|^中華郵政/, key: "post" }
  ];

  var WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

  var REMEMBERED_USER_KEY = "personal_asset_cloud_remembered_user_v1";

  var state = {
    authenticated: false,
    username: "",
    csrfToken: "",
    challengeId: "",
    challengeExpiresAt: 0,
    challengeTimer: null,
    fieldDefs: cloneDefaultFields(),
    records: [],
    activeTab: "entry",
    rangeType: "month",
    customStart: "",
    customEnd: "",
    anchorDate: "",
    metric: "total",
    selectedKey: "",
    editingDate: "",
    isSaving: false,
    pendingDialogAction: null
  };

  var accountInputs = {};
  var pendingBulkRecords = [];
  var currentSeries = [];
  var selectedDeleteDates = {};

  var el = {
    headerControls: document.getElementById("header-unlocked-controls"),
    headerUserBadge: document.getElementById("header-user-badge"),
    headerBadge: document.getElementById("header-summary-badge"),
    btnLogout: document.getElementById("btn-logout"),
    appNav: document.getElementById("app-nav"),
    mainContent: document.getElementById("main-content"),

    // 封面驗證區
    authScreen: document.getElementById("auth-screen"),
    authCardFrame: document.getElementById("auth-card-frame"),
    authHeading: document.getElementById("auth-heading"),
    authDesc: document.getElementById("auth-desc"),
    authStatus: document.getElementById("auth-status"),
    btnGoLogin: document.getElementById("btn-go-login"),

    loginForm: document.getElementById("login-form"),
    loginUsername: document.getElementById("login-username"),
    loginUsernameErr: document.getElementById("login-username-err"),
    loginPassword: document.getElementById("login-password"),
    loginPasswordErr: document.getElementById("login-password-err"),
    otpDigits: document.getElementById("otp-digits"),
    otpCountdown: document.getElementById("otp-countdown"),
    btnRefreshOtp: document.getElementById("btn-refresh-otp"),
    loginDynamicCode: document.getElementById("login-dynamic-code"),
    loginDynamicCodeErr: document.getElementById("login-dynamic-code-err"),
    loginRememberUser: document.getElementById("login-remember-user"),
    btnLogin: document.getElementById("btn-login"),
    btnGoRegister: document.getElementById("btn-go-register"),
    btnGoReset: document.getElementById("btn-go-reset"),

    registerForm: document.getElementById("register-form"),
    regUsername: document.getElementById("reg-username"),
    regUsernameErr: document.getElementById("reg-username-err"),
    regUsernameOk: document.getElementById("reg-username-ok"),
    btnCheckUsername: document.getElementById("btn-check-username"),
    usernameSuggestions: document.getElementById("username-suggestions"),
    usernameSuggestionsList: document.getElementById("username-suggestions-list"),
    regBirthday: document.getElementById("reg-birthday"),
    regBirthdayErr: document.getElementById("reg-birthday-err"),
    regPassword: document.getElementById("reg-password"),
    regPasswordErr: document.getElementById("reg-password-err"),
    regPasswordConfirm: document.getElementById("reg-password-confirm"),
    regPasswordConfirmErr: document.getElementById("reg-password-confirm-err"),
    btnRegister: document.getElementById("btn-register"),

    resetForm: document.getElementById("reset-form"),
    resetUsername: document.getElementById("reset-username"),
    resetUsernameErr: document.getElementById("reset-username-err"),
    resetBirthday: document.getElementById("reset-birthday"),
    resetBirthdayErr: document.getElementById("reset-birthday-err"),
    resetNewPassword: document.getElementById("reset-new-password"),
    resetNewPasswordErr: document.getElementById("reset-new-password-err"),
    resetNewPasswordConfirm: document.getElementById("reset-new-password-confirm"),
    resetNewPasswordConfirmErr: document.getElementById("reset-new-password-confirm-err"),
    btnResetSubmit: document.getElementById("btn-reset-submit"),
    btnResetBackLogin: document.getElementById("btn-reset-back-login"),

    lineWarning: document.getElementById("line-warning"),
    globalStatus: document.getElementById("global-status"),
    tabs: Array.prototype.slice.call(document.querySelectorAll(".app-tab")),
    panels: {
      entry: document.getElementById("panel-entry"),
      chart: document.getElementById("panel-chart"),
      manage: document.getElementById("panel-manage")
    },

    entryHeading: document.getElementById("entry-heading"),
    todayDisplay: document.getElementById("today-display"),
    btnSetToday: document.getElementById("btn-set-today"),
    editBanner: document.getElementById("edit-banner"),
    editBannerText: document.getElementById("edit-banner-text"),
    btnCancelEdit: document.getElementById("btn-cancel-edit"),
    assetForm: document.getElementById("asset-form"),
    entryDate: document.getElementById("entry-date"),
    pasteText: document.getElementById("paste-text"),
    btnParsePaste: document.getElementById("btn-parse-paste"),
    newFieldName: document.getElementById("new-field-name"),
    newFieldErr: document.getElementById("new-field-err"),
    btnAddField: document.getElementById("btn-add-field"),
    fieldManagerList: document.getElementById("field-manager-list"),
    fieldsSummaryHint: document.getElementById("fields-summary-hint"),
    breakdownFields: document.getElementById("breakdown-fields"),
    amtCardFeeB: document.getElementById("amt-cardFee-b"),
    btnToggleCardFeeSign: document.getElementById("btn-toggle-cardfee-sign"),
    entryNote: document.getElementById("entry-note"),
    previewSubtotalLabel: document.getElementById("preview-subtotal-label"),
    previewSubtotal: document.getElementById("preview-subtotal"),
    previewCardFeeLabel: document.getElementById("preview-cardfee-label"),
    previewCardFee: document.getElementById("preview-cardfee"),
    previewTotal: document.getElementById("preview-total"),
    btnResetForm: document.getElementById("btn-reset-form"),
    btnSaveEntry: document.getElementById("btn-save-entry"),

    rangeBtns: Array.prototype.slice.call(document.querySelectorAll(".range-btn")),
    customRangeBox: document.getElementById("custom-range-box"),
    customStart: document.getElementById("custom-start"),
    customEnd: document.getElementById("custom-end"),
    customStartErr: document.getElementById("custom-start-err"),
    customEndErr: document.getElementById("custom-end-err"),
    btnApplyCustom: document.getElementById("btn-apply-custom"),
    metricTotal: document.getElementById("metric-total"),
    metricSubtotal: document.getElementById("metric-subtotal"),
    queryMeta: document.getElementById("query-meta"),
    chartEmpty: document.getElementById("chart-empty"),
    chartEmptyMsg: document.getElementById("chart-empty-msg"),
    btnEmptyAdd: document.getElementById("btn-empty-add"),
    btnEmptyLatest: document.getElementById("btn-empty-latest"),
    btnEmptyDemo: document.getElementById("btn-empty-demo"),
    chartContent: document.getElementById("chart-content"),
    sumLatestLabel: document.getElementById("sum-latest-label"),
    sumLatestVal: document.getElementById("sum-latest-val"),
    sumLatestDate: document.getElementById("sum-latest-date"),
    kpiChangeCard: document.getElementById("kpi-change-card"),
    sumChangePct: document.getElementById("sum-change-pct"),
    sumChangeAmt: document.getElementById("sum-change-amt"),
    sumMaxVal: document.getElementById("sum-max-val"),
    sumMaxDate: document.getElementById("sum-max-date"),
    sumMinVal: document.getElementById("sum-min-val"),
    sumMinDate: document.getElementById("sum-min-date"),
    legendBarText: document.getElementById("legend-bar-text"),
    chartScroll: document.getElementById("chart-scroll"),
    chartSvg: document.getElementById("asset-chart-svg"),
    chartHint: document.getElementById("chart-hint"),
    pdDate: document.getElementById("pd-date"),
    pdChange: document.getElementById("pd-change"),
    pdGrid: document.getElementById("pd-grid"),
    pdNote: document.getElementById("pd-note"),
    btnCopyPointText: document.getElementById("btn-copy-point-text"),
    btnEditPoint: document.getElementById("btn-edit-point"),
    rangeTableCaption: document.getElementById("range-table-caption"),
    rangeTableBody: document.getElementById("range-table-body"),

    bulkYear: document.getElementById("bulk-year"),
    bulkNoteText: document.getElementById("bulk-note-text"),
    bulkNoteErr: document.getElementById("bulk-note-err"),
    btnBulkParse: document.getElementById("btn-bulk-parse"),
    btnBulkClear: document.getElementById("btn-bulk-clear"),
    bulkPreviewBox: document.getElementById("bulk-preview-box"),
    bulkSummary: document.getElementById("bulk-summary"),
    bulkIssues: document.getElementById("bulk-issues"),
    bulkIssuesList: document.getElementById("bulk-issues-list"),
    bulkPreviewBody: document.getElementById("bulk-preview-body"),
    btnBulkCommit: document.getElementById("btn-bulk-commit"),

    manageCount: document.getElementById("manage-count"),
    btnExpandAllMonths: document.getElementById("btn-expand-all-months"),
    btnCollapseAllMonths: document.getElementById("btn-collapse-all-months"),
    btnLoadDemo: document.getElementById("btn-load-demo"),
    btnClearAll: document.getElementById("btn-clear-all"),
    batchDeleteBar: document.getElementById("batch-delete-bar"),
    batchSelectedCount: document.getElementById("batch-selected-count"),
    btnSelectAllRecords: document.getElementById("btn-select-all-records"),
    btnClearSelection: document.getElementById("btn-clear-selection"),
    btnDeleteSelected: document.getElementById("btn-delete-selected"),
    quickMonthSelect: document.getElementById("quick-month-select"),
    monthlyHistoryGroups: document.getElementById("monthly-history-groups"),

    btnExportJson: document.getElementById("btn-export-json"),
    btnCopyBackupText: document.getElementById("btn-copy-backup-text"),
    backupPasteText: document.getElementById("backup-paste-text"),
    btnRestoreBackupText: document.getElementById("btn-restore-backup-text"),
    importMerge: document.getElementById("import-merge"),
    importReplace: document.getElementById("import-replace"),
    importFile: document.getElementById("import-file"),
    importIssues: document.getElementById("import-issues"),
    importIssuesList: document.getElementById("import-issues-list"),
    changePassForm: document.getElementById("change-pass-form"),
    oldPass: document.getElementById("old-pass"),
    oldPassErr: document.getElementById("old-pass-err"),
    newPass: document.getElementById("new-pass"),
    newPassErr: document.getElementById("new-pass-err"),
    newPassConfirm: document.getElementById("new-pass-confirm"),
    newPassConfirmErr: document.getElementById("new-pass-confirm-err"),
    btnChangePass: document.getElementById("btn-change-pass"),

    dialog: document.getElementById("confirm-dialog"),
    dialogTitle: document.getElementById("dialog-title"),
    dialogMessage: document.getElementById("dialog-message"),
    dialogCancel: document.getElementById("dialog-cancel"),
    dialogConfirm: document.getElementById("dialog-confirm")
  };

  function cloneDefaultFields() {
    return DEFAULT_FIELD_DEFS.map(function (f) { return { key: f.key, label: f.label }; });
  }

  // --- API 呼叫封裝 ---

  function apiRequest(path, method, body) {
    var headers = { "Accept": "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (state.csrfToken && method !== "GET" && method !== "HEAD") {
      headers["X-CSRF-Token"] = state.csrfToken;
    }
    return fetch(path, {
      method: method || "GET",
      credentials: "same-origin",
      headers: headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (res.status === 401 && state.authenticated && path.indexOf("/api/auth/") !== 0) {
          exitToAuthScreen("登入已逾時或已在其他裝置登出，請重新登入。");
        }
        return { ok: res.ok, status: res.status, data: data };
      });
    }).catch(function () {
      return { ok: false, status: 0, data: { error: "無法連線至雲端伺服器，請確認網路連線後再試。" } };
    });
  }

  // --- 封面認證流程（登入 / 註冊＋推薦帳號 / 生日重設密碼） ---

  function showAuthStatus(msg, type) {
    el.authStatus.textContent = msg;
    el.authStatus.className = "status-banner auth-status";
    if (type === "success") el.authStatus.classList.add("status-banner--success");
    else if (type === "error") el.authStatus.classList.add("status-banner--error");
  }

  function clearAuthFormErrors() {
    [
      el.loginUsername, el.loginPassword, el.loginDynamicCode,
      el.regUsername, el.regBirthday, el.regPassword, el.regPasswordConfirm,
      el.resetUsername, el.resetBirthday, el.resetNewPassword, el.resetNewPasswordConfirm
    ].forEach(clearFieldError);
    el.regUsernameOk.hidden = true;
    el.usernameSuggestions.hidden = true;
  }

  function stopChallengeTimer() {
    if (state.challengeTimer) {
      clearInterval(state.challengeTimer);
      state.challengeTimer = null;
    }
  }

  function renderOtpDigits(codeStr) {
    if (!el.otpDigits) return;
    var chars = String(codeStr || "------").slice(0, 6).split("");
    while (el.otpDigits.firstChild) el.otpDigits.removeChild(el.otpDigits.firstChild);
    for (var i = 0; i < 6; i++) {
      var sp = document.createElement("span");
      sp.className = "otp-digit otp-digit--" + i;
      sp.textContent = chars[i] || "-";
      el.otpDigits.appendChild(sp);
    }
  }

  function loadLoginChallenge() {
    stopChallengeTimer();
    if (!el.otpDigits) return Promise.resolve();
    if (el.btnRefreshOtp) el.btnRefreshOtp.setAttribute("aria-busy", "true");
    return apiRequest("/api/auth/challenge", "GET").then(function (res) {
      if (!res.ok || !res.data.challengeId) {
        renderOtpDigits("------");
        if (el.otpCountdown) el.otpCountdown.textContent = "重試";
        return;
      }
      state.challengeId = res.data.challengeId;
      var ttlSec = Number(res.data.expiresInSec) || 120;
      state.challengeExpiresAt = Date.now() + ttlSec * 1000;
      renderOtpDigits(res.data.code);

      function tick() {
        var remain = Math.max(0, Math.ceil((state.challengeExpiresAt - Date.now()) / 1000));
        if (el.otpCountdown) {
          el.otpCountdown.textContent = remain + " 秒";
          el.otpCountdown.classList.toggle("is-expiring", remain <= 20);
        }
        if (remain <= 0) {
          stopChallengeTimer();
          if (!state.authenticated && !el.loginForm.hidden) {
            loadLoginChallenge();
          }
        }
      }
      tick();
      state.challengeTimer = setInterval(tick, 1000);
    }).finally(function () {
      if (el.btnRefreshOtp) el.btnRefreshOtp.removeAttribute("aria-busy");
    });
  }

  if (el.btnRefreshOtp) {
    el.btnRefreshOtp.addEventListener("click", function () {
      if (el.loginDynamicCode) el.loginDynamicCode.value = "";
      clearFieldError(el.loginDynamicCode);
      loadLoginChallenge();
    });
  }

  function getRememberedUsername() {
    try {
      return (window.localStorage.getItem(REMEMBERED_USER_KEY) || "").trim();
    } catch (err) {
      return "";
    }
  }

  function saveRememberedUsername(username) {
    try {
      if (username) window.localStorage.setItem(REMEMBERED_USER_KEY, username);
      else window.localStorage.removeItem(REMEMBERED_USER_KEY);
    } catch (err) {}
  }

  function applyRememberedUsername() {
    var saved = getRememberedUsername();
    if (saved) {
      el.loginUsername.value = saved;
      if (el.loginRememberUser) el.loginRememberUser.checked = true;
    }
    return saved;
  }

  if (el.loginRememberUser) {
    el.loginRememberUser.addEventListener("change", function () {
      if (!el.loginRememberUser.checked) {
        saveRememberedUsername("");
      }
    });
  }

  function switchAuthView(view) {
    clearAuthFormErrors();
    document.body.classList.add("is-auth-view");
    el.loginForm.hidden = view !== "login";
    el.registerForm.hidden = view !== "register";
    el.resetForm.hidden = view !== "reset";

    var isReg = view === "register";
    if (el.btnGoLogin) el.btnGoLogin.setAttribute("aria-selected", isReg ? "false" : "true");
    if (el.btnGoRegister) el.btnGoRegister.setAttribute("aria-selected", isReg ? "true" : "false");
    if (el.authCardFrame) {
      el.authCardFrame.classList.toggle("is-tab-login", !isReg);
      el.authCardFrame.classList.toggle("is-tab-register", isReg);
    }

    if (view === "register") {
      stopChallengeTimer();
      el.authHeading.textContent = "註冊";
      el.regUsername.focus();
    } else if (view === "reset") {
      stopChallengeTimer();
      el.authHeading.textContent = "重設密碼";
      el.resetUsername.focus();
    } else {
      el.authHeading.textContent = "登入";
      if (!el.loginUsername.value.trim()) applyRememberedUsername();
      if (el.loginDynamicCode) el.loginDynamicCode.value = "";
      loadLoginChallenge();
      if (el.loginUsername.value.trim()) el.loginPassword.focus();
      else el.loginUsername.focus();
    }
  }

  if (el.btnGoLogin) {
    el.btnGoLogin.addEventListener("click", function () {
      showAuthStatus("", "");
      switchAuthView("login");
    });
  }

  el.btnGoRegister.addEventListener("click", function () {
    showAuthStatus("", "");
    switchAuthView("register");
  });

  el.btnGoReset.addEventListener("click", function () {
    showAuthStatus("", "");
    if (el.loginUsername.value.trim()) {
      el.resetUsername.value = el.loginUsername.value.trim();
    }
    switchAuthView("reset");
  });

  el.btnResetBackLogin.addEventListener("click", function () {
    showAuthStatus("", "");
    switchAuthView("login");
  });

  function renderUsernameSuggestions(list) {
    while (el.usernameSuggestionsList.firstChild) {
      el.usernameSuggestionsList.removeChild(el.usernameSuggestionsList.firstChild);
    }
    if (!Array.isArray(list) || list.length === 0) {
      el.usernameSuggestions.hidden = true;
      return;
    }
    list.forEach(function (name) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn--soft-purple btn--small";
      btn.textContent = name;
      btn.addEventListener("click", function () {
        el.regUsername.value = name;
        clearFieldError(el.regUsername);
        el.usernameSuggestions.hidden = true;
        el.regUsernameOk.textContent = "已套用推薦帳號「" + name + "」（目前可用）。";
        el.regUsernameOk.hidden = false;
        el.regBirthday.focus();
      });
      el.usernameSuggestionsList.appendChild(btn);
    });
    el.usernameSuggestions.hidden = false;
  }

  function runUsernameAvailabilityCheck() {
    var raw = el.regUsername.value.trim();
    clearFieldError(el.regUsername);
    el.regUsernameOk.hidden = true;
    el.usernameSuggestions.hidden = true;
    if (!raw) return;

    el.btnCheckUsername.setAttribute("aria-busy", "true");
    apiRequest("/api/auth/check-username", "POST", { username: raw }).then(function (res) {
      if (res.data.available) {
        el.regUsernameOk.textContent = "帳號「" + (res.data.username || raw) + "」可以使用。";
        el.regUsernameOk.hidden = false;
      } else {
        setFieldError(el.regUsername, res.data.error || "這個帳號無法使用。");
        renderUsernameSuggestions(res.data.suggestions || []);
      }
    }).finally(function () {
      el.btnCheckUsername.removeAttribute("aria-busy");
    });
  }

  el.btnCheckUsername.addEventListener("click", runUsernameAvailabilityCheck);
  el.regUsername.addEventListener("blur", function () {
    if (el.regUsername.value.trim().length >= 3) {
      runUsernameAvailabilityCheck();
    }
  });

  el.loginForm.addEventListener("submit", function (e) {
    e.preventDefault();
    clearAuthFormErrors();
    showAuthStatus("", "");
    var u = el.loginUsername.value.trim();
    var p = el.loginPassword.value;
    var dc = el.loginDynamicCode ? el.loginDynamicCode.value.trim() : "";
    if (!u) {
      setFieldError(el.loginUsername, "請輸入帳號。");
      el.loginUsername.focus();
      return;
    }
    if (!p) {
      setFieldError(el.loginPassword, "請輸入密碼。");
      el.loginPassword.focus();
      return;
    }
    if (!/^\d{6}$/.test(dc)) {
      setFieldError(el.loginDynamicCode, "請輸入上方顯示的 6 碼數字動態驗證碼。");
      if (el.loginDynamicCode) el.loginDynamicCode.focus();
      return;
    }

    el.btnLogin.setAttribute("aria-busy", "true");
    apiRequest("/api/auth/login", "POST", {
      username: u,
      password: p,
      challengeId: state.challengeId,
      dynamicCode: dc
    }).then(function (res) {
      if (!res.ok) {
        var errMsg = res.data.error || "登入失敗，請重新確認帳號、密碼與動態驗證碼。";
        if (res.data.field === "dynamicCode") {
          setFieldError(el.loginDynamicCode, errMsg);
          if (el.loginDynamicCode) {
            el.loginDynamicCode.value = "";
            el.loginDynamicCode.focus();
          }
          loadLoginChallenge();
          return;
        }
        showAuthStatus(errMsg, "error");
        el.loginPassword.value = "";
        if (el.loginDynamicCode) el.loginDynamicCode.value = "";
        if (res.data.refreshChallenge) loadLoginChallenge();
        if (res.data.accountRevoked) {
          if (getRememberedUsername().toLowerCase() === u.toLowerCase()) {
            saveRememberedUsername("");
          }
          openAlertDialog("帳號已自動註銷", errMsg);
        } else if (res.data.finalWarning) {
          openAlertDialog("帳號安全嚴重警告", errMsg);
        } else {
          el.loginPassword.focus();
        }
        return;
      }
      stopChallengeTimer();
      el.loginPassword.value = "";
      if (el.loginDynamicCode) el.loginDynamicCode.value = "";
      state.csrfToken = res.data.csrfToken || "";
      state.username = res.data.user ? res.data.user.username : u;
      if (el.loginRememberUser && el.loginRememberUser.checked) {
        saveRememberedUsername(state.username);
      } else {
        saveRememberedUsername("");
      }
      return loadCloudDataAndEnter("歡迎回來，「" + state.username + "」。");
    }).finally(function () {
      el.btnLogin.removeAttribute("aria-busy");
    });
  });

  el.registerForm.addEventListener("submit", function (e) {
    e.preventDefault();
    clearAuthFormErrors();
    showAuthStatus("", "");

    var u = el.regUsername.value.trim();
    var b = el.regBirthday.value.trim();
    var p = el.regPassword.value;
    var p2 = el.regPasswordConfirm.value;

    if (!u) {
      setFieldError(el.regUsername, "請輸入帳號。");
      el.regUsername.focus();
      return;
    }
    if (!b) {
      setFieldError(el.regBirthday, "請輸入個人西元生日 8 碼，例：19920518。");
      el.regBirthday.focus();
      return;
    }
    if (!p || p.length < 8) {
      setFieldError(el.regPassword, "密碼長度至少需要 8 個字元。");
      el.regPassword.focus();
      return;
    }
    if (p !== p2) {
      setFieldError(el.regPasswordConfirm, "兩次輸入的密碼不一致，請重新確認。");
      el.regPasswordConfirm.focus();
      return;
    }

    el.btnRegister.setAttribute("aria-busy", "true");
    apiRequest("/api/auth/register", "POST", {
      username: u,
      birthday: b,
      password: p,
      passwordConfirm: p2
    }).then(function (res) {
      if (!res.ok) {
        var f = res.data.field;
        if (f === "username") {
          setFieldError(el.regUsername, res.data.error || "帳號無法使用。");
          renderUsernameSuggestions(res.data.suggestions || []);
          el.regUsername.focus();
        } else if (f === "birthday") {
          setFieldError(el.regBirthday, res.data.error);
          el.regBirthday.focus();
        } else if (f === "password") {
          setFieldError(el.regPassword, res.data.error);
          el.regPassword.focus();
        } else if (f === "passwordConfirm") {
          setFieldError(el.regPasswordConfirm, res.data.error);
          el.regPasswordConfirm.focus();
        } else {
          showAuthStatus(res.data.error || "註冊失敗，請稍後再試。", "error");
        }
        return;
      }

      el.regPassword.value = "";
      el.regPasswordConfirm.value = "";
      el.regBirthday.value = "";
      state.csrfToken = res.data.csrfToken || "";
      state.username = res.data.user ? res.data.user.username : u;
      if (!el.loginRememberUser || el.loginRememberUser.checked) {
        saveRememberedUsername(state.username);
      }
      return loadCloudDataAndEnter("註冊成功，已登入帳號「" + state.username + "」。所有紀錄皆會自動同步保存於雲端。");
    }).finally(function () {
      el.btnRegister.removeAttribute("aria-busy");
    });
  });

  el.resetForm.addEventListener("submit", function (e) {
    e.preventDefault();
    clearAuthFormErrors();
    showAuthStatus("", "");

    var u = el.resetUsername.value.trim();
    var b = el.resetBirthday.value.trim();
    var np = el.resetNewPassword.value;
    var np2 = el.resetNewPasswordConfirm.value;

    if (!u) {
      setFieldError(el.resetUsername, "請輸入您的帳號。");
      el.resetUsername.focus();
      return;
    }
    if (!b) {
      setFieldError(el.resetBirthday, "請輸入註冊時設定的 8 碼西元生日。");
      el.resetBirthday.focus();
      return;
    }
    if (!np || np.length < 8) {
      setFieldError(el.resetNewPassword, "新密碼長度至少需要 8 個字元。");
      el.resetNewPassword.focus();
      return;
    }
    if (np !== np2) {
      setFieldError(el.resetNewPasswordConfirm, "兩次輸入的新密碼不一致，請重新確認。");
      el.resetNewPasswordConfirm.focus();
      return;
    }

    el.btnResetSubmit.setAttribute("aria-busy", "true");
    apiRequest("/api/auth/reset-password", "POST", {
      username: u,
      birthday: b,
      newPassword: np,
      newPasswordConfirm: np2
    }).then(function (res) {
      if (!res.ok) {
        var f = res.data.field;
        if (f === "username") { setFieldError(el.resetUsername, res.data.error); el.resetUsername.focus(); }
        else if (f === "birthday") { setFieldError(el.resetBirthday, res.data.error); el.resetBirthday.focus(); }
        else if (f === "newPassword") { setFieldError(el.resetNewPassword, res.data.error); el.resetNewPassword.focus(); }
        else if (f === "newPasswordConfirm") { setFieldError(el.resetNewPasswordConfirm, res.data.error); el.resetNewPasswordConfirm.focus(); }
        else { showAuthStatus(res.data.error || "重設密碼失敗。", "error"); }
        return;
      }

      el.resetBirthday.value = "";
      el.resetNewPassword.value = "";
      el.resetNewPasswordConfirm.value = "";
      el.loginUsername.value = u;
      switchAuthView("login");
      showAuthStatus(res.data.message || "密碼已重設完成，原本的帳號與資料皆已保留，請以新密碼登入。", "success");
      el.loginPassword.focus();
    }).finally(function () {
      el.btnResetSubmit.removeAttribute("aria-busy");
    });
  });

  function loadCloudDataAndEnter(welcomeMsg) {
    return apiRequest("/api/data", "GET").then(function (res) {
      if (!res.ok) {
        showAuthStatus(res.data.error || "無法載入雲端資料，請稍後再試。", "error");
        return;
      }
      state.authenticated = true;
      state.username = res.data.username || state.username;
      state.fieldDefs = Array.isArray(res.data.fieldDefs) && res.data.fieldDefs.length > 0
        ? res.data.fieldDefs
        : cloneDefaultFields();
      state.records = sortRecordsAsc(Array.isArray(res.data.records) ? res.data.records : []);

      stopChallengeTimer();
      document.body.classList.remove("is-auth-view");
      el.authScreen.hidden = true;
      el.headerControls.hidden = false;
      el.appNav.hidden = false;
      el.mainContent.hidden = false;
      el.headerUserBadge.textContent = "帳號：" + state.username;

      renderDynamicEntryFields(false);
      renderFieldManagerList();
      updateHeaderBadge();

      var today = getTodayYmd();
      el.todayDisplay.textContent = "今天：" + getTodayWithWeekday();
      el.entryDate.value = getNextSuggestedDate();
      state.customEnd = today;
      state.customStart = addYears(today, -1);
      el.customStart.value = state.customStart;
      el.customEnd.value = state.customEnd;
      updateCalcPreview();
      renderChartView();
      if (welcomeMsg) showStatus(welcomeMsg, "success");
    });
  }

  function exitToAuthScreen(reasonMsg) {
    state.authenticated = false;
    state.username = "";
    state.csrfToken = "";
    state.records = [];
    state.fieldDefs = cloneDefaultFields();
    currentSeries = [];
    pendingBulkRecords = [];
    selectedDeleteDates = {};

    el.pasteText.value = "";
    el.bulkNoteText.value = "";
    el.bulkPreviewBox.hidden = true;
    while (el.breakdownFields.firstChild) el.breakdownFields.removeChild(el.breakdownFields.firstChild);
    accountInputs = {};
    while (el.rangeTableBody.firstChild) el.rangeTableBody.removeChild(el.rangeTableBody.firstChild);
    while (el.monthlyHistoryGroups.firstChild) el.monthlyHistoryGroups.removeChild(el.monthlyHistoryGroups.firstChild);
    while (el.chartSvg.firstChild) el.chartSvg.removeChild(el.chartSvg.firstChild);

    document.body.classList.add("is-auth-view");
    el.headerControls.hidden = true;
    el.appNav.hidden = true;
    el.mainContent.hidden = true;
    el.loginPassword.value = "";
    el.loginUsername.value = getRememberedUsername();
    el.authScreen.hidden = false;
    switchAuthView("login");
    showAuthStatus(reasonMsg || "", reasonMsg ? "info" : "");
  }

  el.btnLogout.addEventListener("click", function () {
    apiRequest("/api/auth/logout", "POST", {}).finally(function () {
      exitToAuthScreen("您已安全登出。");
    });
  });

  el.changePassForm.addEventListener("submit", function (e) {
    e.preventDefault();
    clearFieldError(el.oldPass);
    clearFieldError(el.newPass);
    clearFieldError(el.newPassConfirm);

    var oldP = el.oldPass.value;
    var newP = el.newPass.value;
    var newP2 = el.newPassConfirm.value;
    if (!oldP) { setFieldError(el.oldPass, "請輸入目前密碼。"); el.oldPass.focus(); return; }
    if (!newP || newP.length < 8) { setFieldError(el.newPass, "新密碼長度至少需要 8 個字元。"); el.newPass.focus(); return; }
    if (newP !== newP2) { setFieldError(el.newPassConfirm, "兩次輸入的新密碼不一致，請重新確認。"); el.newPassConfirm.focus(); return; }

    el.btnChangePass.setAttribute("aria-busy", "true");
    apiRequest("/api/auth/change-password", "POST", {
      oldPassword: oldP,
      newPassword: newP,
      newPasswordConfirm: newP2
    }).then(function (res) {
      if (!res.ok) {
        if (res.data.field === "oldPassword") { setFieldError(el.oldPass, res.data.error); el.oldPass.focus(); }
        else if (res.data.field === "newPassword") { setFieldError(el.newPass, res.data.error); el.newPass.focus(); }
        else { showStatus(res.data.error || "變更密碼失敗。", "error"); }
        return;
      }
      el.oldPass.value = "";
      el.newPass.value = "";
      el.newPassConfirm.value = "";
      showStatus("已更新登入密碼。", "success");
    }).finally(function () {
      el.btnChangePass.removeAttribute("aria-busy");
    });
  });

  // --- 基礎工具函式 ---

  function isLineInAppBrowser() { return /\bLine\//i.test(window.navigator.userAgent || ""); }
  function pad2(num) { return num < 10 ? "0" + num : String(num); }

  function getTodayYmd() {
    var now = new Date();
    return now.getFullYear() + "-" + pad2(now.getMonth() + 1) + "-" + pad2(now.getDate());
  }

  function getTodayWithWeekday() {
    var now = new Date();
    return now.getFullYear() + " 年 " + (now.getMonth() + 1) + " 月 " + now.getDate() + " 日（星期" + WEEKDAYS[now.getDay()] + "）";
  }

  function parseYmd(str) {
    if (typeof str !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
    var parts = str.split("-");
    var y = parseInt(parts[0], 10), m = parseInt(parts[1], 10), d = parseInt(parts[2], 10);
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    var dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
    return { y: y, m: m, d: d };
  }

  function formatYmd(y, m, d) { return String(y) + "-" + pad2(m) + "-" + pad2(d); }

  function addDays(ymd, delta) {
    var p = parseYmd(ymd);
    if (!p) return "";
    var dt = new Date(p.y, p.m - 1, p.d + delta);
    return formatYmd(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
  }

  function daysBetween(ymdA, ymdB) {
    var a = parseYmd(ymdA), b = parseYmd(ymdB);
    if (!a || !b) return 0;
    return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000);
  }

  function daysInMonth(y, m) { return new Date(y, m, 0).getDate(); }

  function addMonths(ymd, deltaMonths) {
    var p = parseYmd(ymd);
    if (!p) return "";
    var totalMonths = p.y * 12 + (p.m - 1) + deltaMonths;
    var ny = Math.floor(totalMonths / 12);
    var nm = (totalMonths % 12 + 12) % 12 + 1;
    var nd = Math.min(p.d, daysInMonth(ny, nm));
    return formatYmd(ny, nm, nd);
  }

  function addYears(ymd, deltaYears) { return addMonths(ymd, deltaYears * 12); }

  function formatDisplayDate(ymd) {
    var p = parseYmd(ymd);
    if (!p) return ymd || "—";
    return p.y + " 年 " + p.m + " 月 " + p.d + " 日";
  }

  function formatShortAxisDate(ymd, showYear) {
    var p = parseYmd(ymd);
    if (!p) return ymd;
    if (showYear) return String(p.y).slice(-2) + "/" + pad2(p.m) + "/" + pad2(p.d);
    return p.m + "/" + p.d;
  }

  function formatMonthLabel(ym) {
    var parts = ym.split("-");
    return parts[0] + " 年 " + parseInt(parts[1], 10) + " 月";
  }

  function normalizeNumericString(raw) {
    if (typeof raw !== "string") return "";
    var s = raw.replace(/[０-９]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0); });
    return s.replace(/[，,]/g, "").replace(/[．]/g, ".").replace(/[－]/g, "-").replace(/[＋]/g, "+").replace(/[＝]/g, "=").replace(/\s+/g, "");
  }

  function evalSimpleAmountExpr(rawStr) {
    var cleaned = String(rawStr || "").replace(/[（(][^）)]*[）)]\s*$/, "");
    var s = normalizeNumericString(cleaned).replace(/NT\$|\$|元/gi, "").trim();
    if (s === "") return { ok: true, empty: true, value: 0 };
    if (s.indexOf("=") !== -1) {
      var eqParts = s.split("=").filter(function (part) { return part !== ""; });
      if (eqParts.length === 0) return { ok: true, empty: true, value: 0 };
      s = eqParts[eqParts.length - 1];
    }
    if (!/^[+-]?\d+(\.\d+)?([+-]\d+(\.\d+)?)*$/.test(s)) return { ok: false, empty: false, value: 0 };
    var tokens = s.match(/[+-]?\d+(\.\d+)?/g);
    if (!tokens) return { ok: false, empty: false, value: 0 };
    var sum = 0;
    for (var i = 0; i < tokens.length; i++) {
      var n = Number(tokens[i]);
      if (!Number.isFinite(n)) return { ok: false, empty: false, value: 0 };
      sum += n;
    }
    if (!Number.isFinite(sum) || Math.abs(sum) > 1e13) return { ok: false, empty: false, value: 0 };
    return { ok: true, empty: false, value: Math.round(sum * 100) / 100 };
  }

  function parseAmountField(raw) {
    var s = normalizeNumericString(raw);
    if (s === "") return { ok: true, value: 0 };
    if (!/^[+-]?\d+(\.\d+)?$/.test(s)) {
      return { ok: false, error: "請輸入有效的數字（可為正數或負數），不可包含文字，例：50000 或 -100" };
    }
    var num = Number(s);
    if (!Number.isFinite(num)) return { ok: false, error: "數值超出可計算範圍，請重新確認" };
    if (Math.abs(num) > 1e13) return { ok: false, error: "金額過大，請確認是否多輸入位數" };
    return { ok: true, value: Math.round(num * 100) / 100 };
  }

  function formatCurrency(val) {
    if (typeof val !== "number" || !Number.isFinite(val)) return "—";
    var isInt = Math.abs(val - Math.round(val)) < 0.001;
    return val.toLocaleString("zh-TW", { minimumFractionDigits: isInt ? 0 : 2, maximumFractionDigits: isInt ? 0 : 2 });
  }

  function formatCardFeeEffect(cardFee) {
    if (typeof cardFee !== "number" || !Number.isFinite(cardFee)) return "—";
    if (cardFee === 0) return "0 元";
    if (cardFee > 0) return "-" + formatCurrency(cardFee) + " 元（正數減）";
    return "+" + formatCurrency(Math.abs(cardFee)) + " 元（負數加）";
  }

  function formatCardFeeTable(cardFee) {
    if (typeof cardFee !== "number" || !Number.isFinite(cardFee)) return "—";
    if (cardFee === 0) return "0";
    if (cardFee > 0) return formatCurrency(cardFee) + "（減）";
    return "-" + formatCurrency(Math.abs(cardFee)) + "（加）";
  }

  function formatSignedCurrency(val) {
    if (typeof val !== "number" || !Number.isFinite(val)) return "—";
    if (val > 0) return "增加 +" + formatCurrency(val) + " 元";
    if (val < 0) return "減少 -" + formatCurrency(Math.abs(val)) + " 元";
    return "持平 0 元";
  }

  function formatPct(val) {
    if (val === null || typeof val !== "number" || !Number.isFinite(val)) return "無法計算（基準為 0）";
    if (Math.abs(val) < 0.005) return "0.00%";
    return (val > 0 ? "+" : "-") + Math.abs(val).toFixed(2) + "%";
  }

  function formatPctShort(val) {
    if (val === null || typeof val !== "number" || !Number.isFinite(val)) return "—";
    if (Math.abs(val) < 0.005) return "0.0%";
    return (val > 0 ? "+" : "-") + Math.abs(val).toFixed(1) + "%";
  }

  function getFieldLabel(key, recordLabels) {
    if (recordLabels && typeof recordLabels[key] === "string" && recordLabels[key]) return recordLabels[key];
    for (var i = 0; i < state.fieldDefs.length; i++) {
      if (state.fieldDefs[i].key === key) return state.fieldDefs[i].label;
    }
    return DEFAULT_LABEL_MAP[key] || key;
  }

  function getNextSuggestedDate() {
    if (state.records.length > 0) return addDays(state.records[state.records.length - 1].date, 1);
    return getTodayYmd();
  }

  function sortRecordsAsc(list) {
    return list.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }

  function updateHeaderBadge() {
    if (state.records.length === 0) {
      el.headerBadge.textContent = "尚未有紀錄";
      return;
    }
    var last = state.records[state.records.length - 1];
    el.headerBadge.textContent = "最新總共 " + formatCurrency(last.total) + " 元";
  }

  function showStatus(msg, type) {
    el.globalStatus.textContent = msg;
    el.globalStatus.className = "status-banner app-status";
    if (type === "success") el.globalStatus.classList.add("status-banner--success");
    else if (type === "error") el.globalStatus.classList.add("status-banner--error");
  }

  function clearStatus() {
    el.globalStatus.textContent = "";
    el.globalStatus.className = "status-banner app-status";
  }

  function formatRecordAsPlainText(rec) {
    var p = parseYmd(rec.date);
    var lines = [p ? (p.m + "/" + p.d) : rec.date];
    if (rec.mode === "breakdown") {
      var printed = {};
      state.fieldDefs.forEach(function (f) {
        printed[f.key] = true;
        lines.push(f.label + "：" + formatCurrency(rec.items[f.key] || 0));
      });
      Object.keys(rec.items).forEach(function (k) {
        if (!printed[k] && rec.items[k]) lines.push(getFieldLabel(k, rec.itemLabels) + "：" + formatCurrency(rec.items[k]));
      });
    } else {
      lines.push("品項小計：" + formatCurrency(rec.subtotal));
    }
    var feeTxt = rec.cardFee < 0 ? "-" + formatCurrency(Math.abs(rec.cardFee)) : formatCurrency(rec.cardFee);
    lines.push("卡費：" + feeTxt);
    lines.push("總共：" + formatCurrency(rec.total));
    if (rec.note) lines.push("備註：" + rec.note);
    return lines.join("\n");
  }

  function copyTextToClipboard(text, successMsg) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(function () { showStatus(successMsg, "success"); })
        .catch(function () { fallbackCopyText(text, successMsg); });
    } else {
      fallbackCopyText(text, successMsg);
    }
  }

  function fallbackCopyText(text, successMsg) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.className = "sr-only";
    document.body.appendChild(ta);
    ta.select();
    try {
      var ok = document.execCommand("copy");
      showStatus(ok ? successMsg : "瀏覽器不允許自動複製，請改用備份檔匯出功能。", ok ? "success" : "error");
    } catch (err) {
      showStatus("瀏覽器不允許自動複製，請改用備份檔匯出功能。", "error");
    }
    document.body.removeChild(ta);
  }

  // --- 對話方塊 ---

  function openConfirmDialog(title, message, confirmLabel, isDanger, onConfirm) {
    el.dialogCancel.hidden = false;
    el.dialogTitle.textContent = title;
    el.dialogMessage.textContent = message;
    el.dialogConfirm.textContent = confirmLabel;
    el.dialogConfirm.className = isDanger ? "btn btn--danger-solid" : "btn btn--primary-grad";
    state.pendingDialogAction = onConfirm;
    if (typeof el.dialog.showModal === "function") {
      el.dialog.showModal();
      el.dialogCancel.focus();
    } else {
      if (window.confirm(title + "\n" + message)) {
        var fn = state.pendingDialogAction;
        state.pendingDialogAction = null;
        if (fn) fn();
      } else {
        state.pendingDialogAction = null;
      }
    }
  }

  function openAlertDialog(title, message) {
    el.dialogCancel.hidden = true;
    el.dialogTitle.textContent = title;
    el.dialogMessage.textContent = message;
    el.dialogConfirm.textContent = "我知道了";
    el.dialogConfirm.className = "btn btn--danger-solid";
    state.pendingDialogAction = null;
    if (typeof el.dialog.showModal === "function") {
      if (el.dialog.open) el.dialog.close();
      el.dialog.showModal();
      el.dialogConfirm.focus();
    }
  }

  el.dialogCancel.addEventListener("click", function () {
    state.pendingDialogAction = null;
    if (el.dialog.open) el.dialog.close();
  });

  el.dialogConfirm.addEventListener("click", function () {
    var fn = state.pendingDialogAction;
    state.pendingDialogAction = null;
    if (el.dialog.open) el.dialog.close();
    if (fn) fn();
  });

  el.dialog.addEventListener("cancel", function () { state.pendingDialogAction = null; });

  // --- 頁籤切換 ---

  function switchTab(tabName) {
    state.activeTab = tabName;
    el.tabs.forEach(function (btn) {
      btn.setAttribute("aria-selected", btn.id === "tab-" + tabName ? "true" : "false");
    });
    Object.keys(el.panels).forEach(function (key) { el.panels[key].hidden = key !== tabName; });
    if (tabName === "chart") renderChartView();
    else if (tabName === "manage") renderManageView();
    else if (tabName === "entry") {
      el.todayDisplay.textContent = "今天：" + getTodayWithWeekday();
      updateCalcPreview();
    }
    window.scrollTo(0, 0);
  }

  el.tabs.forEach(function (btn, idx) {
    btn.addEventListener("click", function () { switchTab(btn.id.replace("tab-", "")); });
    btn.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        var nextIdx = (idx + (e.key === "ArrowRight" ? 1 : -1) + el.tabs.length) % el.tabs.length;
        el.tabs[nextIdx].focus();
        switchTab(el.tabs[nextIdx].id.replace("tab-", ""));
      }
    });
  });

  // --- 自訂欄位（雲端同步） ---

  function getFieldCategoryMeta(fieldDef) {
    var k = String(fieldDef.key || "").toLowerCase();
    var l = String(fieldDef.label || "");
    if (k === "bitget" || k === "bito" || /bit|幣|加密|crypto/i.test(l)) {
      return { color: "orange", kind: "crypto" };
    }
    if (k === "cash" || k === "post" || /現金|郵局/.test(l)) {
      return { color: "emerald", kind: "cash" };
    }
    if (k === "fubone" || k === "capital" || k === "cathaysec" || /證[券卷]|點通|群益|股票|投資/.test(l)) {
      return { color: "purple", kind: "stock" };
    }
    if (k === "other" || /其他/.test(l)) {
      return { color: "purple", kind: "tag" };
    }
    return { color: "blue", kind: "bank" };
  }

  function createCategoryBadgeEl(fieldDef) {
    var meta = getFieldCategoryMeta(fieldDef);
    var span = document.createElement("span");
    span.className = "cat-badge cat-badge--" + meta.color;
    span.setAttribute("aria-hidden", "true");
    var svg = createSvgEl("svg", {
      viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
      "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round"
    });
    if (meta.kind === "crypto") {
      svg.appendChild(createSvgEl("polygon", { points: "12 2 21 7 21 17 12 22 3 17 3 7 12 2" }));
      svg.appendChild(createSvgEl("circle", { cx: "12", cy: "12", r: "3" }));
    } else if (meta.kind === "cash") {
      svg.appendChild(createSvgEl("rect", { x: "2", y: "6", width: "20", height: "12", rx: "2" }));
      svg.appendChild(createSvgEl("circle", { cx: "12", cy: "12", r: "2.5" }));
    } else if (meta.kind === "stock") {
      svg.appendChild(createSvgEl("polyline", { points: "3 17 9 11 13 15 21 7" }));
      svg.appendChild(createSvgEl("polyline", { points: "15 7 21 7 21 13" }));
    } else if (meta.kind === "tag") {
      svg.appendChild(createSvgEl("circle", { cx: "12", cy: "12", r: "9" }));
      svg.appendChild(createSvgEl("path", { d: "M12 8v8M8 12h8" }));
    } else {
      svg.appendChild(createSvgEl("path", { d: "M3 10h18M5 10v8M9 10v8M15 10v8M19 10v8M2 18h20M12 3l9 5H3l9-5z" }));
    }
    span.appendChild(svg);
    return span;
  }

  function renderDynamicEntryFields(preserveValues) {
    var savedVals = {};
    if (preserveValues) {
      Object.keys(accountInputs).forEach(function (k) {
        if (accountInputs[k]) savedVals[k] = accountInputs[k].value;
      });
    }
    while (el.breakdownFields.firstChild) el.breakdownFields.removeChild(el.breakdownFields.firstChild);
    accountInputs = {};

    state.fieldDefs.forEach(function (f) {
      var wrap = document.createElement("div");
      wrap.className = "item-tile";
      var inputId = "amt-" + f.key;
      var errId = inputId + "-err";

      var lbl = document.createElement("label");
      lbl.className = "item-tile__label";
      lbl.setAttribute("for", inputId);
      lbl.appendChild(createCategoryBadgeEl(f));
      var txtSpan = document.createElement("span");
      txtSpan.textContent = f.label;
      lbl.appendChild(txtSpan);

      var inp = document.createElement("input");
      inp.type = "text";
      inp.id = inputId;
      inp.placeholder = "0";
      inp.setAttribute("aria-describedby", errId);
      if (preserveValues && savedVals[f.key] !== undefined) inp.value = savedVals[f.key];

      var errP = document.createElement("p");
      errP.id = errId;
      errP.className = "field-error";

      inp.addEventListener("input", function () { clearFieldError(inp); updateCalcPreview(); });
      wrap.appendChild(lbl);
      wrap.appendChild(inp);
      wrap.appendChild(errP);
      el.breakdownFields.appendChild(wrap);
      accountInputs[f.key] = inp;
    });

    el.fieldsSummaryHint.textContent = "單位為新臺幣元。以下共 " + state.fieldDefs.length + " 項依正負數直接加總；卡費填正數為減、填負數為加。";
    el.previewSubtotalLabel.textContent = "品項小計（" + state.fieldDefs.length + " 項合計）";
    updateCalcPreview();
  }

  function renderFieldManagerList() {
    while (el.fieldManagerList.firstChild) el.fieldManagerList.removeChild(el.fieldManagerList.firstChild);
    state.fieldDefs.forEach(function (f) {
      var chip = document.createElement("span");
      chip.className = "field-chip";
      var nameSpan = document.createElement("span");
      nameSpan.textContent = f.label;
      var delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "field-chip__del";
      delBtn.textContent = "刪除";
      delBtn.setAttribute("aria-label", "刪除「" + f.label + "」欄位");

      delBtn.addEventListener("click", function () {
        if (state.fieldDefs.length <= 1) {
          showStatus("至少需要保留 1 個品項欄位，無法全部刪除。", "error");
          return;
        }
        openConfirmDialog(
          "刪除項目欄位",
          "確定要從填寫畫面移除「" + f.label + "」欄位嗎？過去已儲存的歷史紀錄與金額仍會保留，不會遺失。",
          "確認刪除欄位",
          true,
          function () {
            var nextDefs = state.fieldDefs.filter(function (item) { return item.key !== f.key; });
            apiRequest("/api/fields", "PUT", { fieldDefs: nextDefs }).then(function (res) {
              if (!res.ok) { showStatus(res.data.error || "更新欄位失敗。", "error"); return; }
              state.fieldDefs = res.data.fieldDefs || nextDefs;
              renderDynamicEntryFields(true);
              renderFieldManagerList();
              showStatus("已移除「" + f.label + "」欄位並同步至雲端。", "success");
            });
          }
        );
      });
      chip.appendChild(nameSpan);
      chip.appendChild(delBtn);
      el.fieldManagerList.appendChild(chip);
    });
  }

  el.btnAddField.addEventListener("click", function () {
    el.newFieldErr.textContent = "";
    el.newFieldName.removeAttribute("aria-invalid");
    var label = el.newFieldName.value.trim();
    if (!label) {
      el.newFieldErr.textContent = "請輸入要新增的品項名稱，例：玉山。";
      el.newFieldName.setAttribute("aria-invalid", "true");
      el.newFieldName.focus();
      return;
    }
    if (/[：:]/.test(label)) {
      el.newFieldErr.textContent = "品項名稱請勿包含冒號。";
      el.newFieldName.setAttribute("aria-invalid", "true");
      el.newFieldName.focus();
      return;
    }
    if (/^(卡費|總共|總計|合計|備註|日期)$/.test(label)) {
      el.newFieldErr.textContent = "「" + label + "」為系統保留名稱，請改用其他品項名稱。";
      el.newFieldName.setAttribute("aria-invalid", "true");
      el.newFieldName.focus();
      return;
    }
    if (state.fieldDefs.some(function (f) { return f.label.toLowerCase() === label.toLowerCase(); })) {
      el.newFieldErr.textContent = "已有「" + label + "」欄位，請勿重複新增。";
      el.newFieldName.setAttribute("aria-invalid", "true");
      el.newFieldName.focus();
      return;
    }

    var newKey = "custom_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 1000);
    var nextDefs = state.fieldDefs.slice();
    var otherIdx = nextDefs.findIndex(function (f) { return f.key === "other"; });
    if (otherIdx !== -1) nextDefs.splice(otherIdx, 0, { key: newKey, label: label });
    else nextDefs.push({ key: newKey, label: label });

    el.btnAddField.setAttribute("aria-busy", "true");
    apiRequest("/api/fields", "PUT", { fieldDefs: nextDefs }).then(function (res) {
      if (!res.ok) { showStatus(res.data.error || "新增欄位失敗。", "error"); return; }
      state.fieldDefs = res.data.fieldDefs || nextDefs;
      el.newFieldName.value = "";
      renderDynamicEntryFields(true);
      renderFieldManagerList();
      showStatus("已新增「" + label + "」欄位並同步至雲端。", "success");
    }).finally(function () {
      el.btnAddField.removeAttribute("aria-busy");
    });
  });

  // --- 第一頁：填寫紀錄與貼上解析 ---

  el.btnSetToday.addEventListener("click", function () {
    var today = getTodayYmd();
    el.entryDate.value = today;
    el.todayDisplay.textContent = "今天：" + getTodayWithWeekday();
    clearFieldError(el.entryDate);
    showStatus("已將紀錄日期設為今天（" + formatDisplayDate(today) + "）。", "info");
  });

  function clearFieldError(inputEl) {
    if (!inputEl) return;
    inputEl.removeAttribute("aria-invalid");
    var errEl = document.getElementById(inputEl.id + "-err");
    if (errEl) errEl.textContent = "";
  }

  function setFieldError(inputEl, msg) {
    if (!inputEl) return;
    inputEl.setAttribute("aria-invalid", "true");
    var errEl = document.getElementById(inputEl.id + "-err");
    if (errEl) errEl.textContent = msg;
  }

  function clearFormErrors() {
    clearFieldError(el.entryDate);
    Object.keys(accountInputs).forEach(function (k) { clearFieldError(accountInputs[k]); });
    clearFieldError(el.amtCardFeeB);
  }

  function updateCalcPreview() {
    var subtotal = 0;
    state.fieldDefs.forEach(function (f) {
      var inp = accountInputs[f.key];
      if (!inp) return;
      var res = parseAmountField(inp.value);
      if (res.ok) subtotal += res.value;
    });
    var cfRes = parseAmountField(el.amtCardFeeB.value);
    var cardFee = cfRes.ok ? cfRes.value : 0;

    subtotal = Math.round(subtotal * 100) / 100;
    cardFee = Math.round(cardFee * 100) / 100;
    var total = Math.round((subtotal - cardFee) * 100) / 100;

    el.previewSubtotal.textContent = formatCurrency(subtotal) + " 元";
    el.previewCardFee.textContent = formatCardFeeEffect(cardFee);
    el.previewTotal.textContent = formatCurrency(total) + " 元";
  }

  el.amtCardFeeB.addEventListener("input", function () { clearFieldError(el.amtCardFeeB); updateCalcPreview(); });
  el.entryDate.addEventListener("input", function () { clearFieldError(el.entryDate); });

  el.btnToggleCardFeeSign.addEventListener("click", function () {
    var s = normalizeNumericString(el.amtCardFeeB.value);
    if (!s || s === "0") el.amtCardFeeB.value = "-";
    else if (s.charAt(0) === "-") el.amtCardFeeB.value = s.slice(1);
    else if (s.charAt(0) === "+") el.amtCardFeeB.value = "-" + s.slice(1);
    else el.amtCardFeeB.value = "-" + s;
    clearFieldError(el.amtCardFeeB);
    updateCalcPreview();
    el.amtCardFeeB.focus();
  });

  function resetEntryForm(nextDateStr) {
    state.editingDate = "";
    el.entryHeading.textContent = "填寫資產紀錄";
    el.editBanner.hidden = true;
    el.btnSaveEntry.textContent = "儲存紀錄";
    if (nextDateStr) el.entryDate.value = nextDateStr;
    Object.keys(accountInputs).forEach(function (k) { accountInputs[k].value = ""; });
    el.amtCardFeeB.value = "";
    el.entryNote.value = "";
    el.pasteText.value = "";
    clearFormErrors();
    updateCalcPreview();
  }

  el.btnResetForm.addEventListener("click", function () {
    resetEntryForm("");
    showStatus("已清空金額、貼上框與備註欄位。", "info");
  });

  el.btnCancelEdit.addEventListener("click", function () {
    resetEntryForm(getNextSuggestedDate());
    showStatus("已取消修改，回到填寫紀錄模式。", "info");
  });

  function escapeRegex(str) { return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

  function matchLabelLine(line) {
    var valStartRe = /^[\s:：+\-\d０-９＋－]/;
    if (/^(總共|總計|合計)(?:$|[\s:：+\-\d０-９＋－])/.test(line)) return { target: "ignoreTotal", valueStr: "" };
    if (/^卡費(?:$|[\s:：+\-\d０-９＋－])/.test(line)) {
      return { target: "cardFee", valueStr: line.replace(/^卡費/, "").replace(/^[\s:：]+/, "") };
    }
    var activeKeys = {};
    state.fieldDefs.forEach(function (f) { activeKeys[f.key] = true; });
    for (var a = 0; a < BUILTIN_ALIASES.length; a++) {
      var alias = BUILTIN_ALIASES[a];
      if (activeKeys[alias.key] && alias.pattern.test(line)) {
        var restAlias = line.replace(alias.pattern, "");
        if (restAlias === "" || valStartRe.test(restAlias)) {
          return { target: alias.key, valueStr: restAlias.replace(/^[\s:：]+/, "") };
        }
      }
    }
    var sortedDefs = state.fieldDefs.slice().sort(function (x, y) { return y.label.length - x.label.length; });
    for (var i = 0; i < sortedDefs.length; i++) {
      var f = sortedDefs[i];
      var re = new RegExp("^" + escapeRegex(f.label), "i");
      if (re.test(line)) {
        var rest = line.replace(re, "");
        if (rest === "" || valStartRe.test(rest)) {
          return { target: f.key, valueStr: rest.replace(/^[\s:：]+/, "") };
        }
      }
    }
    return null;
  }

  function matchUnknownOtherLine(line) {
    if (/^(備註|日期|資產小計|品項小計|小計|總共|總計|合計)(?:$|[\s:：])/.test(line)) return null;
    var m = line.match(/^([^:：]{1,20})[:：]\s*(.+)$/);
    if (!m) return null;
    var label = m[1].trim();
    if (!label || /^\d+$/.test(label)) return null;
    var parsed = evalSimpleAmountExpr(m[2]);
    if (!parsed.ok || parsed.empty) return null;
    return { label: label, value: parsed.value };
  }

  function detectDateHeaderLine(line, defaultYear) {
    if (matchLabelLine(line)) return null;
    var mFull = line.match(/^[^\d]*(\d{4})\s*[\/\-\.年]\s*(\d{1,2})\s*[\/\-\.月]\s*(\d{1,2})(?:\s*[日號])?(?:[\s（(].*)?$/);
    if (mFull && line.indexOf("：") === -1 && line.indexOf(":") === -1) {
      var ymd1 = formatYmd(parseInt(mFull[1], 10), parseInt(mFull[2], 10), parseInt(mFull[3], 10));
      if (!parseYmd(ymd1)) return { kind: "invalidDate", raw: line };
      return { kind: "date", date: ymd1, year: parseInt(mFull[1], 10) };
    }
    var mYearMonth = line.match(/^[^\d]*(\d{4})\s*[\/\-\.年]\s*(\d{1,2})\s*月?[^\d]*$/);
    if (mYearMonth && line.indexOf("：") === -1 && line.indexOf(":") === -1) {
      var ymYear = parseInt(mYearMonth[1], 10), ymMonth = parseInt(mYearMonth[2], 10);
      if (ymYear >= 2000 && ymYear <= 2099 && ymMonth >= 1 && ymMonth <= 12) {
        return { kind: "monthHeader", year: ymYear, month: ymMonth };
      }
    }
    var mMd = line.match(/^[^\d]*(\d{1,2})\s*[\/\-\.月]\s*(\d{1,2})(?:\s*[日號])?(?:[\s（(].*)?$/);
    if (mMd && line.indexOf("：") === -1 && line.indexOf(":") === -1) {
      var ymd2 = formatYmd(defaultYear, parseInt(mMd[1], 10), parseInt(mMd[2], 10));
      if (!parseYmd(ymd2)) return { kind: "invalidDate", raw: line };
      return { kind: "date", date: ymd2, year: defaultYear };
    }
    return null;
  }

  el.btnParsePaste.addEventListener("click", function () {
    var raw = el.pasteText.value;
    if (!raw || !raw.trim()) {
      showStatus("請先在文字框中貼上原本的紀錄內容。", "error");
      el.pasteText.focus();
      return;
    }

    var lines = raw.split(/\r?\n/);
    var curDateParsed = parseYmd(el.entryDate.value);
    var activeYear = curDateParsed ? curDateParsed.y : new Date().getFullYear();
    var detectedDate = "";
    var matchedCount = 0;
    var foundItems = {};
    var extraOtherNotes = [];
    var foundCardFee = null;
    var hasOtherField = state.fieldDefs.some(function (f) { return f.key === "other"; });

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) continue;
      if (!detectedDate) {
        var dateInfo = detectDateHeaderLine(line, activeYear);
        if (dateInfo) {
          if (dateInfo.kind === "monthHeader") activeYear = dateInfo.year;
          else if (dateInfo.kind === "date") detectedDate = dateInfo.date;
          continue;
        }
      }
      var labelMatch = matchLabelLine(line);
      if (labelMatch) {
        if (labelMatch.target === "ignoreTotal") continue;
        var parsedVal = evalSimpleAmountExpr(labelMatch.valueStr);
        if (parsedVal.ok && !parsedVal.empty) {
          if (labelMatch.target === "cardFee") { foundCardFee = parsedVal.value; matchedCount++; }
          else if (labelMatch.target === "other") {
            foundItems.other = Math.round(((foundItems.other || 0) + parsedVal.value) * 100) / 100;
            matchedCount++;
          } else { foundItems[labelMatch.target] = parsedVal.value; matchedCount++; }
        }
        continue;
      }
      if (hasOtherField) {
        var extraMatch = matchUnknownOtherLine(line);
        if (extraMatch) {
          foundItems.other = Math.round(((foundItems.other || 0) + extraMatch.value) * 100) / 100;
          extraOtherNotes.push(extraMatch.label + " " + formatCurrency(extraMatch.value));
          matchedCount++;
        }
      }
    }

    if (matchedCount === 0) {
      showStatus("未偵測到可填入的品項與數字，請確認格式（總共與日期括號數字會自動略過）。", "error");
      return;
    }
    if (detectedDate) el.entryDate.value = detectedDate;
    state.fieldDefs.forEach(function (f) {
      if (accountInputs[f.key]) accountInputs[f.key].value = foundItems[f.key] !== undefined ? String(foundItems[f.key]) : "";
    });
    el.amtCardFeeB.value = foundCardFee !== null ? String(foundCardFee) : "";
    if (extraOtherNotes.length > 0 && !el.entryNote.value.trim()) {
      el.entryNote.value = ("其他含：" + extraOtherNotes.join("、")).slice(0, 100);
    }
    updateCalcPreview();
    var msg = "已解析並填入 " + matchedCount + " 個項目";
    if (detectedDate) msg += "，日期已設為 " + formatDisplayDate(detectedDate);
    if (extraOtherNotes.length > 0) msg += "，清單外項目已自動併入「其他」";
    msg += "。核對無誤後請按「儲存紀錄」。";
    showStatus(msg, "success");
  });

  function startEditRecord(dateStr) {
    var rec = state.records.find(function (r) { return r.date === dateStr; });
    if (!rec) return;
    state.editingDate = rec.date;
    el.entryHeading.textContent = "修改資產紀錄";
    el.editBanner.hidden = false;
    el.editBannerText.textContent = "正在修改 " + formatDisplayDate(rec.date) + "的紀錄";
    el.btnSaveEntry.textContent = "儲存修改";
    el.entryDate.value = rec.date;
    el.pasteText.value = "";

    var activeMap = {};
    state.fieldDefs.forEach(function (f) { activeMap[f.key] = true; });
    var leftoverOther = 0;

    if (rec.mode === "direct") {
      leftoverOther = rec.subtotal;
      state.fieldDefs.forEach(function (f) { if (accountInputs[f.key]) accountInputs[f.key].value = ""; });
    } else {
      state.fieldDefs.forEach(function (f) {
        var v = rec.items[f.key];
        if (accountInputs[f.key]) accountInputs[f.key].value = v ? String(v) : "";
      });
      Object.keys(rec.items).forEach(function (k) { if (!activeMap[k] && rec.items[k]) leftoverOther += rec.items[k]; });
    }

    if (leftoverOther !== 0) {
      var targetInp = accountInputs.other || accountInputs[state.fieldDefs[0].key];
      if (targetInp) {
        var base = parseAmountField(targetInp.value);
        targetInp.value = String(Math.round(((base.ok ? base.value : 0) + leftoverOther) * 100) / 100);
      }
    }

    el.amtCardFeeB.value = rec.cardFee ? String(rec.cardFee) : "";
    el.entryNote.value = rec.note || "";
    clearFormErrors();
    updateCalcPreview();
    switchTab("entry");
    el.entryDate.focus();
  }

  function commitRecord(newRec, oldEditingDate) {
    state.isSaving = true;
    el.btnSaveEntry.setAttribute("aria-busy", "true");
    apiRequest("/api/records/" + encodeURIComponent(newRec.date), "PUT", {
      mode: newRec.mode,
      items: newRec.items,
      itemLabels: newRec.itemLabels,
      cardFee: newRec.cardFee,
      subtotal: newRec.subtotal,
      total: newRec.total,
      note: newRec.note,
      oldDate: oldEditingDate || ""
    }).then(function (res) {
      if (!res.ok) {
        showStatus(res.data.error || "雲端儲存失敗，請稍後再試。", "error");
        return;
      }
      var saved = res.data.record || newRec;
      var list = state.records.filter(function (r) {
        if (oldEditingDate && r.date === oldEditingDate) return false;
        if (r.date === saved.date) return false;
        return true;
      });
      list.push(saved);
      state.records = sortRecordsAsc(list);
      updateHeaderBadge();
      state.anchorDate = "";
      state.selectedKey = saved.date;

      var nextDate = addDays(saved.date, 1);
      resetEntryForm(nextDate);
      showStatus(
        "已同步儲存 " + formatDisplayDate(saved.date) + "的紀錄（總共 " + formatCurrency(saved.total) + " 元），下一筆日期已設為 " + formatDisplayDate(nextDate) + "。",
        "success"
      );
      el.entryDate.focus();
    }).finally(function () {
      state.isSaving = false;
      el.btnSaveEntry.removeAttribute("aria-busy");
    });
  }

  el.assetForm.addEventListener("submit", function (e) {
    e.preventDefault();
    if (state.isSaving || !state.authenticated) return;
    clearFormErrors();

    var firstInvalid = null;
    var dateStr = el.entryDate.value;
    if (!parseYmd(dateStr)) {
      setFieldError(el.entryDate, "請選擇有效的西元日期。");
      firstInvalid = firstInvalid || el.entryDate;
    }

    var items = {}, itemLabels = {}, subtotal = 0, anyFilled = false;
    state.fieldDefs.forEach(function (f) {
      var inp = accountInputs[f.key];
      if (!inp) return;
      if (normalizeNumericString(inp.value) !== "") anyFilled = true;
      var res = parseAmountField(inp.value);
      if (!res.ok) { setFieldError(inp, res.error); firstInvalid = firstInvalid || inp; }
      else { items[f.key] = res.value; itemLabels[f.key] = f.label; subtotal += res.value; }
    });

    if (normalizeNumericString(el.amtCardFeeB.value) !== "") anyFilled = true;
    var cfRes = parseAmountField(el.amtCardFeeB.value);
    var cardFee = 0;
    if (!cfRes.ok) { setFieldError(el.amtCardFeeB, cfRes.error); firstInvalid = firstInvalid || el.amtCardFeeB; }
    else cardFee = cfRes.value;

    if (!anyFilled && !firstInvalid && state.fieldDefs.length > 0) {
      var firstInp = accountInputs[state.fieldDefs[0].key];
      setFieldError(firstInp, "請至少填寫一個品項的金額（可填寫 0）。");
      firstInvalid = firstInp;
    }
    if (firstInvalid) { firstInvalid.focus(); return; }

    subtotal = Math.round(subtotal * 100) / 100;
    cardFee = Math.round(cardFee * 100) / 100;
    var total = Math.round((subtotal - cardFee) * 100) / 100;
    var newRec = {
      date: dateStr, mode: "breakdown", items: items, itemLabels: itemLabels,
      cardFee: cardFee, subtotal: subtotal, total: total, note: el.entryNote.value.trim().slice(0, 100)
    };

    var existing = state.records.find(function (r) { return r.date === dateStr; });
    if (existing && state.editingDate !== dateStr) {
      openConfirmDialog(
        "覆蓋同日期紀錄",
        formatDisplayDate(dateStr) + "已有紀錄（原總共 " + formatCurrency(existing.total) + " 元）。是否要以新填寫的金額覆蓋原紀錄？",
        "確認覆蓋",
        false,
        function () { commitRecord(newRec, state.editingDate); }
      );
      return;
    }
    commitRecord(newRec, state.editingDate);
  });

  // --- 第二頁：雙座標軸圖表 ---

  function getEffectiveRange() {
    var today = state.anchorDate || getTodayYmd();
    if (state.rangeType === "week") return { start: addDays(today, -6), end: today, label: "近 1 週" };
    if (state.rangeType === "month") return { start: addMonths(today, -1), end: today, label: "近 1 個月" };
    if (state.rangeType === "year") return { start: addYears(today, -1), end: today, label: "近 1 年" };
    return { start: state.customStart, end: state.customEnd, label: "自訂區間" };
  }

  function validateCustomRange(startStr, endStr) {
    el.customStartErr.textContent = "";
    el.customEndErr.textContent = "";
    el.customStart.removeAttribute("aria-invalid");
    el.customEnd.removeAttribute("aria-invalid");
    if (!parseYmd(startStr)) {
      el.customStartErr.textContent = "請選擇有效的開始日期（西元年）。";
      el.customStart.setAttribute("aria-invalid", "true");
      el.customStart.focus();
      return false;
    }
    if (!parseYmd(endStr)) {
      el.customEndErr.textContent = "請選擇有效的結束日期（西元年）。";
      el.customEnd.setAttribute("aria-invalid", "true");
      el.customEnd.focus();
      return false;
    }
    if (endStr < startStr) {
      el.customEndErr.textContent = "結束日期不可早於開始日期，請重新選擇。";
      el.customEnd.setAttribute("aria-invalid", "true");
      el.customEnd.focus();
      return false;
    }
    var maxEnd = addYears(startStr, 3);
    if (endStr > maxEnd) {
      el.customEndErr.textContent = "自訂區間最多可查詢 3 年，結束日期請不晚於 " + formatDisplayDate(maxEnd) + "。";
      el.customEnd.setAttribute("aria-invalid", "true");
      el.customEnd.focus();
      return false;
    }
    return true;
  }

  function buildSeriesData(recordsInRange) {
    var metricKey = state.metric === "subtotal" ? "subtotal" : "total";
    var points = recordsInRange.map(function (item) {
      return { key: item.date, date: item.date, displayLabel: formatDisplayDate(item.date), value: item[metricKey], record: item };
    });
    if (points.length === 0) return [];
    var baseVal = points[0].value;
    for (var idx = 0; idx < points.length; idx++) {
      var p = points[idx];
      p.diffFromBase = Math.round((p.value - baseVal) * 100) / 100;
      p.pctFromBase = Math.abs(baseVal) < 0.0001 ? null : ((p.value - baseVal) / Math.abs(baseVal)) * 100;
    }
    return points;
  }

  function calcNiceStep(range, targetTicks) {
    if (range <= 0) return 1;
    var rough = range / Math.max(1, targetTicks);
    var exp = Math.floor(Math.log(rough) / Math.LN10);
    var pow10 = Math.pow(10, exp);
    var frac = rough / pow10;
    var niceFrac = frac <= 1.2 ? 1 : (frac <= 2.2 ? 2 : (frac <= 2.8 ? 2.5 : (frac <= 5.5 ? 5 : 10)));
    return niceFrac * pow10;
  }

  function buildPrimaryScale(values) {
    var maxV = 0, minV = 0;
    for (var i = 0; i < values.length; i++) {
      if (values[i] > maxV) maxV = values[i];
      if (values[i] < minV) minV = values[i];
    }
    if (maxV === 0 && minV === 0) maxV = 10000;
    var step = calcNiceStep(maxV - minV, 4);
    var niceMin = minV < 0 ? Math.floor(minV / step) * step : 0;
    var niceMax = Math.ceil((maxV * 1.06) / step) * step;
    if (niceMax === niceMin) niceMax = niceMin + step;
    var ticks = [];
    for (var v = niceMin; v <= niceMax + step * 0.001; v += step) ticks.push(Math.round(v * 100) / 100);
    var absMax = Math.max(Math.abs(niceMax), Math.abs(niceMin));
    var divisor = absMax >= 1e8 ? 1e8 : (absMax >= 1e4 ? 1e4 : 1);
    var unitLabel = absMax >= 1e8 ? "金額（億元）" : (absMax >= 1e4 ? "金額（萬元）" : "金額（元）");
    return { min: niceMin, max: niceMax, ticks: ticks, divisor: divisor, unitLabel: unitLabel };
  }

  function buildSecondaryScale(pctValues) {
    var valid = pctValues.filter(function (v) { return v !== null && Number.isFinite(v); });
    if (valid.length === 0) return { hasData: false, min: -10, max: 10, ticks: [-10, -5, 0, 5, 10] };
    var minP = 0, maxP = 0;
    for (var i = 0; i < valid.length; i++) {
      if (valid[i] < minP) minP = valid[i];
      if (valid[i] > maxP) maxP = valid[i];
    }
    if (maxP - minP < 1) { minP = -5; maxP = 5; }
    else { var pad = (maxP - minP) * 0.15; if (maxP > 0) maxP += pad; if (minP < 0) minP -= pad; }
    var step = calcNiceStep(maxP - minP, 4);
    var niceMin = Math.min(0, Math.floor(minP / step) * step);
    var niceMax = Math.max(0, Math.ceil(maxP / step) * step);
    if (niceMax === niceMin) { niceMin = -5; niceMax = 5; step = 2.5; }
    var ticks = [];
    for (var v = niceMin; v <= niceMax + step * 0.001; v += step) ticks.push(Math.round(v * 100) / 100);
    return { hasData: true, min: niceMin, max: niceMax, ticks: ticks };
  }

  var SVG_NS = "http://www.w3.org/2000/svg";
  function createSvgEl(tag, attrs) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { node.setAttribute(k, String(attrs[k])); });
    return node;
  }

  function computeXAxisLabelIndices(points, slotW, spansYears) {
    var set = {};
    if (points.length === 0) return set;
    var minPx = spansYears ? 56 : 40;
    set[0] = true;
    var lastIdx = 0;
    for (var i = 1; i < points.length; i++) {
      var pxDist = (i - lastIdx) * slotW;
      var dayDist = daysBetween(points[lastIdx].date, points[i].date);
      if (pxDist >= minPx && (dayDist >= 10 || pxDist >= minPx)) {
        var remainPx = (points.length - 1 - i) * slotW;
        if (i === points.length - 1 || remainPx >= minPx * 0.75) {
          set[i] = true;
          lastIdx = i;
        }
      }
    }
    if ((points.length - 1 - lastIdx) * slotW >= minPx * 0.65) set[points.length - 1] = true;
    return set;
  }

  function renderDualAxisSvg(points) {
    var svg = el.chartSvg;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    if (!points || points.length === 0) return;

    var containerW = Math.max(300, (el.chartScroll.clientWidth || 320) - 10);
    var padLeft = 58, padRight = 56, padTop = 34, padBottom = 50;
    var minSlotW = points.length <= 7 ? 42 : (points.length <= 31 ? 20 : (points.length <= 120 ? 12 : 10));
    var plotW = Math.max(containerW - padLeft - padRight, points.length * minSlotW);
    var svgW = plotW + padLeft + padRight, svgH = 310, plotH = svgH - padTop - padBottom;

    svg.setAttribute("width", String(svgW));
    svg.setAttribute("height", String(svgH));
    svg.setAttribute("viewBox", "0 0 " + svgW + " " + svgH);

    // 多色漸層定義（長條藍紫漸層＋選取深紫漸層）
    var defs = createSvgEl("defs", {});
    var barGrad = createSvgEl("linearGradient", { id: "barGradDefault", x1: "0%", y1: "0%", x2: "0%", y2: "100%" });
    barGrad.appendChild(createSvgEl("stop", { offset: "0%", "stop-color": "#2563EB" }));
    barGrad.appendChild(createSvgEl("stop", { offset: "100%", "stop-color": "#6D28D9" }));
    var barSelGrad = createSvgEl("linearGradient", { id: "barGradSelected", x1: "0%", y1: "0%", x2: "0%", y2: "100%" });
    barSelGrad.appendChild(createSvgEl("stop", { offset: "0%", "stop-color": "#7C3AED" }));
    barSelGrad.appendChild(createSvgEl("stop", { offset: "100%", "stop-color": "#3730A3" }));
    defs.appendChild(barGrad);
    defs.appendChild(barSelGrad);
    svg.appendChild(defs);

    var pScale = buildPrimaryScale(points.map(function (p) { return p.value; }));
    var sScale = buildSecondaryScale(points.map(function (p) { return p.pctFromBase; }));

    function yPrimary(val) { return padTop + plotH - ((val - pScale.min) / (pScale.max - pScale.min)) * plotH; }
    function ySecondary(val) { return padTop + plotH - ((val - sScale.min) / (sScale.max - sScale.min)) * plotH; }

    var leftTitle = createSvgEl("text", { x: 6, y: 18, fill: "#1E1B4B", "font-size": "12", "font-weight": "700" });
    leftTitle.textContent = pScale.unitLabel;
    svg.appendChild(leftTitle);

    var rightTitle = createSvgEl("text", { x: svgW - 6, y: 18, "text-anchor": "end", fill: "#C2410C", "font-size": "12", "font-weight": "700" });
    rightTitle.textContent = "增減幅度（%）";
    svg.appendChild(rightTitle);

    pScale.ticks.forEach(function (tVal) {
      var y = yPrimary(tVal);
      svg.appendChild(createSvgEl("line", { x1: padLeft, y1: y, x2: padLeft + plotW, y2: y, stroke: tVal === 0 ? "#94A3B8" : "#E2E8F0", "stroke-width": tVal === 0 ? "1.2" : "1" }));
      var labelNum = tVal / pScale.divisor;
      var tText = createSvgEl("text", { x: padLeft - 8, y: y + 4, "text-anchor": "end", fill: "#4B5563", "font-size": "11" });
      tText.textContent = Math.abs(labelNum - Math.round(labelNum)) < 0.01 ? Math.round(labelNum).toLocaleString("zh-TW") : labelNum.toFixed(1);
      svg.appendChild(tText);
    });

    sScale.ticks.forEach(function (pVal) {
      var y = ySecondary(pVal);
      var pText = createSvgEl("text", { x: padLeft + plotW + 8, y: y + 4, "text-anchor": "start", fill: "#C2410C", "font-size": "11" });
      var pFmt = Math.abs(pVal - Math.round(pVal)) < 0.01 ? String(Math.round(pVal)) : pVal.toFixed(1);
      pText.textContent = (pVal > 0 ? "+" : "") + pFmt + "%";
      svg.appendChild(pText);
    });

    if (sScale.hasData && sScale.min <= 0 && sScale.max >= 0) {
      var yZeroPct = ySecondary(0);
      svg.appendChild(createSvgEl("line", { x1: padLeft, y1: yZeroPct, x2: padLeft + plotW, y2: yZeroPct, stroke: "#EA580C", "stroke-width": "1", "stroke-dasharray": "4 4", opacity: "0.55" }));
    }

    svg.appendChild(createSvgEl("line", { x1: padLeft, y1: padTop, x2: padLeft, y2: padTop + plotH, stroke: "#94A3B8", "stroke-width": "1" }));
    svg.appendChild(createSvgEl("line", { x1: padLeft + plotW, y1: padTop, x2: padLeft + plotW, y2: padTop + plotH, stroke: "#EA580C", "stroke-width": "1", opacity: "0.7" }));

    var firstYear = points[0].date.slice(0, 4);
    var spansYears = points.some(function (pt) { return pt.date.slice(0, 4) !== firstYear; });
    var slotW = plotW / points.length;
    var barW = Math.min(34, Math.max(5, slotW * 0.56));
    var dotR = points.length > 45 ? 3 : 4.5;
    var zeroBarY = yPrimary(0);
    var labelIndexSet = computeXAxisLabelIndices(points, slotW, spansYears);

    var barsGroup = createSvgEl("g", { "aria-hidden": "true" });
    var linePathParts = [];
    var hitGroup = createSvgEl("g");

    points.forEach(function (pt, idx) {
      var cx = padLeft + slotW * (idx + 0.5);
      var isSelected = pt.key === state.selectedKey;
      if (isSelected) barsGroup.appendChild(createSvgEl("rect", { x: cx - slotW / 2, y: padTop, width: slotW, height: plotH, fill: "#EDE9FE", opacity: "0.8" }));

      var valY = yPrimary(pt.value);
      barsGroup.appendChild(createSvgEl("rect", {
        x: cx - barW / 2, y: Math.min(valY, zeroBarY), width: barW, height: Math.max(2, Math.abs(zeroBarY - valY)),
        rx: barW >= 10 ? "5" : "2", fill: isSelected ? "url(#barGradSelected)" : "url(#barGradDefault)",
        stroke: isSelected ? "#4C1D95" : "none", "stroke-width": isSelected ? "2" : "0"
      }));

      if (labelIndexSet[idx]) {
        var xText = createSvgEl("text", { x: cx, y: padTop + plotH + 18, "text-anchor": "middle", fill: isSelected ? "#4C1D95" : "#4B5563", "font-size": "11", "font-weight": isSelected ? "700" : "500" });
        xText.textContent = formatShortAxisDate(pt.date, spansYears);
        barsGroup.appendChild(xText);
      }

      if (sScale.hasData && pt.pctFromBase !== null) {
        linePathParts.push((linePathParts.length === 0 ? "M" : "L") + cx.toFixed(1) + " " + ySecondary(pt.pctFromBase).toFixed(1));
      }
    });

    svg.appendChild(barsGroup);
    if (linePathParts.length >= 2) {
      svg.appendChild(createSvgEl("path", { d: linePathParts.join(" "), fill: "none", stroke: "#EA580C", "stroke-width": points.length > 60 ? "2" : "2.8", "stroke-linejoin": "round", "stroke-linecap": "round", "aria-hidden": "true" }));
    }

    points.forEach(function (pt, idx) {
      var cx = padLeft + slotW * (idx + 0.5);
      var isSelected = pt.key === state.selectedKey;
      var g = createSvgEl("g", {
        "class": "chart-hit", role: "button", tabindex: "0",
        "aria-label": pt.displayLabel + "，" + formatCurrency(pt.value) + " 元，區間累積增減 " + formatPct(pt.pctFromBase),
        "aria-pressed": isSelected ? "true" : "false"
      });
      g.appendChild(createSvgEl("rect", { x: cx - slotW / 2, y: padTop, width: Math.max(10, slotW), height: plotH + 24, fill: "transparent" }));
      if (sScale.hasData && pt.pctFromBase !== null) {
        var py = ySecondary(pt.pctFromBase);
        g.appendChild(createSvgEl("circle", { cx: cx, cy: py, r: isSelected ? String(dotR + 2.5) : String(dotR), fill: isSelected ? "#EA580C" : "#FFFFFF", stroke: "#EA580C", "stroke-width": points.length > 60 ? "2" : "2.6" }));
        if (isSelected) {
          var badgeText = createSvgEl("text", { x: cx, y: Math.max(padTop + 12, py - 10), "text-anchor": "middle", fill: "#C2410C", "font-size": "11", "font-weight": "700" });
          badgeText.textContent = formatPctShort(pt.pctFromBase);
          g.appendChild(badgeText);
        }
      }
      g.addEventListener("click", function () { selectPoint(pt.key); });
      g.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectPoint(pt.key); } });
      hitGroup.appendChild(g);
    });

    svg.appendChild(hitGroup);
    el.chartHint.textContent = svgW > containerW + 4
      ? "共繪製 " + points.length + " 個資料點（日期標籤以不超過 10 天間隔顯示）。圖表可左右滑動，點選長條或節點看當日明細。"
      : "共繪製 " + points.length + " 個資料點，點選長條或折線節點可查看當日明細。";
  }

  function getSelectedPoint() {
    for (var i = 0; i < currentSeries.length; i++) {
      if (currentSeries[i].key === state.selectedKey) return currentSeries[i];
    }
    return null;
  }

  function selectPoint(key) {
    state.selectedKey = key;
    renderDualAxisSvg(currentSeries);
    renderPointDetail();
    var rows = el.rangeTableBody.querySelectorAll("tr");
    for (var i = 0; i < rows.length; i++) rows[i].classList.toggle("is-selected", rows[i].getAttribute("data-key") === state.selectedKey);
  }

  function renderPointDetail() {
    var pt = getSelectedPoint();
    if (!pt) return;
    el.pdDate.textContent = pt.displayLabel;
    el.pdChange.textContent = "區間累積增減：" + formatPct(pt.pctFromBase) + "（" + formatSignedCurrency(pt.diffFromBase) + "）";
    el.pdChange.className = pt.diffFromBase > 0 ? "val-up" : pt.diffFromBase < 0 ? "val-down" : "";
    while (el.pdGrid.firstChild) el.pdGrid.removeChild(el.pdGrid.firstChild);

    var rec = pt.record;
    var cells = [
      { label: "總共", val: formatCurrency(rec.total) + " 元" },
      { label: "品項小計", val: formatCurrency(rec.subtotal) + " 元" },
      { label: "卡費", val: formatCardFeeEffect(rec.cardFee) }
    ];
    if (rec.mode === "breakdown") {
      var shown = {};
      state.fieldDefs.forEach(function (f) { shown[f.key] = true; cells.push({ label: f.label, val: formatCurrency(rec.items[f.key] || 0) + " 元" }); });
      Object.keys(rec.items).forEach(function (k) { if (!shown[k] && rec.items[k]) cells.push({ label: getFieldLabel(k, rec.itemLabels), val: formatCurrency(rec.items[k]) + " 元" }); });
    }
    cells.forEach(function (c) {
      var box = document.createElement("div");
      box.className = "point-detail__cell";
      var lbl = document.createElement("div"); lbl.className = "point-detail__cell-lbl"; lbl.textContent = c.label;
      var val = document.createElement("strong"); val.textContent = c.val;
      box.appendChild(lbl); box.appendChild(val); el.pdGrid.appendChild(box);
    });
    if (rec.note) { el.pdNote.hidden = false; el.pdNote.textContent = "備註：" + rec.note; }
    else { el.pdNote.hidden = true; el.pdNote.textContent = ""; }
  }

  el.btnCopyPointText.addEventListener("click", function () {
    var pt = getSelectedPoint();
    if (pt) copyTextToClipboard(formatRecordAsPlainText(pt.record), "已複製 " + formatDisplayDate(pt.record.date) + "的文字紀錄格式。");
  });

  el.btnEditPoint.addEventListener("click", function () {
    var pt = getSelectedPoint();
    if (pt) startEditRecord(pt.record.date);
  });

  function renderChartView() {
    el.rangeBtns.forEach(function (btn) { btn.setAttribute("aria-pressed", btn.getAttribute("data-range") === state.rangeType ? "true" : "false"); });
    el.customRangeBox.hidden = state.rangeType !== "custom";
    el.metricTotal.setAttribute("aria-pressed", state.metric === "total" ? "true" : "false");
    el.metricSubtotal.setAttribute("aria-pressed", state.metric === "subtotal" ? "true" : "false");

    var range = getEffectiveRange();
    el.sumLatestLabel.textContent = "區間最新" + (state.metric === "subtotal" ? "品項小計" : "總共金額");
    el.legendBarText.textContent = "長條圖（左軸）：" + (state.metric === "subtotal" ? "品項小計（不含卡費）" : "總共金額（含卡費加減）");

    var filtered = state.records.filter(function (r) { return r.date >= range.start && r.date <= range.end; });
    el.queryMeta.textContent = "查詢期間：" + formatDisplayDate(range.start) + "至 " + formatDisplayDate(range.end) + "（" + range.label + "，共 " + filtered.length + " 筆紀錄）" + (state.anchorDate && state.rangeType !== "custom" ? "，以最新紀錄日為結束日" : "");

    if (filtered.length === 0) {
      el.chartEmpty.hidden = false;
      el.chartContent.hidden = true;
      currentSeries = [];
      if (state.records.length === 0) {
        el.chartEmptyMsg.textContent = "目前尚未建立任何資產紀錄。您可以回到「填寫紀錄」輸入第一筆資料，或先載入範例假資料試看圖表效果。";
        el.btnEmptyLatest.hidden = true;
        el.btnEmptyDemo.hidden = false;
      } else {
        var latestRec = state.records[state.records.length - 1];
        el.chartEmptyMsg.textContent = "此期間（" + formatDisplayDate(range.start) + "至 " + formatDisplayDate(range.end) + "）尚無紀錄。您目前最新一筆紀錄日期為 " + formatDisplayDate(latestRec.date) + "。";
        el.btnEmptyLatest.hidden = state.rangeType === "custom";
        el.btnEmptyDemo.hidden = true;
      }
      return;
    }

    el.chartEmpty.hidden = true;
    el.chartContent.hidden = false;
    currentSeries = buildSeriesData(filtered);
    if (!currentSeries.some(function (pt) { return pt.key === state.selectedKey; })) {
      state.selectedKey = currentSeries[currentSeries.length - 1].key;
    }

    var latestPt = currentSeries[currentSeries.length - 1], maxPt = currentSeries[0], minPt = currentSeries[0];
    for (var i = 1; i < currentSeries.length; i++) {
      if (currentSeries[i].value > maxPt.value) maxPt = currentSeries[i];
      if (currentSeries[i].value < minPt.value) minPt = currentSeries[i];
    }

    el.sumLatestVal.textContent = formatCurrency(latestPt.value) + " 元";
    el.sumLatestDate.textContent = formatDisplayDate(latestPt.date);
    el.sumChangePct.textContent = formatPct(latestPt.pctFromBase);
    el.sumChangePct.className = "kpi-card__value";
    if (el.kpiChangeCard) {
      el.kpiChangeCard.className = "kpi-card " + (latestPt.diffFromBase < 0 ? "kpi-card--rose" : "kpi-card--emerald");
    }
    el.sumChangeAmt.textContent = currentSeries.length === 1 ? "僅 1 筆紀錄（作為基準）" : formatSignedCurrency(latestPt.diffFromBase);
    el.sumMaxVal.textContent = formatCurrency(maxPt.value) + " 元";
    el.sumMaxDate.textContent = formatDisplayDate(maxPt.date);
    el.sumMinVal.textContent = formatCurrency(minPt.value) + " 元";
    el.sumMinDate.textContent = formatDisplayDate(minPt.date);

    renderDualAxisSvg(currentSeries);
    renderPointDetail();

    el.rangeTableCaption.textContent = "查詢期間資產明細表（" + formatDisplayDate(range.start) + "至 " + formatDisplayDate(range.end) + "，共 " + currentSeries.length + " 筆）";
    while (el.rangeTableBody.firstChild) el.rangeTableBody.removeChild(el.rangeTableBody.firstChild);
    for (var j = currentSeries.length - 1; j >= 0; j--) {
      var pt = currentSeries[j], r = pt.record;
      var tr = document.createElement("tr");
      tr.setAttribute("data-key", pt.key);
      if (pt.key === state.selectedKey) tr.classList.add("is-selected");
      var tdDate = document.createElement("td"); tdDate.textContent = formatDisplayDate(r.date);
      var tdSub = document.createElement("td"); tdSub.className = "num"; tdSub.textContent = formatCurrency(r.subtotal);
      var tdCard = document.createElement("td"); tdCard.className = "num"; tdCard.textContent = formatCardFeeTable(r.cardFee);
      var tdTot = document.createElement("td"); tdTot.className = "num"; tdTot.textContent = formatCurrency(r.total);
      var tdPct = document.createElement("td"); tdPct.className = "num" + (pt.diffFromBase > 0 ? " val-up" : pt.diffFromBase < 0 ? " val-down" : ""); tdPct.textContent = formatPct(pt.pctFromBase);
      var tdNote = document.createElement("td"); tdNote.className = "col-note"; tdNote.textContent = r.note || "—";
      tr.appendChild(tdDate); tr.appendChild(tdSub); tr.appendChild(tdCard); tr.appendChild(tdTot); tr.appendChild(tdPct); tr.appendChild(tdNote);
      (function (rk) { tr.addEventListener("click", function () { selectPoint(rk); }); })(pt.key);
      el.rangeTableBody.appendChild(tr);
    }
  }

  el.rangeBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.rangeType = btn.getAttribute("data-range");
      state.anchorDate = "";
      if (state.rangeType === "custom") {
        if (!state.customEnd) state.customEnd = getTodayYmd();
        if (!state.customStart) state.customStart = addYears(state.customEnd, -1);
        el.customStart.value = state.customStart;
        el.customEnd.value = state.customEnd;
      }
      clearStatus();
      renderChartView();
    });
  });

  el.btnApplyCustom.addEventListener("click", function () {
    var s = el.customStart.value, e = el.customEnd.value;
    if (!validateCustomRange(s, e)) return;
    state.customStart = s; state.customEnd = e;
    clearStatus(); renderChartView();
  });

  el.metricTotal.addEventListener("click", function () { state.metric = "total"; renderChartView(); });
  el.metricSubtotal.addEventListener("click", function () { state.metric = "subtotal"; renderChartView(); });
  el.btnEmptyAdd.addEventListener("click", function () { switchTab("entry"); el.entryDate.focus(); });
  el.btnEmptyLatest.addEventListener("click", function () {
    if (state.records.length > 0) { state.anchorDate = state.records[state.records.length - 1].date; renderChartView(); }
  });

  // --- 第三頁：整月批次匯入、月份分包與批次勾選刪除 ---

  function parseMonthlyBulkNote(rawText, selectedYear) {
    var lines = String(rawText || "").split(/\r?\n/);
    var activeYear = selectedYear, blocks = [], currentBlock = null, issues = [];
    var hasOtherField = state.fieldDefs.some(function (f) { return f.key === "other"; });

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) continue;
      var dateInfo = detectDateHeaderLine(line, activeYear);
      if (dateInfo) {
        if (dateInfo.kind === "monthHeader") { activeYear = dateInfo.year; continue; }
        if (dateInfo.kind === "invalidDate") {
          if (currentBlock) blocks.push(currentBlock);
          issues.push("第 " + (i + 1) + " 行日期「" + dateInfo.raw + "」不存在，已略過該段。");
          currentBlock = null;
          continue;
        }
        if (dateInfo.kind === "date") {
          if (currentBlock) blocks.push(currentBlock);
          currentBlock = { date: dateInfo.date, lineNo: i + 1, items: {}, cardFee: 0, hasAnyValue: false, extraOtherNotes: [], blockIssues: [] };
          continue;
        }
      }
      if (!currentBlock) continue;

      var labelMatch = matchLabelLine(line);
      if (labelMatch) {
        if (labelMatch.target === "ignoreTotal") continue;
        var parsedVal = evalSimpleAmountExpr(labelMatch.valueStr);
        if (!parsedVal.ok) currentBlock.blockIssues.push("第 " + (i + 1) + " 行「" + line + "」金額無法判讀");
        else if (!parsedVal.empty) {
          if (labelMatch.target === "cardFee") { currentBlock.cardFee = parsedVal.value; currentBlock.hasAnyValue = true; }
          else if (labelMatch.target === "other") {
            currentBlock.items.other = Math.round(((currentBlock.items.other || 0) + parsedVal.value) * 100) / 100;
            currentBlock.hasAnyValue = true;
          } else { currentBlock.items[labelMatch.target] = parsedVal.value; currentBlock.hasAnyValue = true; }
        }
        continue;
      }

      if (hasOtherField) {
        var extraMatch = matchUnknownOtherLine(line);
        if (extraMatch) {
          currentBlock.items.other = Math.round(((currentBlock.items.other || 0) + extraMatch.value) * 100) / 100;
          currentBlock.extraOtherNotes.push(extraMatch.label + " " + formatCurrency(extraMatch.value));
          currentBlock.hasAnyValue = true;
        }
      }
    }
    if (currentBlock) blocks.push(currentBlock);

    var existingDates = {};
    state.records.forEach(function (r) { existingDates[r.date] = true; });
    var byDate = {}, order = [];

    blocks.forEach(function (b) {
      b.blockIssues.forEach(function (m) { issues.push(formatDisplayDate(b.date) + "：" + m); });
      if (!b.hasAnyValue) {
        issues.push(formatDisplayDate(b.date) + "（第 " + b.lineNo + " 行）沒有讀到任何品項金額，已略過。");
        return;
      }
      var fullItems = {}, itemLabels = {}, subtotal = 0;
      state.fieldDefs.forEach(function (f) {
        var v = b.items[f.key] || 0;
        fullItems[f.key] = v; itemLabels[f.key] = f.label; subtotal += v;
      });
      subtotal = Math.round(subtotal * 100) / 100;
      var rec = {
        date: b.date, mode: "breakdown", items: fullItems, itemLabels: itemLabels,
        cardFee: b.cardFee, subtotal: subtotal, total: Math.round((subtotal - b.cardFee) * 100) / 100,
        note: b.extraOtherNotes.length > 0 ? ("其他含：" + b.extraOtherNotes.join("、")).slice(0, 100) : ""
      };
      var flags = [];
      if (byDate[rec.date]) issues.push(formatDisplayDate(rec.date) + "在貼上內容中重複出現，已保留後面的紀錄。");
      else order.push(rec.date);
      if (existingDates[rec.date]) flags.push("覆蓋既有紀錄");
      byDate[rec.date] = { record: rec, statusLabel: flags.length > 0 ? flags.join("、") : "新增" };
    });

    var parsedItems = order.map(function (d) { return byDate[d]; }).sort(function (a, b) {
      return a.record.date < b.record.date ? -1 : a.record.date > b.record.date ? 1 : 0;
    });
    return { totalBlocks: blocks.length, items: parsedItems, issues: issues };
  }

  el.btnBulkParse.addEventListener("click", function () {
    el.bulkNoteErr.textContent = "";
    el.bulkNoteText.removeAttribute("aria-invalid");
    var raw = el.bulkNoteText.value;
    if (!raw || !raw.trim()) {
      el.bulkNoteErr.textContent = "請先在上方貼上一個月的備忘錄內容。";
      el.bulkNoteText.setAttribute("aria-invalid", "true");
      el.bulkNoteText.focus();
      return;
    }
    var res = parseMonthlyBulkNote(raw, parseInt(el.bulkYear.value, 10) || new Date().getFullYear());
    el.bulkIssues.hidden = true;
    while (el.bulkIssuesList.firstChild) el.bulkIssuesList.removeChild(el.bulkIssuesList.firstChild);
    while (el.bulkPreviewBody.firstChild) el.bulkPreviewBody.removeChild(el.bulkPreviewBody.firstChild);
    pendingBulkRecords = res.items.map(function (x) { return x.record; });

    if (res.issues.length > 0) {
      res.issues.forEach(function (msg) { var li = document.createElement("li"); li.textContent = msg; el.bulkIssuesList.appendChild(li); });
      el.bulkIssues.hidden = false;
    }
    el.bulkPreviewBox.hidden = false;
    if (res.items.length === 0) {
      el.bulkSummary.textContent = "未偵測到可匯入的每日紀錄（共檢查 " + res.totalBlocks + " 段，異常 " + res.issues.length + " 項）。";
      el.btnBulkCommit.hidden = true;
      return;
    }
    el.btnBulkCommit.hidden = false;
    el.bulkSummary.textContent = "解析完成：共讀出 " + res.items.length + " 筆有效紀錄" + (res.issues.length > 0 ? "（另有 " + res.issues.length + " 項提醒）" : "，無異常") + "。";
    el.btnBulkCommit.textContent = "確認匯入這 " + res.items.length + " 筆紀錄並存入雲端";

    res.items.forEach(function (entry) {
      var r = entry.record, tr = document.createElement("tr");
      var tdD = document.createElement("td"); tdD.textContent = formatDisplayDate(r.date);
      var tdS = document.createElement("td"); tdS.className = "num"; tdS.textContent = formatCurrency(r.subtotal);
      var tdC = document.createElement("td"); tdC.className = "num"; tdC.textContent = formatCardFeeTable(r.cardFee);
      var tdT = document.createElement("td"); tdT.className = "num"; tdT.textContent = formatCurrency(r.total);
      var tdSt = document.createElement("td"); tdSt.textContent = entry.statusLabel;
      tr.appendChild(tdD); tr.appendChild(tdS); tr.appendChild(tdC); tr.appendChild(tdT); tr.appendChild(tdSt);
      el.bulkPreviewBody.appendChild(tr);
    });
  });

  el.btnBulkClear.addEventListener("click", function () {
    el.bulkNoteText.value = "";
    el.bulkNoteErr.textContent = "";
    el.bulkNoteText.removeAttribute("aria-invalid");
    el.bulkPreviewBox.hidden = true;
    pendingBulkRecords = [];
  });

  el.btnBulkCommit.addEventListener("click", function () {
    if (pendingBulkRecords.length === 0 || !state.authenticated) return;
    el.btnBulkCommit.setAttribute("aria-busy", "true");
    apiRequest("/api/records/bulk", "POST", { records: pendingBulkRecords, replaceAll: false }).then(function (res) {
      if (!res.ok) { showStatus(res.data.error || "雲端批次匯入失敗。", "error"); return; }
      return apiRequest("/api/data", "GET").then(function (dRes) {
        if (dRes.ok) {
          state.records = sortRecordsAsc(dRes.data.records || []);
          updateHeaderBadge();
        }
        pendingBulkRecords = [];
        el.bulkNoteText.value = "";
        el.bulkPreviewBox.hidden = true;
        el.entryDate.value = getNextSuggestedDate();
        renderManageView();
        showStatus("已成功匯入並存入雲端 " + res.data.imported + " 筆紀錄，目前共 " + state.records.length + " 筆。", "success");
        el.bulkNoteText.focus();
      });
    }).finally(function () {
      el.btnBulkCommit.removeAttribute("aria-busy");
    });
  });

  function getSelectedDeleteDateList() {
    var existing = {};
    state.records.forEach(function (r) { existing[r.date] = true; });
    return Object.keys(selectedDeleteDates).filter(function (d) { return selectedDeleteDates[d] && existing[d]; }).sort();
  }

  function updateBatchDeleteBar() {
    var count = getSelectedDeleteDateList().length;
    el.batchDeleteBar.hidden = state.records.length === 0;
    el.batchSelectedCount.textContent = "已勾選 " + count + " 筆";
    el.btnDeleteSelected.textContent = count > 0 ? ("刪除已勾選（" + count + " 筆）") : "刪除已勾選";
  }

  function syncMonthHeaderCheckbox(ym) {
    var master = el.monthlyHistoryGroups.querySelector('input[data-month-master="' + ym + '"]');
    var boxes = el.monthlyHistoryGroups.querySelectorAll('input[data-month-item="' + ym + '"]');
    var checkedCount = 0;
    for (var i = 0; i < boxes.length; i++) if (boxes[i].checked) checkedCount++;
    var allChecked = boxes.length > 0 && checkedCount === boxes.length;
    if (master) { master.checked = allChecked; master.indeterminate = checkedCount > 0 && checkedCount < boxes.length; }
    var quickBtn = el.quickMonthSelect.querySelector('button[data-quick-month="' + ym + '"]');
    if (quickBtn) quickBtn.setAttribute("aria-pressed", allChecked ? "true" : "false");
  }

  function toggleMonthSelection(ym, forceCheck) {
    var boxes = el.monthlyHistoryGroups.querySelectorAll('input[data-month-item="' + ym + '"]');
    var targetCheck = forceCheck;
    if (typeof targetCheck !== "boolean") {
      var allCurrentlyChecked = boxes.length > 0;
      for (var k = 0; k < boxes.length; k++) if (!boxes[k].checked) { allCurrentlyChecked = false; break; }
      targetCheck = !allCurrentlyChecked;
    }
    for (var i = 0; i < boxes.length; i++) {
      var d = boxes[i].getAttribute("data-rec-date");
      boxes[i].checked = targetCheck;
      if (targetCheck) selectedDeleteDates[d] = true; else delete selectedDeleteDates[d];
      var rowEl = boxes[i].closest("tr");
      if (rowEl) rowEl.classList.toggle("is-checked", targetCheck);
    }
    syncMonthHeaderCheckbox(ym);
    updateBatchDeleteBar();
  }

  function renderManageView() {
    var validMap = {};
    state.records.forEach(function (r) { validMap[r.date] = true; });
    Object.keys(selectedDeleteDates).forEach(function (d) { if (!validMap[d]) delete selectedDeleteDates[d]; });

    while (el.monthlyHistoryGroups.firstChild) el.monthlyHistoryGroups.removeChild(el.monthlyHistoryGroups.firstChild);
    while (el.quickMonthSelect.firstChild) el.quickMonthSelect.removeChild(el.quickMonthSelect.firstChild);

    if (state.records.length === 0) {
      el.manageCount.textContent = "目前尚未儲存任何資產紀錄。";
      updateBatchDeleteBar();
      var emptyDiv = document.createElement("div");
      emptyDiv.className = "empty-box";
      emptyDiv.textContent = "目前沒有任何紀錄。";
      el.monthlyHistoryGroups.appendChild(emptyDiv);
      return;
    }

    var groupsByYm = {}, ymOrder = [];
    for (var i = state.records.length - 1; i >= 0; i--) {
      var rec = state.records[i], ym = rec.date.slice(0, 7);
      if (!groupsByYm[ym]) { groupsByYm[ym] = []; ymOrder.push(ym); }
      groupsByYm[ym].push(rec);
    }

    el.manageCount.textContent = "目前雲端共保存 " + state.records.length + " 筆資產紀錄，共 " + ymOrder.length + " 個月份分包。可勾選單筆或整月快速批次刪除。";

    ymOrder.forEach(function (ym, groupIdx) {
      var monthRecs = groupsByYm[ym], latestInMonth = monthRecs[0], titleText = formatMonthLabel(ym);

      var qBtn = document.createElement("button");
      qBtn.type = "button";
      qBtn.className = "btn btn--outline btn--small";
      qBtn.setAttribute("data-quick-month", ym);
      qBtn.setAttribute("aria-pressed", "false");
      qBtn.textContent = "勾選 " + titleText + "（" + monthRecs.length + " 筆）";
      (function (mk) { qBtn.addEventListener("click", function () { toggleMonthSelection(mk); }); })(ym);
      el.quickMonthSelect.appendChild(qBtn);

      var details = document.createElement("details");
      details.className = "month-group";
      details.setAttribute("data-month", ym);
      if (groupIdx === 0) details.open = true;

      var summary = document.createElement("summary");
      summary.className = "month-group__summary";
      var titleSpan = document.createElement("span"); titleSpan.className = "month-group__title"; titleSpan.textContent = titleText;
      var metaSpan = document.createElement("span"); metaSpan.className = "month-group__meta"; metaSpan.textContent = "共 " + monthRecs.length + " 筆｜最新總共 " + formatCurrency(latestInMonth.total) + " 元";
      summary.appendChild(titleSpan); summary.appendChild(metaSpan); details.appendChild(summary);

      var body = document.createElement("div"); body.className = "month-group__body";
      var tableWrap = document.createElement("div"); tableWrap.className = "table-wrap";
      var table = document.createElement("table"); table.className = "data-table";
      var cap = document.createElement("caption"); cap.textContent = titleText + " 資產紀錄明細（共 " + monthRecs.length + " 筆）";
      table.appendChild(cap);

      var thead = document.createElement("thead");
      var headRow = document.createElement("tr");
      var thCheck = document.createElement("th"); thCheck.setAttribute("scope", "col"); thCheck.className = "col-check";
      var masterLabel = document.createElement("label"); masterLabel.className = "check-wrap";
      var masterCb = document.createElement("input"); masterCb.type = "checkbox"; masterCb.id = "chk-month-" + ym;
      masterCb.setAttribute("data-month-master", ym);
      masterCb.setAttribute("aria-label", "全選 " + titleText + " 的全部紀錄");
      var masterTxt = document.createElement("span"); masterTxt.textContent = "全選";
      masterLabel.appendChild(masterCb); masterLabel.appendChild(masterTxt); thCheck.appendChild(masterLabel); headRow.appendChild(thCheck);

      [
        { text: "日期", num: false }, { text: "品項小計（元）", num: true }, { text: "卡費（元）", num: true },
        { text: "總共（元）", num: true }, { text: "備註", num: false }, { text: "操作", num: false }
      ].forEach(function (col) {
        var th = document.createElement("th"); th.setAttribute("scope", "col");
        if (col.num) th.className = "num"; th.textContent = col.text; headRow.appendChild(th);
      });
      thead.appendChild(headRow); table.appendChild(thead);

      var tbody = document.createElement("tbody");
      monthRecs.forEach(function (r) {
        var tr = document.createElement("tr");
        var isChecked = Boolean(selectedDeleteDates[r.date]);
        if (isChecked) tr.classList.add("is-checked");

        var tdCheck = document.createElement("td"); tdCheck.className = "col-check";
        var itemLabel = document.createElement("label"); itemLabel.className = "check-wrap";
        var itemCb = document.createElement("input"); itemCb.type = "checkbox"; itemCb.id = "chk-rec-" + r.date;
        itemCb.checked = isChecked;
        itemCb.setAttribute("data-month-item", ym);
        itemCb.setAttribute("data-rec-date", r.date);
        itemCb.setAttribute("aria-label", "勾選 " + formatDisplayDate(r.date) + "的紀錄");
        itemLabel.appendChild(itemCb); tdCheck.appendChild(itemLabel);

        (function (dk, rowEl, mk) {
          itemCb.addEventListener("change", function () {
            if (itemCb.checked) { selectedDeleteDates[dk] = true; rowEl.classList.add("is-checked"); }
            else { delete selectedDeleteDates[dk]; rowEl.classList.remove("is-checked"); }
            syncMonthHeaderCheckbox(mk);
            updateBatchDeleteBar();
          });
        })(r.date, tr, ym);

        var tdDate = document.createElement("td"); tdDate.textContent = formatDisplayDate(r.date);
        var tdSub = document.createElement("td"); tdSub.className = "num"; tdSub.textContent = formatCurrency(r.subtotal);
        var tdCard = document.createElement("td"); tdCard.className = "num"; tdCard.textContent = formatCardFeeTable(r.cardFee);
        var tdTot = document.createElement("td"); tdTot.className = "num"; tdTot.textContent = formatCurrency(r.total);
        var tdNote = document.createElement("td"); tdNote.className = "col-note"; tdNote.textContent = r.note || "—";

        var tdAct = document.createElement("td");
        var actWrap = document.createElement("div"); actWrap.className = "action-group";
        var btnCopy = document.createElement("button"); btnCopy.type = "button"; btnCopy.className = "btn btn--soft-purple btn--small"; btnCopy.textContent = "複製文字";
        var btnEdit = document.createElement("button"); btnEdit.type = "button"; btnEdit.className = "btn btn--outline btn--small"; btnEdit.textContent = "修改";
        var btnDel = document.createElement("button"); btnDel.type = "button"; btnDel.className = "btn btn--danger btn--small"; btnDel.textContent = "刪除";

        (function (recordRef) {
          btnCopy.addEventListener("click", function () { copyTextToClipboard(formatRecordAsPlainText(recordRef), "已複製 " + formatDisplayDate(recordRef.date) + "的文字紀錄格式。"); });
          btnEdit.addEventListener("click", function () { startEditRecord(recordRef.date); });
          btnDel.addEventListener("click", function () {
            openConfirmDialog("刪除紀錄", "確定要刪除 " + formatDisplayDate(recordRef.date) + "（總共 " + formatCurrency(recordRef.total) + " 元）的紀錄嗎？刪除後無法復原。", "確認刪除", true, function () {
              apiRequest("/api/records/delete-batch", "POST", { dates: [recordRef.date] }).then(function (res) {
                if (!res.ok) { showStatus(res.data.error || "刪除失敗。", "error"); return; }
                delete selectedDeleteDates[recordRef.date];
                state.records = state.records.filter(function (x) { return x.date !== recordRef.date; });
                updateHeaderBadge();
                el.entryDate.value = getNextSuggestedDate();
                renderManageView();
                showStatus("已從雲端刪除 " + formatDisplayDate(recordRef.date) + "的紀錄。", "success");
              });
            });
          });
        })(r);

        actWrap.appendChild(btnCopy); actWrap.appendChild(btnEdit); actWrap.appendChild(btnDel); tdAct.appendChild(actWrap);
        tr.appendChild(tdCheck); tr.appendChild(tdDate); tr.appendChild(tdSub); tr.appendChild(tdCard); tr.appendChild(tdTot); tr.appendChild(tdNote); tr.appendChild(tdAct);
        tbody.appendChild(tr);
      });

      (function (mk) { masterCb.addEventListener("change", function () { toggleMonthSelection(mk, masterCb.checked); }); })(ym);
      table.appendChild(tbody); tableWrap.appendChild(table); body.appendChild(tableWrap); details.appendChild(body);
      el.monthlyHistoryGroups.appendChild(details);
      syncMonthHeaderCheckbox(ym);
    });
    updateBatchDeleteBar();
  }

  el.btnExpandAllMonths.addEventListener("click", function () {
    var list = el.monthlyHistoryGroups.querySelectorAll(".month-group");
    for (var i = 0; i < list.length; i++) list[i].open = true;
  });

  el.btnCollapseAllMonths.addEventListener("click", function () {
    var list = el.monthlyHistoryGroups.querySelectorAll(".month-group");
    for (var i = 0; i < list.length; i++) list[i].open = false;
  });

  el.btnSelectAllRecords.addEventListener("click", function () {
    state.records.forEach(function (r) { selectedDeleteDates[r.date] = true; });
    var allBoxes = el.monthlyHistoryGroups.querySelectorAll('input[type="checkbox"]');
    for (var i = 0; i < allBoxes.length; i++) { allBoxes[i].checked = true; allBoxes[i].indeterminate = false; }
    var allRows = el.monthlyHistoryGroups.querySelectorAll("tbody tr");
    for (var j = 0; j < allRows.length; j++) allRows[j].classList.add("is-checked");
    var qBtns = el.quickMonthSelect.querySelectorAll("button[data-quick-month]");
    for (var q = 0; q < qBtns.length; q++) qBtns[q].setAttribute("aria-pressed", "true");
    updateBatchDeleteBar();
    showStatus("已勾選全部 " + state.records.length + " 筆紀錄。", "info");
  });

  el.btnClearSelection.addEventListener("click", function () {
    selectedDeleteDates = {};
    var allBoxes = el.monthlyHistoryGroups.querySelectorAll('input[type="checkbox"]');
    for (var i = 0; i < allBoxes.length; i++) { allBoxes[i].checked = false; allBoxes[i].indeterminate = false; }
    var checkedRows = el.monthlyHistoryGroups.querySelectorAll("tr.is-checked");
    for (var j = 0; j < checkedRows.length; j++) checkedRows[j].classList.remove("is-checked");
    var qBtns = el.quickMonthSelect.querySelectorAll("button[data-quick-month]");
    for (var q = 0; q < qBtns.length; q++) qBtns[q].setAttribute("aria-pressed", "false");
    updateBatchDeleteBar();
    showStatus("已取消全部勾選。", "info");
  });

  el.btnDeleteSelected.addEventListener("click", function () {
    var datesToDelete = getSelectedDeleteDateList();
    if (datesToDelete.length === 0) {
      showStatus("請先在下方歷史紀錄中勾選要刪除的項目。", "error");
      return;
    }
    var rangeHint = datesToDelete.length === 1
      ? formatDisplayDate(datesToDelete[0])
      : (formatDisplayDate(datesToDelete[0]) + "至 " + formatDisplayDate(datesToDelete[datesToDelete.length - 1]));

    openConfirmDialog(
      "刪除已勾選的紀錄",
      "確定要刪除已勾選的 " + datesToDelete.length + " 筆紀錄（" + rangeHint + "）嗎？刪除後無法復原。",
      "確認刪除 " + datesToDelete.length + " 筆",
      true,
      function () {
        apiRequest("/api/records/delete-batch", "POST", { dates: datesToDelete }).then(function (res) {
          if (!res.ok) { showStatus(res.data.error || "批次刪除失敗。", "error"); return; }
          var delSet = {};
          datesToDelete.forEach(function (d) { delSet[d] = true; });
          state.records = state.records.filter(function (r) { return !delSet[r.date]; });
          selectedDeleteDates = {};
          updateHeaderBadge();
          el.entryDate.value = getNextSuggestedDate();
          renderManageView();
          showStatus("已從雲端刪除勾選的 " + datesToDelete.length + " 筆紀錄，目前剩餘 " + state.records.length + " 筆。", "success");
        });
      }
    );
  });

  // --- 備份匯出與還原 ---

  function triggerDownload(filename, content, mimeType) {
    var blob = new Blob([content], { type: mimeType });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function buildBackupPayload() {
    return {
      app: "personal-asset-tracker", version: 4, exportedAt: getTodayYmd(),
      fieldDefs: state.fieldDefs, count: state.records.length, records: state.records
    };
  }

  function restoreFromJsonText(jsonText) {
    el.importIssues.hidden = true;
    while (el.importIssuesList.firstChild) el.importIssuesList.removeChild(el.importIssuesList.firstChild);
    var parsed;
    try { parsed = JSON.parse(String(jsonText || "")); }
    catch (err) { showStatus("無法讀取備份內容，請確認文字或檔案為完整的 JSON 格式。", "error"); return; }

    var list = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.records) ? parsed.records : null);
    if (!list) { showStatus("備份內容格式不符合規定。", "error"); return; }

    apiRequest("/api/records/bulk", "POST", {
      records: list,
      fieldDefs: parsed && Array.isArray(parsed.fieldDefs) ? parsed.fieldDefs : undefined,
      replaceAll: el.importReplace.checked
    }).then(function (res) {
      var issues = res.data.issues || [];
      if (issues.length > 0) {
        issues.forEach(function (m) { var li = document.createElement("li"); li.textContent = m; el.importIssuesList.appendChild(li); });
        el.importIssues.hidden = false;
      }
      if (!res.ok) { showStatus(res.data.error || "還原失敗。", "error"); return; }
      return apiRequest("/api/data", "GET").then(function (dRes) {
        if (dRes.ok) {
          state.fieldDefs = dRes.data.fieldDefs || state.fieldDefs;
          state.records = sortRecordsAsc(dRes.data.records || []);
          renderDynamicEntryFields(false);
          renderFieldManagerList();
          updateHeaderBadge();
          el.entryDate.value = getNextSuggestedDate();
          renderManageView();
        }
        showStatus("還原完成並已同步至雲端：共讀取 " + res.data.totalRead + " 筆，成功匯入 " + res.data.imported + " 筆，異常略過 " + issues.length + " 筆。", issues.length > 0 ? "info" : "success");
      });
    });
  }

  el.btnExportJson.addEventListener("click", function () {
    if (state.records.length === 0) { showStatus("目前沒有可匯出的紀錄。", "error"); return; }
    var filename = "資產紀錄備份_" + getTodayYmd().replace(/-/g, "") + ".json";
    triggerDownload(filename, JSON.stringify(buildBackupPayload(), null, 2), "application/json;charset=utf-8");
    showStatus("已匯出備份檔「" + filename + "」，共 " + state.records.length + " 筆紀錄。", "success");
  });

  el.btnCopyBackupText.addEventListener("click", function () {
    if (state.records.length === 0) { showStatus("目前沒有可備份的紀錄。", "error"); return; }
    copyTextToClipboard(JSON.stringify(buildBackupPayload()), "已複製全部 " + state.records.length + " 筆備份文字。");
  });

  el.btnRestoreBackupText.addEventListener("click", function () {
    var txt = el.backupPasteText.value.trim();
    if (!txt) { showStatus("請先貼上先前複製的備份文字。", "error"); el.backupPasteText.focus(); return; }
    restoreFromJsonText(txt);
    el.backupPasteText.value = "";
  });

  el.importFile.addEventListener("change", function () {
    var file = el.importFile.files && el.importFile.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () { restoreFromJsonText(reader.result); el.importFile.value = ""; };
    reader.onerror = function () { showStatus("讀取檔案失敗，請重新選擇檔案。", "error"); el.importFile.value = ""; };
    reader.readAsText(file, "UTF-8");
  });

  // --- 範例資料與清除全部 ---

  function generateDemoRecords() {
    var today = getTodayYmd();
    var offsets = [
      { type: "m", val: -12, sub: 900000, fee: 18000, note: "（範例資料）起始紀錄" },
      { type: "m", val: -9, sub: 980000, fee: 20000, note: "（範例資料）配息入帳" },
      { type: "m", val: -6, sub: 1050000, fee: 16000, note: "（範例資料）年中盤點" },
      { type: "m", val: -3, sub: 1120000, fee: -3000, note: "（範例資料）退刷溢繳（負卡費加回）" },
      { type: "d", val: -20, sub: 1180000, fee: 15000, note: "（範例資料）月初結算" },
      { type: "d", val: -6, sub: 1210000, fee: 14000, note: "（範例資料）週初紀錄" },
      { type: "d", val: -2, sub: 1235000, fee: 12000, note: "（範例資料）持股反彈" },
      { type: "d", val: 0, sub: 1265000, fee: 10000, note: "（範例資料）今日結算" }
    ];
    return offsets.map(function (o) {
      var d = o.type === "m" ? addMonths(today, o.val) : addDays(today, o.val);
      var items = {}, itemLabels = {};
      state.fieldDefs.forEach(function (f) { items[f.key] = 0; itemLabels[f.key] = f.label; });
      items[state.fieldDefs[0].key] = o.sub;
      return { date: d, mode: "breakdown", items: items, itemLabels: itemLabels, cardFee: o.fee, subtotal: o.sub, total: o.sub - o.fee, note: o.note };
    });
  }

  function handleLoadDemo() {
    var doLoad = function () {
      var demo = generateDemoRecords();
      apiRequest("/api/records/bulk", "POST", { records: demo, replaceAll: true }).then(function (res) {
        if (!res.ok) { showStatus(res.data.error || "載入範例資料失敗。", "error"); return; }
        return apiRequest("/api/data", "GET").then(function (dRes) {
          if (dRes.ok) {
            state.records = sortRecordsAsc(dRes.data.records || []);
            updateHeaderBadge();
            el.entryDate.value = getNextSuggestedDate();
          }
          showStatus("已載入 " + state.records.length + " 筆範例假資料，正式使用前請至「紀錄與備份」清除全部資料。", "success");
          switchTab("chart");
        });
      });
    };
    if (state.records.length > 0) {
      openConfirmDialog("載入範例假資料", "目前已有 " + state.records.length + " 筆紀錄，載入範例假資料會取代現有資料。是否繼續？", "確認取代", true, doLoad);
    } else doLoad();
  }

  el.btnEmptyDemo.addEventListener("click", handleLoadDemo);
  el.btnLoadDemo.addEventListener("click", handleLoadDemo);

  el.btnClearAll.addEventListener("click", function () {
    if (state.records.length === 0) { showStatus("目前沒有資料需要清除。", "info"); return; }
    openConfirmDialog("清除全部資料", "確定要刪除帳號內全部 " + state.records.length + " 筆雲端資產紀錄嗎？刪除後無法復原。", "確認全部清除", true, function () {
      apiRequest("/api/records", "DELETE").then(function (res) {
        if (!res.ok) { showStatus(res.data.error || "清除失敗。", "error"); return; }
        state.records = [];
        selectedDeleteDates = {};
        updateHeaderBadge();
        el.entryDate.value = getTodayYmd();
        renderManageView();
        showStatus("已清除帳號內全部資產紀錄。", "success");
      });
    });
  });

  var resizeTimer = null;
  window.addEventListener("resize", function () {
    if (!state.authenticated || state.activeTab !== "chart" || currentSeries.length === 0) return;
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { renderDualAxisSvg(currentSeries); }, 120);
  });

  function registerShellWorker() {
    if (!("serviceWorker" in navigator)) return;
    if (window.location.protocol !== "https:" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") return;
    window.addEventListener("load", function () { navigator.serviceWorker.register("./sw.js").catch(function () {}); });
  }

  function init() {
    if (isLineInAppBrowser() && el.lineWarning) el.lineWarning.hidden = false;
    registerShellWorker();
    apiRequest("/api/auth/me", "GET").then(function (res) {
      if (res.ok && res.data.authenticated) {
        state.csrfToken = res.data.csrfToken || "";
        state.username = res.data.user ? res.data.user.username : "";
        return loadCloudDataAndEnter("");
      }
      switchAuthView("login");
    });
  }

  init();
})();
