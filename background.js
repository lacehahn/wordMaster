// 后台服务脚本 - 管理插件状态
chrome.runtime.onInstalled.addListener(() => {
  // 初始化设置
  chrome.storage.local.get(['translationEnabled', 'apiKey'], (result) => {
    if (result.translationEnabled === undefined) {
      chrome.storage.local.set({ translationEnabled: true });
    }
  });
});

// 监听来自popup和content script的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'toggleTranslation') {
    chrome.storage.local.get(['translationEnabled'], (result) => {
      const newState = !result.translationEnabled;
      chrome.storage.local.set({ translationEnabled: newState }, () => {
        updateIcon(newState);
        sendResponse({ enabled: newState });
      });
    });
    return true; // 保持消息通道开放
  }
  
  if (request.action === 'getTranslationState') {
    chrome.storage.local.get(['translationEnabled'], (result) => {
      sendResponse({ enabled: result.translationEnabled !== false });
    });
    return true;
  }
  
  // 处理翻译请求
  if (request.action === 'translate') {
    handleTranslate(request.text, request.sourceLang, request.targetLang, sendResponse);
    return true; // 保持消息通道开放（异步操作）
  }
  
  // 处理字典查询请求
  if (request.action === 'lookupDictionary') {
    handleDictionaryLookup(request.word, sendResponse, request.sourceLang);
    return true; // 保持消息通道开放（异步操作）
  }
});

// 处理翻译请求（在background中调用API避免CORS问题）
async function handleTranslate(text, sourceLang, targetLang, sendResponse) {
  try {
    const result = await chrome.storage.local.get(['apiKey']);
    const apiKey = result.apiKey;
    
    if (!apiKey) {
      sendResponse({ 
        success: false, 
        error: '请先在设置中配置Google Translate API Key' 
      });
      return;
    }
    
    // 构建请求体
    const requestBody = {
      q: text,
      target: targetLang,
    };
    
    // 如果指定了源语言，添加到请求中
    if (sourceLang) {
      requestBody.source = sourceLang;
    }
    
    // 调用Google Translate API v2
    const response = await fetch(
      `https://translation.googleapis.com/language/translate/v2?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      }
    );
    
    if (!response.ok) {
      const errorData = await response.json();
      const errorMsg = errorData.error?.message || '翻译请求失败';
      sendResponse({ 
        success: false, 
        error: errorMsg,
        details: errorData 
      });
      return;
    }
    
    const data = await response.json();
    if (data.data && data.data.translations && data.data.translations[0]) {
      sendResponse({ 
        success: true, 
        translation: data.data.translations[0].translatedText 
      });
    } else {
      sendResponse({ 
        success: false, 
        error: '翻译API返回格式错误' 
      });
    }
  } catch (error) {
    console.error('翻译错误:', error);
    sendResponse({ 
      success: false, 
      error: error.message || '未知错误' 
    });
  }
}

// 语言代码映射（Google Translate -> ISO 639-1）
const languageCodeMap = {
  'en': 'en',
  'zh-CN': 'zh',
  'zh-TW': 'zh',
  'es': 'es',
  'fr': 'fr',
  'de': 'de',
  'it': 'it',
  'pt': 'pt',
  'ru': 'ru',
  'ja': 'ja',
  'ko': 'ko',
  'ar': 'ar',
  'nl': 'nl',
  'pl': 'pl',
  'tr': 'tr',
  'el': 'el',
  'hi': 'hi',
  'th': 'th',
  'vi': 'vi',
  'cs': 'cs',
  'sv': 'sv',
  'da': 'da',
  'fi': 'fi',
  'no': 'no',
  'he': 'he',
  'id': 'id',
  'uk': 'uk',
  'ro': 'ro',
  'hu': 'hu',
  'bg': 'bg',
  'hr': 'hr',
  'sk': 'sk',
  'sl': 'sl',
  'sr': 'sr',
  'ca': 'ca',
  'et': 'et',
  'lv': 'lv',
  'lt': 'lt',
  'mt': 'mt',
  'ga': 'ga',
  'cy': 'cy',
  'is': 'is',
  'mk': 'mk',
  'sq': 'sq',
  'bs': 'bs',
  'eu': 'eu',
  'gl': 'gl',
  'lb': 'lb',
  'ms': 'ms',
  'sw': 'sw',
  'af': 'af',
  'az': 'az',
  'be': 'be',
  'bn': 'bn',
  'eo': 'eo',
  'fa': 'fa',
  'ka': 'ka',
  'gu': 'gu',
  'ha': 'ha',
  'haw': 'haw',
  'iw': 'he',
  'hmn': 'hmn',
  'ig': 'ig',
  'jw': 'jv',
  'kk': 'kk',
  'km': 'km',
  'kn': 'kn',
  'ku': 'ku',
  'ky': 'ky',
  'lo': 'lo',
  'mg': 'mg',
  'mi': 'mi',
  'ml': 'ml',
  'mn': 'mn',
  'mr': 'mr',
  'my': 'my',
  'ne': 'ne',
  'ny': 'ny',
  'ps': 'ps',
  'si': 'si',
  'sm': 'sm',
  'so': 'so',
  'st': 'st',
  'su': 'su',
  'tg': 'tg',
  'tl': 'tl',
  'ur': 'ur',
  'uz': 'uz',
  'xh': 'xh',
  'yi': 'yi',
  'yo': 'yo',
  'zu': 'zu'
};

// 从Google Translate语言代码转换为ISO 639-1
function getLanguageCode(googleLangCode) {
  return languageCodeMap[googleLangCode] || googleLangCode.split('-')[0];
}

// 查询 dictionaryapi.dev (主要支持英文)
async function queryDictionaryApiDev(word, langCode) {
  // 只对英文使用这个API
  if (langCode !== 'en') {
    return null;
  }
  
  try {
    const response = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
      {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
        },
      }
    );
    
    if (!response.ok) {
      return null;
    }
    
    const data = await response.json();
    if (Array.isArray(data) && data.length > 0) {
      return data;
    }
    return null;
  } catch (error) {
    console.error('dictionaryapi.dev查询错误:', error);
    return null;
  }
}

// 查询 FreeDictionaryAPI.com (支持多语言)
async function queryFreeDictionaryAPI(word, langCode) {
  try {
    const response = await fetch(
      `https://freedictionaryapi.com/api/v1/entries/${langCode}/${encodeURIComponent(word)}`,
      {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
        },
      }
    );
    
    if (!response.ok) {
      return null;
    }
    
    const data = await response.json();
    // FreeDictionaryAPI返回格式可能不同，需要转换
    if (data && (Array.isArray(data) || data.word)) {
      // 如果是数组，直接返回；如果是单个对象，转换为数组格式
      return Array.isArray(data) ? data : [data];
    }
    return null;
  } catch (error) {
    console.error('FreeDictionaryAPI查询错误:', error);
    return null;
  }
}

// 查询 Wiktionary (支持多语言，作为备选)
async function queryWiktionary(word, langCode) {
  try {
    // Wiktionary使用语言代码映射到对应的子域名
    // 主要支持的语言：en, es, fr, de, it, pt, ru, ja, ko, zh, ar等
    const wiktionaryLangMap = {
      'en': 'en',
      'es': 'es',
      'fr': 'fr',
      'de': 'de',
      'it': 'it',
      'pt': 'pt',
      'ru': 'ru',
      'ja': 'ja',
      'ko': 'ko',
      'zh': 'zh',
      'ar': 'ar',
      'nl': 'nl',
      'pl': 'pl',
      'sv': 'sv',
      'da': 'da',
      'fi': 'fi',
      'no': 'no',
      'tr': 'tr',
      'el': 'el',
      'he': 'he',
      'hi': 'hi',
      'th': 'th',
      'vi': 'vi',
      'id': 'id',
      'cs': 'cs',
      'uk': 'uk',
      'ro': 'ro',
      'hu': 'hu'
    };
    
    const wikiLang = wiktionaryLangMap[langCode] || 'en';
    const searchWord = word.charAt(0).toUpperCase() + word.slice(1); // 首字母大写
    
    // 使用MediaWiki API查询 - 获取完整内容而不是摘要
    const apiUrl = `https://${wikiLang}.wiktionary.org/w/api.php?` + new URLSearchParams({
      action: 'query',
      format: 'json',
      prop: 'revisions',
      titles: searchWord,
      rvprop: 'content',
      rvslots: 'main',
      origin: '*'
    });
    
    const response = await fetch(apiUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
    });
    
    if (!response.ok) {
      console.error(`Wiktionary响应错误: ${response.status} ${response.statusText}`);
      return null;
    }
    
    const data = await response.json();
    
    // 解析MediaWiki API响应
    if (data.query && data.query.pages) {
      const pages = Object.values(data.query.pages);
      if (pages.length > 0) {
        const page = pages[0];
        // 检查是否有missing字段（页面不存在）
        if (page.missing) {
          return null;
        }
        
        // 获取revisions内容
        if (page.revisions && page.revisions[0] && page.revisions[0].slots && page.revisions[0].slots.main) {
          const content = page.revisions[0].slots.main['*'];
          return {
            extract: content,
            title: page.title
          };
        }
      }
    }
    return null;
  } catch (error) {
    console.error('Wiktionary查询错误:', error);
    return null;
  }
}

// 转换Wiktionary数据格式为标准格式
function convertWiktionaryFormat(wikiData, word) {
  if (!wikiData || !wikiData.extract) {
    return null;
  }
  
  const extract = wikiData.extract;
  
  // 解析Wiktionary的文本格式
  // 格式通常是：== 语言 ==\n=== 词性 ===\n# 释义\n# 释义\n等
  
  const converted = {
    word: word,
    phonetic: '',
    phonetics: [],
    meanings: []
  };
  
  // 提取音标（通常在IPA标记中）
  const ipaMatch = extract.match(/IPA[：:]\s*([^\n]+)/i) || 
                   extract.match(/\[IPA[：:]\s*([^\]]+)\]/i) ||
                   extract.match(/{{IPA\|([^}]+)}}/i) ||
                   extract.match(/\[([^\]]+)\]/);
  if (ipaMatch) {
    converted.phonetic = ipaMatch[1] || ipaMatch[0];
    converted.phonetics.push({
      text: converted.phonetic,
      audio: ''
    });
  }
  
  // 按行解析内容
  const lines = extract.split('\n').filter(line => line.trim());
  
  let currentPos = '';
  let currentDefs = [];
  let inLanguageSection = false;
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    
    // 检测语言标记（== 语言 ==）
    const langMatch = line.match(/^==\s*(.+?)\s*==$/);
    if (langMatch) {
      inLanguageSection = true;
      continue;
    }
    
    // 检测词性标记（=== 词性 === 或 ==== 词性 ====）
    const posMatch = line.match(/^={3,4}\s*(.+?)\s*={3,4}$/);
    if (posMatch) {
      // 保存之前的词性数据
      if (currentPos && currentDefs.length > 0) {
        converted.meanings.push({
          partOfSpeech: currentPos,
          definitions: currentDefs
        });
      }
      
      // 开始新的词性
      currentPos = posMatch[1].toLowerCase().trim();
      currentDefs = [];
      continue;
    }
    
    // 检测释义（以#、*、或数字开头，或者以:开头的定义行）
    if (line.match(/^[#*•\d]/) || line.startsWith('-') || line.startsWith(':')) {
      // 移除标记符号
      let definition = line.replace(/^[#*•\d.\-\s:]+/, '').trim();
      
      // 跳过空行和模板标记
      if (!definition || definition.startsWith('{{') || definition.startsWith('|')) {
        continue;
      }
      
      // 提取例句（通常在引号或括号中）
      let example = '';
      const exampleMatch = definition.match(/[""''「」]([^""''「」]+)[""''「」]/) ||
                          definition.match(/\(([^)]+)\)/);
      if (exampleMatch) {
        example = exampleMatch[1];
        definition = definition.replace(/[""''「」][^""''「」]+[""''「」]/, '').trim();
        definition = definition.replace(/\([^)]+\)/, '').trim();
      }
      
      // 清理定义文本（移除Wiki标记）
      definition = definition
        .replace(/\{\{[^}]+\}\}/g, '') // 移除模板
        .replace(/\[\[([^\]]+)\]\]/g, '$1') // 移除内部链接，保留文本
        .replace(/'''([^']+)'''/g, '$1') // 移除粗体标记
        .replace(/''([^']+)''/g, '$1') // 移除斜体标记
        .replace(/\|/g, '') // 移除管道符
        .trim();
      
      if (definition && definition.length > 3) {
        currentDefs.push({
          definition: definition,
          example: example,
          synonyms: [],
          antonyms: []
        });
      }
    }
  }
  
  // 保存最后一个词性
  if (currentPos && currentDefs.length > 0) {
    converted.meanings.push({
      partOfSpeech: currentPos,
      definitions: currentDefs
    });
  }
  
  // 如果没有解析到任何内容，尝试更宽松的解析
  if (converted.meanings.length === 0) {
    // 查找所有包含定义的段落
    const paragraphs = extract.split(/\n\n+/).filter(p => p.trim().length > 20);
    
    for (const para of paragraphs.slice(0, 5)) {
      const cleanPara = para
        .replace(/\{\{[^}]+\}\}/g, '')
        .replace(/\[\[([^\]]+)\]\]/g, '$1')
        .replace(/'''([^']+)'''/g, '$1')
        .replace(/''([^']+)''/g, '$1')
        .trim();
      
      if (cleanPara.length > 20 && !cleanPara.match(/^={2,}/)) {
        converted.meanings.push({
          partOfSpeech: 'definition',
          definitions: [{
            definition: cleanPara.substring(0, 200), // 限制长度
            example: '',
            synonyms: [],
            antonyms: []
          }]
        });
        break; // 只取第一个
      }
    }
  }
  
  return converted.meanings.length > 0 ? [converted] : null;
}

// 转换FreeDictionaryAPI的数据格式为标准格式
function convertFreeDictionaryFormat(data) {
  if (!data || !Array.isArray(data) || data.length === 0) {
    return null;
  }
  
  // 如果已经是dictionaryapi.dev的格式，直接返回
  if (data[0].meanings && Array.isArray(data[0].meanings) && data[0].meanings.length > 0) {
    return data;
  }
  
  // 转换FreeDictionaryAPI格式
  return data.map(entry => {
    const converted = {
      word: entry.word || entry.headword || entry.entry || '',
      phonetic: entry.pronunciation?.text || entry.phonetic || entry.phonetics?.[0]?.text || '',
      phonetics: [],
      meanings: []
    };
    
    // 处理phonetics
    if (entry.pronunciation) {
      converted.phonetics.push({
        text: entry.pronunciation.text || entry.pronunciation,
        audio: entry.pronunciation.audio || entry.pronunciation.audioUrl
      });
    } else if (entry.phonetics && Array.isArray(entry.phonetics)) {
      converted.phonetics = entry.phonetics.map(p => ({
        text: p.text || p,
        audio: p.audio || p.audioUrl
      }));
    }
    
    // 转换senses为meanings
    if (entry.senses && Array.isArray(entry.senses) && entry.senses.length > 0) {
      const meaningsMap = {};
      
      entry.senses.forEach(sense => {
        const pos = sense.partOfSpeech || sense.pos || entry.partOfSpeech || 'unknown';
        if (!meaningsMap[pos]) {
          meaningsMap[pos] = {
            partOfSpeech: pos,
            definitions: []
          };
        }
        
        // 提取定义
        const definition = sense.definition || sense.gloss || sense.definitions?.[0] || sense.text || '';
        // 提取例句
        let example = '';
        if (sense.example) {
          example = typeof sense.example === 'string' ? sense.example : sense.example.text || '';
        } else if (sense.examples && Array.isArray(sense.examples)) {
          example = sense.examples[0]?.text || sense.examples[0] || '';
        }
        
        if (definition) {
          meaningsMap[pos].definitions.push({
            definition: definition,
            example: example,
            synonyms: sense.synonyms || [],
            antonyms: sense.antonyms || []
          });
        }
      });
      
      converted.meanings = Object.values(meaningsMap);
    } else if (entry.definitions) {
      // 如果有definitions字段
      const defs = Array.isArray(entry.definitions) ? entry.definitions : [entry.definitions];
      converted.meanings = [{
        partOfSpeech: entry.partOfSpeech || 'unknown',
        definitions: defs.map(def => {
          if (typeof def === 'string') {
            return {
              definition: def,
              example: '',
              synonyms: [],
              antonyms: []
            };
          }
          return {
            definition: def.text || def.definition || def.gloss || '',
            example: def.example?.text || def.example || def.examples?.[0]?.text || def.examples?.[0] || '',
            synonyms: def.synonyms || [],
            antonyms: def.antonyms || []
          };
        })
      }];
    } else if (entry.meanings && Array.isArray(entry.meanings)) {
      // 如果已经有meanings字段，但格式可能不同
      converted.meanings = entry.meanings.map(meaning => ({
        partOfSpeech: meaning.partOfSpeech || meaning.pos || 'unknown',
        definitions: (meaning.definitions || []).map(def => ({
          definition: typeof def === 'string' ? def : (def.definition || def.text || def.gloss || ''),
          example: typeof def === 'string' ? '' : (def.example?.text || def.example || def.examples?.[0]?.text || def.examples?.[0] || ''),
          synonyms: def.synonyms || [],
          antonyms: def.antonyms || []
        }))
      }));
    }
    
    // 如果仍然没有meanings，尝试从其他字段提取
    if (converted.meanings.length === 0) {
      // 尝试从entry的其他字段提取信息
      if (entry.etymology || entry.definition || entry.definitions) {
        const defText = entry.definition || entry.definitions?.[0] || entry.etymology || '';
        if (defText) {
          converted.meanings.push({
            partOfSpeech: entry.partOfSpeech || 'unknown',
            definitions: [{
              definition: typeof defText === 'string' ? defText : (defText.text || defText.definition || ''),
              example: '',
              synonyms: [],
              antonyms: []
            }]
          });
        }
      }
    }
    
    return converted;
  });
}

// 处理字典查询请求（支持多源）
async function handleDictionaryLookup(word, sendResponse, sourceLang = null) {
  try {
    // 清理单词：只移除首尾空格，保留原始大小写（Wiktionary可能需要）
    const trimmedWord = word.trim();
    
    if (!trimmedWord) {
      sendResponse({ 
        success: false, 
        error: '请输入有效的单词' 
      });
      return;
    }
    
    // 对于英文，转换为小写；对于其他语言，保留原始大小写
    let cleanWord = trimmedWord;
    let langCode = 'en'; // 默认英文
    if (sourceLang) {
      langCode = getLanguageCode(sourceLang);
    }
    
    // 英文单词转换为小写，其他语言保留原始大小写（某些语言如德语需要大写）
    if (langCode === 'en') {
      cleanWord = trimmedWord.toLowerCase().replace(/[^\w\s]/g, '');
    } else {
      // 对于小语种，只移除标点符号，保留大小写
      cleanWord = trimmedWord.replace(/[^\w\s\u00C0-\u017F\u4e00-\u9fa5]/g, '');
    }
    
    if (!cleanWord) {
      sendResponse({ 
        success: false, 
        error: '请输入有效的单词' 
      });
      return;
    }
    
    let data = null;
    
    if (langCode === 'en') {
      // 英文：优先使用 dictionaryapi.dev
      data = await queryDictionaryApiDev(cleanWord, langCode);
      
      // 如果失败，尝试 FreeDictionaryAPI.com
      if (!data) {
        data = await queryFreeDictionaryAPI(cleanWord, langCode);
        if (data) {
          data = convertFreeDictionaryFormat(data);
        }
      }
      
      // 如果还是失败，尝试Wiktionary作为最后备选
      if (!data) {
        const wikiData = await queryWiktionary(cleanWord, langCode);
        if (wikiData) {
          data = convertWiktionaryFormat(wikiData, cleanWord);
        }
      }
    } else {
      // 小语种：直接使用Wiktionary
      const wikiData = await queryWiktionary(cleanWord, langCode);
      if (wikiData) {
        data = convertWiktionaryFormat(wikiData, cleanWord);
      }
      
      // 如果Wiktionary失败，可以选择不查询或尝试其他API
      // 这里保持为空，不尝试FreeDictionaryAPI
    }
    
    // 验证数据格式
    if (data && Array.isArray(data) && data.length > 0) {
      // 检查是否有有效的meanings
      const hasValidMeanings = data.some(entry => 
        entry.meanings && 
        Array.isArray(entry.meanings) && 
        entry.meanings.length > 0 &&
        entry.meanings.some(m => m.definitions && m.definitions.length > 0)
      );
      
      if (hasValidMeanings) {
        sendResponse({ 
          success: true, 
          data: data 
        });
      } else {
        sendResponse({ 
          success: false, 
          error: '未找到该单词的字典信息' 
        });
      }
    } else {
      sendResponse({ 
        success: false, 
        error: '未找到该单词的字典信息' 
      });
    }
  } catch (error) {
    console.error('字典查询错误:', error);
    sendResponse({ 
      success: false, 
      error: error.message || '字典查询失败' 
    });
  }
}

// 更新图标状态
function updateIcon(enabled) {
  const iconPath = enabled ? {
    "16": "icons/icon16.png",
    "48": "icons/icon48.png",
    "128": "icons/icon128.png"
  } : {
    "16": "icons/icon16-disabled.png",
    "48": "icons/icon48-disabled.png",
    "128": "icons/icon128-disabled.png"
  };
  
  chrome.action.setIcon({ path: iconPath });
}

// 初始化图标状态
chrome.storage.local.get(['translationEnabled'], (result) => {
  const enabled = result.translationEnabled !== false;
  updateIcon(enabled);
});
