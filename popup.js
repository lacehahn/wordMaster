// Popup脚本 - 设置页面逻辑

// DOM元素
const toggleSwitch = document.getElementById('toggleSwitch');
const apiKeyInput = document.getElementById('apiKey');
const defaultSourceLangSelect = document.getElementById('defaultSourceLang');
const defaultTargetLangSelect = document.getElementById('defaultTargetLang');
const defaultWordbookIdSelect = document.getElementById('defaultWordbookId');
const saveBtn = document.getElementById('saveBtn');
const messageDiv = document.getElementById('message');

// 加载单词本列表到下拉框
async function loadWordbookOptions() {
  const result = await chrome.storage.local.get(['wordbooks']);
  const wordbooks = result.wordbooks || {};
  
  // 如果没有单词本，创建默认单词本
  if (!wordbooks['default']) {
    wordbooks['default'] = {
      id: 'default',
      name: '默认单词本',
      words: []
    };
    await chrome.storage.local.set({ wordbooks: wordbooks });
  }
  
  defaultWordbookIdSelect.innerHTML = '';
  Object.values(wordbooks).forEach(wordbook => {
    const option = document.createElement('option');
    option.value = wordbook.id;
    option.textContent = wordbook.name;
    defaultWordbookIdSelect.appendChild(option);
  });
}

// 加载当前设置
chrome.storage.local.get(['translationEnabled', 'apiKey', 'defaultSourceLang', 'defaultTargetLang', 'defaultWordbookId'], (result) => {
  // 设置开关状态
  const enabled = result.translationEnabled !== false; // 默认为true
  if (enabled) {
    toggleSwitch.classList.add('active');
  }
  
  // 设置API Key（如果有）
  if (result.apiKey) {
    apiKeyInput.value = result.apiKey;
  }
  
  // 设置默认源语言
  if (result.defaultSourceLang) {
    defaultSourceLangSelect.value = result.defaultSourceLang;
  }
  
  // 设置默认目标语言
  if (result.defaultTargetLang) {
    defaultTargetLangSelect.value = result.defaultTargetLang;
  }
  
  // 加载单词本列表
  loadWordbookOptions().then(() => {
    // 设置默认单词本
    if (result.defaultWordbookId) {
      defaultWordbookIdSelect.value = result.defaultWordbookId;
    } else {
      defaultWordbookIdSelect.value = 'default';
    }
  });
});

// 切换翻译功能
toggleSwitch.addEventListener('click', () => {
  toggleSwitch.classList.toggle('active');
  const enabled = toggleSwitch.classList.contains('active');
  
  chrome.runtime.sendMessage({ action: 'toggleTranslation' }, (response) => {
    if (response && response.enabled === enabled) {
      showMessage('翻译功能已' + (enabled ? '开启' : '关闭'), 'success');
    }
  });
});

// 保存设置
saveBtn.addEventListener('click', () => {
  const apiKey = apiKeyInput.value.trim();
  const defaultSourceLang = defaultSourceLangSelect.value;
  const defaultTargetLang = defaultTargetLangSelect.value;
  const defaultWordbookId = defaultWordbookIdSelect.value;
  
  if (!apiKey) {
    showMessage('请输入API Key', 'error');
    return;
  }
  
  chrome.storage.local.set({ 
    apiKey: apiKey,
    defaultSourceLang: defaultSourceLang,
    defaultTargetLang: defaultTargetLang,
    defaultWordbookId: defaultWordbookId
  }, () => {
    showMessage('设置已保存！', 'success');
  });
});

// 显示消息
function showMessage(text, type) {
  messageDiv.textContent = text;
  messageDiv.className = 'message ' + type;
  
  setTimeout(() => {
    messageDiv.className = 'message';
  }, 3000);
}

// Enter键保存
apiKeyInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    saveBtn.click();
  }
});
