# Hentai-Park 自用站点插件包

已按 Hentai-Park `apiVersion: 2` 协议编写并通过官方运行时验证。

## 包含插件

| 文件 | 站点名 | 分类 | 对应网址 | 说明 |
| --- | --- | --- | --- | --- |
| `sources/nvpusa.js` | 女菩萨 | 三次元美图 (`gallery`) | `https://nv-pu-sa.pages.dev/` | X 博主精选画廊，支持热门/粉丝/最新与全站搜索 |
| `sources/x134.js` | 134X | 成人视频 (`adult`) | `https://134x.com/` | 推特长视频聚合，支持热门/精选/搜索与多清晰度 HLS/MP4 |
| `sources/coserslove.js` | Cosers爱 | 三次元美图 (`gallery`) | `https://coserslove.com/` | Cosplay 高清图集，支持分类/JSON 搜索/整套 `xl.avif` 原图（详情页如遇盾按 App 提示点确认） |
| `sources/sexbjcam.js` | SexBJCam | 录播 (`recording`) | `https://sexbjcam.com/` | 韩国/亚洲 BJ 录播，同时支持 StreamOrigin 与 StreamHG/recordplay 原生 HLS 播放，支持直接粘贴文章链接跳转 |
| `sources/badnews.js` | Bad.news | 成人视频 (`adult`) | `https://bad.news/` | 成人视频精选，支持热门/最新/精选/高分/长视频/短视频/搜索与原生播放 |
| `sources/heiliao_jnvglmyp.js` | 黑料网 (jnvglmyp) | 吃瓜 (`feed`) | `https://www.jnvglmyp.cc/` | 黑料网 `jnvglmyp.cc` 独立线路（不与官方 `heiliao.com` 冲突），含 AES-CBC 加密图解码与多线路 HLS 视频 |

> 关于 `iwara.tv`：Hentai-Park 官方已内置 `Iwara`（位于「发现 → 里番 → Iwara」），且客户端禁止第三方插件声明重叠域名；如未显示，请到「我的 → 站点」开启 `iwara` 开关并确保代理/VPN 可用。

## 安装方式

### 方式一：本地文件导入（推荐，最快）
1. 把 `sources/` 里的 6 个 `.js` 文件传到手机和平板（微信文件传输助手/QQ/数据线/局域网传均可）。
2. 在 Hentai-Park 中打开 **「我的」 → 「站点」**。
3. 点击顶部 **「文件」**，逐个选择 `.js` 文件 → 预览确认 → 点击 **「安装」**。

### 方式二：托管为在线仓库（适合多设备订阅）
1. 将本目录（`index.json` + `sources/`）推到 GitHub 仓库或部署到 Cloudflare Pages。
2. 在 App 中打开 **「我的」 → 「站点」 → 「添加站点」**，粘贴你的 `https://.../index.json` 地址 → 点 **「预览」** → 依次点击安装。
