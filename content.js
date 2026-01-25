// 浮动按钮和翻译功能
let floatingButton = null;
let translationBox = null;
let isEnabled = true;
let selectedText = '';
let translation = '';
let dictionaryData = null; // 保存字典数据
let currentSelectionRect = null; // 保存当前选择区域的rect

// 从storage获取启用状态
chrome.storage.local.get(['translationEnabled', 'apiKey'], (result) => {
  isEnabled = result.translationEnabled !== false; // 默认为true
});

// 监听storage变化
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (changes.translationEnabled) {
    isEnabled = changes.translationEnabled.newValue;
    if (!isEnabled) {
      removeFloatingButton();
      removeTranslationBox();
    }
  }
});

// 创建浮动按钮（位于选中文字右下角）
function createFloatingButton(rect) {
  if (floatingButton) return;
  
  // 保存rect对象
  currentSelectionRect = rect;
  
  // 计算位置：选中文字的右下角
  const buttonSize = 40;
  const x = rect.right + window.scrollX + 10; // 右下角，向右偏移10px
  const y = rect.bottom + window.scrollY - buttonSize - 5; // 右下角，向上偏移5px
  
  floatingButton = document.createElement('div');
  floatingButton.className = 'word-master-floating-btn';
  floatingButton.textContent = '🔍';
  floatingButton.style.left = x + 'px';
  floatingButton.style.top = y + 'px';
  
  // 阻止事件冒泡（但允许click事件触发）
  floatingButton.addEventListener('mousedown', (e) => {
    e.stopPropagation();
    // 不调用preventDefault()，让click事件可以正常触发
  });
  
  floatingButton.addEventListener('click', (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (currentSelectionRect) {
      showTranslationBox(currentSelectionRect);
    } else {
      console.error('currentSelectionRect 不存在，无法显示翻译框');
    }
  });
  
  // 添加mouseup事件作为备用
  floatingButton.addEventListener('mouseup', (e) => {
    e.stopPropagation();
  });
  
  document.body.appendChild(floatingButton);
}

// 移除浮动按钮
function removeFloatingButton() {
  if (floatingButton) {
    floatingButton.remove();
    floatingButton = null;
  }
}

// 显示翻译框（类似Google翻译布局）- 立即显示，然后异步翻译
async function showTranslationBox(rect) {
  if (!isEnabled) {
    return;
  }
  
  if (!rect) {
    return;
  }
  
  removeFloatingButton();
  
  if (translationBox) {
    removeTranslationBox();
  }
  
  // 获取默认语言
  const result = await chrome.storage.local.get(['defaultSourceLang', 'defaultTargetLang']);
  const defaultSourceLang = result.defaultSourceLang || detectLanguage(selectedText);
  const defaultTargetLang = result.defaultTargetLang || (defaultSourceLang === 'zh-CN' ? 'en' : 'zh-CN');
  
  translationBox = document.createElement('div');
  translationBox.className = 'word-master-translation-box';
  
  // 计算位置，确保不超出屏幕（基于选中文字的位置）
  const boxWidth = 600;
  const boxHeight = 400; // 增加高度以容纳字典信息
  
  // 默认位置：在选中文字下方居中
  let finalX = rect.left + window.scrollX + (rect.width / 2) - (boxWidth / 2);
  let finalY = rect.bottom + window.scrollY + 15;
  
  // 确保不超出右边界
  if (finalX + boxWidth > window.innerWidth + window.scrollX) {
    finalX = window.innerWidth + window.scrollX - boxWidth - 10;
  }
  // 确保不超出左边界
  if (finalX < window.scrollX + 10) {
    finalX = window.scrollX + 10;
  }
  // 如果下方空间不够，放在上方
  if (finalY + boxHeight > window.innerHeight + window.scrollY) {
    finalY = rect.top + window.scrollY - boxHeight - 15;
  }
  // 确保不超出上边界
  if (finalY < window.scrollY + 10) {
    finalY = window.scrollY + 10;
  }
  
  translationBox.style.left = finalX + 'px';
  translationBox.style.top = finalY + 'px';
  translationBox.style.position = 'absolute';
  translationBox.style.zIndex = '10001';
  translationBox.style.display = 'block';
  
  // 语言选项
  const languages = [
    { code: 'zh-CN', name: '中文（简体）' },
    { code: 'zh-TW', name: '中文（繁体）' },
    { code: 'en', name: '英语' },
    { code: 'ja', name: '日语' },
    { code: 'ko', name: '韩语' },
    { code: 'fr', name: '法语' },
    { code: 'de', name: '德语' },
    { code: 'es', name: '西班牙语' },
    { code: 'ru', name: '俄语' },
    { code: 'ar', name: '阿拉伯语' }
  ];
  
  const sourceLanguageOptions = languages.map(lang => 
    `<option value="${lang.code}" ${lang.code === defaultSourceLang ? 'selected' : ''}>${lang.name}</option>`
  ).join('');
  
  const targetLanguageOptions = languages.map(lang => 
    `<option value="${lang.code}" ${lang.code === defaultTargetLang ? 'selected' : ''}>${lang.name}</option>`
  ).join('');
  
  // 检测源语言
  const sourceLang = defaultSourceLang;
  const sourceLangName = languages.find(lang => lang.code === sourceLang)?.name || (sourceLang === 'zh-CN' ? '中文（简体）' : '英语');
  const targetLangName = languages.find(lang => lang.code === defaultTargetLang)?.name || defaultTargetLang;
  
  // 显示翻译框，包含语言选择
  translationBox.innerHTML = `
    <div class="word-master-box-header">
      <span class="word-master-close-btn">×</span>
    </div>
    <div class="word-master-language-selector">
      <div class="word-master-lang-control">
        <label class="word-master-lang-label">从：</label>
        <select id="word-master-source-lang-select" class="word-master-lang-select">
          ${sourceLanguageOptions}
        </select>
        <label class="word-master-lang-label">翻译成：</label>
        <select id="word-master-target-lang-select" class="word-master-lang-select">
          ${targetLanguageOptions}
        </select>
        <button class="word-master-translate-btn" id="word-master-translate-btn">翻译</button>
        <button class="word-master-set-default-btn" id="word-master-set-default-btn">设为默认</button>
      </div>
    </div>
    <div class="word-master-box-body">
      <div class="word-master-source-section">
        <div class="word-master-section-label">原文</div>
        <div class="word-master-source-text">${selectedText}</div>
      </div>
      <div class="word-master-divider"></div>
      <div class="word-master-target-section">
        <div class="word-master-section-label">翻译</div>
        <div class="word-master-target-text" id="word-master-translation-text">请点击"翻译"按钮开始翻译</div>
        <div class="word-master-dictionary-inline" id="word-master-dictionary-inline" style="display: none;"></div>
      </div>
    </div>
    <div class="word-master-box-footer">
      <div class="word-master-footer-controls">
        <select id="word-master-wordbook-select" class="word-master-wordbook-select">
          <option value="">加载中...</option>
        </select>
        <button class="word-master-add-btn" id="word-master-add-btn" disabled>加入单词本</button>
        <button class="word-master-open-wordbook-btn" id="word-master-open-wordbook-btn">打开单词本</button>
      </div>
    </div>
  `;
  
  // 阻止翻译框内部的点击事件冒泡，防止触发外部的关闭逻辑
  translationBox.addEventListener('mousedown', (e) => {
    e.stopPropagation();
  });
  
  translationBox.addEventListener('click', (e) => {
    e.stopPropagation();
  });
  
  // 关闭按钮
  translationBox.querySelector('.word-master-close-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    removeTranslationBox();
  });
  
  // 语言选择下拉菜单和翻译按钮
  const sourceLangSelect = translationBox.querySelector('#word-master-source-lang-select');
  const targetLangSelect = translationBox.querySelector('#word-master-target-lang-select');
  const addBtn = translationBox.querySelector('#word-master-add-btn');
  const translationTextDiv = translationBox.querySelector('#word-master-translation-text');
  const translateBtn = translationBox.querySelector('#word-master-translate-btn');
  const setDefaultBtn = translationBox.querySelector('#word-master-set-default-btn');
  
  // 获取内联字典显示区域
  const dictionaryInline = translationBox.querySelector('#word-master-dictionary-inline');
  
  // 语言改变时清除翻译结果和字典信息
  sourceLangSelect.addEventListener('change', (e) => {
    e.stopPropagation();
    // 语言改变后，清除之前的翻译结果
    translationTextDiv.textContent = '请点击"翻译"按钮开始翻译';
    translationTextDiv.className = 'word-master-target-text';
    addBtn.disabled = true;
    translation = ''; // 清除翻译结果
    dictionaryData = null; // 清除字典数据
    // 隐藏字典信息
    if (dictionaryInline) {
      dictionaryInline.style.display = 'none';
    }
  });
  
  targetLangSelect.addEventListener('change', (e) => {
    e.stopPropagation();
    // 语言改变后，清除之前的翻译结果
    translationTextDiv.textContent = '请点击"翻译"按钮开始翻译';
    translationTextDiv.className = 'word-master-target-text';
    addBtn.disabled = true;
    translation = ''; // 清除翻译结果
    dictionaryData = null; // 清除字典数据
    // 隐藏字典信息
    if (dictionaryInline) {
      dictionaryInline.style.display = 'none';
    }
  });
  
  // 翻译按钮
  translateBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const selectedSourceLang = sourceLangSelect.value;
    const selectedTargetLang = targetLangSelect.value;
    translationTextDiv.textContent = '翻译中...';
    translationTextDiv.className = 'word-master-target-text';
    addBtn.disabled = true;
    translateBtn.disabled = true; // 翻译时禁用按钮
    // 隐藏之前的字典信息并清除字典数据
    const dictionaryInline = translationBox.querySelector('#word-master-dictionary-inline');
    if (dictionaryInline) {
      dictionaryInline.style.display = 'none';
    }
    dictionaryData = null; // 清除之前的字典数据
    performTranslation(translationTextDiv, addBtn, selectedTargetLang, translateBtn, selectedSourceLang);
  });
  
  // 设为默认按钮
  setDefaultBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    const selectedSourceLang = sourceLangSelect.value;
    const selectedTargetLang = targetLangSelect.value;
    await chrome.storage.local.set({ 
      defaultSourceLang: selectedSourceLang,
      defaultTargetLang: selectedTargetLang
    });
    showSuccessMessage('已设置为默认语言！');
  });
  
  // 单词本选择下拉框和打开按钮
  const wordbookSelect = translationBox.querySelector('#word-master-wordbook-select');
  const openWordbookBtn = translationBox.querySelector('#word-master-open-wordbook-btn');
  
  // 加载单词本列表
  loadWordbookList(wordbookSelect);
  
  // 添加到单词本按钮（暂时禁用，等待翻译完成）
  addBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (!addBtn.disabled && translation) {
      const selectedWordbookId = wordbookSelect.value;
      if (!selectedWordbookId) {
        showError('请先选择单词本');
        return;
      }
      // 提取基本意思（第一个词性的第一个释义）
      let basicMeaning = translation;
      if (dictionaryData && Array.isArray(dictionaryData) && dictionaryData.length > 0) {
        const entry = dictionaryData[0];
        if (entry && entry.meanings && Array.isArray(entry.meanings) && entry.meanings.length > 0) {
          const firstMeaning = entry.meanings[0];
          if (firstMeaning && firstMeaning.definitions && Array.isArray(firstMeaning.definitions) && firstMeaning.definitions.length > 0) {
            const firstDef = firstMeaning.definitions[0];
            if (firstDef && firstDef.definition) {
              basicMeaning = firstDef.definition;
            }
          }
        }
      }
      await addToWordbook(selectedText, translation, selectedWordbookId, dictionaryData, basicMeaning);
      showSuccessMessage();
      // 刷新单词本列表
      loadWordbookList(wordbookSelect);
    }
  });
  
  // 打开单词本按钮
  openWordbookBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openWordbook();
  });
  
  // 确保body存在
  if (!document.body) {
    console.error('document.body 不存在');
    return;
  }
  
  document.body.appendChild(translationBox);
  
  // 不再自动翻译，等待用户点击翻译按钮
  // performTranslation(translationTextDiv, addBtn, defaultLang);
}

// 执行翻译（异步）- 通过background.js调用API
async function performTranslation(translationTextDiv, addBtn, targetLang = null, translateBtn = null, sourceLang = null) {
  translation = ''; // 重置翻译结果
  
  try {
    // 如果没有指定目标语言，检测或使用默认语言
    if (!targetLang) {
      const result = await chrome.storage.local.get(['defaultTargetLang']);
      targetLang = result.defaultTargetLang || detectLanguage(selectedText);
    }
    
    // 如果没有指定源语言，使用默认源语言
    if (!sourceLang) {
      const result = await chrome.storage.local.get(['defaultSourceLang']);
      sourceLang = result.defaultSourceLang || detectLanguage(selectedText);
    }
    
    // 通过background.js调用翻译API（避免CORS问题）
    chrome.runtime.sendMessage(
      {
        action: 'translate',
        text: selectedText,
        sourceLang: sourceLang,
        targetLang: targetLang
      },
      (response) => {
        // 翻译完成后恢复翻译按钮状态
        if (translateBtn) {
          translateBtn.disabled = false;
        }
        
        if (chrome.runtime.lastError) {
          const errorMsg = chrome.runtime.lastError.message;
          translationTextDiv.textContent = `翻译错误: ${errorMsg}`;
          translationTextDiv.className = 'word-master-target-text word-master-error-text';
          addBtn.disabled = true;
          return;
        }
        
        if (response && response.success) {
          translation = response.translation;
          translationTextDiv.textContent = response.translation;
          translationTextDiv.className = 'word-master-target-text';
          addBtn.disabled = false;
          
          // 自动查询字典（如果是单个单词）
          autoLookupDictionary(selectedText, translationBox, sourceLang);
        } else {
          const errorMsg = response?.error || '翻译失败';
          translationTextDiv.textContent = errorMsg;
          translationTextDiv.className = 'word-master-target-text word-master-error-text';
          addBtn.disabled = true;
        }
      }
    );
  } catch (error) {
    console.error('翻译错误:', error);
    if (translateBtn) {
      translateBtn.disabled = false;
    }
    translationTextDiv.textContent = `翻译错误: ${error.message || '未知错误'}`;
    translationTextDiv.className = 'word-master-target-text word-master-error-text';
    addBtn.disabled = true;
  }
}

// 移除翻译框
function removeTranslationBox() {
  if (translationBox) {
    translationBox.remove();
    translationBox = null;
  }
}

// 检测语言（简单判断）
function detectLanguage(text) {
  // 如果包含中文字符，翻译为英文；否则翻译为中文
  const hasChinese = /[\u4e00-\u9fa5]/.test(text);
  return hasChinese ? 'en' : 'zh-CN';
}

// 注意：translateText函数已迁移到background.js
// 现在翻译请求通过chrome.runtime.sendMessage发送到background.js处理
// 这样可以避免CORS问题，因为background.js有host_permissions

// 加载单词本列表到下拉框
async function loadWordbookList(selectElement) {
  const result = await chrome.storage.local.get(['wordbooks', 'defaultWordbookId']);
  const wordbooks = result.wordbooks || {};
  const defaultWordbookId = result.defaultWordbookId || 'default';
  
  // 如果没有单词本，创建默认单词本
  if (!wordbooks['default']) {
    wordbooks['default'] = {
      id: 'default',
      name: '默认单词本',
      words: []
    };
    await chrome.storage.local.set({ wordbooks: wordbooks });
  }
  
  // 清空下拉框
  selectElement.innerHTML = '';
  
  // 添加选项
  Object.values(wordbooks).forEach(wordbook => {
    const option = document.createElement('option');
    option.value = wordbook.id;
    option.textContent = `${wordbook.name} (${wordbook.words?.length || 0})`;
    if (wordbook.id === defaultWordbookId) {
      option.selected = true;
    }
    selectElement.appendChild(option);
  });
}

// 打开单词本UI
function openWordbook() {
  const url = chrome.runtime.getURL('wordbook.html');
  window.open(url, 'WordMasterWordbook', 'width=800,height=700,scrollbars=yes');
}

// 添加到单词本（支持多单词本）
async function addToWordbook(word, translation, wordbookId = null, dictionaryData = null, basicMeaning = null) {
  // 获取默认单词本ID
  if (!wordbookId) {
    const result = await chrome.storage.local.get(['defaultWordbookId']);
    wordbookId = result.defaultWordbookId || 'default';
  }
  
  const today = new Date().toISOString().split('T')[0];
  const reviewDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0]; // 明天
  
  const wordItem = {
    word: word.trim(),
    translation: translation || '', // 翻译（总是保存，即使有字典解释）
    basicMeaning: basicMeaning || translation || '', // 基本意思（用于显示）
    dictionaryData: dictionaryData, // 完整的字典数据
    addDate: today,
    reviewDate: reviewDate
  };
  
  // 获取单词本集合
  const result = await chrome.storage.local.get(['wordbooks']);
  let wordbooks = result.wordbooks || {};
  
  // 如果没有指定单词本，使用默认单词本
  if (!wordbooks[wordbookId]) {
    wordbooks[wordbookId] = {
      id: wordbookId,
      name: wordbookId === 'default' ? '默认单词本' : `单词本 ${wordbookId}`,
      words: []
    };
  }
  
  // 检查是否已存在
  const exists = wordbooks[wordbookId].words.some(item => item.word === wordItem.word);
  if (exists) {
    return; // 已存在，不重复添加
  }
  
  // 添加到指定单词本
  wordbooks[wordbookId].words.push(wordItem);
  await chrome.storage.local.set({ wordbooks: wordbooks });
}

// 显示错误消息
function showError(message) {
  const errorDiv = document.createElement('div');
  errorDiv.className = 'word-master-message word-master-error';
  errorDiv.textContent = message;
  document.body.appendChild(errorDiv);
  
  setTimeout(() => {
    errorDiv.remove();
  }, 3000);
}

// 显示成功消息
function showSuccessMessage(message = '已添加到单词本！') {
  const successDiv = document.createElement('div');
  successDiv.className = 'word-master-message word-master-success';
  successDiv.textContent = message;
  document.body.appendChild(successDiv);
  
  setTimeout(() => {
    successDiv.remove();
  }, 2000);
}

// 监听文字选择
document.addEventListener('mouseup', (e) => {
  if (!isEnabled) return;
  
  // 如果点击的是翻译框内部，不处理（避免关闭翻译框）
  if (translationBox && (translationBox === e.target || translationBox.contains(e.target))) {
    return;
  }
  
  const selection = window.getSelection();
  const text = selection.toString().trim();
  
  if (text.length > 0) {
    selectedText = text;
    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    currentSelectionRect = rect;
    
    // 移除之前的浮动按钮和翻译框
    removeFloatingButton();
    removeTranslationBox();
    
    // 创建浮动按钮（点击按钮后才显示翻译对话框）
    createFloatingButton(rect);
  } else {
    // 如果没有选择文字，只移除浮动按钮，不移除翻译框
    removeFloatingButton();
  }
});

// 点击其他地方时移除浮动按钮
document.addEventListener('mousedown', (e) => {
  // 如果点击的是浮动按钮或翻译框，不处理（让它们自己处理点击事件）
  if (floatingButton && (floatingButton === e.target || floatingButton.contains(e.target))) {
    return; // 让按钮的click事件正常触发
  }
  
  // 如果点击的是翻译框或其内部元素，不处理（阻止关闭）
  if (translationBox && (translationBox === e.target || translationBox.contains(e.target))) {
    e.stopPropagation(); // 阻止事件冒泡
    return;
  }
  
  // 如果点击的是输入框或可编辑元素，不处理
  if (isTextSelection(e)) {
    return;
  }
  
  // 其他情况移除浮动按钮
  removeFloatingButton();
});

// 判断是否是文字选择操作
function isTextSelection(e) {
  const target = e.target;
  const tagName = target.tagName.toLowerCase();
  return ['input', 'textarea'].includes(tagName) || target.isContentEditable;
}

// 自动查询字典（在翻译成功后调用）
async function autoLookupDictionary(word, translationBox, sourceLang = null) {
  // 清理单词：只取第一个单词（如果有多个单词）
  const cleanWord = word.trim().split(/\s+/)[0].toLowerCase().replace(/[^\w]/g, '');
  
  // 检查是否是单个单词（不包含空格）
  if (!cleanWord || word.trim().split(/\s+/).length > 1) {
    return; // 不是单个单词，不查询
  }
  
  // 检测是否为中文（中文目前字典支持有限）
  const hasChinese = /[\u4e00-\u9fa5]/.test(word);
  if (hasChinese) {
    return; // 包含中文，暂不查询（可以后续添加中文字典支持）
  }
  
  // 获取内联字典显示区域
  const dictionaryInline = translationBox.querySelector('#word-master-dictionary-inline');
  if (!dictionaryInline) {
    return;
  }
  
  // 显示加载状态
  dictionaryInline.style.display = 'block';
  dictionaryInline.innerHTML = '<div class="word-master-dictionary-loading-inline">查询字典中...</div>';
  
  try {
    // 通过background.js调用字典API，传递源语言信息
    chrome.runtime.sendMessage(
      {
        action: 'lookupDictionary',
        word: cleanWord,
        sourceLang: sourceLang
      },
      (response) => {
        if (chrome.runtime.lastError) {
          dictionaryInline.style.display = 'none';
          return;
        }
        
        if (response && response.success) {
          dictionaryData = response.data; // 保存字典数据
          displayDictionaryInline(response.data, dictionaryInline, cleanWord);
        } else {
          // 查询失败，隐藏字典区域
          dictionaryInline.style.display = 'none';
          dictionaryData = null; // 清除字典数据
        }
      }
    );
  } catch (error) {
    dictionaryInline.style.display = 'none';
  }
}

// 在翻译结果下方显示字典信息（简化版）
function displayDictionaryInline(data, container, word) {
  if (!data || !Array.isArray(data) || data.length === 0) {
    container.style.display = 'none';
    return;
  }
  
  const entry = data[0]; // 只显示第一个词条
  
  // 提取音标和音频
  let phonetic = entry.phonetic || '';
  let audioUrl = '';
  
  if (entry.phonetics && Array.isArray(entry.phonetics)) {
    const phoneticEntry = entry.phonetics.find(p => p.text) || entry.phonetics[0];
    if (phoneticEntry) {
      phonetic = phonetic || phoneticEntry.text || '';
      audioUrl = phoneticEntry.audio || '';
    }
  }
  
  let html = '<div class="word-master-dictionary-inline-content">';
  
  // 单词和音标
  html += `<div class="word-master-dictionary-inline-header">`;
  html += `<span class="word-master-dictionary-inline-word">${entry.word || word}`;
  if (phonetic) {
    html += ` <span class="word-master-dictionary-inline-phonetic">${phonetic}</span>`;
  }
  if (audioUrl) {
    html += ` <button class="word-master-dictionary-inline-audio-btn" data-audio="${audioUrl}" title="播放发音">🔊</button>`;
  }
  html += `</span>`;
  html += `</div>`;
  
  // 显示词性和释义
  if (entry.meanings && Array.isArray(entry.meanings) && entry.meanings.length > 0) {
    let meaningCount = 0;
    entry.meanings.forEach((meaning) => {
      if (meaningCount >= 2) return; // 最多显示2个词性
      
      const partOfSpeech = meaning.partOfSpeech || '';
      
      // 确保definitions存在且是数组
      const definitions = meaning.definitions || [];
      
      if (definitions.length > 0) {
        html += `<div class="word-master-dictionary-inline-meaning">`;
        if (partOfSpeech) {
          html += `<span class="word-master-dictionary-inline-pos">${partOfSpeech}</span>`;
        }
        
        // 只显示前2个释义
        const defs = definitions.slice(0, 2);
        html += `<div class="word-master-dictionary-inline-defs">`;
        defs.forEach((def, index) => {
          // 确保definition是字符串
          const definitionText = typeof def === 'string' ? def : (def.definition || def.text || def.gloss || '');
          
          if (definitionText && definitionText.trim()) {
            html += `<div class="word-master-dictionary-inline-def">`;
            html += `<span class="word-master-dictionary-inline-def-number">${index + 1}.</span>`;
            html += `<span class="word-master-dictionary-inline-def-text">${definitionText}</span>`;
            
            // 显示例句
            const example = typeof def === 'string' ? '' : (def.example || def.examples?.[0] || '');
            if (example) {
              const exampleText = typeof example === 'string' ? example : (example.text || example);
              if (exampleText) {
                html += `<div class="word-master-dictionary-inline-example">例: ${exampleText}</div>`;
              }
            }
            html += `</div>`;
          }
        });
        html += `</div>`;
        html += `</div>`;
        
        meaningCount++;
      }
    });
    
    if (meaningCount === 0) {
      html += `<div class="word-master-dictionary-inline-meaning">`;
      html += `<div class="word-master-dictionary-inline-defs">`;
      html += `<div class="word-master-dictionary-inline-def">`;
      html += `<span class="word-master-dictionary-inline-def-text">暂无详细释义</span>`;
      html += `</div>`;
      html += `</div>`;
      html += `</div>`;
    }
  } else {
    // 如果没有meanings，尝试其他可能的字段
    html += `<div class="word-master-dictionary-inline-meaning">`;
    html += `<div class="word-master-dictionary-inline-defs">`;
    html += `<div class="word-master-dictionary-inline-def">`;
    html += `<span class="word-master-dictionary-inline-def-text">暂无详细释义</span>`;
    html += `</div>`;
    html += `</div>`;
    html += `</div>`;
  }
  
  html += '</div>';
  container.innerHTML = html;
  container.style.display = 'block';
  
  // 添加音频播放功能
  container.querySelectorAll('.word-master-dictionary-inline-audio-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const audioUrl = btn.dataset.audio;
      if (audioUrl) {
        const audio = new Audio(audioUrl);
        audio.play().catch(err => {
          console.error('播放音频失败:', err);
        });
      }
    });
  });
}

// 查询字典（手动查询，用于字典标签页）
async function lookupDictionary(word, contentDiv, btn) {
  // 清理单词：只取第一个单词（如果有多个单词）
  const cleanWord = word.trim().split(/\s+/)[0].toLowerCase().replace(/[^\w]/g, '');
  
  if (!cleanWord) {
    contentDiv.innerHTML = '<div class="word-master-dictionary-error">请输入有效的单词</div>';
    return;
  }
  
  // 检测是否为中文（字典API主要支持英文）
  const hasChinese = /[\u4e00-\u9fa5]/.test(word);
  if (hasChinese) {
    contentDiv.innerHTML = '<div class="word-master-dictionary-error">字典功能目前主要支持英文单词，请选择英文单词进行查询</div>';
    return;
  }
  
  // 检查是否只包含英文字母
  if (!/^[a-z]+$/i.test(cleanWord)) {
    contentDiv.innerHTML = '<div class="word-master-dictionary-error">请输入有效的英文单词</div>';
    return;
  }
  
  // 显示加载状态
  contentDiv.innerHTML = '<div class="word-master-dictionary-loading">查询中...</div>';
  btn.disabled = true;
  
  try {
    // 通过background.js调用字典API
    chrome.runtime.sendMessage(
      {
        action: 'lookupDictionary',
        word: cleanWord
      },
      (response) => {
        btn.disabled = false;
        
        if (chrome.runtime.lastError) {
          contentDiv.innerHTML = `<div class="word-master-dictionary-error">查询错误: ${chrome.runtime.lastError.message}</div>`;
          return;
        }
        
        if (response && response.success) {
          displayDictionaryInfo(response.data, contentDiv, cleanWord);
        } else {
          const errorMsg = response?.error || '查询失败';
          contentDiv.innerHTML = `<div class="word-master-dictionary-error">${errorMsg}</div>`;
        }
      }
    );
  } catch (error) {
    btn.disabled = false;
    contentDiv.innerHTML = `<div class="word-master-dictionary-error">查询错误: ${error.message || '未知错误'}</div>`;
  }
}

// 显示字典信息
function displayDictionaryInfo(data, contentDiv, word) {
  if (!data || !Array.isArray(data) || data.length === 0) {
    contentDiv.innerHTML = '<div class="word-master-dictionary-error">未找到该单词的字典信息</div>';
    return;
  }
  
  let html = '';
  
  // 处理每个词条（可能有多个词性）
  data.forEach((entry, entryIndex) => {
    const wordText = entry.word || word;
    const phonetic = entry.phonetic || entry.phonetics?.find(p => p.text)?.text || '';
    const audioUrl = entry.phonetics?.find(p => p.audio)?.audio || '';
    
    html += `<div class="word-master-dictionary-entry">`;
    html += `<div class="word-master-dictionary-word">${wordText}`;
    if (phonetic) {
      html += ` <span class="word-master-dictionary-phonetic">${phonetic}</span>`;
    }
    if (audioUrl) {
      html += ` <button class="word-master-dictionary-audio-btn" data-audio="${audioUrl}">🔊</button>`;
    }
    html += `</div>`;
    
    // 显示词性和释义
    if (entry.meanings && Array.isArray(entry.meanings)) {
      entry.meanings.forEach((meaning, meaningIndex) => {
        const partOfSpeech = meaning.partOfSpeech || '';
        html += `<div class="word-master-dictionary-meaning">`;
        if (partOfSpeech) {
          html += `<div class="word-master-dictionary-pos">${partOfSpeech}</div>`;
        }
        
        if (meaning.definitions && Array.isArray(meaning.definitions)) {
          html += `<ul class="word-master-dictionary-definitions">`;
          meaning.definitions.forEach((def, defIndex) => {
            html += `<li class="word-master-dictionary-definition">`;
            html += `<div class="word-master-dictionary-definition-text">${def.definition || ''}</div>`;
            if (def.example) {
              html += `<div class="word-master-dictionary-example">例: ${def.example}</div>`;
            }
            if (def.synonyms && def.synonyms.length > 0) {
              html += `<div class="word-master-dictionary-synonyms">同义词: ${def.synonyms.join(', ')}</div>`;
            }
            if (def.antonyms && def.antonyms.length > 0) {
              html += `<div class="word-master-dictionary-antonyms">反义词: ${def.antonyms.join(', ')}</div>`;
            }
            html += `</li>`;
          });
          html += `</ul>`;
        }
        
        // 显示同义词和反义词（在词性级别）
        if (meaning.synonyms && meaning.synonyms.length > 0) {
          html += `<div class="word-master-dictionary-synonyms">同义词: ${meaning.synonyms.join(', ')}</div>`;
        }
        if (meaning.antonyms && meaning.antonyms.length > 0) {
          html += `<div class="word-master-dictionary-antonyms">反义词: ${meaning.antonyms.join(', ')}</div>`;
        }
        
        html += `</div>`;
      });
    }
    
    html += `</div>`;
  });
  
  contentDiv.innerHTML = html;
  
  // 添加音频播放功能
  contentDiv.querySelectorAll('.word-master-dictionary-audio-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const audioUrl = btn.dataset.audio;
      if (audioUrl) {
        const audio = new Audio(audioUrl);
        audio.play().catch(err => {
          console.error('播放音频失败:', err);
        });
      }
    });
  });
}
