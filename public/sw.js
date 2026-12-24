"use strict";

var CACHE_NAME = "personal-asset-cloud-shell-v3";
var SHELL_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./assets/tp.css",
  "./assets/app.css",
  "./assets/app.js",
  "./assets/icon-180.png",
  "./assets/icon-192.png",
  "./assets/icon-512.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(SHELL_ASSETS);
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) { return caches.delete(k); })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (event) {
  if (event.request.method !== "GET") return;
  var reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;
  // 會員與資料庫 API 絕不快取，一律向伺服器取得最新資料
  if (reqUrl.pathname.indexOf("/api/") === 0) return;

  event.respondWith(
    fetch(event.request).then(function (response) {
      if (response && response.status === 200 && response.type === "basic") {
        var copy = response.clone();
        caches.open(CACHE_NAME).then(function (cache) { cache.put(event.request, copy); });
      }
      return response;
    }).catch(function () {
      return caches.match(event.request).then(function (cached) {
        if (cached) return cached;
        if (event.request.mode === "navigate") return caches.match("./index.html");
      });
    })
  );
});
