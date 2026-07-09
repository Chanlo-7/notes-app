/*
 * ============================================
 * 文件名：storage.js
 * 功能：数据存储模块 — 负责笔记的本地存储和读取
 * 说明：
 *   - 使用浏览器 localStorage 作为存储方案
 *   - localStorage 是浏览器提供的"小数据库"，数据存在用户电脑上
 *   - 即使关掉浏览器再打开，数据也不会丢失
 * 创建时间：2026-07-09
 * ============================================
 */

// ==================== 1. 全局常量定义 ====================

/** localStorage 中存储笔记数据的键名（相当于数据库的"表名"） */
var STORAGE_KEY = 'suiji_notes';

/** localStorage 中存储自定义分类的键名 */
var STORAGE_KEY_CATEGORIES = 'suiji_categories';

/** 预设的默认分类（"未分类"受保护，不可删除） */
var DEFAULT_CATEGORIES = ['工作', '学习', '生活', '未分类'];

/** 受保护分类（不可被用户删除） */
var PROTECTED_CATEGORIES = ['未分类'];

// ==================== 2. 数据读取 ====================

/**
 * 从 localStorage 中读取全部笔记
 * 这是所有数据操作的基础——增删改查都依赖这个方法获取数据
 *
 * @returns {Array} 笔记数组，如果没有数据则返回空数组 []
 */
function loadNotes() {
  try {
    // 尝试从 localStorage 中读取数据
    var rawData = localStorage.getItem(STORAGE_KEY);

    // 如果 localStorage 中没有数据（首次使用），返回空数组
    if (rawData === null) {
      return [];
    }

    // JSON.parse 是把"字符串格式的数据"还原成"JavaScript 对象"
    // 因为 localStorage 只能存字符串，所以存的时候要转字符串，取的时候要还原
    var notes = JSON.parse(rawData);

    // 安全检查：确保解析出来的是数组（防止数据被意外修改成其他格式）
    if (!Array.isArray(notes)) {
      return [];
    }

    return notes;
  } catch (error) {
    // 如果读取或解析失败（比如数据损坏），打印错误并返回空数组
    // 这样程序不会崩溃，只是丢失了损坏的数据
    console.error('读取笔记数据失败：', error);
    return [];
  }
}

// ==================== 3. 数据保存 ====================

/**
 * 将笔记数组保存到 localStorage
 * 此函数会完全覆盖之前的数据（不是追加）
 *
 * @param {Array} notes - 要保存的笔记数组
 * @returns {boolean} 保存成功返回 true，失败返回 false
 */
function saveNotes(notes) {
  try {
    // JSON.stringify 是把 JavaScript 对象转成字符串
    // 因为 localStorage 只能存字符串，不能直接存对象
    var jsonString = JSON.stringify(notes);

    // 写入 localStorage
    localStorage.setItem(STORAGE_KEY, jsonString);

    return true;
  } catch (error) {
    console.error('保存笔记数据失败：', error);

    // 最常见的失败原因是存储空间满了（localStorage 通常有 5-10MB 限制）
    if (error.name === 'QuotaExceededError') {
      alert('存储空间已满！请删除一些笔记或导出备份后清理数据。');
    }

    return false;
  }
}

// ==================== 4. 笔记的增删改查（CRUD） ====================

/**
 * 根据 id 查找单条笔记
 *
 * @param {string} id - 笔记的唯一标识
 * @returns {Object|null} 找到了返回笔记对象，找不到返回 null
 */
function findNoteById(id) {
  try {
    var notes = loadNotes();

    // Array.prototype.find 方法：遍历数组，返回第一个满足条件的元素
    // 如果没找到，返回 undefined（我们用 || null 确保返回 null）
    return notes.find(function (note) {
      return note.id === id;
    }) || null;
  } catch (error) {
    console.error('查找笔记失败：', error);
    return null;
  }
}

/**
 * 创建一条新笔记
 *
 * @param {Object} noteData - 新笔记的数据，至少包含 title 和 content
 * @param {string} noteData.title - 标题
 * @param {string} noteData.content - 正文
 * @param {string} [noteData.category] - 分类（可选，默认"未分类"）
 * @param {Array} [noteData.tags] - 标签数组（可选，默认空数组）
 * @returns {Object|null} 创建成功返回完整的笔记对象，失败返回 null
 */
function createNote(noteData) {
  try {
    var notes = loadNotes();

    // 生成唯一 id：时间戳 + 4 位随机字符
    // 时间戳确保"不重复"，随机字符防止同一毫秒内创建多条笔记时冲突
    var randomChars = Math.random().toString(36).substring(2, 6);
    var now = new Date().toISOString();  // ISO 8601 格式，如 "2026-07-09T14:30:00.000Z"

    // 构建完整的笔记对象
    var newNote = {
      id: Date.now().toString() + '-' + randomChars,
      title: noteData.title || '无标题',
      content: noteData.content || '',
      category: noteData.category || '未分类',
      tags: noteData.tags || [],
      createdAt: now,
      updatedAt: now
    };

    // 将新笔记添加到数组最前面（最新的笔记排最前）
    notes.unshift(newNote);

    // 保存到 localStorage
    var saved = saveNotes(notes);
    if (!saved) {
      return null;
    }

    return newNote;
  } catch (error) {
    console.error('创建笔记失败：', error);
    return null;
  }
}

/**
 * 更新一条已有笔记
 *
 * @param {string} id - 要更新的笔记 id
 * @param {Object} updates - 要更新的字段（只更新传入的字段，未传入的保持不变）
 * @returns {Object|null} 更新后的笔记对象，失败返回 null
 */
function updateNote(id, updates) {
  try {
    var notes = loadNotes();

    // 找到要更新的笔记在数组中的位置
    var index = -1;
    for (var i = 0; i < notes.length; i++) {
      if (notes[i].id === id) {
        index = i;
        break;
      }
    }

    // 如果没找到对应笔记，返回 null
    if (index === -1) {
      console.warn('未找到要更新的笔记，id：' + id);
      return null;
    }

    // 合并更新：用传入的新值覆盖旧值，没传入的字段保持原样
    // Object.assign 是"浅拷贝"：把 updates 对象的所有属性复制到 notes[index] 上
    var updatedNote = notes[index];
    for (var key in updates) {
      if (updates.hasOwnProperty(key)) {
        updatedNote[key] = updates[key];
      }
    }

    // 自动更新"最后修改时间"
    updatedNote.updatedAt = new Date().toISOString();

    // 保存
    var saved = saveNotes(notes);
    if (!saved) {
      return null;
    }

    return updatedNote;
  } catch (error) {
    console.error('更新笔记失败：', error);
    return null;
  }
}

/**
 * 删除一条笔记
 *
 * @param {string} id - 要删除的笔记 id
 * @returns {boolean} 删除成功返回 true，失败返回 false
 */
function deleteNote(id) {
  try {
    var notes = loadNotes();

    // filter 方法：保留"不满足条件"的元素（即 id 不等于传入值的笔记）
    // 这样就把要删除的那条过滤掉了
    var filteredNotes = notes.filter(function (note) {
      return note.id !== id;
    });

    // 如果数组长度没变，说明没有找到要删除的笔记
    if (filteredNotes.length === notes.length) {
      console.warn('未找到要删除的笔记，id：' + id);
      return false;
    }

    // 保存过滤后的数组
    return saveNotes(filteredNotes);
  } catch (error) {
    console.error('删除笔记失败：', error);
    return false;
  }
}

// ==================== 5. 分类相关 ====================

/**
 * 获取当前所有笔记中用到的分类列表（去重后的）
 * 同时统计每个分类下有多少条笔记
 *
 * @returns {Array} 分类统计数组，如 [{name: "学习", count: 5}, {name: "工作", count: 3}]
 */
function getCategoryStats() {
  try {
    var notes = loadNotes();

    // 用一个对象来统计：key 是分类名，value 是数量
    var statsMap = {};

    // 先初始化所有分类（默认 + 自定义），确保即使某分类下没有笔记也会显示
    var allCategories = getAllCategories();
    allCategories.forEach(function (cat) {
      statsMap[cat] = 0;
    });

    // 遍历所有笔记，统计每个分类的数量
    notes.forEach(function (note) {
      var cat = note.category || '未分类';
      if (statsMap[cat] !== undefined) {
        statsMap[cat]++;
      } else {
        // 如果是预设之外的自定义分类，也统计进来
        statsMap[cat] = 1;
      }
    });

    // 把对象转成数组格式，方便页面渲染
    var statsArray = [];
    for (var catName in statsMap) {
      if (statsMap.hasOwnProperty(catName)) {
        statsArray.push({
          name: catName,
          count: statsMap[catName]
        });
      }
    }

    return statsArray;
  } catch (error) {
    console.error('获取分类统计失败：', error);
    return [];
  }
}

// ==================== 5.5 分类的增删改 ====================

/**
 * 从 localStorage 中读取用户自定义的分类列表
 *
 * @returns {Array} 自定义分类名称数组，首次使用返回空数组
 */
function loadCategories() {
  try {
    var rawData = localStorage.getItem(STORAGE_KEY_CATEGORIES);
    if (rawData === null) {
      return [];
    }
    var categories = JSON.parse(rawData);
    if (!Array.isArray(categories)) {
      return [];
    }
    return categories;
  } catch (error) {
    console.error('读取分类列表失败：', error);
    return [];
  }
}

/**
 * 保存用户自定义的分类列表到 localStorage
 *
 * @param {Array} categories - 分类名称数组
 * @returns {boolean} 保存成功返回 true，失败返回 false
 */
function saveCategories(categories) {
  try {
    var jsonString = JSON.stringify(categories);
    localStorage.setItem(STORAGE_KEY_CATEGORIES, jsonString);
    return true;
  } catch (error) {
    console.error('保存分类列表失败：', error);
    return false;
  }
}

/**
 * 获取完整的分类列表（默认分类 + 用户自定义分类，去重）
 *
 * @returns {Array} 分类名称数组
 */
function getAllCategories() {
  try {
    var customCategories = loadCategories();
    // 合并默认分类和自定义分类，用对象去重
    var merged = {};
    DEFAULT_CATEGORIES.forEach(function (cat) {
      merged[cat] = true;
    });
    customCategories.forEach(function (cat) {
      merged[cat] = true;
    });
    // 转回数组
    var result = [];
    for (var name in merged) {
      if (merged.hasOwnProperty(name)) {
        result.push(name);
      }
    }
    return result;
  } catch (error) {
    console.error('获取完整分类列表失败：', error);
    return DEFAULT_CATEGORIES.slice(); // 返回默认分类的副本
  }
}

/**
 * 添加一个新分类
 *
 * @param {string} name - 新分类名称
 * @returns {Object} { success: boolean, message: string }
 */
function addCategory(name) {
  try {
    // 去除首尾空格
    var trimmedName = name.trim();

    // 验证：分类名不能为空
    if (!trimmedName) {
      return { success: false, message: '分类名称不能为空' };
    }

    // 验证：分类名长度限制
    if (trimmedName.length > 20) {
      return { success: false, message: '分类名称不能超过 20 个字' };
    }

    // 验证：不能与已有分类重名
    var allCategories = getAllCategories();
    if (allCategories.indexOf(trimmedName) !== -1) {
      return { success: false, message: '分类「' + trimmedName + '」已存在' };
    }

    // 将新分类添加到自定义分类列表
    var customCategories = loadCategories();
    customCategories.push(trimmedName);
    var saved = saveCategories(customCategories);

    if (!saved) {
      return { success: false, message: '保存分类失败，请重试' };
    }

    return { success: true, message: '分类「' + trimmedName + '」已添加' };
  } catch (error) {
    console.error('添加分类失败：', error);
    return { success: false, message: '添加分类时发生错误' };
  }
}

/**
 * 删除一个分类（受保护分类不可删除）
 * 该分类下的所有笔记会被移动到"未分类"
 *
 * @param {string} name - 要删除的分类名称
 * @returns {Object} { success: boolean, message: string, movedCount: number }
 */
function deleteCategory(name) {
  try {
    // 验证：受保护分类不可删除
    if (PROTECTED_CATEGORIES.indexOf(name) !== -1) {
      return { success: false, message: '「' + name + '」是系统保留分类，不能删除' };
    }

    // 从自定义分类列表中移除
    var customCategories = loadCategories();
    var idx = customCategories.indexOf(name);
    if (idx !== -1) {
      customCategories.splice(idx, 1);
      saveCategories(customCategories);
    }

    // 将该分类下的所有笔记移动到"未分类"
    var notes = loadNotes();
    var movedCount = 0;
    for (var i = 0; i < notes.length; i++) {
      if (notes[i].category === name) {
        notes[i].category = '未分类';
        movedCount++;
      }
    }

    if (movedCount > 0) {
      saveNotes(notes);
    }

    return {
      success: true,
      message: '已删除分类「' + name + '」，' + movedCount + ' 条笔记已移至"未分类"',
      movedCount: movedCount
    };
  } catch (error) {
    console.error('删除分类失败：', error);
    return { success: false, message: '删除分类时发生错误' };
  }
}

/**
 * 重命名一个分类
 * 同时更新所有使用该分类的笔记
 *
 * @param {string} oldName - 旧分类名称
 * @param {string} newName - 新分类名称
 * @returns {Object} { success: boolean, message: string }
 */
function renameCategory(oldName, newName) {
  try {
    var trimmedNewName = newName.trim();

    // 验证
    if (!trimmedNewName) {
      return { success: false, message: '分类名称不能为空' };
    }

    if (trimmedNewName.length > 20) {
      return { success: false, message: '分类名称不能超过 20 个字' };
    }

    // 验证：受保护分类不能重命名
    if (PROTECTED_CATEGORIES.indexOf(oldName) !== -1) {
      return { success: false, message: '「' + oldName + '」是系统保留分类，不能重命名' };
    }

    // 验证：新名称不能与已有分类重名（除非是同一个）
    var allCategories = getAllCategories();
    if (oldName !== trimmedNewName && allCategories.indexOf(trimmedNewName) !== -1) {
      return { success: false, message: '分类「' + trimmedNewName + '」已存在' };
    }

    // 更新自定义分类列表中的名称
    var customCategories = loadCategories();
    var idx = customCategories.indexOf(oldName);
    if (idx !== -1) {
      customCategories[idx] = trimmedNewName;
    } else {
      // 如果是默认分类，将其添加到自定义分类中（标记为已重命名）
      customCategories.push(trimmedNewName);
    }
    saveCategories(customCategories);

    // 更新所有使用旧分类名的笔记
    var notes = loadNotes();
    var updatedCount = 0;
    for (var i = 0; i < notes.length; i++) {
      if (notes[i].category === oldName) {
        notes[i].category = trimmedNewName;
        updatedCount++;
      }
    }

    if (updatedCount > 0) {
      saveNotes(notes);
    }

    return {
      success: true,
      message: '「' + oldName + '」已重命名为「' + trimmedNewName + '」',
      updatedCount: updatedCount
    };
  } catch (error) {
    console.error('重命名分类失败：', error);
    return { success: false, message: '重命名分类时发生错误' };
  }
}

// ==================== 6. 搜索功能 ====================

/**
 * 根据关键词搜索笔记（同时匹配标题和内容）
 *
 * @param {string} keyword - 搜索关键词
 * @param {string} [category] - 可选的分类筛选（只搜某个分类下的笔记）
 * @returns {Array} 匹配的笔记数组
 */
function searchNotes(keyword, category) {
  try {
    var notes = loadNotes();

    // 如果关键词为空且没有分类筛选，返回全部笔记
    if (!keyword && !category) {
      return notes;
    }

    return notes.filter(function (note) {
      // --- 分类筛选 ---
      // 如果指定了分类，只保留该分类下的笔记
      if (category && note.category !== category) {
        return false;
      }

      // --- 关键词匹配 ---
      // 如果有关键词，在标题和内容中进行不区分大小写的搜索
      if (keyword) {
        var lowerKeyword = keyword.toLowerCase();
        var titleMatch = note.title.toLowerCase().indexOf(lowerKeyword) !== -1;
        var contentMatch = note.content.toLowerCase().indexOf(lowerKeyword) !== -1;
        // 标签也参与搜索
        var tagMatch = note.tags.some(function (tag) {
          return tag.toLowerCase().indexOf(lowerKeyword) !== -1;
        });

        // 标题、内容、标签任意一个匹配就算命中
        return titleMatch || contentMatch || tagMatch;
      }

      return true;
    });
  } catch (error) {
    console.error('搜索笔记失败：', error);
    return [];
  }
}

// ==================== 7. 数据导出 ====================

/**
 * 将全部笔记导出为 JSON 文件并触发浏览器下载
 * JSON 格式是通用的数据交换格式，可以在其他软件中导入使用
 */
function exportNotes() {
  try {
    var notes = loadNotes();

    if (notes.length === 0) {
      alert('没有笔记可以导出。');
      return;
    }

    // 把笔记数组转成格式化的 JSON 字符串（缩进 2 个空格，方便人类阅读）
    var jsonString = JSON.stringify(notes, null, 2);

    // 创建一个 Blob 对象（Blob 是"二进制大对象"，代表一个文件的内容）
    var blob = new Blob([jsonString], { type: 'application/json' });

    // 创建一个临时的下载链接
    var url = URL.createObjectURL(blob);
    var downloadLink = document.createElement('a');
    downloadLink.href = url;

    // 文件名示例：随记备份_2026-07-09.json
    var today = new Date().toISOString().split('T')[0]; // 提取日期部分
    downloadLink.download = '随记备份_' + today + '.json';

    // 触发下载
    document.body.appendChild(downloadLink);
    downloadLink.click();

    // 清理临时元素
    document.body.removeChild(downloadLink);
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error('导出笔记失败：', error);
    alert('导出失败，请重试。');
  }
}
