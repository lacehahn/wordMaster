// 单词本页面脚本

// 加载单词本数据
async function loadWordbooks() {
  const result = await chrome.storage.local.get(['wordbooks', 'defaultWordbookId']);
  return {
    wordbooks: result.wordbooks || {},
    defaultId: result.defaultWordbookId || 'default'
  };
}

// 获取当前单词本
async function getCurrentWordbook(wordbookId) {
  const { wordbooks } = await loadWordbooks();
  const wordbook = wordbooks[wordbookId] || { words: [], reviewRound: 1, masteredInCurrentRound: {} };
  
  // 初始化复习轮次和已掌握列表
  if (!wordbook.reviewRound) {
    wordbook.reviewRound = 1;
  }
  if (!wordbook.masteredInCurrentRound) {
    wordbook.masteredInCurrentRound = {};
  }
  
  return wordbook;
}

// 渲染单词本
async function renderWordbook() {
  const { wordbooks, defaultId } = await loadWordbooks();
  const select = document.getElementById('wordbookSelect');
  const currentId = select.value || defaultId;
  const currentWordbook = await getCurrentWordbook(currentId);
  
  // 如果没有单词本，创建默认单词本
  if (Object.keys(wordbooks).length === 0) {
    wordbooks['default'] = {
      id: 'default',
      name: '默认单词本',
      words: [],
      reviewRound: 1,
      masteredInCurrentRound: {}
    };
    await chrome.storage.local.set({ wordbooks: wordbooks });
  }
  
  // 更新单词本数据（确保包含reviewRound和masteredInCurrentRound）
  if (wordbooks[currentId]) {
    if (!wordbooks[currentId].reviewRound) {
      wordbooks[currentId].reviewRound = 1;
    }
    if (!wordbooks[currentId].masteredInCurrentRound) {
      wordbooks[currentId].masteredInCurrentRound = {};
    }
    currentWordbook.reviewRound = wordbooks[currentId].reviewRound;
    currentWordbook.masteredInCurrentRound = wordbooks[currentId].masteredInCurrentRound || {};
  }
  
  // 更新下拉框
  select.innerHTML = '';
  Object.values(wordbooks).forEach(wb => {
    const option = document.createElement('option');
    option.value = wb.id;
    option.textContent = `${wb.name} (${wb.words?.length || 0})`;
    if (wb.id === currentId) {
      option.selected = true;
    }
    select.appendChild(option);
  });
  
  // 计算当前可见单词数量（排除已掌握的）
  const masteredInCurrentRound = currentWordbook.masteredInCurrentRound || {};
  const visibleWords = (currentWordbook.words || []).filter((item, index) => {
    const wordKey = `${currentWordbook.reviewRound}_${index}`;
    return !masteredInCurrentRound[wordKey];
  });
  
  // 更新统计
  document.getElementById('stats').textContent = `共 ${currentWordbook.words?.length || 0} 个单词，当前显示 ${visibleWords.length} 个（第${currentWordbook.reviewRound}轮复习）`;
  
  // 渲染单词列表（只显示未掌握的）
  const wordList = document.getElementById('wordList');
  if (!currentWordbook.words || currentWordbook.words.length === 0) {
    wordList.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📖</div><div>单词本为空</div></div>';
    return;
  }
  
  // 如果所有单词都已掌握
  if (visibleWords.length === 0 && currentWordbook.words.length > 0) {
    wordList.innerHTML = '<div class="empty-state"><div class="empty-state-icon">✅</div><div>本轮复习已完成！点击"开始新一轮复习"继续。</div></div>';
    return;
  }
  
  wordList.innerHTML = currentWordbook.words.map((item, index) => {
    const wordKey = `${currentWordbook.reviewRound}_${index}`;
    const isMastered = masteredInCurrentRound[wordKey];
    
    // 已掌握的单词不显示
    if (isMastered) {
      return '';
    }
    
    return `
      <div class="word-item" data-word-index="${index}">
        <div class="word-info">
          <div class="word-text">${escapeHtml(item.word)}</div>
          <div class="word-translation">${escapeHtml(item.translation)}</div>
          <div class="word-meta">添加日期: ${item.addDate} | 复习日期: ${item.reviewDate}</div>
        </div>
        <div class="word-actions">
          <button class="btn-small btn-mastered" data-wordbook-id="${currentId}" data-word-index="${index}">✓ 已掌握</button>
          <button class="btn-small btn-delete" data-wordbook-id="${currentId}" data-index="${index}">删除</button>
        </div>
      </div>
    `;
  }).filter(html => html).join('');
  
  // 添加"已掌握"按钮事件监听
  wordList.querySelectorAll('.btn-mastered').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const wordbookId = btn.getAttribute('data-wordbook-id');
      const wordIndex = parseInt(btn.getAttribute('data-word-index'));
      await markAsMastered(wordbookId, wordIndex);
    });
  });
  
  // 添加删除按钮事件监听
  wordList.querySelectorAll('.btn-delete').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const wordbookId = btn.getAttribute('data-wordbook-id');
      const index = parseInt(btn.getAttribute('data-index'));
      await deleteWord(wordbookId, index);
    });
  });
}

// 删除单词
async function deleteWord(wordbookId, index) {
  if (!confirm('确定要删除这个单词吗？')) return;
  const { wordbooks } = await loadWordbooks();
  if (wordbooks[wordbookId] && wordbooks[wordbookId].words) {
    wordbooks[wordbookId].words.splice(index, 1);
    await chrome.storage.local.set({ wordbooks: wordbooks });
    renderWordbook();
  }
}

// 标记单词为已掌握
async function markAsMastered(wordbookId, wordIndex) {
  const { wordbooks } = await loadWordbooks();
  const wordbook = wordbooks[wordbookId];
  
  if (!wordbook) return;
  
  // 初始化复习轮次和已掌握列表
  if (!wordbook.reviewRound) {
    wordbook.reviewRound = 1;
  }
  if (!wordbook.masteredInCurrentRound) {
    wordbook.masteredInCurrentRound = {};
  }
  
  // 标记为已掌握（使用当前轮次和索引作为键）
  const wordKey = `${wordbook.reviewRound}_${wordIndex}`;
  wordbook.masteredInCurrentRound[wordKey] = true;
  
  await chrome.storage.local.set({ wordbooks: wordbooks });
  renderWordbook();
}

// 添加新单词
async function addNewWord() {
  const wordInput = document.getElementById('newWord');
  const translationInput = document.getElementById('newTranslation');
  
  const word = wordInput.value.trim();
  const translation = translationInput.value.trim();
  
  if (!word) {
    alert('请输入单词');
    return;
  }
  
  const { wordbooks, defaultId } = await loadWordbooks();
  const select = document.getElementById('wordbookSelect');
  const currentId = select.value || defaultId;
  const wordbook = wordbooks[currentId];
  
  if (!wordbook) return;
  
  // 检查是否已存在
  const exists = wordbook.words.some(item => item.word.toLowerCase() === word.toLowerCase());
  if (exists) {
    alert('该单词已存在');
    return;
  }
  
  const today = new Date().toISOString().split('T')[0];
  const reviewDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  
  const wordItem = {
    word: word,
    translation: translation || '',
    addDate: today,
    reviewDate: reviewDate
  };
  
  wordbook.words.push(wordItem);
  
  // 初始化复习相关字段
  if (!wordbook.reviewRound) {
    wordbook.reviewRound = 1;
  }
  if (!wordbook.masteredInCurrentRound) {
    wordbook.masteredInCurrentRound = {};
  }
  
  await chrome.storage.local.set({ wordbooks: wordbooks });
  
  // 清空输入框并隐藏表单
  wordInput.value = '';
  translationInput.value = '';
  document.getElementById('addWordForm').classList.remove('active');
  
  renderWordbook();
}

// 刷新当前单词本
async function refreshWordbook() {
  await renderWordbook();
}

// 开始新一轮复习
async function resetReview() {
  if (!confirm('确定要开始新一轮复习吗？这将重置所有单词的掌握状态。')) {
    return;
  }
  
  const { wordbooks, defaultId } = await loadWordbooks();
  const select = document.getElementById('wordbookSelect');
  const currentId = select.value || defaultId;
  const wordbook = wordbooks[currentId];
  
  if (!wordbook) return;
  
  // 增加复习轮次并清空已掌握列表
  wordbook.reviewRound = (wordbook.reviewRound || 1) + 1;
  wordbook.masteredInCurrentRound = {};
  
  await chrome.storage.local.set({ wordbooks: wordbooks });
  renderWordbook();
  
  alert(`已开始第${wordbook.reviewRound}轮复习！`);
}

// 创建新单词本
async function createWordbook() {
  const name = prompt('请输入单词本名称：');
  if (!name || !name.trim()) return;
  
  const id = 'wordbook_' + Date.now();
  const { wordbooks } = await loadWordbooks();
  wordbooks[id] = { 
    id, 
    name: name.trim(), 
    words: [],
    reviewRound: 1,
    masteredInCurrentRound: {}
  };
  await chrome.storage.local.set({ wordbooks: wordbooks });
  
  // 切换到新创建的单词本
  const select = document.getElementById('wordbookSelect');
  await renderWordbook();
  select.value = id;
  renderWordbook();
}

// HTML转义
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// 事件监听
document.getElementById('wordbookSelect').addEventListener('change', renderWordbook);
document.getElementById('createBtn').addEventListener('click', createWordbook);

// 添加单词相关事件
document.getElementById('addWordBtn').addEventListener('click', () => {
  const form = document.getElementById('addWordForm');
  form.classList.toggle('active');
  if (form.classList.contains('active')) {
    document.getElementById('newWord').focus();
  }
});

document.getElementById('cancelAddBtn').addEventListener('click', () => {
  document.getElementById('addWordForm').classList.remove('active');
  document.getElementById('newWord').value = '';
  document.getElementById('newTranslation').value = '';
});

document.getElementById('confirmAddBtn').addEventListener('click', addNewWord);

// 回车键添加单词
document.getElementById('newWord').addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    document.getElementById('newTranslation').focus();
  }
});

document.getElementById('newTranslation').addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    addNewWord();
  }
});

// 刷新和重置复习按钮
document.getElementById('refreshBtn').addEventListener('click', refreshWordbook);
document.getElementById('resetReviewBtn').addEventListener('click', resetReview);

// 初始化
renderWordbook();
