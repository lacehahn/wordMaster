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
