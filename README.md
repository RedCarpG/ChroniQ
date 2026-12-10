<p align="center">
  <img src="public/favicon.svg" width="88" alt="星曆 ChroniQ 标志" />
</p>

<h1 align="center">星曆 ChroniQ</h1>

<p align="center">
  <b>抬头看星，低头查历。🌌</b><br />
  从「今天农历几号」到「今晚木星在哪」，再到一张属于你的命盘。
</p>

<p align="center">
  <a href="https://redcarpg.github.io/ChroniQ/"><img src="https://img.shields.io/badge/Live_Demo-Open_ChroniQ-d8bf8c?style=for-the-badge" alt="打开星曆在线体验" /></a>
</p>

<p align="center">
  <a href="https://github.com/RedCarpG/ChroniQ/actions/workflows/pages.yml"><img src="https://github.com/RedCarpG/ChroniQ/actions/workflows/pages.yml/badge.svg?branch=main" alt="构建与部署状态" /></a>
  <img src="https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178c6?logo=typescript&logoColor=white" alt="TypeScript 严格检查" />
  <img src="https://img.shields.io/badge/PWA-Offline_ready-8b83c5" alt="PWA 支持离线" />
</p>

<p align="center">
  <b>中文</b> · <a href="README.en.md">English</a> · <a href="docs/SPEC.zh-CN.md">中文 Spec</a> · <a href="docs/SPEC.en.md">English Spec</a>
</p>

---

## 🌌 给浏览器开一扇天窗

不用注册，不用配置 API，也不用先懂一堆术语。打开网页，日历、月亮、星空和排盘工具都在这里。

[![ChroniQ 天象实景：夏夜星空、星座连线与天体信息](https://raw.githubusercontent.com/RedCarpG/assets/main/chroniq/sky.jpg)](https://redcarpg.github.io/ChroniQ/)

<p align="center"><sub>真实页面截图 · 时间与地点都可以自己选 · 点图直接体验</sub></p>

- **📅 日子要过明白**：农历、节气、月相、宜忌，中法节假日，再加当天的星象，一张日历看清楚。
- **🔭 星空不只当壁纸**：找星、看轨迹、切换西方星座和中国星官，放大后还能看到更多暗星。
- **🧭 不同取法，自己选**：八字、紫微、西洋星盘放在一起，流派设置附说明与出处。
- **🪙 心里有事，问一卦**：在夜里的案几上掷三枚铜钱，按朱熹的规则列出该读的卦辞、爻辞；保存的卦只在本机，可导出备份。
- **🔒 出生信息留在本机**：本地计算、本地保存；支持分享链接、图片导出和打印。
- **📱 手机也能装进口袋**：响应式布局、深浅主题、中文 / English，完成缓存后可离线使用。

> 🌙 今天宜：给忙碌暂停一下，看看月亮。

## 📸 先逛一圈

九个页面，各管一片天地。上面是天象，下面挑了几页，也都是当前版本的真实截图，点击可看大图；「今日」和「人生时间轴」见 [功能详解](docs/features.md)。

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="https://raw.githubusercontent.com/RedCarpG/assets/main/chroniq/calendar.jpg"><img src="https://raw.githubusercontent.com/RedCarpG/assets/main/chroniq/calendar.jpg" alt="浅色日历：月视图、农历月相与当日黄历详情" /></a>
      <br /><b>📅 日历｜今天是什么日子？</b><br />
      月 / 周 / 年视图，农历、节气、宜忌，当天的天象与星象，以及已保存命盘的重要日期。
    </td>
    <td width="50%" valign="top">
      <a href="https://raw.githubusercontent.com/RedCarpG/assets/main/chroniq/moon.jpg"><img src="https://raw.githubusercontent.com/RedCarpG/assets/main/chroniq/moon.jpg" alt="观月：月球表面、月相、月出月落与月度变化" /></a>
      <br /><b>🌕 观月｜今晚的月亮长这样</b><br />
      月亮铺满屏幕，从肉眼视野一路放大到环形山；拖动改时间，看月食时的地影，还能生成月相海报。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="https://raw.githubusercontent.com/RedCarpG/assets/main/chroniq/solar.jpg"><img src="https://raw.githubusercontent.com/RedCarpG/assets/main/chroniq/solar.jpg" alt="太阳系：行星轨道、位置、距离和顺逆行信息" /></a>
      <br /><b>🪐 太阳系｜让行星跑一会儿</b><br />
      从金星缩放到冥王星，俯视或斜视，播放时间看它们沿轨道前进；选一颗行星，看它怎样「逆行」。
    </td>
    <td width="50%" valign="top">
      <a href="https://raw.githubusercontent.com/RedCarpG/assets/main/chroniq/bazi.jpg"><img src="https://raw.githubusercontent.com/RedCarpG/assets/main/chroniq/bazi.jpg" alt="八字：出生信息、四柱排盘及岁运信息" /></a>
      <br /><b>🧮 八字｜四柱与岁运，一起看</b><br />
      十神、神煞、大运流年，真太阳时和流派规则可切换。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="https://raw.githubusercontent.com/RedCarpG/assets/main/chroniq/ziwei.jpg"><img src="https://raw.githubusercontent.com/RedCarpG/assets/main/chroniq/ziwei.jpg" alt="紫微斗数：十二宫命盘、星曜与四化" /></a>
      <br /><b>✨ 紫微斗数｜十二宫里慢慢逛</b><br />
      星曜、四化飞星与多级运限，点选宫位和运限查看关联。
    </td>
    <td width="50%" valign="top">
      <a href="https://raw.githubusercontent.com/RedCarpG/assets/main/chroniq/star.jpg"><img src="https://raw.githubusercontent.com/RedCarpG/assets/main/chroniq/star.jpg" alt="西洋星盘：本命盘、行星位置和相位" /></a>
      <br /><b>♈ 西洋星盘｜不止一个太阳星座</b><br />
      本命、行运、推运、合盘、组合盘，宫位制等计算方法可选。
    </td>
  </tr>
</table>

截图使用演示出生数据与固定观测时刻，不代表打开网页时的实时天象。截图设置见 [图片说明](docs/screenshots.md)。完整操作见 [功能详解](docs/features.md)。

## 🛠️ 想自己跑起来？

推荐 **Node.js 22**（与 CI 一致）和 npm。在仓库根目录执行：

```bash
npm ci
npm run dev
```

就这两步。没有后端、数据库或 API 密钥需要准备。

<details>
<summary><b>展开开发命令与项目结构</b></summary>

```bash
npm test           # Vitest 测试
npm run typecheck  # TypeScript 检查
npm run build      # 类型检查并生成 dist/
npm run preview    # 预览生产构建，检查 PWA 与离线能力
npm run build:core # 打包 chroniq-core（给别的程序用的计算部分）
```

技术栈：**React 19 + TypeScript + Vite**。`src/components/` 放页面与交互，`src/lib/` 放计算和数据逻辑，`src/i18n/` 放界面翻译；`legacy/` 是旧版参考实现。

开发服务器不注册 Service Worker。推送到 `main` 后，GitHub Actions 会测试、构建并部署到 GitHub Pages；PR 只测试和构建，不部署。

更多内容见 [开发指南](docs/development.md)。

</details>

## 🔒 数据和离线，说明白一点

**出生信息、命盘和偏好保存在当前浏览器，不提供账号或云同步。** 命盘抽屉里可以导出备份文件，换设备时再导入。 分享链接的 `#` 片段包含出生数据和可选地点，接收者可以读取；它不是加密存储。

**AI 解读是可选的，用你自己的 key。** 只有点「生成解读」时，才会把那张盘（含出生日期、时间和地点）由浏览器直接发给你在设置里选的 AI 服务（Claude 或兼容 OpenAI 的接口）；key 只存在这个浏览器里。不想联网也可以复制提示词，自己粘贴到 AI 的网页里。

首次联网加载并完成缓存后，应用可离线使用。部分字体切片和高分辨率月球贴图按需缓存，离线未命中时使用备用字体或较低分辨率资源。新版本等待旧版页面全部关闭后激活。

## 📚 文档导航

| 想了解什么 | 从这里开始 |
| --- | --- |
| 每个页面怎么玩 | [功能详解](docs/features.md) |
| 为什么流派算出来不一样 | [流派说明与出处](docs/schools.md) |
| 开发、翻译和生成脚本 | [开发指南](docs/development.md) |
| 在别的程序里用黄历、排盘、天象（如接 AI） | [chroniq-core](core/README.md) |
| 产品范围、技术契约与验收标准 | **[中文 Spec](docs/SPEC.zh-CN.md) · [English Spec](docs/SPEC.en.md)** |

## 💫 感谢这些「幕后星星」

历法与八字：[tyme4ts](https://github.com/6tail/tyme4ts) · 紫微斗数：[iztro](https://github.com/SylarLong/iztro) · 星体位置：[astronomy-engine](https://github.com/cosinekitty/astronomy) · 星表：[d3-celestial](https://github.com/ofrohn/d3-celestial)

字体：[Noto Serif SC](https://fonts.google.com/noto/specimen/Noto+Serif+SC) / [Cormorant Garamond](https://fonts.google.com/specimen/Cormorant+Garamond)（SIL Open Font License）。月球贴图来源见 [资源说明](src/assets/moon/README.md)。

**许可：** 计算层（`core/`、`src/lib/`，即 [chroniq-core](core/README.md)）以 MIT 发布；其余部分（界面、「天书」风格、AI 解读、文档、素材）保留所有权利。详见 [LICENSE](LICENSE)。

---

<p align="center">
  <a href="https://redcarpg.github.io/ChroniQ/"><b>🚀 不如现在就打开，看看你头顶的星空。</b></a><br />
  <sub>命理内容仅供文化参考。</sub>
</p>
