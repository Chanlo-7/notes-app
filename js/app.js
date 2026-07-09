/*
 * ============================================
 * 文件名：app.js
 * 功能：应用主入口 — 初始化整个应用，协调各模块工作
 * 说明：
 *   - 这是整个应用的大脑，负责启动时的初始化流程
 *   - 它本身不处理具体功能，而是调用其他模块的函数
 *   - 类似于一个"总指挥"，告诉各个模块什么时候该做什么
 * 创建时间：2026-07-09
 * ============================================
 */

// ==================== 1. 应用初始化 ====================

/**
 * 应用的主初始化函数
 * 当浏览器加载完 HTML 后自动执行
 * 初始化顺序很重要：先初始化功能模块，再渲染界面
 */
function initApp() {
  try {
    console.log('🚀 随记 (SuiJi) 正在启动...');

    // 第一步：初始化侧边栏模块（绑定事件）
    if (typeof initSidebar === 'function') {
      initSidebar();
      console.log('✅ 侧边栏模块初始化完成');
    } else {
      console.warn('⚠️ 侧边栏模块未加载（initSidebar 函数不存在）');
    }

    // 第二步：初始化编辑区模块（绑定事件）
    if (typeof initEditor === 'function') {
      initEditor();
      console.log('✅ 编辑区模块初始化完成');
    } else {
      console.warn('⚠️ 编辑区模块未加载（initEditor 函数不存在）');
    }

    // 第三步：渲染初始界面（显示欢迎画面 + 笔记列表）
    refreshSidebar();       // 渲染分类列表和笔记列表
    showWelcomeView();      // 显示欢迎画面

    // 第四步：注册 PWA Service Worker（离线缓存功能）
    registerServiceWorker();

    console.log('🎉 随记启动完成！');
    console.log('💡 提示：按 Ctrl+N 新建笔记，按 Ctrl+S 手动保存');

  } catch (error) {
    // 最外层的错误保护：即使初始化失败，也尽量让应用保持可用
    console.error('应用初始化失败：', error);
    // 尝试显示一个用户友好的错误提示
    var app = document.getElementById('app');
    if (app) {
      app.innerHTML = '<div style="padding: 40px; text-align: center;">' +
        '<h2>😵 应用启动失败</h2>' +
        '<p>请尝试刷新页面。如果问题持续，请检查浏览器是否支持 localStorage。</p>' +
        '<p style="color: #999; font-size: 12px;">错误详情：' + error.message + '</p>' +
        '</div>';
    }
  }
}

// ==================== 2. PWA Service Worker 注册 ====================

/**
 * 注册 Service Worker（PWA 离线缓存的核心）
 *
 * Service Worker 是什么？
 *   它是浏览器在后台运行的一个"小助手脚本"。
 *   它会拦截网页的所有网络请求，把文件缓存到本地。
 *   这样即使没有网络，应用也能正常打开和使用。
 *
 * 注册条件：必须通过 HTTP(S) 访问，不能是 file:// 协议
 * 也就是说，必须部署到服务器上（如 GitHub Pages）才能生效。
 * 本地双击打开时，注册会静默失败，不影响正常使用。
 */
function registerServiceWorker() {
  // 检查浏览器是否支持 Service Worker
  if (!('serviceWorker' in navigator)) {
    console.log('⚠️ 当前浏览器不支持 Service Worker，离线功能不可用');
    return;
  }

  // 检查是否为安全上下文（HTTPS 或 localhost）
  // file:// 协议下 Service Worker 不可用
  if (window.location.protocol === 'file:') {
    console.log('💡 本地文件模式下 PWA 不可用。部署到服务器后即可启用离线功能。');
    return;
  }

  try {
    navigator.serviceWorker.register('service-worker.js')
      .then(function (registration) {
        console.log('✅ PWA Service Worker 注册成功！');
        console.log('   📱 现在可以将此应用添加到手机主屏幕');
        console.log('   📶 离线访问功能已启用');
      })
      .catch(function (error) {
        console.warn('⚠️ Service Worker 注册失败：', error.message);
        console.log('   （不影响正常使用，只是离线功能不可用）');
      });
  } catch (error) {
    console.warn('⚠️ Service Worker 注册异常：', error.message);
  }
}

// DOMContentLoaded 事件：当浏览器完成 HTML 的加载和解析后触发
// 此时所有 DOM 元素都可用，可以安全地进行操作
// 这相当于告诉浏览器："等页面准备好了，就执行 initApp 函数"
document.addEventListener('DOMContentLoaded', function () {
  initApp();
});

// ==================== 3. 全局错误处理 ====================

/**
 * 捕获未处理的 JavaScript 错误
 * 给用户友好的提示，而不是让应用"静默失败"
 */
window.addEventListener('error', function (event) {
  console.error('发生未处理的错误：', event.error);

  // 对于严重的脚本错误，给用户一个提示
  // 但不阻止应用的正常运行（因为很多错误可能不影响核心功能）
  var errorMsg = event.error ? event.error.message : '未知错误';
  console.error('错误详情：' + errorMsg);
});

/**
 * 捕获未处理的 Promise 拒绝（异步操作的错误）
 */
window.addEventListener('unhandledrejection', function (event) {
  console.error('异步操作发生未处理的错误：', event.reason);
});
