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

    // 第三步：初始化侧边栏拖拽与折叠功能
    initSidebarResize();

    // 第四步：渲染初始界面（显示欢迎画面 + 笔记列表）
    refreshSidebar();       // 渲染分类列表和笔记列表
    showWelcomeView();      // 显示欢迎画面

    // 第五步：注册 PWA Service Worker（离线缓存功能）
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

// ==================== 2. 侧边栏拖拽与折叠 ====================

/** 侧边栏宽度的 localStorage 键名 */
var SIDEBAR_WIDTH_KEY = 'suiji_sidebar_width';

/** 侧边栏折叠状态的 localStorage 键名 */
var SIDEBAR_COLLAPSED_KEY = 'suiji_sidebar_collapsed';

/** 侧边栏默认宽度（px） */
var DEFAULT_SIDEBAR_WIDTH = 290;

/** 侧边栏最小宽度（px） */
var MIN_SIDEBAR_WIDTH = 180;

/** 侧边栏最大宽度（px） */
var MAX_SIDEBAR_WIDTH = 500;

/**
 * 初始化侧边栏的拖拽调整宽度和折叠功能
 */
function initSidebarResize() {
  try {
    var sidebar = document.getElementById('sidebar');
    var resizeHandle = document.getElementById('resize-handle');
    var btnToggle = document.getElementById('btn-toggle-sidebar');
    var btnExpand = document.getElementById('btn-expand-sidebar');
    var app = document.getElementById('app');
    var root = document.documentElement; // <html> 元素，CSS 变量定义在这里

    // --- 恢复之前保存的侧边栏宽度 ---
    var savedWidth = localStorage.getItem(SIDEBAR_WIDTH_KEY);
    if (savedWidth) {
      var widthNum = parseInt(savedWidth, 10);
      if (widthNum >= MIN_SIDEBAR_WIDTH && widthNum <= MAX_SIDEBAR_WIDTH) {
        root.style.setProperty('--sidebar-width', widthNum + 'px');
      }
    }

    // --- 恢复之前保存的折叠状态 ---
    var savedCollapsed = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
    if (savedCollapsed === 'true') {
      app.classList.add('sidebar-collapsed');
      btnExpand.style.display = 'flex';
      btnToggle.textContent = '▶';
    }

    // ========== 折叠/展开逻辑 ==========

    /**
     * 收起侧边栏
     */
    function collapseSidebar() {
      app.classList.add('sidebar-collapsed');
      btnExpand.style.display = 'flex';
      btnToggle.textContent = '▶';
      btnToggle.title = '展开侧边栏';
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, 'true');
    }

    /**
     * 展开侧边栏
     */
    function expandSidebar() {
      app.classList.remove('sidebar-collapsed');
      btnExpand.style.display = 'none';
      btnToggle.textContent = '◀';
      btnToggle.title = '收起侧边栏';
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, 'false');
    }

    // 点击侧边栏内的折叠按钮
    btnToggle.addEventListener('click', function () {
      if (app.classList.contains('sidebar-collapsed')) {
        expandSidebar();
      } else {
        collapseSidebar();
      }
    });

    // 点击侧边栏外的展开按钮
    btnExpand.addEventListener('click', function () {
      expandSidebar();
    });

    // ========== 拖拽调整宽度逻辑 ==========

    var isResizing = false;  // 是否正在拖拽

    /**
     * 鼠标按下拖拽手柄 → 开始拖拽
     */
    resizeHandle.addEventListener('mousedown', function (e) {
      // 侧边栏收起时不允许拖拽
      if (app.classList.contains('sidebar-collapsed')) return;

      isResizing = true;
      resizeHandle.classList.add('dragging');
      document.body.classList.add('resizing');

      e.preventDefault(); // 阻止默认的拖拽行为
    });

    /**
     * 鼠标移动 → 实时更新侧边栏宽度
     * 绑定在 document 上，这样鼠标移出手柄也能继续拖拽
     */
    document.addEventListener('mousemove', function (e) {
      if (!isResizing) return;

      // e.clientX 是鼠标距离浏览器窗口左边缘的距离
      // 这个值就是侧边栏的新宽度（因为侧边栏从最左边开始）
      var newWidth = e.clientX;

      // 限制在最小和最大宽度之间
      if (newWidth < MIN_SIDEBAR_WIDTH) {
        newWidth = MIN_SIDEBAR_WIDTH;
      }
      if (newWidth > MAX_SIDEBAR_WIDTH) {
        newWidth = MAX_SIDEBAR_WIDTH;
      }

      // 更新 CSS 变量，侧边栏宽度实时变化
      root.style.setProperty('--sidebar-width', newWidth + 'px');
    });

    /**
     * 鼠标松开 → 停止拖拽，保存宽度
     */
    document.addEventListener('mouseup', function () {
      if (!isResizing) return;

      isResizing = false;
      resizeHandle.classList.remove('dragging');
      document.body.classList.remove('resizing');

      // 读取当前侧边栏宽度并保存到 localStorage
      var currentWidth = getComputedStyle(root)
        .getPropertyValue('--sidebar-width')
        .trim()
        .replace('px', '');
      localStorage.setItem(SIDEBAR_WIDTH_KEY, currentWidth);
    });

    console.log('✅ 侧边栏拖拽与折叠功能初始化完成');
  } catch (error) {
    console.error('初始化侧边栏拖拽功能失败：', error);
  }
}

// ==================== 3. PWA Service Worker 注册 ====================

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
