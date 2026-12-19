# ChroniQ 项目档案

给在这个仓库里干活的 AI 编码会话（和人）看的规矩。仓库是公开的：这里只写通用做法，本机路径和私人约定见文末。

## 先读什么

- [`docs/development.md`](docs/development.md)：技术栈、目录、本地命令，以及几条硬规矩（英文界面词典、繁體专有名词、命理页「简洁 / 详细」与「一幕就是一屏」、PWA 更新）。动界面前必读。
- [`docs/DESIGN.md`](docs/DESIGN.md)：界面设计约定（风格、颜色和字号在哪、例外、截图检查的命令、已知要改的）。改界面前先读它；有 `ui-rules` skill 就一起用（`immersive-cultural-ui` skill 已停用，古风页的做法以 DESIGN.md 为准）。
- [`docs/features.md`](docs/features.md)：每个页面现在做什么，改功能前先对一下。
- [`docs/schools.md`](docs/schools.md)：命理流派差异和出处可信度。改排盘规则、神煞、起运等先看这里，新增流派选项也要写进去。
- [`docs/SPEC.zh-CN.md`](docs/SPEC.zh-CN.md)（英文版 `SPEC.en.md`）：产品范围、输入与时间契约。
- [`docs/rfc/`](docs/rfc/)：进行中的大功能方案（如 `RFC-oracle-lab.md`，问事页），相关研究笔记在 [`docs/research/`](docs/research/)。做这些功能前先读对应的 RFC，做完更新它的「状态」。
- [`core/README.md`](core/README.md)：`chroniq-core` 包（排盘计算单独发布给别的项目用）；动 `core/` 或 `src/lib` 的导出时看。

## 分支和发版

- **`main`** 是正式版，部署到 <https://redcarpg.github.io/ChroniQ/>。
- **`DEV`** 是长期集成线，部署到 <https://redcarpg.github.io/ChroniQ/dev/>（预览版：标题带「[预览]」，左下角有「预览 DEV」小标，不进搜索引擎）。
- **功能分支**从 `DEV` 切出，按内容起名：`feature/…`、`fix/…`、`docs/…`、`ci/…`、`refactor/…`。每个分支在自己的 worktree（`.claude/worktrees/<名字>`）里做，不在主目录里切分支。
- **合进 `DEV`：** 功能分支检查过（见下面「检查」）后，由管理会话 `git merge --no-ff` 进本机 `DEV` 再推送。开发会话只在自己的分支上提交，不推送、不自己合进 `DEV`。
- **发版：** 从 `DEV` 开 PR 进 `main`，CI 通过、用户点头后再合；合进 `main` 后正式站自动更新。不直接往 `main` 推提交。
- **`chroniq-core` 发包**是另一条线：推 `core-v<版本>` 标签触发 `.github/workflows/core-release.yml`，版本号和 `core/package.json` 一致。

## 部署和验收

- `.github/workflows/pages.yml`：推送到 `main` 或 `DEV`（以及手动触发、每月一次的定时任务）时，先对推送的那条线跑测试和构建，再把 `main` 和 `DEV` 两条线的最新提交都构建一遍，`main` 放根目录、`DEV` 放 `dev/`，合成一份一起部署。所以推任意一条线都会顺带刷新另一条。PR 只测试和构建，不部署。
- 预览版的构建参数是 `CHRONIQ_CHANNEL=dev`（`vite.config.ts`、`scripts/preview.ts`），它的 Service Worker 缓存叫 `chroniq-dev-…`，和正式版互不清理；正式版的 Service Worker 不接管 `dev/` 下的请求（`scripts/sw-template.js`）。
- 两个站同源，**设置、命盘等 localStorage 是共用的**：在预览版里改了设置，正式版也会变。测会改存储结构的改动时注意这一点。
- **看得见的改动**（界面、文案、动画、排盘结果）合进 `DEV` 后，在 `/dev/` 上给用户验收，先在待办板上记一条「待看」，用户看过再发版。

## 检查

在功能分支上提交前至少跑：

```bash
npm test           # vitest，含英文词典、繁體对照、Service Worker 等检查
npm run build      # tsc -b 类型检查 + vite 构建
```

动到 `core/` 或 `src/lib` 的导出时再跑：

```bash
npm run build:core
npm run check:core
```

改了预览版相关的构建（`scripts/preview.ts`、`scripts/pwa.ts`、`scripts/sw-template.js`、`vite.config.ts`）时，再用 `CHRONIQ_CHANNEL=dev npm run build` 构建一次，把两份产物分别放到静态服务器的 `/ChroniQ/` 和 `/ChroniQ/dev/` 下打开看。界面改动按 `docs/development.md` 里各节的「检查」截图（宽屏、手机、英文界面、深浅色），再照 `docs/DESIGN.md`「截图检查」跑一遍排版检查。

## 语言

- commit 说明和 PR 标题、描述用英文；页面名和命理术语可以照写中文（如 `问事: the 周易 page …`）。
- 文档（`docs/`、README）、代码里给界面用的文字、和用户说话用中文。代码注释用英文。
- 截图、GIF 不进仓库，放哪见 `docs/development.md`「图片和截图放哪」。

## 本机和私人约定

待办板、主目录归谁、本机路径等不公开的约定，记在私有仓库 dev-assets 的 `chroniq/NOTES.md`，有权限的会话开工先读它。
