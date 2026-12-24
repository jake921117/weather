/* 每日天氣與穿搭小站主程式
   功能：
   1. 依當天天氣與時段自動切換天空氛圍主題與互動 SVG 圖示，亦支援手動預覽不同天氣場景。
   2. 點擊主天氣圖示可展開環境細節（日出日落、紫外線、風速、累積雨量）。
   3. 互動逐時時間軸卡片：點選任一時段可即時查看該小時細項與出門提醒。
   4. 互動穿搭與出門裝備清單：依「怕冷／一般／怕熱」即時重算衣物圖示與建議，並可勾選裝備。
   5. 整合交通部中央氣象署即時防災降雨雷達圖，點圖可放大檢視，另支援選填氣象署授權碼。 */

(function () {
  "use strict";

  var STORAGE_LOC_KEY = "daily_weather_location_v1";
  var STORAGE_CWA_KEY = "daily_weather_cwa_key_v1";
  var SESSION_CWA_KEY = "daily_weather_cwa_session_key_v1";
  var STORAGE_MODE_KEY = "daily_weather_source_mode_v1";
  var STORAGE_PROFILE_KEY = "daily_weather_profile_v2";
  var STORAGE_MOTION_KEY = "daily_weather_reduce_motion_v1";
  var STORAGE_DAYS_KEY = "daily_weather_forecast_days_v1";

  var PRESET_PROFILES = {
    cold: { coldThreshold: 18, hotThreshold: 28, rainChill: true },
    normal: { coldThreshold: 16, hotThreshold: 26, rainChill: true },
    warm: { coldThreshold: 13, hotThreshold: 23, rainChill: false }
  };

  var state = {
    county: "臺北市",
    district: "中正區",
    radarCode: "RCSL",
    sourceMode: "open-meteo",
    profile: {
      calibrated: false,
      coldThreshold: 16,
      hotThreshold: 26,
      rainChill: true,
      source: "default"
    },
    quizAnswers: { q1: null, q2: null, q3: null },
    themeOverride: "auto", // "auto" | "sunny" | "cloudy" | "rainy" | "storm" | "night"
    reduceMotion: false,
    showAllHours: false,
    selectedSlotIndex: 0,
    forecastDaysCount: 3, // 3 或 5
    selectedFutureIndex: 0,
    checkedGear: {},
    hasSavedLocation: false,
    locationMode: "default", // "geo" | "manual" | "default"
    deferredInstallPrompt: null,
    isLoading: false,
    lastReport: null
  };

  var el = {};

  function init() {
    cacheElements();
    renderTodayDate();
    restorePreferences();
    applyMotionPreference();
    populateCountyOptions();
    populateDistrictOptions(state.county, state.district);
    syncSettingsUI();
    syncProfileUI();
    syncForecastRangeUI();
    syncOnboardingBanner();
    syncOutfitDisclosure();
    initCalibrationIcons();
    window.WeatherIcons.renderWeather(el.brandIcon, "partly-cloudy");
    bindEvents();
    loadRadarImage(state.radarCode, false);
    refreshWeather();

    // 首次造訪或未手動固定地區時，於背景嘗試定位使用者當下所在鄉鎮市區
    if (!state.hasSavedLocation) {
      detectUserLocation(false);
    }
  }

  function cacheElements() {
    el.brandIcon = document.getElementById("brand-icon");
    el.todayDate = document.getElementById("today-date");
    el.btnOpenCalibration = document.getElementById("btn-open-calibration");
    el.btnMotionToggle = document.getElementById("btn-motion-toggle");
    el.btnMotionToggleMobile = document.getElementById("btn-motion-toggle-mobile");
    el.btnRefresh = document.getElementById("btn-refresh");
    el.btnInstallApp = document.getElementById("btn-install-app");

    el.locationForm = document.getElementById("location-form");
    el.btnTogglePicker = document.getElementById("btn-toggle-picker");
    el.selectCounty = document.getElementById("select-county");
    el.selectDistrict = document.getElementById("select-district");
    el.btnLocate = document.getElementById("btn-locate");
    el.locStatusBadge = document.getElementById("loc-status-badge");
    el.sourceBadge = document.getElementById("source-badge");
    el.updatedTime = document.getElementById("updated-time");
    el.statusMessage = document.getElementById("status-message");

    el.heroLocation = document.getElementById("hero-location-title");
    el.heroTitle = document.getElementById("hero-headline");
    el.summaryText = document.getElementById("summary-text");
    el.btnHeroIcon = document.getElementById("btn-hero-icon");
    el.heroWeatherIcon = document.getElementById("hero-weather-icon");
    el.kpiNowTemp = document.getElementById("kpi-now-temp");
    el.kpiNowDesc = document.getElementById("kpi-now-desc");

    el.glanceIconTemp = document.getElementById("glance-icon-temp");
    el.glanceTempAnswer = document.getElementById("glance-temp-answer");
    el.glanceTempSub = document.getElementById("glance-temp-sub");
    el.glanceIconRain = document.getElementById("glance-icon-rain");
    el.glanceRainAnswer = document.getElementById("glance-rain-answer");
    el.glanceRainSub = document.getElementById("glance-rain-sub");
    el.glanceIconOutfit = document.getElementById("glance-icon-outfit");
    el.glanceOutfitAnswer = document.getElementById("glance-outfit-answer");
    el.glanceOutfitSub = document.getElementById("glance-outfit-sub");
    el.glanceIconGear = document.getElementById("glance-icon-gear");
    el.glanceGearAnswer = document.getElementById("glance-gear-answer");
    el.glanceGearSub = document.getElementById("glance-gear-sub");

    el.onboardingBanner = document.getElementById("onboarding-banner");
    el.btnBannerSlider = document.getElementById("btn-banner-slider");
    el.btnBannerQuiz = document.getElementById("btn-banner-quiz");
    el.btnBannerDismiss = document.getElementById("btn-banner-dismiss");

    el.atmosphereDrawer = document.getElementById("atmosphere-drawer");
    el.detailSun = document.getElementById("detail-sun");
    el.detailUv = document.getElementById("detail-uv");
    el.detailWind = document.getElementById("detail-wind");
    el.detailRainSum = document.getElementById("detail-rain-sum");

    el.themeSwitcher = document.querySelector(".theme-switcher");

    el.rainLead = document.getElementById("rain-lead");
    el.rainWindows = document.getElementById("rain-windows");
    el.rainNext6 = document.getElementById("rain-next6");
    el.btnToggleHours = document.getElementById("btn-toggle-hours");
    el.hourlyStrip = document.getElementById("hourly-strip");
    el.slotDetailIcon = document.getElementById("slot-detail-icon");
    el.slotDetailTitle = document.getElementById("slot-detail-title");
    el.slotDetailMetrics = document.getElementById("slot-detail-metrics");
    el.slotDetailAdvice = document.getElementById("slot-detail-advice");
    el.hourlyCaption = document.getElementById("hourly-caption");
    el.hourlyTbody = document.getElementById("hourly-tbody");

    el.outfitDisclosure = document.getElementById("outfit-disclosure");
    el.outfitProfileSummary = document.getElementById("outfit-profile-summary");
    el.sensitivityGroup = document.getElementById("sensitivity-group");
    el.btnOutfitCalibrate = document.getElementById("btn-outfit-calibrate");

    el.calibDialog = document.getElementById("calibration-dialog");
    el.btnSkipCalib = document.getElementById("btn-skip-calib");
    el.tabSlider = document.getElementById("tab-slider");
    el.tabQuiz = document.getElementById("tab-quiz");
    el.panelSlider = document.getElementById("panel-slider");
    el.panelQuiz = document.getElementById("panel-quiz");
    el.rangeCold = document.getElementById("range-cold");
    el.rangeHot = document.getElementById("range-hot");
    el.valCold = document.getElementById("val-cold");
    el.valHot = document.getElementById("val-hot");
    el.checkRainChill = document.getElementById("check-rain-chill");
    el.previewIconCold = document.getElementById("preview-icon-cold");
    el.previewIconMild = document.getElementById("preview-icon-mild");
    el.previewIconHot = document.getElementById("preview-icon-hot");
    el.previewColdRange = document.getElementById("preview-cold-range");
    el.previewMildRange = document.getElementById("preview-mild-range");
    el.previewHotRange = document.getElementById("preview-hot-range");
    el.btnSaveSlider = document.getElementById("btn-save-slider");
    el.btnGotoQuiz = document.getElementById("btn-goto-quiz");
    el.quizList = document.getElementById("quiz-list");
    el.quizIcon1 = document.getElementById("quiz-icon-1");
    el.quizIcon2 = document.getElementById("quiz-icon-2");
    el.quizIcon3 = document.getElementById("quiz-icon-3");
    el.quizResultText = document.getElementById("quiz-result-text");
    el.btnSaveQuiz = document.getElementById("btn-save-quiz");
    el.btnGotoSlider = document.getElementById("btn-goto-slider");
    el.iconOutfitTop = document.getElementById("icon-outfit-top");
    el.iconOutfitLayer = document.getElementById("icon-outfit-layer");
    el.iconOutfitRain = document.getElementById("icon-outfit-rain");
    el.iconOutfitExtra = document.getElementById("icon-outfit-extra");
    el.tagOutfitTop = document.getElementById("tag-outfit-top");
    el.tagOutfitLayer = document.getElementById("tag-outfit-layer");
    el.tagOutfitRain = document.getElementById("tag-outfit-rain");
    el.tagOutfitExtra = document.getElementById("tag-outfit-extra");
    el.outfitTop = document.getElementById("outfit-top");
    el.outfitLayer = document.getElementById("outfit-layer");
    el.outfitRain = document.getElementById("outfit-rain");
    el.outfitExtra = document.getElementById("outfit-extra");
    el.checklistProgress = document.getElementById("checklist-progress");
    el.checklistItems = document.getElementById("checklist-items");

    el.forecastRangeGroup = document.getElementById("forecast-range-group");
    el.forecastDaysNote = document.getElementById("forecast-days-note");
    el.daysGrid = document.getElementById("days-grid");
    el.dayDetailCard = document.getElementById("day-detail-card");
    el.dayDetailIcon = document.getElementById("day-detail-icon");
    el.dayDetailTitle = document.getElementById("day-detail-title");
    el.dayDetailMetrics = document.getElementById("day-detail-metrics");
    el.dayIconTop = document.getElementById("day-icon-top");
    el.dayIconLayer = document.getElementById("day-icon-layer");
    el.dayIconRain = document.getElementById("day-icon-rain");
    el.dayIconExtra = document.getElementById("day-icon-extra");
    el.dayAdviceTop = document.getElementById("day-advice-top");
    el.dayAdviceLayer = document.getElementById("day-advice-layer");
    el.dayAdviceRain = document.getElementById("day-advice-rain");
    el.dayAdviceExtra = document.getElementById("day-advice-extra");

    el.radarTabs = document.getElementById("radar-tabs");
    el.btnRefreshRadar = document.getElementById("btn-refresh-radar");
    el.btnRadarZoom = document.getElementById("btn-radar-zoom");
    el.radarImg = document.getElementById("radar-img");
    el.radarCaption = document.getElementById("radar-caption");
    el.radarFallback = document.getElementById("radar-fallback");
    el.radarDialog = document.getElementById("radar-dialog");
    el.radarDialogImg = document.getElementById("radar-dialog-img");
    el.radarDialogCaption = document.getElementById("radar-dialog-caption");
    el.btnCloseDialog = document.getElementById("btn-close-dialog");

    el.cwaForm = document.getElementById("cwa-settings-form");
    el.inputCwaKey = document.getElementById("input-cwa-key");
    el.cwaKeyError = document.getElementById("cwa-key-error");
    el.checkRememberKey = document.getElementById("check-remember-key");
    el.btnUseDefault = document.getElementById("btn-use-default");
    el.btnClearKey = document.getElementById("btn-clear-key");
  }

  function renderTodayDate() {
    var now = new Date();
    var weekNames = ["日", "一", "二", "三", "四", "五", "六"];
    el.todayDate.textContent =
      now.getFullYear() + " 年 " +
      (now.getMonth() + 1) + " 月 " +
      now.getDate() + " 日（星期" + weekNames[now.getDay()] + "）";
  }

  function getTaipeiDateParts(dateObj) {
    var d = dateObj || new Date();
    try {
      var fmt = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Taipei",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      });
      var parts = fmt.formatToParts(d);
      var map = {};
      for (var i = 0; i < parts.length; i++) {
        map[parts[i].type] = parts[i].value;
      }
      var hourNum = parseInt(map.hour, 10);
      if (hourNum === 24) {
        hourNum = 0;
      }
      return {
        dateStr: map.year + "-" + map.month + "-" + map.day,
        hour: hourNum,
        minute: map.minute
      };
    } catch (e) {
      return {
        dateStr: d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()),
        hour: d.getHours(),
        minute: pad2(d.getMinutes())
      };
    }
  }

  function pad2(num) {
    return num < 10 ? "0" + num : String(num);
  }

  function safeStorageGet(storage, key) {
    try {
      return storage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function safeStorageSet(storage, key, val) {
    try {
      storage.setItem(key, val);
    } catch (e) {
      // 瀏覽器停用儲存時略過
    }
  }

  function safeStorageRemove(storage, key) {
    try {
      storage.removeItem(key);
    } catch (e) {
      // 略過
    }
  }

  function getSavedCwaKey() {
    return (
      safeStorageGet(window.sessionStorage, SESSION_CWA_KEY) ||
      safeStorageGet(window.localStorage, STORAGE_CWA_KEY) ||
      ""
    );
  }

  function restorePreferences() {
    var rawLoc = safeStorageGet(window.localStorage, STORAGE_LOC_KEY);
    if (rawLoc) {
      try {
        var parsed = JSON.parse(rawLoc);
        if (parsed && parsed.county) {
          var foundCounty = findCounty(parsed.county);
          if (foundCounty) {
            state.county = foundCounty.county;
            state.radarCode = foundCounty.radar;
            var foundDist = findDistrict(foundCounty, parsed.district);
            state.district = foundDist ? foundDist.name : foundCounty.districts[0].name;
            state.hasSavedLocation = true;
            state.locationMode = "manual";
          }
        }
      } catch (e) {
        // 沿用預設
      }
    }

    var savedMode = safeStorageGet(window.localStorage, STORAGE_MODE_KEY);
    state.sourceMode = (savedMode === "cwa" && getSavedCwaKey()) ? "cwa" : "open-meteo";

    var rawProfile = safeStorageGet(window.localStorage, STORAGE_PROFILE_KEY);
    if (rawProfile) {
      try {
        var prof = JSON.parse(rawProfile);
        if (prof && typeof prof.coldThreshold === "number" && typeof prof.hotThreshold === "number") {
          state.profile = {
            calibrated: Boolean(prof.calibrated),
            coldThreshold: clampInt(prof.coldThreshold, 10, 23),
            hotThreshold: clampInt(prof.hotThreshold, 20, 34),
            rainChill: prof.rainChill !== false,
            source: prof.source || "slider"
          };
          if (state.profile.hotThreshold < state.profile.coldThreshold + 4) {
            state.profile.hotThreshold = Math.min(34, state.profile.coldThreshold + 4);
          }
        }
      } catch (e) {
        // 沿用預設體感門檻
      }
    }

    var savedMotion = safeStorageGet(window.localStorage, STORAGE_MOTION_KEY);
    if (savedMotion === "true") {
      state.reduceMotion = true;
    } else if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      state.reduceMotion = true;
    }

    var savedDays = safeStorageGet(window.localStorage, STORAGE_DAYS_KEY);
    if (savedDays === "5" || savedDays === "3") {
      state.forecastDaysCount = parseInt(savedDays, 10);
    }
  }

  function applyMotionPreference() {
    document.body.classList.toggle("reduce-motion", state.reduceMotion);
    el.btnMotionToggle.setAttribute("aria-pressed", state.reduceMotion ? "true" : "false");
    el.btnMotionToggle.textContent = state.reduceMotion ? "開啟動畫" : "暫停動畫";
    if (el.btnMotionToggleMobile) {
      el.btnMotionToggleMobile.setAttribute("aria-pressed", state.reduceMotion ? "true" : "false");
      el.btnMotionToggleMobile.textContent = state.reduceMotion ? "開啟天氣圖示動畫" : "暫停天氣圖示動畫";
    }
  }

  function saveLocationPreference() {
    safeStorageSet(
      window.localStorage,
      STORAGE_LOC_KEY,
      JSON.stringify({ county: state.county, district: state.district })
    );
  }

  function findCounty(countyName) {
    var list = window.TW_LOCATIONS || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].county === countyName) {
        return list[i];
      }
    }
    return list[0] || null;
  }

  function findDistrict(countyObj, districtName) {
    if (!countyObj || !countyObj.districts) {
      return null;
    }
    for (var i = 0; i < countyObj.districts.length; i++) {
      if (countyObj.districts[i].name === districtName) {
        return countyObj.districts[i];
      }
    }
    return countyObj.districts[0] || null;
  }

  function populateCountyOptions() {
    clearChildren(el.selectCounty);
    var list = window.TW_LOCATIONS || [];
    for (var i = 0; i < list.length; i++) {
      var opt = document.createElement("option");
      opt.value = list[i].county;
      opt.textContent = list[i].county;
      if (list[i].county === state.county) {
        opt.selected = true;
      }
      el.selectCounty.appendChild(opt);
    }
  }

  function populateDistrictOptions(countyName, selectedDistrict) {
    var countyObj = findCounty(countyName);
    clearChildren(el.selectDistrict);
    if (!countyObj) {
      return;
    }
    var matched = false;
    for (var i = 0; i < countyObj.districts.length; i++) {
      var d = countyObj.districts[i];
      var opt = document.createElement("option");
      opt.value = d.name;
      opt.textContent = d.name;
      if (d.name === selectedDistrict) {
        opt.selected = true;
        matched = true;
      }
      el.selectDistrict.appendChild(opt);
    }
    if (!matched && countyObj.districts.length > 0) {
      state.district = countyObj.districts[0].name;
      el.selectDistrict.value = state.district;
    }
  }

  function syncSettingsUI() {
    var persistedKey = safeStorageGet(window.localStorage, STORAGE_CWA_KEY) || "";
    el.inputCwaKey.value = getSavedCwaKey();
    el.checkRememberKey.checked = Boolean(persistedKey);
    updateSourceBadge();
  }

  function saveProfile() {
    safeStorageSet(window.localStorage, STORAGE_PROFILE_KEY, JSON.stringify(state.profile));
  }

  function clampInt(val, min, max) {
    var n = Math.round(Number(val));
    if (isNaN(n)) {
      return min;
    }
    return Math.max(min, Math.min(max, n));
  }

  function detectPresetKey(prof) {
    var keys = ["cold", "normal", "warm"];
    for (var i = 0; i < keys.length; i++) {
      var p = PRESET_PROFILES[keys[i]];
      if (p.coldThreshold === prof.coldThreshold && p.hotThreshold === prof.hotThreshold) {
        return keys[i];
      }
    }
    return "custom";
  }

  function syncProfileUI() {
    var preset = detectPresetKey(state.profile);
    var btns = el.sensitivityGroup.querySelectorAll("button[data-feel]");
    for (var i = 0; i < btns.length; i++) {
      var active = btns[i].getAttribute("data-feel") === preset;
      btns[i].setAttribute("aria-pressed", active ? "true" : "false");
    }

    var rainNote = state.profile.rainChill ? "（飄雨時提早提醒保暖）" : "（飄雨維持一般溫度判斷）";
    el.outfitProfileSummary.textContent =
      "目前個人基準：" + state.profile.coldThreshold + "°C 以下覺得寒冷、" +
      state.profile.hotThreshold + "°C 以上覺得炎熱" + rainNote + "。";

    // 同步滑桿顯示
    el.rangeCold.value = String(state.profile.coldThreshold);
    el.rangeHot.value = String(state.profile.hotThreshold);
    el.checkRainChill.checked = Boolean(state.profile.rainChill);
    updateSliderPreview();
  }

  function initCalibrationIcons() {
    window.WeatherIcons.renderOutfit(el.previewIconCold, "coat");
    window.WeatherIcons.renderOutfit(el.previewIconMild, "jacket");
    window.WeatherIcons.renderOutfit(el.previewIconHot, "tshirt");

    window.WeatherIcons.renderWeather(el.quizIcon1, "rainy");
    window.WeatherIcons.renderWeather(el.quizIcon2, "cloudy");
    window.WeatherIcons.renderWeather(el.quizIcon3, "partly-cloudy");

    var optIcons = el.quizList.querySelectorAll("[data-outfit-icon]");
    for (var i = 0; i < optIcons.length; i++) {
      var iconType = optIcons[i].getAttribute("data-outfit-icon");
      window.WeatherIcons.renderOutfit(optIcons[i], iconType);
    }
  }

  function switchCalibrationTab(tabName) {
    var isQuiz = tabName === "quiz";
    el.tabSlider.setAttribute("aria-selected", isQuiz ? "false" : "true");
    el.tabQuiz.setAttribute("aria-selected", isQuiz ? "true" : "false");
    el.panelSlider.hidden = isQuiz;
    el.panelQuiz.hidden = !isQuiz;
  }

  function openCalibrationDialog(initialTab) {
    syncProfileUI();
    switchCalibrationTab(initialTab || "slider");
    if (typeof el.calibDialog.showModal === "function" && !el.calibDialog.open) {
      el.calibDialog.showModal();
    }
  }

  function closeCalibrationDialog() {
    if (typeof el.calibDialog.close === "function" && el.calibDialog.open) {
      el.calibDialog.close();
    }
  }

  function updateSliderPreview() {
    var cold = clampInt(el.rangeCold.value, 10, 23);
    var hot = clampInt(el.rangeHot.value, 20, 34);
    el.valCold.textContent = cold + "°C 以下";
    el.valHot.textContent = hot + "°C 以上";
    el.previewColdRange.textContent = cold + "°C 以下";
    el.previewMildRange.textContent = (cold + 1) + "°C ～ " + (hot - 1) + "°C";
    el.previewHotRange.textContent = hot + "°C 以上";
  }

  function computeQuizProfile() {
    var a = state.quizAnswers;
    var answered = 0;
    if (a.q1) { answered++; }
    if (a.q2) { answered++; }
    if (a.q3) { answered++; }

    var q1Cold = a.q1 === "cold" ? 2 : (a.q1 === "warm" ? -2 : 0);
    var q1Hot = a.q1 === "cold" ? 1 : (a.q1 === "warm" ? -1 : 0);
    var q2Cold = a.q2 === "cold" ? 2 : (a.q2 === "warm" ? -2 : 0);
    var q3Hot = a.q3 === "cold" ? 3 : (a.q3 === "warm" ? -3 : 0);

    var coldT = clampInt(16 + Math.round((q1Cold + q2Cold) * 0.75), 11, 22);
    var hotT = clampInt(26 + q3Hot + q1Hot, 21, 31);
    if (hotT < coldT + 4) {
      hotT = Math.min(34, coldT + 4);
    }
    var rainChill = a.q1 !== "warm";

    var trait = "一般體感";
    if (coldT >= 18) {
      trait = "偏向怕冷體質";
    } else if (hotT <= 24) {
      trait = "偏向怕熱體質";
    } else if (coldT <= 14 && hotT >= 28) {
      trait = "對冷熱適應力較高";
    }

    return {
      answered: answered,
      coldThreshold: coldT,
      hotThreshold: hotT,
      rainChill: rainChill,
      trait: trait
    };
  }

  function updateQuizResultText() {
    var res = computeQuizProfile();
    if (res.answered === 0) {
      el.quizResultText.textContent = "請點選上方 3 個情境的穿搭習慣，系統將即時換算您的專屬冷熱門檻。";
      return;
    }
    var rainDesc = res.rainChill ? "遇到飄雨時會提早提醒防風保暖" : "遇到飄雨時以基本防雨為主";
    var prefix = res.answered < 3
      ? "已回答 " + res.answered + " / 3 題（目前推估）："
      : "已完成 3 / 3 題，您屬於「" + res.trait + "」：";
    el.quizResultText.textContent =
      prefix + "體感 " + res.coldThreshold + "°C 以下建議穿保暖厚外套，" +
      res.hotThreshold + "°C 以上建議穿透氣短袖，" + rainDesc + "。";
  }

  function syncForecastRangeUI() {
    if (!el.forecastRangeGroup) {
      return;
    }
    var btns = el.forecastRangeGroup.querySelectorAll("button[data-days]");
    for (var i = 0; i < btns.length; i++) {
      var isCur = parseInt(btns[i].getAttribute("data-days"), 10) === state.forecastDaysCount;
      btns[i].setAttribute("aria-pressed", isCur ? "true" : "false");
    }
  }

  function syncOnboardingBanner() {
    el.onboardingBanner.hidden = Boolean(state.profile.calibrated);
  }

  function syncOutfitDisclosure() {
    if (!el.outfitDisclosure) {
      return;
    }
    // 已完成體感設定時預設收合，未完成時展開供初次檢視
    el.outfitDisclosure.open = !state.profile.calibrated;
  }

  function updateLocationBadge(extraNote) {
    if (state.locationMode === "geo") {
      el.locStatusBadge.textContent = extraNote ? "已定位：" + extraNote : "目前定位區域";
    } else if (state.locationMode === "manual") {
      el.locStatusBadge.textContent = "已選擇區域";
    } else {
      el.locStatusBadge.textContent = "目前顯示區域";
    }
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    var rad = Math.PI / 180;
    var dLat = (lat2 - lat1) * rad;
    var dLon = (lon2 - lon1) * rad;
    var a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * rad) * Math.cos(lat2 * rad) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function findNearestTaiwanDistrict(lat, lon) {
    var list = window.TW_LOCATIONS || [];
    var best = null;
    for (var i = 0; i < list.length; i++) {
      var countyObj = list[i];
      for (var j = 0; j < countyObj.districts.length; j++) {
        var d = countyObj.districts[j];
        var distKm = haversineKm(lat, lon, d.lat, d.lon);
        if (!best || distKm < best.distKm) {
          best = {
            countyObj: countyObj,
            districtObj: d,
            distKm: distKm
          };
        }
      }
    }
    return best;
  }

  function detectUserLocation(isManual) {
    if (!navigator.geolocation) {
      if (isManual) {
        setStatus("目前使用的瀏覽器不支援自動定位，請直接從上方下拉選單選擇縣市與鄉鎮市區。", "info");
      }
      return;
    }

    if (isManual) {
      el.btnLocate.setAttribute("aria-busy", "true");
      el.btnLocate.textContent = "定位中";
      setStatus("正在偵測您目前所在的鄉鎮市區（僅於本機比對距離，不儲存座標）。", "info");
    }

    navigator.geolocation.getCurrentPosition(
      function (pos) {
        if (isManual) {
          el.btnLocate.removeAttribute("aria-busy");
          el.btnLocate.textContent = "定位";
        }
        var nearest = findNearestTaiwanDistrict(pos.coords.latitude, pos.coords.longitude);
        if (!nearest || nearest.distKm > 150) {
          if (isManual) {
            setStatus("偵測到的位置不在臺灣範圍內，已維持目前顯示地區，您可手動選擇縣市。", "info");
          }
          return;
        }

        state.county = nearest.countyObj.county;
        state.district = nearest.districtObj.name;
        state.radarCode = nearest.countyObj.radar;
        state.locationMode = "geo";
        state.checkedGear = {};

        el.selectCounty.value = state.county;
        populateDistrictOptions(state.county, state.district);
        updateLocationBadge("距離約 " + Math.max(0.1, round1(nearest.distKm)) + " 公里");
        loadRadarImage(state.radarCode, false);
        refreshWeather();
      },
      function () {
        if (isManual) {
          el.btnLocate.removeAttribute("aria-busy");
          el.btnLocate.textContent = "定位";
          setStatus("未取得瀏覽器定位權限或暫時無法定位，請點「換區」或使用下拉選單切換地區。", "info");
        }
        updateLocationBadge();
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 600000 }
    );
  }

  function applyProfileAndRerender(statusMsg) {
    saveProfile();
    syncProfileUI();
    syncOnboardingBanner();
    state.checkedGear = {};
    if (state.lastReport) {
      renderReport(state.lastReport);
    }
    if (statusMsg) {
      setStatus(statusMsg, "success");
    }
  }

  function updateSourceBadge() {
    el.sourceBadge.textContent = state.sourceMode === "cwa"
      ? "中央氣象署官方預報"
      : "Open-Meteo 逐時預報";
  }

  function toggleMotion() {
    state.reduceMotion = !state.reduceMotion;
    safeStorageSet(window.localStorage, STORAGE_MOTION_KEY, state.reduceMotion ? "true" : "false");
    applyMotionPreference();
  }

  function closeMobilePicker() {
    if (el.locationForm && el.btnTogglePicker) {
      el.locationForm.classList.remove("is-open");
      el.btnTogglePicker.setAttribute("aria-expanded", "false");
    }
  }

  function bindEvents() {
    el.btnMotionToggle.addEventListener("click", toggleMotion);
    if (el.btnMotionToggleMobile) {
      el.btnMotionToggleMobile.addEventListener("click", toggleMotion);
    }

    if (el.btnTogglePicker) {
      el.btnTogglePicker.addEventListener("click", function () {
        var opened = el.locationForm.classList.toggle("is-open");
        el.btnTogglePicker.setAttribute("aria-expanded", opened ? "true" : "false");
        if (opened) {
          el.selectCounty.focus();
        }
      });
    }

    window.addEventListener("beforeinstallprompt", function (event) {
      event.preventDefault();
      state.deferredInstallPrompt = event;
      if (el.btnInstallApp) {
        el.btnInstallApp.hidden = false;
      }
    });

    if (el.btnInstallApp) {
      el.btnInstallApp.addEventListener("click", function () {
        if (!state.deferredInstallPrompt) {
          return;
        }
        state.deferredInstallPrompt.prompt();
        state.deferredInstallPrompt.userChoice.finally(function () {
          state.deferredInstallPrompt = null;
          el.btnInstallApp.hidden = true;
        });
      });
    }

    el.selectCounty.addEventListener("change", function () {
      var countyObj = findCounty(el.selectCounty.value);
      if (!countyObj) {
        return;
      }
      state.county = countyObj.county;
      state.district = countyObj.districts[0].name;
      state.radarCode = countyObj.radar;
      state.locationMode = "manual";
      state.hasSavedLocation = true;
      state.checkedGear = {};
      populateDistrictOptions(state.county, state.district);
      updateLocationBadge();
      saveLocationPreference();
      loadRadarImage(state.radarCode, false);
      refreshWeather();
    });

    el.selectDistrict.addEventListener("change", function () {
      state.district = el.selectDistrict.value;
      state.locationMode = "manual";
      state.hasSavedLocation = true;
      state.checkedGear = {};
      updateLocationBadge();
      saveLocationPreference();
      closeMobilePicker();
      refreshWeather();
    });

    el.btnLocate.addEventListener("click", function () {
      detectUserLocation(true);
    });

    el.btnBannerSlider.addEventListener("click", function () {
      openCalibrationDialog("slider");
    });

    el.btnBannerQuiz.addEventListener("click", function () {
      openCalibrationDialog("quiz");
    });

    el.btnBannerDismiss.addEventListener("click", function () {
      state.profile.calibrated = true;
      saveProfile();
      syncOnboardingBanner();
      syncOutfitDisclosure();
      setStatus("已先使用預設體感標準（16°C 冷／26°C 熱），之後隨時可點上方「體感設定」調整。", "info");
    });

    el.btnRefresh.addEventListener("click", function () {
      if (state.isLoading) {
        return;
      }
      loadRadarImage(state.radarCode, true);
      refreshWeather();
    });

    // 點擊主天氣大圖示展開或收合環境細節
    el.btnHeroIcon.addEventListener("click", function () {
      var isHidden = el.atmosphereDrawer.hidden;
      el.atmosphereDrawer.hidden = !isHidden;
      el.btnHeroIcon.setAttribute("aria-expanded", isHidden ? "true" : "false");
    });

    // 切換天氣氛圍預覽按鈕
    el.themeSwitcher.addEventListener("click", function (event) {
      var btn = event.target.closest("button[data-theme]");
      if (!btn) {
        return;
      }
      state.themeOverride = btn.getAttribute("data-theme") || "auto";
      updateThemeSwitcherUI();
      applyWeatherTheme(state.lastReport);
    });

    // 切換 24 小時／剩餘時段
    el.btnToggleHours.addEventListener("click", function () {
      state.showAllHours = !state.showAllHours;
      el.btnToggleHours.setAttribute("aria-pressed", state.showAllHours ? "true" : "false");
      el.btnToggleHours.textContent = state.showAllHours ? "只看目前之後時段" : "顯示全天 24 小時";
      if (state.lastReport) {
        renderHourlyViews(state.lastReport);
      }
    });

    el.btnOpenCalibration.addEventListener("click", function () {
      openCalibrationDialog("slider");
    });

    el.btnOutfitCalibrate.addEventListener("click", function () {
      openCalibrationDialog("quiz");
    });

    el.btnSkipCalib.addEventListener("click", function () {
      if (!state.profile.calibrated) {
        state.profile.calibrated = true;
        saveProfile();
        syncOnboardingBanner();
      }
      closeCalibrationDialog();
    });

    el.calibDialog.addEventListener("cancel", function () {
      if (!state.profile.calibrated) {
        state.profile.calibrated = true;
        saveProfile();
      }
    });

    el.tabSlider.addEventListener("click", function () {
      switchCalibrationTab("slider");
    });

    el.tabQuiz.addEventListener("click", function () {
      switchCalibrationTab("quiz");
    });

    el.btnGotoQuiz.addEventListener("click", function () {
      switchCalibrationTab("quiz");
    });

    el.btnGotoSlider.addEventListener("click", function () {
      var res = computeQuizProfile();
      if (res.answered > 0) {
        el.rangeCold.value = String(res.coldThreshold);
        el.rangeHot.value = String(res.hotThreshold);
        el.checkRainChill.checked = res.rainChill;
        updateSliderPreview();
      }
      switchCalibrationTab("slider");
    });

    el.rangeCold.addEventListener("input", function () {
      var cold = clampInt(el.rangeCold.value, 10, 23);
      var hot = clampInt(el.rangeHot.value, 20, 34);
      if (hot < cold + 4) {
        el.rangeHot.value = String(Math.min(34, cold + 4));
      }
      updateSliderPreview();
    });

    el.rangeHot.addEventListener("input", function () {
      var cold = clampInt(el.rangeCold.value, 10, 23);
      var hot = clampInt(el.rangeHot.value, 20, 34);
      if (cold > hot - 4) {
        el.rangeCold.value = String(Math.max(10, hot - 4));
      }
      updateSliderPreview();
    });

    el.btnSaveSlider.addEventListener("click", function () {
      state.profile = {
        calibrated: true,
        coldThreshold: clampInt(el.rangeCold.value, 10, 23),
        hotThreshold: clampInt(el.rangeHot.value, 20, 34),
        rainChill: el.checkRainChill.checked,
        source: "slider"
      };
      closeCalibrationDialog();
      syncOutfitDisclosure();
      applyProfileAndRerender(
        "已套用您的冷熱門檻（" + state.profile.coldThreshold + "°C 以下覺得冷、" +
        state.profile.hotThreshold + "°C 以上覺得熱），穿衣建議已更新。"
      );
    });

    el.quizList.addEventListener("click", function (event) {
      var btn = event.target.closest("button.quiz-opt");
      if (!btn) {
        return;
      }
      var qKey = btn.getAttribute("data-q");
      var qVal = btn.getAttribute("data-val");
      if (!qKey || !qVal) {
        return;
      }
      state.quizAnswers[qKey] = qVal;
      var siblings = el.quizList.querySelectorAll('button.quiz-opt[data-q="' + qKey + '"]');
      for (var i = 0; i < siblings.length; i++) {
        siblings[i].setAttribute("aria-pressed", siblings[i] === btn ? "true" : "false");
      }
      updateQuizResultText();
    });

    el.btnSaveQuiz.addEventListener("click", function () {
      var res = computeQuizProfile();
      if (res.answered < 3) {
        el.quizResultText.textContent =
          "目前已完成 " + res.answered + " / 3 題，請先將三個情境都各選一項，系統才能準確換算您的冷熱門檻。";
        return;
      }
      state.profile = {
        calibrated: true,
        coldThreshold: res.coldThreshold,
        hotThreshold: res.hotThreshold,
        rainChill: res.rainChill,
        source: "quiz"
      };
      closeCalibrationDialog();
      syncOutfitDisclosure();
      applyProfileAndRerender(
        "已依情境測驗套用您的體感基準（" + res.coldThreshold + "°C 冷／" + res.hotThreshold + "°C 熱），穿衣建議已更新。"
      );
    });

    // 體感偏好快速切換（怕冷 / 一般 / 怕熱）
    el.sensitivityGroup.addEventListener("click", function (event) {
      var btn = event.target.closest("button[data-feel]");
      if (!btn) {
        return;
      }
      var nextFeel = btn.getAttribute("data-feel");
      var preset = PRESET_PROFILES[nextFeel];
      if (!preset) {
        return;
      }
      state.profile = {
        calibrated: true,
        coldThreshold: preset.coldThreshold,
        hotThreshold: preset.hotThreshold,
        rainChill: preset.rainChill,
        source: "preset"
      };
      applyProfileAndRerender(
        "已切換體感基準（" + preset.coldThreshold + "°C 冷／" + preset.hotThreshold + "°C 熱）。"
      );
    });

    // 預報天數切換（未來 3 天 / 未來 5 天）
    el.forecastRangeGroup.addEventListener("click", function (event) {
      var btn = event.target.closest("button[data-days]");
      if (!btn) {
        return;
      }
      var nextDays = parseInt(btn.getAttribute("data-days"), 10);
      if (nextDays !== 3 && nextDays !== 5) {
        return;
      }
      state.forecastDaysCount = nextDays;
      safeStorageSet(window.localStorage, STORAGE_DAYS_KEY, String(nextDays));
      syncForecastRangeUI();
      if (state.lastReport) {
        if (state.selectedFutureIndex >= nextDays) {
          state.selectedFutureIndex = 0;
        }
        renderFutureDays(state.lastReport);
      }
    });

    // 雷達站切換
    el.radarTabs.addEventListener("click", function (event) {
      var btn = event.target.closest("button[data-radar]");
      if (!btn) {
        return;
      }
      var code = btn.getAttribute("data-radar");
      if (code && window.CWA_RADARS[code]) {
        state.radarCode = code;
        loadRadarImage(code, true);
      }
    });

    el.btnRefreshRadar.addEventListener("click", function () {
      loadRadarImage(state.radarCode, true);
    });

    // 點擊雷達圖放大檢視
    el.btnRadarZoom.addEventListener("click", function () {
      if (!el.radarImg.src || el.radarImg.hidden) {
        return;
      }
      el.radarDialogImg.src = el.radarImg.src;
      el.radarDialogCaption.textContent = el.radarCaption.textContent;
      if (typeof el.radarDialog.showModal === "function") {
        el.radarDialog.showModal();
      }
    });

    el.btnCloseDialog.addEventListener("click", function () {
      if (typeof el.radarDialog.close === "function") {
        el.radarDialog.close();
      }
    });

    el.radarDialog.addEventListener("click", function (event) {
      if (event.target === el.radarDialog && typeof el.radarDialog.close === "function") {
        el.radarDialog.close();
      }
    });

    // 選用氣象署 API 設定
    el.cwaForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var key = el.inputCwaKey.value.trim();
      clearCwaKeyError();
      if (!key) {
        showCwaKeyError("請先貼上中央氣象署開放資料授權碼，再按「套用氣象署預報」。");
        el.inputCwaKey.focus();
        return;
      }
      if (key.length < 16 || /\s/.test(key)) {
        showCwaKeyError("授權碼格式不正確，請確認已完整複製且不含空白字元。");
        el.inputCwaKey.focus();
        return;
      }
      safeStorageSet(window.sessionStorage, SESSION_CWA_KEY, key);
      if (el.checkRememberKey.checked) {
        safeStorageSet(window.localStorage, STORAGE_CWA_KEY, key);
      } else {
        safeStorageRemove(window.localStorage, STORAGE_CWA_KEY);
      }
      state.sourceMode = "cwa";
      safeStorageSet(window.localStorage, STORAGE_MODE_KEY, "cwa");
      updateSourceBadge();
      refreshWeather();
    });

    el.btnUseDefault.addEventListener("click", function () {
      clearCwaKeyError();
      state.sourceMode = "open-meteo";
      safeStorageSet(window.localStorage, STORAGE_MODE_KEY, "open-meteo");
      updateSourceBadge();
      setStatus("已切換回預設的 Open-Meteo 公開氣象資料。", "info");
      refreshWeather();
    });

    el.btnClearKey.addEventListener("click", function () {
      clearCwaKeyError();
      safeStorageRemove(window.localStorage, STORAGE_CWA_KEY);
      safeStorageRemove(window.sessionStorage, SESSION_CWA_KEY);
      el.inputCwaKey.value = "";
      el.checkRememberKey.checked = false;
      if (state.sourceMode === "cwa") {
        state.sourceMode = "open-meteo";
        safeStorageSet(window.localStorage, STORAGE_MODE_KEY, "open-meteo");
        updateSourceBadge();
        refreshWeather();
      }
      setStatus("已清除本機儲存的中央氣象署授權碼。", "success");
    });
  }

  function updateThemeSwitcherUI() {
    var btns = el.themeSwitcher.querySelectorAll("button[data-theme]");
    for (var i = 0; i < btns.length; i++) {
      var active = btns[i].getAttribute("data-theme") === state.themeOverride;
      btns[i].setAttribute("aria-pressed", active ? "true" : "false");
    }
  }

  function showCwaKeyError(msg) {
    el.cwaKeyError.textContent = msg;
    el.cwaKeyError.hidden = false;
    el.inputCwaKey.setAttribute("aria-invalid", "true");
  }

  function clearCwaKeyError() {
    el.cwaKeyError.textContent = "";
    el.cwaKeyError.hidden = true;
    el.inputCwaKey.removeAttribute("aria-invalid");
  }

  function setStatus(message, kind) {
    el.statusMessage.className = "status-banner";
    if (kind === "error") {
      el.statusMessage.classList.add("is-error");
    } else if (kind === "success") {
      el.statusMessage.classList.add("is-success");
    }
    el.statusMessage.textContent = message || "";
  }

  function clearChildren(node) {
    while (node && node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  /* 雷達圖載入 */
  function loadRadarImage(code, forceRefresh) {
    var radar = window.CWA_RADARS[code] || window.CWA_RADARS.TW;
    var tabs = el.radarTabs.querySelectorAll("button[data-radar]");
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].setAttribute("aria-pressed", tabs[i].getAttribute("data-radar") === radar.code ? "true" : "false");
    }

    var now = new Date();
    var cacheKey = forceRefresh ? String(now.getTime()) : String(Math.floor(now.getTime() / 300000));
    el.radarFallback.hidden = true;
    el.btnRadarZoom.hidden = false;
    el.radarImg.hidden = false;
    el.radarCaption.textContent = "正在載入「" + radar.name + "」最新雷達圖。";

    var triedFallback = false;

    el.radarImg.onload = function () {
      var suffix = triedFallback ? "（區域雷達圖暫時無法讀取，已改顯示全臺整合圖）" : "";
      el.radarCaption.textContent =
        "圖資：" + radar.name + "（更新檢視時間：" + formatClock(new Date()) + "）" + suffix;
      el.radarImg.alt = "交通部中央氣象署 " + radar.name + " 即時降雨雷達回波圖";
    };

    el.radarImg.onerror = function () {
      if (!triedFallback && radar.fallbackUrl && radar.fallbackUrl !== radar.url) {
        triedFallback = true;
        el.radarImg.src = radar.fallbackUrl + "?t=" + encodeURIComponent(cacheKey);
        return;
      }
      el.btnRadarZoom.hidden = true;
      el.radarImg.hidden = true;
      el.radarFallback.hidden = false;
      el.radarCaption.textContent = "目前無法直接載入雷達圖檔，請改點「開啟氣象署原網頁」查看。";
    };

    el.radarImg.src = radar.url + "?t=" + encodeURIComponent(cacheKey);
  }

  function formatClock(dateObj) {
    var tp = getTaipeiDateParts(dateObj);
    return pad2(tp.hour) + ":" + tp.minute;
  }

  /* 取得天氣資料 */
  function refreshWeather() {
    if (state.isLoading) {
      return;
    }
    state.isLoading = true;
    el.btnRefresh.setAttribute("aria-busy", "true");
    el.btnRefresh.textContent = "更新中";

    var countyObj = findCounty(state.county);
    var distObj = findDistrict(countyObj, state.district);
    if (!countyObj || !distObj) {
      finishLoading();
      return;
    }

    setStatus("正在讀取「" + state.county + " " + state.district + "」今日天氣資料。", "info");

    var promise;
    if (state.sourceMode === "cwa") {
      var cwaKey = getSavedCwaKey();
      if (!cwaKey) {
        state.sourceMode = "open-meteo";
        updateSourceBadge();
        promise = fetchOpenMeteo(countyObj, distObj);
      } else {
        promise = fetchCwaData(countyObj, distObj, cwaKey);
      }
    } else {
      promise = fetchOpenMeteo(countyObj, distObj);
    }

    promise
      .then(function (report) {
        state.lastReport = report;
        renderReport(report);
        el.updatedTime.textContent = formatClock(new Date());
        setStatus("已更新「" + report.locationLabel + "」今日天氣與穿搭建議。", "success");
      })
      .catch(function (err) {
        setStatus(err && err.message ? err.message : "目前無法讀取天氣資料，請確認網路連線後重試。", "error");
        el.summaryText.textContent = "目前無法讀取預報資料，請稍後按「更新天氣」重試，或直接檢視下方即時降雨雷達圖。";
      })
      .finally(function () {
        finishLoading();
      });
  }

  function finishLoading() {
    state.isLoading = false;
    el.btnRefresh.removeAttribute("aria-busy");
    el.btnRefresh.textContent = "更新";
  }

  /* Open-Meteo 公開氣象資料（取今日＋未來 5 天共 6 天） */
  function fetchOpenMeteo(countyObj, distObj) {
    var params = [
      "latitude=" + encodeURIComponent(distObj.lat),
      "longitude=" + encodeURIComponent(distObj.lon),
      "current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m",
      "hourly=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m",
      "daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,precipitation_sum,uv_index_max,wind_speed_10m_max,sunrise,sunset",
      "timezone=" + encodeURIComponent("Asia/Taipei"),
      "forecast_days=6"
    ].join("&");

    return fetch("https://api.open-meteo.com/v1/forecast?" + params)
      .then(function (res) {
        if (!res.ok) {
          throw new Error("公開氣象資料暫時無法回應（代碼 " + res.status + "），請稍後重試。");
        }
        return res.json();
      })
      .then(function (data) {
        return normalizeOpenMeteo(data, countyObj.county + " " + distObj.name);
      });
  }

  function normalizeOpenMeteo(data, locationLabel) {
    if (!data || !data.hourly || !data.hourly.time || !data.daily) {
      throw new Error("收到的氣象資料格式不完整，請稍後再試。");
    }

    var tpNow = getTaipeiDateParts(new Date());
    var todayStr = tpNow.dateStr;
    var currentHour = tpNow.hour;
    var slots = [];
    var times = data.hourly.time;

    for (var i = 0; i < times.length; i++) {
      var t = String(times[i]);
      if (t.indexOf(todayStr) !== 0) {
        continue;
      }
      var hourNum = parseInt(t.slice(11, 13), 10);
      var wCode = data.hourly.weather_code[i];
      slots.push({
        startHour: hourNum,
        endHour: hourNum + 1,
        shortTime: pad2(hourNum) + ":00",
        label: pad2(hourNum) + ":00 - " + pad2((hourNum + 1) % 24) + ":00",
        weatherText: wmoToText(wCode),
        iconType: wmoToIcon(wCode, hourNum),
        temp: round1(data.hourly.temperature_2m[i]),
        feelsLike: round1(data.hourly.apparent_temperature[i]),
        humidity: safeNumber(data.hourly.relative_humidity_2m[i]),
        pop: safeNumber(data.hourly.precipitation_probability[i]),
        rainMm: round1(data.hourly.precipitation[i]),
        windKmh: round1(data.hourly.wind_speed_10m[i]),
        isCurrent: hourNum === currentHour
      });
    }

    var maxWind = 0;
    var humSum = 0;
    var humCount = 0;
    for (var j = 0; j < slots.length; j++) {
      if (slots[j].windKmh !== null && slots[j].windKmh > maxWind) {
        maxWind = slots[j].windKmh;
      }
      if (slots[j].humidity !== null) {
        humSum += slots[j].humidity;
        humCount++;
      }
    }

    var current = data.current || {};
    var daily = data.daily;
    var sunrise = daily.sunrise && daily.sunrise[0] ? String(daily.sunrise[0]).slice(11, 16) : null;
    var sunset = daily.sunset && daily.sunset[0] ? String(daily.sunset[0]).slice(11, 16) : null;

    var futureDays = [];
    var dailyTimes = Array.isArray(daily.time) ? daily.time : [];
    for (var dIdx = 1; dIdx < dailyTimes.length && futureDays.length < 5; dIdx++) {
      var dStr = String(dailyTimes[dIdx]);
      var dCode = daily.weather_code ? daily.weather_code[dIdx] : 2;
      futureDays.push({
        dateStr: dStr,
        dateLabel: formatShortDateWithWeekday(dStr),
        relLabel: getRelativeDayLabel(futureDays.length + 1),
        weatherText: wmoToText(dCode),
        iconType: wmoToIcon(dCode, 12),
        minTemp: round1(daily.temperature_2m_min ? daily.temperature_2m_min[dIdx] : null),
        maxTemp: round1(daily.temperature_2m_max ? daily.temperature_2m_max[dIdx] : null),
        minFeelsLike: round1(daily.apparent_temperature_min ? daily.apparent_temperature_min[dIdx] : null),
        maxFeelsLike: round1(daily.apparent_temperature_max ? daily.apparent_temperature_max[dIdx] : null),
        maxPop: safeNumber(daily.precipitation_probability_max ? daily.precipitation_probability_max[dIdx] : 0),
        totalRainMm: round1(daily.precipitation_sum ? daily.precipitation_sum[dIdx] : 0),
        uvMax: round1(daily.uv_index_max ? daily.uv_index_max[dIdx] : null),
        maxWindKmh: round1(daily.wind_speed_10m_max ? daily.wind_speed_10m_max[dIdx] : null),
        avgHumidity: null
      });
    }

    return {
      sourceName: "Open-Meteo 逐時預報",
      isHourly: true,
      locationLabel: locationLabel,
      todayStr: todayStr,
      currentHour: currentHour,
      currentCode: current.weather_code,
      currentIcon: wmoToIcon(current.weather_code, currentHour),
      currentTemp: round1(current.temperature_2m),
      currentFeelsLike: round1(current.apparent_temperature),
      currentHumidity: safeNumber(current.relative_humidity_2m),
      currentWeatherText: wmoToText(current.weather_code),
      minTemp: round1(daily.temperature_2m_min ? daily.temperature_2m_min[0] : null),
      maxTemp: round1(daily.temperature_2m_max ? daily.temperature_2m_max[0] : null),
      minFeelsLike: round1(daily.apparent_temperature_min ? daily.apparent_temperature_min[0] : null),
      maxFeelsLike: round1(daily.apparent_temperature_max ? daily.apparent_temperature_max[0] : null),
      maxPop: safeNumber(daily.precipitation_probability_max ? daily.precipitation_probability_max[0] : null),
      totalRainMm: round1(daily.precipitation_sum ? daily.precipitation_sum[0] : 0),
      uvMax: round1(daily.uv_index_max ? daily.uv_index_max[0] : null),
      maxWindKmh: round1(maxWind),
      avgHumidity: humCount > 0 ? Math.round(humSum / humCount) : null,
      sunrise: sunrise,
      sunset: sunset,
      slots: slots,
      futureDays: futureDays
    };
  }

  /* 中央氣象署開放資料 API（逐 3 小時 F-D0047-089，備援 36 小時 F-C0032-001） */
  function fetchCwaData(countyObj, distObj, apiKey) {
    var county = countyObj.county;
    var url3h =
      "https://opendata.cwa.gov.tw/api/v1/rest/datastore/F-D0047-089" +
      "?Authorization=" + encodeURIComponent(apiKey) +
      "&LocationName=" + encodeURIComponent(county);

    return fetch(url3h)
      .then(function (res) {
        if (res.status === 401 || res.status === 403) {
          throw new Error("中央氣象署授權碼驗證失敗，請確認授權碼是否正確，或改用預設公開氣象資料。");
        }
        if (!res.ok) {
          return fetchCwa36h(county, apiKey);
        }
        return res.json().then(function (json) {
          var parsed = tryNormalizeCwa3h(json, county);
          return parsed && parsed.slots.length > 0 ? parsed : fetchCwa36h(county, apiKey);
        });
      })
      .catch(function (err) {
        if (err && err.message && err.message.indexOf("授權碼驗證失敗") !== -1) {
          throw err;
        }
        return fetchCwa36h(county, apiKey);
      });
  }

  function fetchCwa36h(county, apiKey) {
    var url36 =
      "https://opendata.cwa.gov.tw/api/v1/rest/datastore/F-C0032-001" +
      "?Authorization=" + encodeURIComponent(apiKey) +
      "&locationName=" + encodeURIComponent(county);

    return fetch(url36)
      .then(function (res) {
        if (res.status === 401 || res.status === 403) {
          throw new Error("中央氣象署授權碼驗證失敗，請確認授權碼是否正確，或按「恢復預設公開氣象資料」。");
        }
        if (!res.ok) {
          throw new Error("中央氣象署開放資料平臺暫時無法連線（代碼 " + res.status + "），請稍後重試。");
        }
        return res.json();
      })
      .then(function (json) {
        return normalizeCwa36h(json, county);
      });
  }

  function getProp(obj, keys) {
    if (!obj) {
      return undefined;
    }
    for (var i = 0; i < keys.length; i++) {
      if (obj[keys[i]] !== undefined) {
        return obj[keys[i]];
      }
    }
    return undefined;
  }

  function tryNormalizeCwa3h(json, county) {
    var records = getProp(json, ["records", "Records"]);
    var locationsList = getProp(records, ["Locations", "locations"]);
    if (!Array.isArray(locationsList) || locationsList.length === 0) {
      return null;
    }
    var locArray = getProp(locationsList[0], ["Location", "location"]);
    if (!Array.isArray(locArray) || locArray.length === 0) {
      return null;
    }
    var targetLoc = locArray[0];
    for (var i = 0; i < locArray.length; i++) {
      if (getProp(locArray[i], ["LocationName", "locationName"]) === county) {
        targetLoc = locArray[i];
        break;
      }
    }
    var elements = getProp(targetLoc, ["WeatherElement", "weatherElement"]);
    if (!Array.isArray(elements)) {
      return null;
    }
    var byName = {};
    for (var j = 0; j < elements.length; j++) {
      var elName = getProp(elements[j], ["ElementName", "elementName"]);
      if (elName) {
        byName[elName] = getProp(elements[j], ["Time", "time"]) || [];
      }
    }
    var wxTimes = byName["天氣現象"] || byName["Wx"] || [];
    var popTimes = byName["3小時降雨機率"] || byName["PoP3h"] || byName["6小時降雨機率"] || [];
    var tempTimes = byName["溫度"] || byName["T"] || [];
    var atTimes = byName["體感溫度"] || byName["AT"] || [];
    var rhTimes = byName["相對濕度"] || byName["RH"] || [];

    var tpNow = getTaipeiDateParts(new Date());
    var baseList = popTimes.length > 0 ? popTimes : (wxTimes.length > 0 ? wxTimes : tempTimes);
    if (baseList.length === 0) {
      return null;
    }

    var slots = [];
    var futureByDate = {};
    for (var k = 0; k < baseList.length; k++) {
      var startRaw = getProp(baseList[k], ["StartTime", "startTime", "DataTime", "dataTime"]) || "";
      var endRaw = getProp(baseList[k], ["EndTime", "endTime"]) || "";
      if (!startRaw) {
        continue;
      }
      var startHour = parseInt(startRaw.slice(11, 13), 10);
      var endHour = endRaw ? parseInt(endRaw.slice(11, 13), 10) : (startHour + 3) % 24;
      var datePart = startRaw.slice(0, 10);
      var wxText = extractCwaText(findTimeValue(wxTimes, startRaw)) || "多雲";
      var popVal = extractCwaNumber(findTimeValue(popTimes, startRaw));
      var tempVal = extractCwaNumber(findTimeValue(tempTimes, startRaw));
      var atVal = extractCwaNumber(findTimeValue(atTimes, startRaw));
      var rhVal = extractCwaNumber(findTimeValue(rhTimes, startRaw));

      if (slots.length < 8) {
        slots.push({
          startHour: isNaN(startHour) ? 0 : startHour,
          endHour: isNaN(endHour) ? 24 : endHour,
          shortTime: pad2(startHour) + ":00",
          label: (datePart === tpNow.dateStr ? "" : datePart.slice(5) + " ") + pad2(startHour) + ":00 - " + pad2(endHour) + ":00",
          weatherText: wxText,
          iconType: textToIcon(wxText, startHour),
          temp: tempVal,
          feelsLike: atVal !== null ? atVal : tempVal,
          humidity: rhVal,
          pop: popVal !== null ? popVal : 0,
          rainMm: null,
          windKmh: null,
          isCurrent: datePart === tpNow.dateStr && tpNow.hour >= startHour && tpNow.hour < (endHour || 24)
        });
      }

      if (datePart > tpNow.dateStr) {
        if (!futureByDate[datePart]) {
          futureByDate[datePart] = {
            dateStr: datePart,
            minTemp: tempVal,
            maxTemp: tempVal,
            minFeelsLike: atVal !== null ? atVal : tempVal,
            maxFeelsLike: atVal !== null ? atVal : tempVal,
            maxPop: popVal !== null ? popVal : 0,
            weatherText: wxText
          };
        } else {
          var b = futureByDate[datePart];
          if (tempVal !== null && (b.minTemp === null || tempVal < b.minTemp)) { b.minTemp = tempVal; }
          if (tempVal !== null && (b.maxTemp === null || tempVal > b.maxTemp)) { b.maxTemp = tempVal; }
          var atUse = atVal !== null ? atVal : tempVal;
          if (atUse !== null && (b.minFeelsLike === null || atUse < b.minFeelsLike)) { b.minFeelsLike = atUse; }
          if (atUse !== null && (b.maxFeelsLike === null || atUse > b.maxFeelsLike)) { b.maxFeelsLike = atUse; }
          if (popVal !== null && popVal > b.maxPop) { b.maxPop = popVal; }
          if (startHour >= 9 && startHour <= 15 && wxText) { b.weatherText = wxText; }
        }
      }
    }

    var futureDates = Object.keys(futureByDate).sort();
    var futureDays = [];
    for (var fd = 0; fd < futureDates.length && futureDays.length < 5; fd++) {
      var item = futureByDate[futureDates[fd]];
      futureDays.push({
        dateStr: item.dateStr,
        dateLabel: formatShortDateWithWeekday(item.dateStr),
        relLabel: getRelativeDayLabel(futureDays.length + 1),
        weatherText: item.weatherText,
        iconType: textToIcon(item.weatherText, 12),
        minTemp: item.minTemp,
        maxTemp: item.maxTemp,
        minFeelsLike: item.minFeelsLike,
        maxFeelsLike: item.maxFeelsLike,
        maxPop: item.maxPop,
        totalRainMm: null,
        uvMax: null,
        maxWindKmh: null,
        avgHumidity: null
      });
    }
    return summarizeCwaSlots(slots, county, "中央氣象署逐 3 小時預報", tpNow.dateStr, tpNow.hour, futureDays);
  }

  function normalizeCwa36h(json, county) {
    var records = getProp(json, ["records", "Records"]);
    var locArray = getProp(records, ["location", "Location"]);
    if (!Array.isArray(locArray) || locArray.length === 0) {
      throw new Error("中央氣象署未回傳「" + county + "」預報資料。");
    }
    var elements = getProp(locArray[0], ["weatherElement", "WeatherElement"]) || [];
    var byName = {};
    for (var i = 0; i < elements.length; i++) {
      var n = getProp(elements[i], ["elementName", "ElementName"]);
      if (n) {
        byName[n] = getProp(elements[i], ["time", "Time"]) || [];
      }
    }
    var wxList = byName.Wx || [];
    var popList = byName.PoP || [];
    var minList = byName.MinT || [];
    var maxList = byName.MaxT || [];
    var tpNow = getTaipeiDateParts(new Date());
    var slots = [];

    for (var j = 0; j < wxList.length; j++) {
      var st = getProp(wxList[j], ["startTime", "StartTime"]) || "";
      var et = getProp(wxList[j], ["endTime", "EndTime"]) || "";
      var startHour = parseInt(st.slice(11, 13), 10);
      var endHour = parseInt(et.slice(11, 13), 10);
      var minT = extractCwaParamNumber(minList[j]);
      var maxT = extractCwaParamNumber(maxList[j]);
      var avgT = minT !== null && maxT !== null ? Math.round((minT + maxT) / 2) : (maxT !== null ? maxT : minT);
      var wxText = extractCwaParamText(wxList[j]) || "多雲";

      slots.push({
        startHour: isNaN(startHour) ? 0 : startHour,
        endHour: isNaN(endHour) ? 24 : endHour,
        shortTime: st.slice(11, 16),
        label: st.slice(5, 16) + " 至 " + et.slice(11, 16),
        weatherText: wxText,
        iconType: textToIcon(wxText, startHour),
        temp: avgT,
        minTempSlot: minT,
        maxTempSlot: maxT,
        feelsLike: avgT,
        humidity: null,
        pop: extractCwaParamNumber(popList[j]) || 0,
        rainMm: null,
        windKmh: null,
        isCurrent: j === 0
      });
    }
    return summarizeCwaSlots(slots, county, "中央氣象署 36 小時預報", tpNow.dateStr, tpNow.hour);
  }

  function findTimeValue(list, targetStart) {
    if (!Array.isArray(list) || list.length === 0) {
      return null;
    }
    var prefix = targetStart.slice(0, 13);
    for (var i = 0; i < list.length; i++) {
      var s = getProp(list[i], ["StartTime", "startTime", "DataTime", "dataTime"]) || "";
      if (s.slice(0, 13) === prefix) {
        return list[i];
      }
    }
    return list[0];
  }

  function extractCwaValueObj(timeItem) {
    if (!timeItem) {
      return null;
    }
    var ev = getProp(timeItem, ["ElementValue", "elementValue"]);
    return Array.isArray(ev) ? (ev[0] || null) : (ev || null);
  }

  function extractCwaNumber(timeItem) {
    var obj = extractCwaValueObj(timeItem);
    if (!obj) {
      return null;
    }
    var keys = Object.keys(obj);
    for (var i = 0; i < keys.length; i++) {
      var val = parseFloat(obj[keys[i]]);
      if (!isNaN(val)) {
        return Math.round(val * 10) / 10;
      }
    }
    return null;
  }

  function extractCwaText(timeItem) {
    var obj = extractCwaValueObj(timeItem);
    if (!obj) {
      return "";
    }
    var direct = getProp(obj, ["Weather", "value", "Value", "WeatherDescription"]);
    if (direct) {
      return String(direct);
    }
    var keys = Object.keys(obj);
    for (var i = 0; i < keys.length; i++) {
      if (isNaN(Number(obj[keys[i]]))) {
        return String(obj[keys[i]]);
      }
    }
    return "";
  }

  function extractCwaParamNumber(timeItem) {
    var param = getProp(timeItem, ["parameter", "Parameter"]);
    if (!param) {
      return null;
    }
    var v = parseFloat(getProp(param, ["parameterName", "ParameterName"]));
    return isNaN(v) ? null : v;
  }

  function extractCwaParamText(timeItem) {
    var param = getProp(timeItem, ["parameter", "Parameter"]);
    return param ? String(getProp(param, ["parameterName", "ParameterName"]) || "") : "";
  }

  function summarizeCwaSlots(slots, county, sourceName, todayStr, currentHour, futureDays) {
    var minT = null;
    var maxT = null;
    var maxPop = 0;
    for (var i = 0; i < slots.length; i++) {
      var low = slots[i].minTempSlot !== undefined && slots[i].minTempSlot !== null ? slots[i].minTempSlot : slots[i].temp;
      var high = slots[i].maxTempSlot !== undefined && slots[i].maxTempSlot !== null ? slots[i].maxTempSlot : slots[i].temp;
      if (low !== null && (minT === null || low < minT)) {
        minT = low;
      }
      if (high !== null && (maxT === null || high > maxT)) {
        maxT = high;
      }
      if (slots[i].pop !== null && slots[i].pop > maxPop) {
        maxPop = slots[i].pop;
      }
    }
    var first = slots[0] || {};
    return {
      sourceName: sourceName,
      isHourly: false,
      locationLabel: county + "（全縣市預報）",
      todayStr: todayStr,
      currentHour: currentHour,
      currentIcon: first.iconType || "cloudy",
      currentTemp: first.temp !== undefined ? first.temp : maxT,
      currentFeelsLike: first.feelsLike !== undefined ? first.feelsLike : first.temp,
      currentHumidity: first.humidity !== undefined ? first.humidity : null,
      currentWeatherText: first.weatherText || "多雲",
      minTemp: minT,
      maxTemp: maxT,
      minFeelsLike: minT,
      maxFeelsLike: maxT,
      maxPop: maxPop,
      totalRainMm: null,
      uvMax: null,
      maxWindKmh: null,
      avgHumidity: null,
      sunrise: null,
      sunset: null,
      slots: slots,
      futureDays: Array.isArray(futureDays) ? futureDays : []
    };
  }

  /* 天氣氛圍主題決定與切換 */
  function resolveThemeName(report) {
    if (state.themeOverride !== "auto") {
      return state.themeOverride;
    }
    if (!report) {
      return "sunny";
    }
    var icon = report.currentIcon || "sunny";
    if (icon === "storm") {
      return "storm";
    }
    if (icon === "rainy" || icon === "heavy-rain") {
      return "rainy";
    }
    if (report.currentHour >= 18 || report.currentHour < 6) {
      return "night";
    }
    if (icon === "cloudy" || icon === "fog") {
      return "cloudy";
    }
    return "sunny";
  }

  function applyWeatherTheme(report) {
    var theme = resolveThemeName(report);
    var classes = ["theme-sunny", "theme-cloudy", "theme-rainy", "theme-storm", "theme-night"];
    for (var i = 0; i < classes.length; i++) {
      document.body.classList.remove(classes[i]);
    }
    document.body.classList.add("theme-" + theme);

    var iconToShow;
    if (state.themeOverride !== "auto") {
      iconToShow = state.themeOverride;
    } else {
      iconToShow = report ? report.currentIcon : "sunny";
    }
    window.WeatherIcons.renderWeather(el.heroWeatherIcon, iconToShow);
    window.WeatherIcons.renderWeather(el.brandIcon, iconToShow);
  }

  /* 降雨時段分析 */
  function analyzeRain(report) {
    var slots = report.slots || [];
    var highSlots = [];
    var midSlots = [];

    for (var i = 0; i < slots.length; i++) {
      var s = slots[i];
      var pop = s.pop !== null ? s.pop : 0;
      var mm = s.rainMm !== null ? s.rainMm : 0;
      if (pop >= 40 || mm >= 0.5) {
        highSlots.push(s);
      } else if (pop >= 30 || mm >= 0.2) {
        midSlots.push(s);
      }
    }

    var windows = report.isHourly ? mergeHourlyWindows(highSlots) : highSlots.map(function (s) {
      return {
        label: s.label,
        minPop: s.pop,
        maxPop: s.pop,
        totalMm: s.rainMm,
        weather: s.weatherText
      };
    });

    var next6Text = "";
    if (report.isHourly) {
      var next6MaxPop = 0;
      var next6RainHour = null;
      for (var j = 0; j < slots.length; j++) {
        var sl = slots[j];
        if (sl.startHour >= report.currentHour && sl.startHour < report.currentHour + 6) {
          if (sl.pop > next6MaxPop) {
            next6MaxPop = sl.pop;
          }
          if (next6RainHour === null && (sl.pop >= 40 || (sl.rainMm !== null && sl.rainMm >= 0.5))) {
            next6RainHour = sl.startHour;
          }
        }
      }
      next6Text = next6RainHour !== null
        ? "未來 6 小時提醒：預計自 " + pad2(next6RainHour) + ":00 起降雨機率升高（最高 " + next6MaxPop + "%），外出請先備雨具。"
        : "未來 6 小時提醒：近期降雨機率最高約 " + next6MaxPop + "%，暫無明顯降雨跡象。";
    } else {
      next6Text = "目前使用氣象署分時段預報，短時雨區移動可搭配下方即時雷達圖觀察。";
    }

    var hasMidRain = midSlots.length > 0 || (report.maxPop !== null && report.maxPop >= 30);
    var lead = "";
    var shortKpi = "";

    if (windows.length > 0) {
      shortKpi = "最高 " + report.maxPop + "%（留意 " + windows[0].label + "）";
      lead = "今天有明顯降雨機率，建議避開或於下列時段攜帶雨具：";
    } else if (hasMidRain) {
      shortKpi = "最高 " + report.maxPop + "%（局部零星雨）";
      lead = "今天沒有高機率降雨時段，但部分時段降雨機率達 30% 以上，長時間在外可備折疊傘。";
    } else {
      shortKpi = "最高 " + (report.maxPop !== null ? report.maxPop : 0) + "%（降雨機率低）";
      lead = "今天各時段降雨機率偏低，暫時不需特別攜帶雨具；若雲量變厚可再看下方雷達圖。";
    }

    return {
      windows: windows,
      hasMidRain: hasMidRain,
      lead: lead,
      shortKpi: shortKpi,
      next6Text: next6Text
    };
  }

  function mergeHourlyWindows(rainSlots) {
    if (rainSlots.length === 0) {
      return [];
    }
    var groups = [];
    var current = null;
    for (var i = 0; i < rainSlots.length; i++) {
      var s = rainSlots[i];
      if (!current || s.startHour !== current.lastHour + 1) {
        if (current) {
          groups.push(finalizeGroup(current));
        }
        current = {
          startHour: s.startHour,
          lastHour: s.startHour,
          minPop: s.pop,
          maxPop: s.pop,
          totalMm: s.rainMm || 0,
          weather: s.weatherText
        };
      } else {
        current.lastHour = s.startHour;
        if (s.pop < current.minPop) {
          current.minPop = s.pop;
        }
        if (s.pop > current.maxPop) {
          current.maxPop = s.pop;
        }
        current.totalMm += s.rainMm || 0;
      }
    }
    if (current) {
      groups.push(finalizeGroup(current));
    }
    return groups;
  }

  function finalizeGroup(g) {
    return {
      label: pad2(g.startHour) + ":00 至 " + pad2((g.lastHour + 1) % 24) + ":00",
      minPop: g.minPop,
      maxPop: g.maxPop,
      totalMm: Math.round(g.totalMm * 10) / 10,
      weather: g.weather
    };
  }

  /* 依個人冷熱門檻動態計算穿搭圖示與裝備清單 */
  function buildOutfitAdvice(report) {
    var coldT = state.profile.coldThreshold;
    var hotT = state.profile.hotThreshold;
    var midSpan = Math.max(4, hotT - coldT);
    var coolT = coldT + Math.round(midSpan * 0.45);

    var baseMax = report.maxFeelsLike !== null ? report.maxFeelsLike : report.maxTemp;
    var rawMax = report.maxTemp !== null ? report.maxTemp : baseMax;
    var rawMin = report.minTemp !== null ? report.minTemp : report.minFeelsLike;
    var swing = rawMax !== null && rawMin !== null ? round1(rawMax - rawMin) : 0;
    var pop = report.maxPop !== null ? report.maxPop : 0;
    var rainMm = report.totalRainMm !== null ? report.totalRainMm : 0;

    var hasRain = pop >= 40 || rainMm >= 0.5;
    var rainOffset = (hasRain && state.profile.rainChill) ? -1.5 : 0;
    var effectiveTemp = baseMax !== null ? round1(baseMax + rainOffset) : null;
    var rainChillNote = (hasRain && state.profile.rainChill)
      ? "（今日有降雨機會，已依您的雨天濕冷體感提早加強保暖）"
      : "";

    var gear = [];
    var topIcon = "longsleeve";
    var topTag = "";
    var topText = "";

    if (effectiveTemp === null) {
      topTag = "彈性穿搭";
      topText = "目前無完整溫度資料，請依體感調整衣物。";
    } else if (effectiveTemp <= coldT - 3) {
      topIcon = "coat";
      topTag = "厚羽絨＋發熱衣";
      topText = "今日體感明顯低於您的寒冷界線（" + coldT + "°C）" + rainChillNote + "，建議穿發熱衣搭配厚毛衣，外穿羽絨外套或防風厚大衣，並注意頸部保暖。";
      gear.push("保暖外套或羽絨衣", "圍巾或暖暖包");
    } else if (effectiveTemp <= coldT) {
      topIcon = "coat";
      topTag = "保暖長袖＋厚外套";
      topText = "今日體感已達您的寒冷門檻（" + coldT + "°C 以下）" + rainChillNote + "，建議穿保暖長袖或針織毛衣，搭配防風厚外套與長褲。";
      gear.push("防風保暖外套");
    } else if (effectiveTemp <= coolT) {
      topIcon = "longsleeve";
      topTag = "薄長袖＋輕薄外套";
      topText = "氣溫落在您舒適偏涼的區間" + rainChillNote + "，建議穿薄長袖、襯衫或大學上衣，外搭薄夾克或防潑水薄外套。";
      gear.push("薄長袖或輕薄外套");
    } else if (effectiveTemp < hotT) {
      topIcon = "longsleeve";
      topTag = "短袖或薄長袖";
      topText = "白天接近溫暖但尚未超過您的炎熱門檻（" + hotT + "°C）" + rainChillNote + "，建議以透氣短袖或薄長袖為主，進出冷氣房或傍晚再加薄外套。";
      gear.push("輕便薄外套");
    } else if (effectiveTemp < hotT + 4) {
      topIcon = "tshirt";
      topTag = "透氣短袖";
      topText = "今日體感已達您的炎熱界線（" + hotT + "°C 以上），建議穿吸濕排汗的短袖棉質上衣與輕便下著。";
      gear.push("透氣短袖", "隨身飲水");
    } else {
      topIcon = "tshirt";
      topTag = "寬鬆涼爽短袖";
      topText = "今日體感大幅超過您的炎熱界線（" + hotT + "°C），建議穿寬鬆淺色排汗短袖並隨時補充水分。";
      gear.push("透氣短袖", "隨身飲水");
    }

    var layerIcon = "jacket";
    var layerTag = "";
    var layerText = "";
    if (swing >= 8) {
      layerTag = "日夜溫差大（" + swing + "°C）";
      layerText = "早晚低溫 " + rawMin + "°C、白天高溫 " + rawMax + "°C，建議洋蔥式穿搭，早出晚歸務必多帶一件外套。";
      if (gear.indexOf("保暖外套或羽絨衣") === -1 && gear.indexOf("防風保暖外套") === -1 && gear.indexOf("輕便薄外套") === -1) {
        gear.push("早晚備用外套");
      }
    } else if (swing >= 5) {
      layerTag = "早晚略涼（溫差 " + swing + "°C）";
      layerText = "白天與夜晚略有溫差，傍晚外出或騎車建議加件防風薄外套。";
    } else {
      layerTag = "全日溫差小（" + swing + "°C）";
      layerText = "今天溫度變化平穩，照主要氣溫穿著即可，不需頻繁穿脫。";
    }

    var rainIcon = "no-rain";
    var rainTag = "";
    var rainText = "";
    if (pop >= 70 || rainMm >= 5) {
      rainIcon = "umbrella";
      rainTag = "務必帶傘與防水鞋";
      rainText = "今日降雨機率高（最高 " + pop + "%），請攜帶耐風雨傘或雨衣，改穿防水或防滑鞋款。";
      gear.push("耐風雨傘或雨衣", "防水防滑鞋");
    } else if (pop >= 40 || rainMm >= 1) {
      rainIcon = "umbrella";
      rainTag = "建議攜帶折疊傘";
      rainText = "今日部分時段容易下雨（最高 " + pop + "%），出門建議隨身帶把折疊傘，穿防潑水外層更安心。";
      gear.push("折疊傘");
    } else if (pop >= 30) {
      rainIcon = "umbrella";
      rainTag = "可備輕便小傘";
      rainText = "降雨機率中等偏低（最高 " + pop + "%），長時間在外可順手放一把輕量折疊傘在包包裡。";
      gear.push("備用輕量折疊傘");
    } else {
      rainIcon = "no-rain";
      rainTag = "暫時不需帶傘";
      rainText = "今日降雨機率偏低（最高 " + pop + "%），穿日常舒適鞋款出門即可。";
    }

    var extraIcon = "sun-hat";
    var extraTag = "";
    var extraText = "";
    if (report.uvMax !== null && report.uvMax >= 6) {
      extraIcon = "sun-hat";
      extraTag = report.uvMax >= 8 ? "紫外線過量（" + report.uvMax + "）" : "紫外線偏高（" + report.uvMax + "）";
      extraText = "中午時段日照強烈，戶外活動建議擦防曬品、戴帽子或撐陽傘。";
      gear.push("防曬乳或遮陽帽");
    } else if (report.maxWindKmh !== null && report.maxWindKmh >= 25) {
      extraIcon = "wind";
      extraTag = "陣風較明顯（" + report.maxWindKmh + " km/h）";
      extraText = "今日風勢較強，騎車或海邊活動建議穿防風外層，持傘留意強風。";
      gear.push("防風外層");
    } else {
      extraIcon = "wind";
      extraTag = "紫外線與風力平緩";
      extraText = "今日風力與紫外線大致溫和，依個人習慣準備隨身小物即可。";
    }

    return {
      shortOutfit: topTag,
      topIcon: topIcon,
      topTag: topTag,
      topText: topText,
      layerIcon: layerIcon,
      layerTag: layerTag,
      layerText: layerText,
      rainIcon: rainIcon,
      rainTag: rainTag,
      rainText: rainText,
      extraIcon: extraIcon,
      extraTag: extraTag,
      extraText: extraText,
      gear: gear
    };
  }

  /* 依個人冷熱門檻判斷當下冷熱直覺結論 */
  function evaluateColdHot(report) {
    var coldT = state.profile.coldThreshold;
    var hotT = state.profile.hotThreshold;
    var feelNow = report.currentFeelsLike !== null ? report.currentFeelsLike : report.currentTemp;
    var pop = report.maxPop !== null ? report.maxPop : 0;
    var rainBonus = (state.profile.rainChill && pop >= 40) ? -1.5 : 0;

    if (feelNow === null) {
      return {
        label: "請查看氣溫",
        tone: "",
        icon: "thermometer-mild",
        sub: "暫無即時體感數值"
      };
    }

    var eff = round1(feelNow + rainBonus);
    var rangePart = (report.minTemp !== null && report.maxTemp !== null)
      ? "｜今日 " + report.minTemp + "°C ～ " + report.maxTemp + "°C"
      : "";
    var subText = "目前體感 " + feelNow + "°C" + rangePart;

    if (eff <= coldT - 3) {
      return { label: "相當寒冷，務必保暖", tone: "is-alert", icon: "thermometer-cold", sub: subText };
    }
    if (eff <= coldT) {
      return { label: "偏冷，注意保暖", tone: "is-warn", icon: "thermometer-cold", sub: subText };
    }
    if (eff < hotT - 2) {
      return { label: "涼爽舒適", tone: "is-ok", icon: "thermometer-mild", sub: subText };
    }
    if (eff < hotT) {
      return { label: "溫暖舒適", tone: "is-ok", icon: "thermometer-mild", sub: subText };
    }
    if (eff < hotT + 4) {
      return { label: "偏熱，注意透氣", tone: "is-warn", icon: "thermometer-hot", sub: subText };
    }
    return { label: "炎熱，注意防暑補水", tone: "is-alert", icon: "thermometer-hot", sub: subText };
  }

  /* 整體畫面渲染 */
  function renderReport(report) {
    var rainInfo = analyzeRain(report);
    var outfit = buildOutfitAdvice(report);
    var thermal = evaluateColdHot(report);
    applyWeatherTheme(report);
    updateLocationBadge();

    el.heroLocation.textContent = report.locationLabel;

    // 一句話直覺大標題（直接講：冷熱＋會不會下雨＋要不要帶傘）
    var rainShort = rainInfo.windows.length > 0
      ? "今天會下雨（" + rainInfo.windows[0].label + "）"
      : (rainInfo.hasMidRain ? "局部零星雨，建議備傘" : "今天不太會下雨，不用帶傘");
    el.heroTitle.textContent = thermal.label + "，" + rainShort;

    var humPart = report.currentHumidity !== null ? "、濕度 " + report.currentHumidity + "%" : "";
    el.summaryText.textContent =
      "目前「" + report.currentWeatherText + "」" + humPart +
      "，建議以「" + outfit.topTag + "」出門，" + outfit.rainTag + "。";

    el.kpiNowTemp.textContent = report.currentTemp !== null ? report.currentTemp + "°C" : "--";
    el.kpiNowDesc.textContent = report.currentWeatherText;

    // 四大直覺重點卡
    window.WeatherIcons.renderOutfit(el.glanceIconTemp, thermal.icon);
    el.glanceTempAnswer.textContent = thermal.label;
    el.glanceTempAnswer.className = "glance-answer" + (thermal.tone ? " " + thermal.tone : "");
    el.glanceTempSub.textContent = thermal.sub;

    var willRain = rainInfo.windows.length > 0;
    window.WeatherIcons.renderOutfit(el.glanceIconRain, willRain || rainInfo.hasMidRain ? "rain-check" : "no-rain");
    if (willRain) {
      el.glanceRainAnswer.textContent = "今天會下雨";
      el.glanceRainAnswer.className = "glance-answer is-alert";
      el.glanceRainSub.textContent = "留意 " + rainInfo.windows[0].label + "（最高 " + report.maxPop + "%）";
    } else if (rainInfo.hasMidRain) {
      el.glanceRainAnswer.textContent = "局部零星雨";
      el.glanceRainAnswer.className = "glance-answer is-warn";
      el.glanceRainSub.textContent = "降雨機率最高 " + report.maxPop + "%，偶有短暫小雨";
    } else {
      el.glanceRainAnswer.textContent = "不太會下雨";
      el.glanceRainAnswer.className = "glance-answer is-ok";
      el.glanceRainSub.textContent = "今日降雨機率最高 " + (report.maxPop !== null ? report.maxPop : 0) + "%";
    }

    window.WeatherIcons.renderOutfit(el.glanceIconOutfit, outfit.topIcon);
    el.glanceOutfitAnswer.textContent = outfit.topTag;
    el.glanceOutfitAnswer.className = "glance-answer";
    el.glanceOutfitSub.textContent = outfit.layerTag;

    window.WeatherIcons.renderOutfit(el.glanceIconGear, outfit.rainIcon);
    var popVal = report.maxPop !== null ? report.maxPop : 0;
    if (popVal >= 70 || (report.totalRainMm !== null && report.totalRainMm >= 5)) {
      el.glanceGearAnswer.textContent = "務必攜帶雨具";
      el.glanceGearAnswer.className = "glance-answer is-alert";
      el.glanceGearSub.textContent = "建議帶耐風雨傘或雨衣、穿防水鞋";
    } else if (popVal >= 40 || (report.totalRainMm !== null && report.totalRainMm >= 1)) {
      el.glanceGearAnswer.textContent = "建議帶折疊傘";
      el.glanceGearAnswer.className = "glance-answer is-warn";
      el.glanceGearSub.textContent = "有降雨時段，隨身帶傘最安心";
    } else if (popVal >= 30) {
      el.glanceGearAnswer.textContent = "可備輕便小傘";
      el.glanceGearAnswer.className = "glance-answer is-warn";
      el.glanceGearSub.textContent = "長時間在外可順手帶一把小傘";
    } else {
      el.glanceGearAnswer.textContent = "不用帶雨具";
      el.glanceGearAnswer.className = "glance-answer is-ok";
      el.glanceGearSub.textContent = "暫時不需帶傘，穿一般鞋款即可";
    }

    // 環境細節抽屜
    el.detailSun.textContent = (report.sunrise && report.sunset)
      ? report.sunrise + " ／ " + report.sunset
      : "未提供";
    el.detailUv.textContent = report.uvMax !== null ? "最高 " + report.uvMax : "未提供";
    el.detailWind.textContent = report.maxWindKmh !== null ? "每小時 " + report.maxWindKmh + " 公里" : "未提供";
    el.detailRainSum.textContent = report.totalRainMm !== null ? report.totalRainMm + " 毫米" : "未提供";

    // 降雨文字重點
    el.rainLead.textContent = rainInfo.lead;
    clearChildren(el.rainWindows);
    if (rainInfo.windows.length > 0) {
      for (var i = 0; i < rainInfo.windows.length; i++) {
        var w = rainInfo.windows[i];
        var li = document.createElement("li");
        var popRange = w.minPop === w.maxPop
          ? "降雨機率 " + w.maxPop + "%"
          : "降雨機率 " + w.minPop + "% 至 " + w.maxPop + "%";
        var mmPart = w.totalMm !== null && w.totalMm > 0 ? "，累積約 " + w.totalMm + " 毫米" : "";
        li.textContent = w.label + "：" + popRange + mmPart + "（" + w.weather + "）";
        el.rainWindows.appendChild(li);
      }
      el.rainWindows.hidden = false;
    } else {
      el.rainWindows.hidden = true;
    }
    el.rainNext6.textContent = rainInfo.next6Text;

    // 互動逐時時間軸與表格
    renderHourlyViews(report);

    // 互動穿搭圖示卡與裝備清單
    renderOutfitSection(report);

    // 未來 3 天／5 天預報與每日穿搭
    renderFutureDays(report);
  }

  function formatShortDateWithWeekday(dateStr) {
    var parts = String(dateStr || "").split("-");
    if (parts.length !== 3) {
      return dateStr;
    }
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10);
    var d = parseInt(parts[2], 10);
    var dt = new Date(y, m - 1, d);
    var weekNames = ["日", "一", "二", "三", "四", "五", "六"];
    return m + "/" + d + "（" + weekNames[dt.getDay()] + "）";
  }

  function getRelativeDayLabel(offset) {
    if (offset === 1) {
      return "明天";
    }
    if (offset === 2) {
      return "後天";
    }
    return "第 " + offset + " 天";
  }

  function getDayThermalLabel(dayObj) {
    var coldT = state.profile.coldThreshold;
    var hotT = state.profile.hotThreshold;
    var feelMax = dayObj.maxFeelsLike !== null ? dayObj.maxFeelsLike : dayObj.maxTemp;
    if (feelMax === null) {
      return "參考氣溫";
    }
    var rainBonus = (state.profile.rainChill && dayObj.maxPop >= 40) ? -1.5 : 0;
    var eff = feelMax + rainBonus;
    if (eff <= coldT - 3) {
      return "相當寒冷";
    }
    if (eff <= coldT) {
      return "偏冷保暖";
    }
    if (eff < hotT - 2) {
      return "涼爽舒適";
    }
    if (eff < hotT) {
      return "溫暖舒適";
    }
    if (eff < hotT + 4) {
      return "偏熱透氣";
    }
    return "炎熱防暑";
  }

  function getShortRainGearTag(pop, rainMm) {
    if (pop >= 70 || (rainMm !== null && rainMm >= 5)) {
      return "務必帶傘";
    }
    if (pop >= 40 || (rainMm !== null && rainMm >= 1)) {
      return "帶折疊傘";
    }
    if (pop >= 30) {
      return "可備小傘";
    }
    return "不用帶傘";
  }

  function renderFutureDays(report) {
    if (!el.daysGrid) {
      return;
    }
    var allFuture = Array.isArray(report.futureDays) ? report.futureDays : [];
    var limit = state.forecastDaysCount;
    var days = allFuture.slice(0, limit);

    clearChildren(el.daysGrid);
    el.daysGrid.classList.toggle("is-five", limit === 5 && days.length > 3);

    if (days.length === 0) {
      el.forecastDaysNote.textContent =
        "目前資料來源未提供未來多日預報（例如氣象署 36 小時預報僅含明日前時段），切換回預設 Open-Meteo 公開氣象資料即可查看完整未來 5 天預測與穿搭。";
      el.forecastDaysNote.hidden = false;
      el.dayDetailCard.hidden = true;
      return;
    }

    if (days.length < limit) {
      el.forecastDaysNote.textContent =
        "目前資料來源僅提供未來 " + days.length + " 天預報；若需完整未來 5 天預測，可切換回預設 Open-Meteo 公開氣象資料。";
      el.forecastDaysNote.hidden = false;
    } else {
      el.forecastDaysNote.hidden = true;
    }

    if (state.selectedFutureIndex >= days.length) {
      state.selectedFutureIndex = 0;
    }

    for (var i = 0; i < days.length; i++) {
      (function (idx, day) {
        var outfit = buildOutfitAdvice(day);
        var thermalText = getDayThermalLabel(day);
        var gearShort = getShortRainGearTag(day.maxPop || 0, day.totalRainMm);

        var card = document.createElement("button");
        card.type = "button";
        card.className = "day-card";
        card.setAttribute("aria-pressed", idx === state.selectedFutureIndex ? "true" : "false");

        var topRow = document.createElement("div");
        topRow.className = "day-card__top";

        var dateSpan = document.createElement("span");
        dateSpan.className = "day-card__date";
        dateSpan.textContent = day.dateLabel;
        topRow.appendChild(dateSpan);

        var relSpan = document.createElement("span");
        relSpan.className = "day-card__rel";
        relSpan.textContent = day.relLabel;
        topRow.appendChild(relSpan);
        card.appendChild(topRow);

        var wxRow = document.createElement("div");
        wxRow.className = "day-card__weather";

        var iconSpan = document.createElement("span");
        iconSpan.className = "day-card__icon";
        iconSpan.setAttribute("aria-hidden", "true");
        window.WeatherIcons.renderWeather(iconSpan, day.iconType);
        wxRow.appendChild(iconSpan);

        var tempWrap = document.createElement("div");
        var tempSpan = document.createElement("span");
        tempSpan.className = "day-card__temp";
        tempSpan.textContent = (day.minTemp !== null && day.maxTemp !== null)
          ? Math.round(day.minTemp) + "° ～ " + Math.round(day.maxTemp) + "°C"
          : "--";
        tempWrap.appendChild(tempSpan);

        var wxText = document.createElement("span");
        wxText.className = "day-card__wxtext";
        wxText.textContent = day.weatherText;
        tempWrap.appendChild(wxText);
        wxRow.appendChild(tempWrap);
        card.appendChild(wxRow);

        var badges = document.createElement("div");
        badges.className = "day-card__badges";

        var tBadge = document.createElement("span");
        tBadge.className = "day-badge day-badge--thermal";
        tBadge.textContent = thermalText;
        badges.appendChild(tBadge);

        var popVal = day.maxPop !== null ? day.maxPop : 0;
        var popBadge = document.createElement("span");
        popBadge.className = "day-badge " + (popVal >= 60 ? "pop-high" : (popVal >= 30 ? "pop-mid" : "pop-low"));
        popBadge.textContent = "降雨 " + popVal + "%";
        badges.appendChild(popBadge);
        card.appendChild(badges);

        var outfitBox = document.createElement("div");
        outfitBox.className = "day-card__outfit";

        var outfitStrong = document.createElement("strong");
        outfitStrong.textContent = outfit.topTag;
        outfitBox.appendChild(outfitStrong);

        var gearLine = document.createElement("span");
        gearLine.textContent = gearShort + "｜" + outfit.layerTag;
        outfitBox.appendChild(gearLine);
        card.appendChild(outfitBox);

        card.addEventListener("click", function () {
          state.selectedFutureIndex = idx;
          var allCards = el.daysGrid.querySelectorAll(".day-card");
          for (var c = 0; c < allCards.length; c++) {
            allCards[c].setAttribute("aria-pressed", c === idx ? "true" : "false");
          }
          renderDayDetail(day);
        });

        el.daysGrid.appendChild(card);
      })(i, days[i]);
    }

    renderDayDetail(days[state.selectedFutureIndex]);
  }

  function renderDayDetail(day) {
    if (!day || !el.dayDetailCard) {
      return;
    }
    var outfit = buildOutfitAdvice(day);
    var thermalText = getDayThermalLabel(day);

    window.WeatherIcons.renderWeather(el.dayDetailIcon, day.iconType);
    el.dayDetailTitle.textContent =
      day.relLabel + " " + day.dateLabel + "｜" + day.weatherText + "（" + thermalText + "）";

    var metricParts = [];
    if (day.minTemp !== null && day.maxTemp !== null) {
      metricParts.push("氣溫 " + day.minTemp + "°C ～ " + day.maxTemp + "°C");
    }
    if (day.minFeelsLike !== null && day.maxFeelsLike !== null) {
      metricParts.push("體感 " + day.minFeelsLike + "°C ～ " + day.maxFeelsLike + "°C");
    }
    if (day.maxPop !== null) {
      metricParts.push("最高降雨機率 " + day.maxPop + "%");
    }
    if (day.totalRainMm !== null && day.totalRainMm > 0) {
      metricParts.push("預估累積雨量 " + day.totalRainMm + " 毫米");
    }
    el.dayDetailMetrics.textContent = metricParts.join(" ｜ ");

    window.WeatherIcons.renderOutfit(el.dayIconTop, outfit.topIcon);
    window.WeatherIcons.renderOutfit(el.dayIconLayer, outfit.layerIcon);
    window.WeatherIcons.renderOutfit(el.dayIconRain, outfit.rainIcon);
    window.WeatherIcons.renderOutfit(el.dayIconExtra, outfit.extraIcon);

    el.dayAdviceTop.textContent = outfit.topText;
    el.dayAdviceLayer.textContent = outfit.layerText;
    el.dayAdviceRain.textContent = outfit.rainText;
    el.dayAdviceExtra.textContent = outfit.extraText;

    el.dayDetailCard.hidden = false;
  }

  function renderHourlyViews(report) {
    var slots = report.slots || [];
    var visibleSlots = [];
    if (report.isHourly && !state.showAllHours) {
      for (var i = 0; i < slots.length; i++) {
        if (slots[i].startHour >= report.currentHour) {
          visibleSlots.push(slots[i]);
        }
      }
      if (visibleSlots.length === 0) {
        visibleSlots = slots;
      }
    } else {
      visibleSlots = slots;
    }

    el.btnToggleHours.hidden = !report.isHourly;
    clearChildren(el.hourlyStrip);

    // 預設選中目前小時或第一張卡片
    var defaultIdx = 0;
    for (var k = 0; k < visibleSlots.length; k++) {
      if (visibleSlots[k].isCurrent) {
        defaultIdx = k;
        break;
      }
    }
    state.selectedSlotIndex = defaultIdx;

    for (var idx = 0; idx < visibleSlots.length; idx++) {
      (function (slotIndex, s) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "hour-card" + (s.isCurrent ? " is-now" : "");
        btn.setAttribute("aria-pressed", slotIndex === state.selectedSlotIndex ? "true" : "false");

        var timeSpan = document.createElement("span");
        timeSpan.className = "hour-card__time";
        timeSpan.textContent = s.isCurrent ? s.shortTime + " 現在" : s.shortTime;
        btn.appendChild(timeSpan);

        var iconWrap = document.createElement("span");
        iconWrap.className = "hour-card__icon";
        iconWrap.setAttribute("aria-hidden", "true");
        window.WeatherIcons.renderWeather(iconWrap, s.iconType);
        btn.appendChild(iconWrap);

        var tempSpan = document.createElement("span");
        tempSpan.className = "hour-card__temp";
        tempSpan.textContent = s.temp !== null ? s.temp + "°C" : "--";
        btn.appendChild(tempSpan);

        var popVal = s.pop !== null ? s.pop : 0;
        var popSpan = document.createElement("span");
        popSpan.className = "hour-card__pop " + (popVal >= 60 ? "pop-high" : (popVal >= 30 ? "pop-mid" : "pop-low"));
        popSpan.textContent = "降雨 " + popVal + "%";
        btn.appendChild(popSpan);

        var meter = document.createElement("span");
        meter.className = "hour-card__meter";
        meter.setAttribute("aria-hidden", "true");
        var fill = document.createElement("span");
        fill.className = "hour-card__meter-fill " + getFillClass(popVal);
        meter.appendChild(fill);
        btn.appendChild(meter);

        btn.addEventListener("click", function () {
          state.selectedSlotIndex = slotIndex;
          var allCards = el.hourlyStrip.querySelectorAll(".hour-card");
          for (var c = 0; c < allCards.length; c++) {
            allCards[c].setAttribute("aria-pressed", c === slotIndex ? "true" : "false");
          }
          renderSlotDetail(s);
        });

        el.hourlyStrip.appendChild(btn);
      })(idx, visibleSlots[idx]);
    }

    if (visibleSlots.length > 0) {
      renderSlotDetail(visibleSlots[state.selectedSlotIndex]);
    }

    // 同步更新可展開的文字明細表
    el.hourlyCaption.textContent = report.locationLabel + " 逐時預報明細（" + report.sourceName + "）";
    clearChildren(el.hourlyTbody);
    for (var j = 0; j < visibleSlots.length; j++) {
      var sl = visibleSlots[j];
      var tr = document.createElement("tr");
      if (sl.isCurrent) {
        tr.className = "wx-row-now";
      }
      appendTd(tr, sl.label + (sl.isCurrent ? "（目前）" : ""));
      appendTd(tr, sl.weatherText);
      appendTd(tr, sl.temp !== null ? sl.temp + "°C" : "--");
      appendTd(tr, sl.feelsLike !== null ? sl.feelsLike + "°C" : "--");
      appendTd(tr, sl.pop !== null ? sl.pop + "%" : "--");
      appendTd(tr, sl.rainMm !== null ? sl.rainMm + " 毫米" : "未提供");
      var lvl = sl.pop >= 60 ? "高降雨機率" : (sl.pop >= 30 ? "中降雨機率" : "低降雨機率");
      appendTd(tr, lvl);
      el.hourlyTbody.appendChild(tr);
    }
  }

  function renderSlotDetail(slot) {
    window.WeatherIcons.renderWeather(el.slotDetailIcon, slot.iconType);
    el.slotDetailTitle.textContent = slot.label + "｜" + slot.weatherText;

    var parts = [];
    if (slot.temp !== null) {
      parts.push("氣溫 " + slot.temp + "°C");
    }
    if (slot.feelsLike !== null) {
      parts.push("體感 " + slot.feelsLike + "°C");
    }
    if (slot.pop !== null) {
      parts.push("降雨機率 " + slot.pop + "%");
    }
    if (slot.rainMm !== null) {
      parts.push("預估雨量 " + slot.rainMm + " 毫米");
    }
    if (slot.humidity !== null) {
      parts.push("濕度 " + slot.humidity + "%");
    }
    el.slotDetailMetrics.textContent = parts.join(" ｜ ");

    var tips = [];
    if (slot.pop >= 60 || (slot.rainMm !== null && slot.rainMm >= 2)) {
      tips.push("此時段降雨機率偏高，外出建議帶雨傘或雨衣並注意路面濕滑");
    } else if (slot.pop >= 35) {
      tips.push("此時段有局部降雨機會，出門建議隨身備把折疊傘");
    } else {
      tips.push("此時段降雨機率低，適合一般外出或通勤");
    }

    var tVal = slot.feelsLike !== null ? slot.feelsLike : slot.temp;
    if (tVal !== null) {
      var slotRainOffset = (state.profile.rainChill && (slot.pop >= 40 || (slot.rainMm !== null && slot.rainMm >= 0.5))) ? -1.5 : 0;
      var effSlot = tVal + slotRainOffset;
      if (effSlot <= state.profile.coldThreshold) {
        tips.push("體感低於您的寒冷界線（" + state.profile.coldThreshold + "°C），建議穿上保暖厚外套");
      } else if (effSlot < state.profile.hotThreshold) {
        tips.push("體感在您的舒適微涼區間，搭一件輕薄外套剛剛好");
      } else {
        tips.push("體感已達您的炎熱界線（" + state.profile.hotThreshold + "°C），建議穿透氣短袖並補充水分");
      }
    }
    el.slotDetailAdvice.textContent = "這個時段出門建議：" + tips.join("；") + "。";
  }

  function renderOutfitSection(report) {
    var outfit = buildOutfitAdvice(report);

    window.WeatherIcons.renderOutfit(el.iconOutfitTop, outfit.topIcon);
    window.WeatherIcons.renderOutfit(el.iconOutfitLayer, outfit.layerIcon);
    window.WeatherIcons.renderOutfit(el.iconOutfitRain, outfit.rainIcon);
    window.WeatherIcons.renderOutfit(el.iconOutfitExtra, outfit.extraIcon);

    el.tagOutfitTop.textContent = outfit.topTag;
    el.outfitTop.textContent = outfit.topText;

    el.tagOutfitLayer.textContent = outfit.layerTag;
    el.outfitLayer.textContent = outfit.layerText;

    el.tagOutfitRain.textContent = outfit.rainTag;
    el.outfitRain.textContent = outfit.rainText;

    el.tagOutfitExtra.textContent = outfit.extraTag;
    el.outfitExtra.textContent = outfit.extraText;

    renderGearChecklist(outfit.gear);
  }

  function renderGearChecklist(gearList) {
    clearChildren(el.checklistItems);
    if (!gearList || gearList.length === 0) {
      el.checklistProgress.textContent = "今日無特別必備裝備";
      return;
    }

    for (var i = 0; i < gearList.length; i++) {
      (function (itemName) {
        var isChecked = Boolean(state.checkedGear[itemName]);
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "check-chip";
        btn.setAttribute("aria-pressed", isChecked ? "true" : "false");

        var mark = document.createElement("span");
        mark.className = "check-chip__mark";
        mark.setAttribute("aria-hidden", "true");
        mark.textContent = isChecked ? "✓" : "";
        btn.appendChild(mark);

        var label = document.createElement("span");
        label.textContent = itemName;
        btn.appendChild(label);

        btn.addEventListener("click", function () {
          state.checkedGear[itemName] = !state.checkedGear[itemName];
          renderGearChecklist(gearList);
        });

        el.checklistItems.appendChild(btn);
      })(gearList[i]);
    }

    var doneCount = 0;
    for (var j = 0; j < gearList.length; j++) {
      if (state.checkedGear[gearList[j]]) {
        doneCount++;
      }
    }
    el.checklistProgress.textContent = "已準備 " + doneCount + " / " + gearList.length + " 項";
  }

  function getFillClass(pop) {
    if (pop >= 80) {
      return "fill-100";
    }
    if (pop >= 60) {
      return "fill-80";
    }
    if (pop >= 40) {
      return "fill-60";
    }
    if (pop >= 25) {
      return "fill-40";
    }
    if (pop >= 10) {
      return "fill-20";
    }
    return "fill-0";
  }

  function appendTd(tr, text) {
    var td = document.createElement("td");
    td.textContent = text;
    tr.appendChild(td);
  }

  function wmoToIcon(code, hour) {
    var isNight = hour >= 18 || hour < 6;
    if (code === 0 || code === 1) {
      return isNight ? "night" : "sunny";
    }
    if (code === 2) {
      return isNight ? "cloudy" : "partly-cloudy";
    }
    if (code === 3) {
      return "cloudy";
    }
    if (code === 45 || code === 48) {
      return "fog";
    }
    if (code === 95 || code === 96 || code === 99) {
      return "storm";
    }
    if (code === 65 || code === 82) {
      return "heavy-rain";
    }
    if (code >= 51 && code <= 86) {
      return "rainy";
    }
    return isNight ? "night" : "partly-cloudy";
  }

  function textToIcon(wxText, hour) {
    var t = String(wxText || "");
    if (t.indexOf("雷") !== -1) {
      return "storm";
    }
    if (t.indexOf("大雨") !== -1 || t.indexOf("豪雨") !== -1) {
      return "heavy-rain";
    }
    if (t.indexOf("雨") !== -1) {
      return "rainy";
    }
    if (t.indexOf("霧") !== -1) {
      return "fog";
    }
    if (t.indexOf("陰") !== -1) {
      return "cloudy";
    }
    if (t.indexOf("多雲") !== -1) {
      return (hour >= 18 || hour < 6) ? "cloudy" : "partly-cloudy";
    }
    return (hour >= 18 || hour < 6) ? "night" : "sunny";
  }

  function wmoToText(code) {
    var map = {
      0: "晴朗",
      1: "大致晴朗",
      2: "多雲時晴",
      3: "陰天",
      45: "有霧",
      48: "濃霧",
      51: "微細毛毛雨",
      53: "毛毛雨",
      55: "較密毛毛雨",
      56: "凍毛毛雨",
      57: "強凍毛毛雨",
      61: "小雨",
      63: "中雨",
      65: "大雨",
      66: "凍小雨",
      67: "凍大雨",
      71: "小雪",
      73: "中雪",
      75: "大雪",
      77: "米雪",
      80: "短暫陣雨",
      81: "陣雨",
      82: "局部大陣雨",
      85: "短暫陣雪",
      86: "大陣雪",
      95: "雷雨",
      96: "雷雨伴隨小冰雹",
      99: "雷雨伴隨大冰雹"
    };
    return map[code] || "多雲";
  }

  function round1(val) {
    if (val === undefined || val === null || isNaN(Number(val))) {
      return null;
    }
    return Math.round(Number(val) * 10) / 10;
  }

  function safeNumber(val) {
    if (val === undefined || val === null || isNaN(Number(val))) {
      return null;
    }
    return Math.round(Number(val));
  }

  document.addEventListener("DOMContentLoaded", init);
})();
