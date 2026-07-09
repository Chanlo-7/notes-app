/*
 * ============================================
 * 文件名：sidebar.js
 * 功能：侧边栏模块 — 管理笔记列表、分类筛选、搜索过滤
 * 说明：
 *   - 渲染左侧的笔记列表
 *   - 处理分类点击切换
 *   - 处理搜索输入实时过滤
 *   - 维护当前选中的笔记和分类状态
 * 创建时间：2026-07-09
 * ============================================
 */

// ==================== 1. 侧边栏状态变量 ====================

/** 当前选中的笔记 id（null 表示没有选中任何笔记） */
var currentNoteId = null;

/** 当前选中的分类名称（null 表示"全部分类"） */
var currentCategory = null;

/** 当前搜索关键词 */
var currentSearchKeyword = '';

// ==================== 2. DOM 元素缓存 ====================
// 把常用的 DOM 元素提前找出来存好，避免每次都重新查找（提升性能）

/** 新建笔记按钮 */
var btnNewNote = document.getElementById('btn-new-note');

/** 搜索输入框 */
var searchInput = document.getElementById('search-input');

/** 清除搜索按钮 */
var btnClearSearch = document.getElementById('btn-clear-search');

/** 分类列表容器 */
var categoryList = document.getElementById('category-list');

/** 添加分类按钮 */
var btnAddCategory = document.getElementById('btn-add-category');

/** 添加分类输入框容器 */
var categoryAddBox = document.getElementById('category-add-box');

/** 添加分类输入框 */
var categoryAddInput = document.getElementById('category-add-input');

/** 确认添加按钮 */
var btnConfirmAdd = document.getElementById('btn-confirm-add');

/** 取消添加按钮 */
var btnCancelAdd = document.getElementById('btn-cancel-add');

/** 笔记列表容器 */
var noteList = document.getElementById('note-list');

/** 空状态提示 */
var emptyHint = document.getElementById('empty-hint');

/** 笔记计数文字 */
var noteCountText = document.getElementById('note-count');

// ==================== 3. 事件绑定 ====================

/**
 * 初始化侧边栏的事件监听
 * 这个函数在 app.js 初始化时被调用
 */
function initSidebar() {
  // 点击"新建笔记"按钮 → 通知 editor 模块创建新笔记
  btnNewNote.addEventListener('click', function () {
    handleCreateNewNote();
  });

  // 搜索框输入内容 → 实时过滤笔记列表
  searchInput.addEventListener('input', function () {
    // 用 setTimeout 实现"防抖"：等用户停止输入 200 毫秒后再搜索
    // 这样用户快速打字时不会每次都执行搜索，提升性能
    clearTimeout(searchInput._debounceTimer);
    searchInput._debounceTimer = setTimeout(function () {
      handleSearch();
    }, 200);  // 200 毫秒的延迟
  });

  // 搜索框按 Escape 键 → 清除搜索
  searchInput.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      handleClearSearch();
    }
  });

  // 点击清除搜索按钮
  btnClearSearch.addEventListener('click', function () {
    handleClearSearch();
  });

  // 监听"存储变化"事件（当其他标签页修改了数据时，自动刷新列表）
  // storage 事件只在"其他标签页"修改数据时触发，当前页面不会触发
  window.addEventListener('storage', function (event) {
    if (event.key === STORAGE_KEY) {
      // 其他标签页改了笔记数据，刷新列表
      refreshSidebar();
    }
  });

  // --- 分类管理事件绑定 ---
  bindCategoryManagementEvents();
}

// ==================== 4. 分类列表渲染 ====================

/**
 * 渲染分类列表
 * 根据当前所有笔记，统计每个分类的数量并显示
 * 每个分类项包含：名称、数量、编辑按钮、删除按钮
 */
function renderCategories() {
  try {
    // 获取分类统计（格式：[{name: "学习", count: 5}, ...]）
    var stats = getCategoryStats();

    // 计算总笔记数
    var totalCount = 0;
    stats.forEach(function (cat) {
      totalCount += cat.count;
    });

    // 获取受保护分类列表（这些分类不能删除）
    var protectedCats = typeof PROTECTED_CATEGORIES !== 'undefined' ? PROTECTED_CATEGORIES : ['未分类'];

    // 构建分类列表的 HTML
    var html = '';

    // --- "全部分类" 项 ---
    html += '<li class="category-item category-item-all';
    if (currentCategory === null) {
      html += ' active';
    }
    html += '" data-category="">';
    html += '<span class="category-name">📋 全部笔记</span>';
    html += '<span class="count">' + totalCount + '</span>';
    html += '</li>';

    // --- 各分类项 ---
    stats.forEach(function (cat) {
      var isProtected = protectedCats.indexOf(cat.name) !== -1;

      html += '<li class="category-item';
      if (currentCategory === cat.name) {
        html += ' active';
      }
      html += '" data-category="' + escapeHTML(cat.name) + '">';
      html += '<span class="category-name">📂 ' + escapeHTML(cat.name) + '</span>';
      html += '<span class="count">' + cat.count + '</span>';

      // 操作按钮组（受保护分类不显示删除按钮，如"未分类"）
      html += '<span class="category-actions">';
      html += '<button class="btn-edit-category" title="重命名分类" data-action="rename">✎</button>';
      if (!isProtected) {
        html += '<button class="btn-delete-category" title="删除分类" data-action="delete">✕</button>';
      }
      html += '</span>';

      html += '</li>';
    });

    // 更新页面
    categoryList.innerHTML = html;

    // 绑定分类项的点击事件（点击分类名=筛选，点击按钮=编辑/删除）
    bindCategoryClickEvents();
    bindCategoryActionEvents();

  } catch (error) {
    console.error('渲染分类列表失败：', error);
  }
}

/**
 * 为分类项绑定点击事件
 * 使用"事件委托"（Event Delegation）模式：
 *   不直接给每个分类项绑定事件，而是给父容器绑定一个事件
 *   当点击子元素时，事件会"冒泡"到父容器
 *   这样做的好处是：即使分类项动态增减，也不用重新绑定事件
 */
function bindCategoryClickEvents() {
  // 获取所有分类项
  var items = categoryList.querySelectorAll('.category-item');

  items.forEach(function (item) {
    item.addEventListener('click', function () {
      // 获取被点击分类的名称（通过 data-category 属性）
      var categoryName = this.getAttribute('data-category');

      // 更新选中的分类
      // 如果已经是选中的分类，取消选择（回到"全部分类"）
      if (currentCategory === categoryName && categoryName !== '') {
        currentCategory = null;
      } else if (categoryName === '') {
        // 点击"全部笔记"
        currentCategory = null;
      } else {
        currentCategory = categoryName;
      }

      // 重新渲染分类列表（更新高亮状态）
      renderCategories();

      // 根据新的筛选条件刷新笔记列表
      renderNoteList();
    });
  });
}

// ==================== 5. 笔记列表渲染 ====================

/**
 * 刷新整个侧边栏（分类 + 笔记列表）
 * 当笔记数据发生变化时调用（新建、修改、删除后）
 */
function refreshSidebar() {
  renderCategories();
  renderNoteList();
}

/**
 * 渲染笔记列表
 * 根据当前分类筛选和搜索关键词，显示符合条件的笔记
 */
function renderNoteList() {
  try {
    // 使用搜索功能获取符合条件的笔记
    var notes = searchNotes(currentSearchKeyword, currentCategory);

    // 更新笔记计数
    noteCountText.textContent = '共 ' + notes.length + ' 条笔记';

    // --- 处理空状态 ---
    if (notes.length === 0) {
      noteList.innerHTML = '';
      emptyHint.style.display = 'block';

      // 根据情况显示不同的空状态提示
      if (currentSearchKeyword) {
        emptyHint.textContent = '没有找到匹配 "' + currentSearchKeyword + '" 的笔记';
      } else if (currentCategory) {
        emptyHint.textContent = '"' + currentCategory + '" 分类下还没有笔记';
      } else {
        emptyHint.textContent = '还没有笔记，点击上方按钮创建第一条吧 ✨';
      }
      return;
    }

    // 有笔记时隐藏空状态提示
    emptyHint.style.display = 'none';

    // --- 构建笔记列表 HTML ---
    var html = '';
    notes.forEach(function (note) {
      html += '<li class="note-item';
      // 当前选中的笔记高亮
      if (note.id === currentNoteId) {
        html += ' active';
      }
      html += '" data-note-id="' + note.id + '">';

      // 笔记标题
      html += '<div class="note-item-title">' + escapeHTML(note.title) + '</div>';

      // 笔记摘要（取内容的前 50 个字符）
      var preview = note.content || '';
      if (preview.length > 50) {
        preview = preview.substring(0, 50) + '...';
      }
      html += '<div class="note-item-preview">' + escapeHTML(preview) + '</div>';

      // 时间（只显示日期部分，如 "07-09 14:30"）
      html += '<div class="note-item-time">' + formatShortTime(note.updatedAt) + '</div>';

      html += '</li>';
    });

    // 更新页面
    noteList.innerHTML = html;

    // 绑定笔记项的点击事件
    bindNoteClickEvents();

  } catch (error) {
    console.error('渲染笔记列表失败：', error);
  }
}

/**
 * 为笔记列表项绑定点击事件
 */
function bindNoteClickEvents() {
  var items = noteList.querySelectorAll('.note-item');

  items.forEach(function (item) {
    item.addEventListener('click', function () {
      var noteId = this.getAttribute('data-note-id');

      // 更新当前选中的笔记 id
      currentNoteId = noteId;

      // 重新渲染列表（更新高亮状态）
      renderNoteList();

      // 通知 editor 模块加载对应的笔记内容
      if (typeof loadNoteToEditor === 'function') {
        loadNoteToEditor(noteId);
      }
    });
  });
}

// ==================== 6. 搜索与筛选处理 ====================

/**
 * 处理搜索输入
 * 获取搜索框中的关键词，刷新笔记列表
 */
function handleSearch() {
  try {
    // 获取搜索关键词（去除首尾空格）
    var keyword = searchInput.value.trim();
    currentSearchKeyword = keyword;

    // 控制清除按钮的显示/隐藏
    if (keyword.length > 0) {
      btnClearSearch.style.display = 'block';
    } else {
      btnClearSearch.style.display = 'none';
    }

    // 刷新笔记列表
    renderNoteList();
  } catch (error) {
    console.error('搜索处理失败：', error);
  }
}

/**
 * 清除搜索内容
 */
function handleClearSearch() {
  try {
    searchInput.value = '';
    currentSearchKeyword = '';
    btnClearSearch.style.display = 'none';

    // 让搜索框失去焦点
    searchInput.blur();

    // 刷新笔记列表（显示全部笔记）
    renderNoteList();
  } catch (error) {
    console.error('清除搜索失败：', error);
  }
}

// ==================== 7. 新建笔记处理 ====================

/**
 * 处理新建笔记按钮的点击
 * 创建一个空白笔记，切换到编辑模式
 */
function handleCreateNewNote() {
  try {
    // 调用 storage 模块创建新笔记
    var newNote = createNote({
      title: '',
      content: '',
      category: currentCategory || '未分类'
    });

    if (!newNote) {
      showToast('创建笔记失败，请重试');
      return;
    }

    // 更新当前选中的笔记 id
    currentNoteId = newNote.id;

    // 清除搜索（如果当前在搜索状态，新建笔记后应该显示全部笔记）
    if (currentSearchKeyword) {
      handleClearSearch();
    }

    // 刷新侧边栏
    refreshSidebar();

    // 通知 editor 模块加载新笔记（进入编辑模式）
    if (typeof loadNoteToEditor === 'function') {
      loadNoteToEditor(newNote.id, true); // 第二个参数 true 表示"这是新笔记，进入编辑模式"
    }
  } catch (error) {
    console.error('新建笔记处理失败：', error);
    showToast('创建笔记时发生错误');
  }
}

// ==================== 8. 工具函数 ====================

// ==================== 7.5 分类管理事件 ====================

/**
 * 绑定分类管理的事件（添加、编辑、删除分类）
 */
function bindCategoryManagementEvents() {
  try {
    // 点击 "+" 按钮 → 显示添加分类的输入框
    btnAddCategory.addEventListener('click', function (e) {
      e.stopPropagation(); // 阻止事件冒泡
      showCategoryAddBox();
    });

    // 确认添加
    btnConfirmAdd.addEventListener('click', function () {
      confirmAddCategory();
    });

    // 取消添加
    btnCancelAdd.addEventListener('click', function () {
      hideCategoryAddBox();
    });

    // 输入框中按 Enter 确认，按 Escape 取消
    categoryAddInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        confirmAddCategory();
      } else if (e.key === 'Escape') {
        hideCategoryAddBox();
      }
    });
  } catch (error) {
    console.error('绑定分类管理事件失败：', error);
  }
}

/**
 * 显示添加分类的输入框
 */
function showCategoryAddBox() {
  try {
    categoryAddBox.style.display = 'flex';
    categoryAddInput.value = '';
    // 延迟聚焦，确保 DOM 已渲染
    setTimeout(function () {
      categoryAddInput.focus();
    }, 50);
  } catch (error) {
    console.error('显示添加分类框失败：', error);
  }
}

/**
 * 隐藏添加分类的输入框
 */
function hideCategoryAddBox() {
  try {
    categoryAddBox.style.display = 'none';
    categoryAddInput.value = '';
  } catch (error) {
    console.error('隐藏添加分类框失败：', error);
  }
}

/**
 * 确认添加新分类
 */
function confirmAddCategory() {
  try {
    var name = categoryAddInput.value;

    // 调用 storage 模块添加分类
    var result = addCategory(name);

    if (result.success) {
      hideCategoryAddBox();
      refreshSidebar();
      // 同时更新编辑区的分类下拉框
      if (typeof renderCategoryOptions === 'function') {
        renderCategoryOptions();
      }
      showToast(result.message);
    } else {
      // 添加失败，保持输入框打开并显示错误
      showToast(result.message);
      categoryAddInput.focus();
      categoryAddInput.select();
    }
  } catch (error) {
    console.error('确认添加分类失败：', error);
    showToast('添加分类时发生错误');
  }
}

/**
 * 绑定每个分类项上的操作按钮事件（重命名、删除）
 * 使用事件委托模式，在父容器上统一监听
 */
function bindCategoryActionEvents() {
  try {
    // 获取所有分类项中的操作按钮
    var editButtons = categoryList.querySelectorAll('.btn-edit-category');
    var deleteButtons = categoryList.querySelectorAll('.btn-delete-category');

    // 为每个编辑按钮绑定事件
    editButtons.forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation(); // 阻止冒泡到分类项的点击事件（避免触发筛选）
        var categoryItem = this.closest('.category-item');
        var categoryName = categoryItem.getAttribute('data-category');
        handleRenameCategory(categoryName);
      });
    });

    // 为每个删除按钮绑定事件
    deleteButtons.forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation(); // 阻止冒泡
        var categoryItem = this.closest('.category-item');
        var categoryName = categoryItem.getAttribute('data-category');
        handleDeleteCategory(categoryName);
      });
    });
  } catch (error) {
    console.error('绑定分类操作事件失败：', error);
  }
}

/**
 * 处理重命名分类
 * 使用浏览器 prompt 弹窗让用户输入新名称
 *
 * @param {string} oldName - 旧分类名称
 */
function handleRenameCategory(oldName) {
  try {
    // 受保护分类检查
    var protectedCats = typeof PROTECTED_CATEGORIES !== 'undefined' ? PROTECTED_CATEGORIES : ['未分类'];
    if (protectedCats.indexOf(oldName) !== -1) {
      showToast('「' + oldName + '」是系统保留分类，不能重命名');
      return;
    }

    // 弹出输入框让用户输入新名称
    var newName = prompt('请输入分类的新名称：', oldName);

    // 用户点击了"取消"（返回 null）或输入了相同的名称
    if (newName === null || newName.trim() === oldName) {
      return;
    }

    // 调用 storage 模块重命名
    var result = renameCategory(oldName, newName);

    showToast(result.message);

    if (result.success) {
      // 如果正在重命名的分类正好是当前选中的分类，更新选中状态
      if (currentCategory === oldName) {
        currentCategory = newName.trim();
      }

      refreshSidebar();

      // 更新编辑区的分类下拉框
      if (typeof renderCategoryOptions === 'function') {
        renderCategoryOptions();
      }
    }
  } catch (error) {
    console.error('重命名分类处理失败：', error);
    showToast('重命名分类时发生错误');
  }
}

/**
 * 处理删除分类
 * 弹出确认提示，确认后删除分类并将其中笔记移至"未分类"
 *
 * @param {string} categoryName - 要删除的分类名称
 */
function handleDeleteCategory(categoryName) {
  try {
    // 受保护分类检查（双重保险，UI 上已经隐藏了删除按钮）
    var protectedCats = typeof PROTECTED_CATEGORIES !== 'undefined' ? PROTECTED_CATEGORIES : ['未分类'];
    if (protectedCats.indexOf(categoryName) !== -1) {
      showToast('「' + categoryName + '」是系统保留分类，不能删除');
      return;
    }

    // 统计该分类下有多少条笔记
    var notes = typeof loadNotes === 'function' ? loadNotes() : [];
    var countInCategory = 0;
    notes.forEach(function (note) {
      if (note.category === categoryName) {
        countInCategory++;
      }
    });

    // 构建确认消息
    var confirmMsg = '确定要删除分类「' + categoryName + '」吗？';
    if (countInCategory > 0) {
      confirmMsg += '\n该分类下的 ' + countInCategory + ' 条笔记将被移至"未分类"。';
    }

    // 使用自定义弹窗确认
    showModal(confirmMsg, function () {
      var result = deleteCategory(categoryName);

      showToast(result.message);

      if (result.success) {
        // 如果删除的分类正好是当前选中的分类，重置筛选
        if (currentCategory === categoryName) {
          currentCategory = null;
        }

        refreshSidebar();

        // 更新编辑区的分类下拉框
        if (typeof renderCategoryOptions === 'function') {
          renderCategoryOptions();
        }

        // 如果当前编辑的笔记正好属于被删除的分类，更新分类显示
        if (typeof editingNoteId !== 'undefined' && editingNoteId) {
          if (typeof loadNoteToEditor === 'function') {
            loadNoteToEditor(editingNoteId);
          }
        }
      }
    });
  } catch (error) {
    console.error('删除分类处理失败：', error);
    showToast('删除分类时发生错误');
  }
}

/**
 * HTML 转义：防止 XSS 攻击（跨站脚本攻击）
 * 当用户输入 <script>alert('恶意代码')</script> 这样的内容时
 * 如果不转义，这些代码会被浏览器执行
 * 转义后，< 变成 &lt;，浏览器会把它当普通文字显示，而不是代码
 *
 * @param {string} str - 要转义的字符串
 * @returns {string} 转义后的安全字符串
 */
function escapeHTML(str) {
  if (!str) return '';

  // 创建一个临时的 div 元素
  var div = document.createElement('div');
  // 把文字设置到 textContent（浏览器会自动转义）
  div.textContent = str;
  // 读取 innerHTML 就是转义后的安全字符串
  return div.innerHTML;
}

/**
 * 格式化时间为简短格式（用于笔记列表显示）
 * 如果笔记是今天创建的，只显示时间（如 "14:30"）
 * 如果是今年但不同天，显示月-日和时间（如 "07-08 09:15"）
 * 如果是去年，显示完整日期（如 "2025-12-01"）
 *
 * @param {string} isoString - ISO 8601 格式的时间字符串
 * @returns {string} 格式化后的简短时间字符串
 */
function formatShortTime(isoString) {
  try {
    if (!isoString) return '--';

    var date = new Date(isoString);
    var now = new Date();

    // 提取时间部分
    var hours = date.getHours().toString().padStart(2, '0');
    var minutes = date.getMinutes().toString().padStart(2, '0');
    var month = (date.getMonth() + 1).toString().padStart(2, '0');
    var day = date.getDate().toString().padStart(2, '0');

    // 判断是否是"今天"
    var isToday = (
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate()
    );

    if (isToday) {
      return hours + ':' + minutes;  // 如 "14:30"
    } else if (date.getFullYear() === now.getFullYear()) {
      return month + '-' + day + ' ' + hours + ':' + minutes;  // 如 "07-08 09:15"
    } else {
      return date.getFullYear() + '-' + month + '-' + day;  // 如 "2025-12-01"
    }
  } catch (error) {
    return '--';
  }
}
