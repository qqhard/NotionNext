# Cloudflare Pages 静态站

2026-12 起博客从 Vercel 迁到 Cloudflare Pages（项目 `recsys-blog`），目的是月费归零。
做法是「增量静态」：GitHub Actions 里编译 NotionNext、`next start` 起服务，把页面抓成静态文件，再用 wrangler 部署。

- 工作流：`.github/workflows/cf-static.yml`
  - 推送 main：重新编译 + 整站重抓（约 25 分钟）
  - 每小时第 7 分钟、或 n8n 发完日报周报后 `repository_dispatch`（type `blog-update`）：增量，没有改动约 2 分钟结束
  - 手动 `workflow_dispatch`：勾 full 整站重抓（30 天前的日报周报沿用上一版页面，作者 2026-12-06 提的加速）；勾 all 连旧日报周报也重抓（改了样式时用）
- `cf/incremental.py`：比对留底里的归档数据和 Notion 最新数据（文章 lastEditedDate），只重抓改动的文章、首页 / 分页 / 归档、相关分类和标签页；北京时间跨天后的第一轮重抓近 14 天文章（付费锁定到点解锁）；站点信息、链接映射、Notion 配置变了才整站重抓
- 全站公共部分（菜单、公告、最新发布、分类标签、文章总数）每轮写到 `/_global/<locale>.json`，页面挂载后读它换成最新版（`lib/cf/useFreshGlobalProps.js`，开关 `NEXT_PUBLIC_FRESH_GLOBAL`），改菜单、发新文章不用整站重抓；页面 HTML 里自带的那份要等下次整站重抓才更新（只影响不跑 JS 的爬虫）
- `cf/snapshot.py`：抓取工具函数
- `cf/static/`：`_headers`（只给 *.pages.dev 加 noindex，正式域名 blog.recsys-frontier.com 正常收录）、`_redirects`、`_routes.json`；只改这些时 workflow_dispatch 勾 redeploy
- `functions/api/notion-comments.js`：评论接口（Pages Function），评论存 Notion 数据库；`NOTION_TOKEN`、`COMMENTS_DB` 和限频用的 D1 绑定 `RL` 配在 Pages 项目里，不在仓库
- `cf/build.env`：编译期公开配置（主题、评论、统计、付费墙开关）；编译留底按它和博客源码的哈希存，只改工作流 / cf 脚本不会重新编译
- 密钥：仓库 secrets 里有 `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`，以及博客 Notion 只读访客账号的 `NOTION_TOKEN_V2`、`NOTION_ACTIVE_USER`（博客库不公开，编译和抓取都靠它读）
- 图片：`NEXT_PUBLIC_IMAGE_LOCALIZE=true` 时 Notion 图片地址换成本站 `/nimg/<哈希>`（`lib/db/notion/localImage.js`），服务端把对应的 Notion 原地址记进 `.next/nimg-manifest.tsv`，抓完页面后 `incremental.py` 带访客 token 下载缺的图片，全量时清掉不再引用的
- 撤下旧图：文章换图后旧文件不会马上消失（编译留底的清单还记着它）。确认没有页面在用后，把地址加进 `cf/incremental.py` 的 `DROP_IMAGES`，下次有改动的部署时删掉；原地址在 Cloudflare 边缘还有缓存（一年），要另外清缓存才真正打不开

付费文章的全文只在构建机内存里出现；抓下来的页面只有预览，留底缓存（`cf-out`、`.next` 去掉 `.next/cache`）里也没有全文。日志只打路径。

## 跳转（_redirects）

线上 `_redirects` 由 `incremental.py` 的 `write_redirects` 生成：`cf/static/_redirects` 原有规则 + `cf/static/gone-redirects.tsv`（Google 收录过、后来下线的地址：旧日报跳当周周报，没有周报跳报告分类；旧分类跳新分类）+ 英文文章少了 `/en` 的地址。来源地址如今又有页面就不跳，目标文章没了就丢掉这条。Pages 静态跳转上限 2000 条。

## 没有正文的空壳页

主题布局在渲染时才动态加载，`next start` 之后每种布局渲染的第一页只输出加载占位。`incremental.py` 抓完会找出这些页面，趁布局已加载再渲染一遍（`refill_shells`）；重试两遍仍失败的在日志里报 warning。

## 站内搜索（2026-12-15）

只按标题搜，在浏览器端完成：`incremental.py` 每轮把中英文章的标题、链接、日期、分类写到 `/_search/<locale>.json`（不含正文和摘要），搜索页 `pages/search/index.js` 进入时才加载。搜索框统一走 `/search?s=<关键词>`；静态站没有 `/search/<关键词>` 页面，旧链接由 `cf/static/_redirects` 跳过去。
