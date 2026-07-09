/*
 * ============================================
 * 文件名：service-worker.js
 * 功能：PWA 离线缓存服务 — 让随记在无网络时也能使用
 * 说明：
 *   - Service Worker（简称 SW）是一个在后台运行的"小助手"
 *   - 它会拦截网页的网络请求，优先使用缓存的文件
 *   - 这样即使断网，之前打开过的页面也能正常显示
 *   - 工作原理：第一次联网打开 → SW 悄悄缓存所有文件 →
 *     之后打开 → SW 直接从缓存拿文件，速度快，还能离线
 * 创建时间：2026-07-09
 * ============================================
 */

// ==================== 1. 缓存配置 ====================

/** 缓存名称（带上版本号，方便以后升级时清理旧缓存） */
var CACHE_NAME = 'suiji-v1';

/** 需要缓存的文件列表（应用的所有静态资源） */
var FILES_TO_CACHE = [
  '.',                    // 当前目录（即 index.html）
  'index.html',
  'css/style.css',
  'js/storage.js',
  'js/sidebar.js',
  'js/editor.js',
  'js/app.js',
  'manifest.json'
];

// ==================== 2. 安装阶段 ====================

/**
 * install 事件：SW 首次注册时触发
 * 在这个阶段，我们把所有需要的文件提前下载并缓存起来
 * 这就像"打包行李"——把应用需要的一切装进缓存背包里
 */
self.addEventListener('install', function (event) {
  console.log('📦 [SW] 正在安装，缓存文件...');

  // waitUntil：告诉浏览器"等我做完这些事再激活"
  // 如果缓存失败，SW 就不会激活，避免用户看到损坏的页面
  event.waitUntil(
    caches.open(CACHE_NAME)           // 打开（或创建）一个缓存空间
      .then(function (cache) {
        console.log('📦 [SW] 缓存空间已打开，添加文件...');
        return cache.addAll(FILES_TO_CACHE);  // 把所有文件加入缓存
      })
      .then(function () {
        console.log('✅ [SW] 所有文件已缓存，准备就绪');
        // skipWaiting：立即激活，不等旧 SW 退出
        return self.skipWaiting();
      })
      .catch(function (error) {
        console.error('❌ [SW] 缓存失败：', error);
      })
  );
});

// ==================== 3. 激活阶段 ====================

/**
 * activate 事件：SW 激活时触发
 * 在这里清理旧版本的缓存（如果之前有 v0 版本，就删掉）
 */
self.addEventListener('activate', function (event) {
  console.log('🚀 [SW] 已激活');

  event.waitUntil(
    caches.keys()                     // 获取所有缓存空间的名字
      .then(function (cacheNames) {
        return Promise.all(
          cacheNames.map(function (name) {
            // 删除不属于当前版本的缓存
            if (name !== CACHE_NAME) {
              console.log('🗑️ [SW] 清理旧缓存：' + name);
              return caches.delete(name);
            }
          })
        );
      })
      .then(function () {
        // clients.claim：让新的 SW 立即接管所有页面
        return self.clients.claim();
      })
  );
});

// ==================== 4. 请求拦截（核心！） ====================

/**
 * fetch 事件：每次页面发起网络请求时触发
 * 我们的策略是"缓存优先"（Cache First）：
 *   1. 先看缓存里有没有 → 有就直接返回（超快，还能离线）
 *   2. 缓存没有 → 发起网络请求 → 把结果存到缓存里 → 返回
 *   3. 网络也失败了 → 返回一个离线提示页面
 */
self.addEventListener('fetch', function (event) {
  event.respondWith(
    caches.match(event.request)       // 第一步：查缓存
      .then(function (cachedResponse) {
        if (cachedResponse) {
          // 缓存命中！直接返回
          return cachedResponse;
        }

        // 缓存没有，发起网络请求
        return fetch(event.request)
          .then(function (networkResponse) {
            // 网络请求成功，把结果存入缓存（下次就能直接用了）
            // 注意：只缓存 GET 请求，POST 等不缓存
            if (
              event.request.method === 'GET' &&
              networkResponse &&
              networkResponse.status === 200
            ) {
              var responseToCache = networkResponse.clone();  // 克隆一份（因为 response 只能读一次）
              caches.open(CACHE_NAME).then(function (cache) {
                cache.put(event.request, responseToCache);
              });
            }
            return networkResponse;
          })
          .catch(function () {
            // 网络也失败了 → 返回离线页面
            // 如果是 HTML 页面请求，返回一个提示
            if (event.request.headers.get('accept') &&
                event.request.headers.get('accept').indexOf('text/html') !== -1) {
              return caches.match('index.html');
            }
            // 其他类型请求（如 API），静默失败
            return new Response('离线状态下无法加载此资源');
          });
      })
  );
});

console.log('🟢 [SW] Service Worker 脚本已加载');
