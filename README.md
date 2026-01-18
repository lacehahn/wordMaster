# Word Master - 背单词Chrome插件

一个功能强大的Chrome插件，帮助您轻松选择文字、翻译并保存到本地单词本。

## 功能特性

1. **文字选择翻译**
   - 选择页面上的任意文字
   - 自动弹出浮动按钮
   - 点击按钮展开翻译框

2. **智能翻译**
   - 自动检测语言（中文/英文）
   - 使用Google Translate API进行翻译
   - 支持中英文互译

3. **单词本管理**
   - 一键添加单词到本地单词本
   - 记录原文、翻译、添加日期、复习日期
   - 数据保存在本地，隐私安全

4. **状态控制**
   - 通过状态栏图标开启/关闭翻译功能
   - 实时同步状态

5. **设置管理**
   - 配置Google Translate API Key
   - 简洁美观的设置界面

## 安装步骤

1. **下载或克隆项目**
   ```bash
   git clone <repository-url>
   cd wordMaster
   ```

2. **准备图标文件**
   - 在 `icons` 目录下放置以下图标文件：
     - `icon16.png` (16x16像素)
     - `icon48.png` (48x48像素)
     - `icon128.png` (128x128像素)
   - 您可以使用任何图片编辑工具创建图标，或使用在线图标生成器

3. **获取Google Translate API Key**
   - 访问 [Google Cloud Console](https://console.cloud.google.com/)
   - 创建新项目或选择现有项目
   - 启用 "Cloud Translation API"
   - 创建API密钥
   - 详细步骤：https://cloud.google.com/translate/docs/setup

4. **加载插件到Chrome**
   - 打开Chrome浏览器
   - 访问 `chrome://extensions/`
   - 开启右上角的"开发者模式"
   - 点击"加载已解压的扩展程序"
   - 选择项目目录

5. **配置API Key**
   - 点击插件图标
   - 在设置页面输入您的Google Translate API Key
   - 点击"保存设置"

## 使用方法

1. **启用翻译功能**
   - 点击浏览器工具栏上的插件图标
   - 确保"翻译功能"开关为开启状态（绿色）

2. **翻译文字**
   - 在任意网页上选择文字
   - 浮动按钮会自动出现
   - 点击浮动按钮查看翻译

3. **保存单词**
   - 在翻译框中查看翻译结果
   - 点击"加入单词本"按钮
   - 单词会自动保存到本地存储

4. **关闭翻译功能**
   - 点击插件图标
   - 关闭"翻译功能"开关
   - 浮动按钮将不再出现

## 文件结构

```
wordMaster/
├── manifest.json       # 插件配置文件
├── background.js       # 后台服务脚本
├── content.js          # 内容脚本（页面交互）
├── content.css         # 内容样式
├── popup.html          # 设置页面HTML
├── popup.js            # 设置页面脚本
├── icons/              # 图标目录
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md           # 说明文档
```

## 技术栈

- Chrome Extension Manifest V3
- Google Translate API
- Chrome Storage API
- 原生JavaScript（无依赖）

## 注意事项

1. **API Key安全**
   - API Key保存在浏览器本地
   - 请勿分享您的API Key
   - Google Cloud可能会对API调用收费（通常有免费额度）

2. **数据存储**
   - 所有数据存储在浏览器本地
   - 清除浏览器数据会丢失单词本
   - 建议定期备份重要数据

3. **跨域请求**
   - 插件已配置必要的host_permissions
   - 确保网络连接正常以访问Google Translate API

## 开发说明

### 修改样式
编辑 `content.css` 文件来自定义浮动按钮和翻译框的样式。

### 修改功能
- `content.js`: 页面交互逻辑
- `background.js`: 后台状态管理
- `popup.js`: 设置页面逻辑

### 调试
1. 在 `chrome://extensions/` 中找到插件
2. 点击"检查视图"下的"service worker"调试background.js
3. 在网页上右键 > 检查，查看content.js的日志

## 许可证

MIT License

## 更新日志

### v1.0.0
- 初始版本发布
- 实现文字选择翻译功能
- 实现单词本保存功能
- 实现设置界面和API Key配置
