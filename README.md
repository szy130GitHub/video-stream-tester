# GitHub Pages 静态内容页

这个目录是为 GitHub Pages 准备的独立静态站点，不依赖 Next.js 服务端、API 路由或 Middleware。

主要内容：

- `index.html`：英文收录页和实际可用的浏览器视频在线播放测试器。
- `styles.css`：响应式页面样式。
- `app.js`：HLS、MP4、WebM、FLV 尝试播放与 RTSP、RTMP、SRT 诊断逻辑。
- `assets/`：页面截图资源。

部署策略：

- GitHub Pages 只托管静态文件，因此此目录可以直接发布到仓库根目录或 `gh-pages` 分支。
- 现有 Next.js 项目包含动态路由、API 路由和 Middleware，不适合直接作为纯 GitHub Pages 站点运行。
