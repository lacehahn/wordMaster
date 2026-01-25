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
    
    // 统一格式：单词 -> 翻译 -> 字典（如果有）
    const translation = item.translation || '';
    const hasDictionary = item.dictionaryData && Array.isArray(item.dictionaryData) && item.dictionaryData.length > 0;
    
    // 生成字典预览（前10个字符）
    let dictionaryPreview = '';
    if (hasDictionary) {
      const previewText = getDictionaryPreviewText(item.dictionaryData);
      dictionaryPreview = previewText.length > 10 ? previewText.substring(0, 10) + '...' : previewText;
    }
    
    return `
      <div class="word-item" data-word-index="${index}" data-word="${escapeHtml(item.word)}">
        <div class="word-info">
          <div class="word-text">${escapeHtml(item.word)}</div>
          <div class="word-translation">${escapeHtml(translation)}</div>
          ${hasDictionary ? `
            <div class="word-dictionary-preview" data-word-index="${index}" style="cursor: pointer; color: #1a73e8; font-size: 13px; margin-top: 4px;">
              ${escapeHtml(dictionaryPreview)}
            </div>
            <div class="word-dictionary-detail" style="display: none;" data-word-index="${index}"></div>
          ` : ''}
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
  
  // 添加字典预览点击事件监听（展开/折叠字典详情）
  wordList.querySelectorAll('.word-dictionary-preview').forEach(preview => {
    preview.addEventListener('click', async (e) => {
      e.stopPropagation();
      const wordIndex = parseInt(preview.getAttribute('data-word-index'));
      const wordItem = currentWordbook.words[wordIndex];
      
      if (!wordItem || !wordItem.dictionaryData) {
        return;
      }
      
      const detailDiv = wordList.querySelector(`.word-dictionary-detail[data-word-index="${wordIndex}"]`);
      if (!detailDiv) {
        return;
      }
      
      // 切换显示/隐藏
      if (detailDiv.style.display === 'none') {
        // 显示详情
        displayDictionaryDetail(wordItem.dictionaryData, detailDiv, wordItem.word);
        detailDiv.style.display = 'block';
        preview.style.display = 'none'; // 隐藏预览
      } else {
        // 隐藏详情
        detailDiv.style.display = 'none';
        preview.style.display = 'block'; // 显示预览
      }
    });
  });
  
  // 添加双击事件监听（查询字典，如果没有保存的字典数据）
  wordList.querySelectorAll('.word-item').forEach(item => {
    item.addEventListener('dblclick', async (e) => {
      const word = item.getAttribute('data-word');
      const wordIndex = parseInt(item.getAttribute('data-word-index'));
      const wordItem = currentWordbook.words[wordIndex];
      
      // 如果有保存的字典数据，直接展开
      if (wordItem && wordItem.dictionaryData) {
        const preview = item.querySelector('.word-dictionary-preview');
        if (preview) {
          preview.click();
        }
      } else if (word) {
        // 否则查询字典
        await lookupDictionaryForWord(word);
      }
    });
  });
}

// 获取字典预览文本（前10个字符）
function getDictionaryPreviewText(data) {
  if (!data || !Array.isArray(data) || data.length === 0) {
    return '';
  }
  
  const entry = data[0];
  let previewText = '';
  
  // 尝试获取第一个词性的第一个释义
  if (entry.meanings && Array.isArray(entry.meanings) && entry.meanings.length > 0) {
    const firstMeaning = entry.meanings[0];
    if (firstMeaning && firstMeaning.definitions && Array.isArray(firstMeaning.definitions) && firstMeaning.definitions.length > 0) {
      const firstDef = firstMeaning.definitions[0];
      if (firstDef) {
        const definitionText = typeof firstDef === 'string' ? firstDef : (firstDef.definition || firstDef.text || firstDef.gloss || '');
        if (definitionText) {
          previewText = definitionText.trim();
        }
      }
    }
  }
  
  return previewText;
}

// 显示字典详情
function displayDictionaryDetail(data, container, word) {
  if (!data || !Array.isArray(data) || data.length === 0) {
    container.innerHTML = '<div style="padding: 10px; color: #666;">暂无字典信息</div>';
    return;
  }
  
  const entry = data[0];
  let html = '<div style="padding: 12px; background: #f8f9fa; border-radius: 6px; margin-top: 8px; border-left: 3px solid #4285f4; position: relative;">';
  
  // 添加收起按钮
  html += '<button class="dictionary-close-btn" style="position: absolute; top: 8px; right: 8px; background: #dadce0; border: none; border-radius: 50%; width: 24px; height: 24px; cursor: pointer; font-size: 16px; line-height: 1; color: #666;" title="收起">×</button>';
  
  // 音标
  let phonetic = entry.phonetic || '';
  if (entry.phonetics && Array.isArray(entry.phonetics)) {
    const phoneticEntry = entry.phonetics.find(p => p.text) || entry.phonetics[0];
    if (phoneticEntry) {
      phonetic = phonetic || phoneticEntry.text || '';
    }
  }
  
  if (phonetic) {
    html += `<div style="color: #666; font-size: 13px; margin-bottom: 8px;">${escapeHtml(phonetic)}</div>`;
  }
  
  // 显示所有词性和释义
  if (entry.meanings && Array.isArray(entry.meanings) && entry.meanings.length > 0) {
    entry.meanings.forEach((meaning, meaningIdx) => {
      const partOfSpeech = meaning.partOfSpeech || '';
      const definitions = meaning.definitions || [];
      
      if (definitions.length > 0) {
        html += `<div style="margin-bottom: 12px;">`;
        if (partOfSpeech) {
          html += `<div style="font-weight: 600; color: #1a73e8; font-size: 13px; margin-bottom: 6px; text-transform: capitalize;">${escapeHtml(partOfSpeech)}</div>`;
        }
        
        definitions.forEach((def, defIdx) => {
          const definitionText = typeof def === 'string' ? def : (def.definition || def.text || def.gloss || '');
          if (definitionText && definitionText.trim()) {
            html += `<div style="margin-bottom: 6px; padding-left: 12px;">`;
            html += `<span style="color: #1a73e8; font-weight: 600; margin-right: 6px;">${defIdx + 1}.</span>`;
            html += `<span style="color: #202124;">${escapeHtml(definitionText)}</span>`;
            
            // 显示例句
            const example = typeof def === 'string' ? '' : (def.example || def.examples?.[0] || '');
            if (example) {
              const exampleText = typeof example === 'string' ? example : (example.text || example);
              if (exampleText) {
                html += `<div style="color: #666; font-style: italic; margin-top: 4px; margin-left: 20px; font-size: 13px;">例: ${escapeHtml(exampleText)}</div>`;
              }
            }
            html += `</div>`;
          }
        });
        html += `</div>`;
      }
    });
  }
  
  html += '</div>';
  container.innerHTML = html;
  
  // 添加收起按钮事件
  const closeBtn = container.querySelector('.dictionary-close-btn');
  if (closeBtn) {
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      container.style.display = 'none';
      // 显示预览
      const wordIndex = parseInt(container.getAttribute('data-word-index'));
      const preview = document.querySelector(`.word-dictionary-preview[data-word-index="${wordIndex}"]`);
      if (preview) {
        preview.style.display = 'block';
      }
    });
  }
}

// 查询单词的字典信息
async function lookupDictionaryForWord(word) {
  try {
    // 通过background.js调用字典API
    chrome.runtime.sendMessage(
      {
        action: 'lookupDictionary',
        word: word,
        sourceLang: 'en' // 默认英文
      },
      (response) => {
        if (chrome.runtime.lastError) {
          alert(`查询字典失败: ${chrome.runtime.lastError.message}`);
          return;
        }
        
        if (response && response.success && response.data) {
          // 显示字典信息
          showDictionaryModal(word, response.data);
        } else {
          alert(`未找到单词 "${word}" 的字典信息`);
        }
      }
    );
  } catch (error) {
    console.error('查询字典错误:', error);
    alert(`查询字典失败: ${error.message || '未知错误'}`);
  }
}

// 显示字典信息的模态框
function showDictionaryModal(word, data) {
  if (!data || !Array.isArray(data) || data.length === 0) {
    alert('未找到字典信息');
    return;
  }
  
  const entry = data[0];
  let html = `<div style="max-width: 600px; max-height: 500px; overflow-y: auto; padding: 20px;">`;
  html += `<h2 style="margin-bottom: 15px;">${entry.word || word}</h2>`;
  
  if (entry.phonetic) {
    html += `<div style="color: #666; margin-bottom: 15px;">${entry.phonetic}</div>`;
  }
  
  if (entry.meanings && Array.isArray(entry.meanings)) {
    entry.meanings.forEach((meaning, idx) => {
      if (idx >= 3) return; // 最多显示3个词性
      const pos = meaning.partOfSpeech || '';
      html += `<div style="margin-bottom: 15px;">`;
      if (pos) {
        html += `<strong style="color: #1a73e8;">${pos}</strong><br>`;
      }
      if (meaning.definitions && Array.isArray(meaning.definitions)) {
        meaning.definitions.slice(0, 3).forEach((def, defIdx) => {
          html += `<div style="margin: 8px 0; padding-left: 15px;">`;
          html += `<span style="color: #1a73e8;">${defIdx + 1}.</span> ${def.definition || ''}`;
          if (def.example) {
            html += `<div style="color: #666; font-style: italic; margin-top: 4px;">例: ${def.example}</div>`;
          }
          html += `</div>`;
        });
      }
      html += `</div>`;
    });
  }
  
  html += `</div>`;
  
  // 创建模态框
  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0,0,0,0.5);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 10000;
  `;
  
  const content = document.createElement('div');
  content.style.cssText = `
    background: white;
    border-radius: 8px;
    box-shadow: 0 4px 20px rgba(0,0,0,0.3);
    position: relative;
  `;
  content.innerHTML = html;
  
  // 添加关闭按钮
  const closeBtn = document.createElement('button');
  closeBtn.textContent = '×';
  closeBtn.style.cssText = `
    position: absolute;
    top: 10px;
    right: 10px;
    width: 30px;
    height: 30px;
    border: none;
    background: #f1f3f4;
    border-radius: 50%;
    cursor: pointer;
    font-size: 20px;
    line-height: 1;
  `;
  closeBtn.onclick = () => modal.remove();
  content.appendChild(closeBtn);
  
  modal.appendChild(content);
  modal.onclick = (e) => {
    if (e.target === modal) {
      modal.remove();
    }
  };
  
  document.body.appendChild(modal);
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

// 导出功能
const exportBtn = document.getElementById('exportBtn');
const exportDropdown = document.getElementById('exportDropdown');

// 点击导出按钮显示/隐藏下拉菜单
exportBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  exportDropdown.classList.toggle('show');
});

// 点击外部关闭下拉菜单
document.addEventListener('click', (e) => {
  if (!exportBtn.contains(e.target) && !exportDropdown.contains(e.target)) {
    exportDropdown.classList.remove('show');
  }
});

// 导出选项点击事件
document.querySelectorAll('.export-option').forEach(option => {
  option.addEventListener('click', async (e) => {
    e.stopPropagation();
    const format = option.getAttribute('data-format');
    await exportWordbook(format);
    exportDropdown.classList.remove('show');
  });
});

// 导出单词本
async function exportWordbook(format = 'csv') {
  const { wordbooks, defaultId } = await loadWordbooks();
  const select = document.getElementById('wordbookSelect');
  const currentId = select.value || defaultId;
  const wordbook = wordbooks[currentId];
  
  if (!wordbook || !wordbook.words || wordbook.words.length === 0) {
    alert('当前单词本为空，无法导出');
    return;
  }
  
  let content = '';
  let filename = '';
  let mimeType = '';
  
  const wordbookName = wordbook.name || '单词本';
  const timestamp = new Date().toISOString().split('T')[0];
  
  switch (format) {
    case 'csv':
      // CSV格式：单词,翻译,基本意思,添加日期,复习日期
      content = '单词,翻译,基本意思,添加日期,复习日期\n';
      wordbook.words.forEach(item => {
        const word = escapeCsvField(item.word || '');
        const translation = escapeCsvField(item.translation || '');
        const basicMeaning = escapeCsvField(item.basicMeaning || item.translation || '');
        const addDate = item.addDate || '';
        const reviewDate = item.reviewDate || '';
        content += `${word},${translation},${basicMeaning},${addDate},${reviewDate}\n`;
      });
      filename = `${wordbookName}_${timestamp}.csv`;
      mimeType = 'text/csv;charset=utf-8;';
      break;
      
    case 'txt':
      // TXT格式：每行一个单词，格式为 "单词 | 翻译 | 基本意思"
      wordbook.words.forEach((item, index) => {
        const word = item.word || '';
        const translation = item.translation || '';
        const basicMeaning = item.basicMeaning || item.translation || '';
        content += `${index + 1}. ${word} | ${translation} | ${basicMeaning}\n`;
        if (item.addDate || item.reviewDate) {
          content += `   添加日期: ${item.addDate || 'N/A'} | 复习日期: ${item.reviewDate || 'N/A'}\n`;
        }
        content += '\n';
      });
      filename = `${wordbookName}_${timestamp}.txt`;
      mimeType = 'text/plain;charset=utf-8;';
      break;
      
    case 'json':
      // JSON格式：完整的单词本数据
      const exportData = {
        wordbookName: wordbookName,
        exportDate: new Date().toISOString(),
        wordCount: wordbook.words.length,
        words: wordbook.words.map(item => ({
          word: item.word,
          translation: item.translation,
          basicMeaning: item.basicMeaning || item.translation,
          dictionaryData: item.dictionaryData || null,
          addDate: item.addDate,
          reviewDate: item.reviewDate
        }))
      };
      content = JSON.stringify(exportData, null, 2);
      filename = `${wordbookName}_${timestamp}.json`;
      mimeType = 'application/json;charset=utf-8;';
      break;
  }
  
  // 创建下载链接
  const blob = new Blob(['\ufeff' + content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// CSV字段转义
function escapeCsvField(field) {
  if (field === null || field === undefined) {
    return '';
  }
  const str = String(field);
  // 如果包含逗号、引号或换行符，需要用引号包裹，并转义引号
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

// 初始化
renderWordbook();
