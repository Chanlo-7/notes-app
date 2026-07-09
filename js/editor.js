/*
 * ============================================
 * 文件名：editor.js
 * 功能：编辑区模块 — 管理笔记的查看、编辑、删除
 * 说明：
 *   - 加载并显示选中笔记的内容
 *   - 处理标题和内容的编辑（自动保存）
 *   - 处理笔记删除（带确认弹窗）
 *   - 处理数据导出
 * 创建时间：2026-07-09
 * ============================================
 */

// ==================== 1. 状态变量 ====================

/** 自动保存的定时器 id，用于"防抖"处理 */
var autoSaveTimer = null;

/** 自动保存的延迟时间（毫秒）：用户停止输入 1 秒后自动保存 */
var AUTO_SAVE_DELAY = 1000;

/** 标记：是否处于新建笔记模式（新建笔记时自动聚焦标题栏） */
var isNewNoteMode = false;

// ==================== 2. DOM 元素缓存 ====================

/** 欢迎画面（未选中笔记时显示） */
var welcomeView = document.getElementById('welcome-view');

/** 编辑区容器（选中笔记后显示） */
var editorView = document.getElementById('editor-view');

/** 笔记标题输入框 */
var noteTitleInput = document.getElementById('note-title-input');

/** 笔记内容输入框 */
var noteContentInput = document.getElementById('note-content-input');

/** 侧边栏中的分类下拉框（已从编辑区移到侧边栏） */
var sidebarCategorySelect = document.getElementById('sidebar-category-select');

/** 侧边栏中的标签输入框（已从编辑区移到侧边栏） */
var sidebarTagsInput = document.getElementById('sidebar-tags-input');

/** 侧边栏笔记信息容器（选中笔记后显示） */
var sidebarNoteMeta = document.getElementById('sidebar-note-meta');

/** 侧边栏中的创建时间显示 */
var sidebarCreatedTime = document.getElementById('sidebar-created-time');

/** 侧边栏中的修改时间显示 */
var sidebarUpdatedTime = document.getElementById('sidebar-updated-time');

/** 删除按钮 */
var btnDelete = document.getElementById('btn-delete');

/** 导出按钮 */
var btnExport = document.getElementById('btn-export');

/** 自定义弹窗 */
var modalOverlay = document.getElementById('modal-overlay');
var modalMessage = document.getElementById('modal-message');
var modalBtnCancel = document.getElementById('modal-btn-cancel');
var modalBtnConfirm = document.getElementById('modal-btn-confirm');

/** Toast 提示元素 */
var toastEl = document.getElementById('toast');

/** 当前在编辑器中显示的笔记 id（用于判断是否需要保存） */
var editingNoteId = null;

// ==================== 3. 事件绑定 ====================

/**
 * 初始化编辑区的事件监听
 * 这个函数在 app.js 初始化时被调用
 */
function initEditor() {
  // --- 标题和内容输入框的"自动保存"事件 ---
  // 当用户在输入框中输入内容时触发自动保存
  noteTitleInput.addEventListener('input', function () {
    scheduleAutoSave();
  });

  noteContentInput.addEventListener('input', function () {
    scheduleAutoSave();
  });

  // --- 侧边栏分类下拉框变化时自动保存 ---
  sidebarCategorySelect.addEventListener('change', function () {
    saveCurrentNote();
    // 分类变了，侧边栏的分类统计也需要更新
    if (typeof refreshSidebar === 'function') {
      refreshSidebar();
    }
  });

  // --- 侧边栏标签输入框变化时自动保存 ---
  sidebarTagsInput.addEventListener('input', function () {
    scheduleAutoSave();
  });

  // --- 删除按钮 ---
  btnDelete.addEventListener('click', function () {
    handleDeleteNote();
  });

  // --- 导出按钮 ---
  btnExport.addEventListener('click', function () {
    exportNotes();
    showToast('笔记数据已导出！');
  });

  // --- 弹窗按钮 ---
  modalBtnCancel.addEventListener('click', function () {
    hideModal();
  });

  modalBtnConfirm.addEventListener('click', function () {
    confirmDeleteNote();
  });

  // --- 点击遮罩层关闭弹窗 ---
  modalOverlay.addEventListener('click', function (event) {
    // 只有点击遮罩层本身（而不是弹窗内部）时才关闭
    if (event.target === modalOverlay) {
      hideModal();
    }
  });

  // --- 键盘快捷键 ---
  document.addEventListener('keydown', function (event) {
    // Ctrl+S / Cmd+S：手动保存笔记
    if ((event.ctrlKey || event.metaKey) && event.key === 's') {
      event.preventDefault();  // 阻止浏览器的默认保存网页行为
      saveCurrentNote();
      showToast('笔记已保存 ✅');
    }

    // Ctrl+N / Cmd+N：新建笔记
    if ((event.ctrlKey || event.metaKey) && event.key === 'n') {
      event.preventDefault();  // 阻止浏览器的默认新建窗口行为
      if (typeof handleCreateNewNote === 'function') {
        handleCreateNewNote();
      }
    }
  });

  // --- 初始化分类下拉框的选项 ---
  renderCategoryOptions();
}

// ==================== 4. 分类下拉框渲染 ====================

/**
 * 渲染分类下拉框的选项
 * 从 getAllCategories() 动态获取所有分类（默认 + 自定义）
 */
function renderCategoryOptions() {
  try {
    // 动态获取完整分类列表（支持用户自定义分类）
    var categories = typeof getAllCategories === 'function'
      ? getAllCategories()
      : (typeof PRESET_CATEGORIES !== 'undefined' ? PRESET_CATEGORIES : ['工作', '学习', '生活', '未分类']);

    // 保存当前选中的值（重新渲染后恢复）
    var currentValue = sidebarCategorySelect.value;

    var html = '';
    categories.forEach(function (cat) {
      html += '<option value="' + escapeHTML(cat) + '">' + escapeHTML(cat) + '</option>';
    });
    sidebarCategorySelect.innerHTML = html;

    // 恢复之前选中的值（如果还存在的话）
    if (currentValue && categories.indexOf(currentValue) !== -1) {
      sidebarCategorySelect.value = currentValue;
    }
  } catch (error) {
    console.error('渲染分类选项失败：', error);
  }
}

// ==================== 5. 加载笔记到编辑器 ====================

/**
 * 将指定笔记的内容加载到右侧编辑区
 * 这是侧边栏和编辑器之间的"桥梁"函数
 *
 * @param {string} noteId - 要加载的笔记 id
 * @param {boolean} [isNew] - 是否是新建的笔记（新建笔记时自动聚焦标题栏）
 */
function loadNoteToEditor(noteId, isNew) {
  try {
    // 先从 storage 中查找笔记
    var note = findNoteById(noteId);

    if (!note) {
      console.warn('未找到笔记，id：' + noteId);
      showWelcomeView();
      return;
    }

    // 更新当前的编辑状态
    editingNoteId = noteId;
    isNewNoteMode = isNew || false;

    // --- 填充编辑区表单 ---
    noteTitleInput.value = note.title || '';
    noteContentInput.value = note.content || '';

    // --- 填充侧边栏中的分类和标签 ---
    sidebarCategorySelect.value = note.category || '未分类';
    sidebarTagsInput.value = (note.tags || []).join(', ');

    // 更新时间戳显示（在侧边栏中）
    sidebarCreatedTime.textContent = '🕐 创建：' + formatFullTime(note.createdAt);
    sidebarUpdatedTime.textContent = '🕐 修改：' + formatFullTime(note.updatedAt);

    // 显示侧边栏中的笔记信息面板
    if (sidebarNoteMeta) {
      sidebarNoteMeta.style.display = 'block';
    }

    // --- 切换视图 ---
    showEditorView();

    // 如果是新建笔记，自动聚焦到标题输入框
    if (isNewNoteMode) {
      setTimeout(function () {
        noteTitleInput.focus();
        // 选中所有文字（方便用户直接输入替换默认标题）
        noteTitleInput.select();
      }, 100);  // 100 毫秒的延迟，等 DOM 渲染完成
    }

  } catch (error) {
    console.error('加载笔记到编辑器失败：', error);
    showToast('加载笔记失败，请重试');
  }
}

// ==================== 6. 自动保存逻辑 ====================

/**
 * 安排自动保存（防抖处理）
 *
 * "防抖"（Debounce）是什么意思？
 *   想象你在按门铃——你不会按一下就响一次，而是按下去只响一次。
 *   同样，用户连续快速输入时，我们不希望每次都保存。
 *   而是等用户"停下来"1 秒后，再执行一次保存。
 *   这样输入 10 个字只保存 1 次，而不是保存 10 次。
 */
function scheduleAutoSave() {
  try {
    // 取消之前安排的自动保存（如果用户还在继续输入）
    if (autoSaveTimer !== null) {
      clearTimeout(autoSaveTimer);
    }

    // 安排一次新的自动保存
    autoSaveTimer = setTimeout(function () {
      saveCurrentNote();
    }, AUTO_SAVE_DELAY);  // 1 秒后执行
  } catch (error) {
    console.error('安排自动保存失败：', error);
  }
}

/**
 * 立即保存当前编辑的笔记
 * 读取表单中的所有值，更新到 storage 中
 *
 * @returns {boolean} 保存成功返回 true，失败返回 false
 */
function saveCurrentNote() {
  try {
    // 如果没有在编辑任何笔记，无需保存
    if (!editingNoteId) {
      return false;
    }

    // 从表单中读取当前值
    var title = noteTitleInput.value.trim();
    var content = noteContentInput.value;

    // 从侧边栏标签输入框中解析标签数组
    // 用户输入格式："HTML, CSS, 前端" → 解析成 ["HTML", "CSS", "前端"]
    var tagsRaw = sidebarTagsInput.value;
    var tags = [];
    if (tagsRaw.trim()) {
      tags = tagsRaw.split(',')  // 按逗号分割
        .map(function (tag) {
          return tag.trim();     // 去掉每个标签首尾的空格
        })
        .filter(function (tag) {
          return tag.length > 0; // 过滤掉空字符串
        });
    }

    // 准备更新的数据
    var updates = {
      title: title || '无标题',
      content: content,
      category: sidebarCategorySelect.value,
      tags: tags
    };

    // 调用 storage 模块更新笔记
    var updatedNote = updateNote(editingNoteId, updates);

    if (!updatedNote) {
      console.warn('自动保存失败');
      return false;
    }

    // 更新时间戳显示（在侧边栏中，修改时间已更新）
    sidebarUpdatedTime.textContent = '🕐 修改：' + formatFullTime(updatedNote.updatedAt);

    // 刷新侧边栏（因为标题可能变了，列表需要更新显示）
    if (typeof refreshSidebar === 'function') {
      refreshSidebar();
    }

    return true;
  } catch (error) {
    console.error('保存当前笔记失败：', error);
    return false;
  }
}

// ==================== 7. 删除笔记逻辑 ====================

/**
 * 处理删除按钮点击
 * 弹出确认弹窗，让用户二次确认
 */
function handleDeleteNote() {
  try {
    // 如果没有在编辑任何笔记，无需删除
    if (!editingNoteId) {
      return;
    }

    // 获取当前笔记的标题（用于提示信息）
    var note = findNoteById(editingNoteId);
    var noteTitle = note ? note.title : '这条笔记';

    // 显示确认弹窗
    showModal(
      '确定要删除「' + noteTitle + '」吗？\n删除后无法恢复哦！',
      function () {
        // 用户确认删除后的回调
        performDelete();
      }
    );
  } catch (error) {
    console.error('删除笔记处理失败：', error);
    showToast('删除失败，请重试');
  }
}

/**
 * 需要保存的回调，用于弹窗确认
 */
var pendingDeleteCallback = null;

/**
 * 显示自定义弹窗
 *
 * @param {string} message - 弹窗中显示的消息
 * @param {Function} onConfirm - 用户点击"确认"后的回调函数
 */
function showModal(message, onConfirm) {
  try {
    modalMessage.textContent = message;
    pendingDeleteCallback = onConfirm;
    modalOverlay.style.display = 'flex';
  } catch (error) {
    console.error('显示弹窗失败：', error);
  }
}

/**
 * 隐藏自定义弹窗
 */
function hideModal() {
  try {
    modalOverlay.style.display = 'none';
    pendingDeleteCallback = null;
  } catch (error) {
    console.error('隐藏弹窗失败：', error);
  }
}

/**
 * 确认删除笔记（弹窗中点击"确认"后执行）
 */
function confirmDeleteNote() {
  try {
    // ⚠️ 重要：先保存回调函数，再关闭弹窗
    // 因为 hideModal() 会把 pendingDeleteCallback 清空
    // 如果先关弹窗再调用回调，回调已经变成 null 了！
    var callback = pendingDeleteCallback;
    hideModal();
    if (typeof callback === 'function') {
      callback();
    }
  } catch (error) {
    console.error('确认删除失败：', error);
  }
}

/**
 * 执行实际的删除操作
 */
function performDelete() {
  try {
    var noteId = editingNoteId;

    // 调用 storage 模块删除笔记
    var success = deleteNote(noteId);

    if (!success) {
      showToast('删除失败，请重试');
      return;
    }

    // 清除编辑状态
    editingNoteId = null;

    // 清除侧边栏选中状态
    if (typeof currentNoteId !== 'undefined') {
      currentNoteId = null;
    }

    // 显示欢迎画面
    showWelcomeView();

    // 刷新侧边栏
    if (typeof refreshSidebar === 'function') {
      refreshSidebar();
    }

    showToast('笔记已删除 🗑️');
  } catch (error) {
    console.error('执行删除失败：', error);
    showToast('删除时发生错误');
  }
}

// ==================== 8. 视图切换 ====================

/**
 * 显示欢迎画面（未选中笔记时）
 */
function showWelcomeView() {
  try {
    welcomeView.style.display = 'flex';
    editorView.style.display = 'none';
    editingNoteId = null;

    // 清空编辑区表单
    noteTitleInput.value = '';
    noteContentInput.value = '';

    // 清空侧边栏中的笔记信息
    sidebarTagsInput.value = '';
    sidebarCreatedTime.textContent = '🕐 创建：--';
    sidebarUpdatedTime.textContent = '🕐 修改：--';

    // 隐藏侧边栏中的笔记信息面板
    if (sidebarNoteMeta) {
      sidebarNoteMeta.style.display = 'none';
    }
  } catch (error) {
    console.error('切换到欢迎画面失败：', error);
  }
}

/**
 * 显示编辑区（选中笔记后）
 */
function showEditorView() {
  try {
    welcomeView.style.display = 'none';
    editorView.style.display = 'flex';
  } catch (error) {
    console.error('切换到编辑区失败：', error);
  }
}

// ==================== 9. Toast 提示 ====================

/**
 * 显示底部 Toast 消息提示
 * Toast 是一种轻量级的消息提示，自动出现几秒后消失
 *
 * @param {string} message - 要显示的消息文本
 * @param {number} [duration] - 显示时长（毫秒），默认 2000 毫秒
 */
function showToast(message, duration) {
  try {
    // 取消之前的定时器（如果有多条 Toast 连续触发）
    if (toastEl._hideTimer) {
      clearTimeout(toastEl._hideTimer);
    }

    // 设置消息并显示
    toastEl.textContent = message;
    toastEl.classList.add('show');

    // 指定时间后自动隐藏
    var hideDuration = duration || 2000;  // 默认 2 秒
    toastEl._hideTimer = setTimeout(function () {
      toastEl.classList.remove('show');
    }, hideDuration);
  } catch (error) {
    console.error('显示 Toast 失败：', error);
  }
}

// ==================== 10. 工具函数 ====================

/**
 * 格式化时间为完整显示格式（用于编辑区时间戳）
 * 如："2026-07-09 14:30"
 *
 * @param {string} isoString - ISO 8601 格式的时间字符串
 * @returns {string} 格式化后的时间字符串
 */
function formatFullTime(isoString) {
  try {
    if (!isoString) return '--';

    var date = new Date(isoString);

    // 提取各部分并补零（padStart：不够两位前面补 0）
    var year = date.getFullYear();
    var month = (date.getMonth() + 1).toString().padStart(2, '0');
    var day = date.getDate().toString().padStart(2, '0');
    var hours = date.getHours().toString().padStart(2, '0');
    var minutes = date.getMinutes().toString().padStart(2, '0');

    return year + '-' + month + '-' + day + ' ' + hours + ':' + minutes;
  } catch (error) {
    return '--';
  }
}
