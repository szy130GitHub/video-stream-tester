# GitHub Pages 静态介绍页

这个目录是为 GitHub Pages 准备的独立英文介绍页，不依赖 Next.js 服务端、API 路由或 Middleware，也不提供在线播放功能。

主要内容：

- `index.html`：英文收录页，包含产品介绍、功能说明、使用场景、截图、FAQ 和更新记录。
- `styles.css`：响应式页面样式。
- `robots.txt`：搜索引擎抓取声明。
- `sitemap.xml`：站点地图。
- `assets/`：产品截图资源。

部署策略：

- GitHub Pages 只托管静态文件，因此此目录可以直接发布到仓库根目录或 `gh-pages` 分支。
- 现有 Next.js 项目包含动态路由、API 路由和 Middleware，不适合直接作为纯 GitHub Pages 站点运行。
