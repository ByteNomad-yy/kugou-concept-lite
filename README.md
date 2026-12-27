# 酷狗音乐概念版音源（kugou-concept-lite）

面向 Folia 桌面版（Folium 2，Folia >= 0.8.0）的第三方「酷狗音乐概念版」音源模组。基于 [MakcRe/KuGouMusicApi](https://github.com/MakcRe/KuGouMusicApi) v1.6.3 的概念版（`platform=lite`）协议，遵循 Folia 的 `docs/folium/sources.md` 与 `mods/README.md`。

本项目与酷狗、Folia 官方无关；音源模组按 folium-compound 的规则走 Awesome-Folia 登记，不收进模组仓库，也没有官方签名。

## 功能

- 扫码登录：酷狗概念版 App 扫码，凭据只经 `api.seal` 加密保存在本机 `api.storage`，不回传渲染进程，不上传到任何第三方服务器。
- 搜索：歌曲 / 专辑 / 歌单；登录态搜索返回空或失败时自动回退到概念版匿名签名搜索。
- 播放：按标准 / 高品 / 无损 / Hi-Res 逐级降级；VIP 会话自动续期后优先尝试 `/song/url/new`，失败再走 `/song/url` 与旧版 `playInfo`；跳过加密格式（kgm / mflac 等）。
- 歌词：KRC 逐字歌词与副歌段，支持为其他来源和本地歌曲跨源匹配。
- 曲库与推荐：账号歌单、「我喜欢」、音乐云盘、听歌排行、专辑 / 歌手详情、每日推荐、私人 FM、概念版推荐卡片。
- 封面按尺寸请求（`covers@1`），播放记录上报遵循 Folia 的开关（`reports@1`）。

## 安装

1. 在 Folia「设置 → 模组」中打开「社区模组」。
2. 下载 Release 里的 `kugou-concept-lite-<版本>.zip`（或运行 `python tools/pack.py` 自行打包），把 zip 拖进模组面板安装。
3. 在「设置 → 模组」启用本模组并确认权限，再到「设置 → 音源」启用「酷狗音乐概念版」。
4. 在该音源的账号面板扫码登录。

## 目录

```text
kugou-concept-lite/
  mod.json            # Folium 2 清单（sources[].id = kugou-concept）
  client.mjs          # 渲染端入口：FoliumSourceDef 的全部能力实现，单文件避免 ESM 子模块缓存
  index.cjs           # 主进程入口：api.rpc / api.media / api.net / api.diagnostics
  bridge.cjs          # 设备注册、加密会话、VIP 续期、错误脱敏
  vendor/kugou-api/   # KuGouMusicApi v1.6.3 运行子集与生产依赖（MIT）
  locales/            # zh-CN / en
  preview.png         # 1280x720 介绍图
  tools/pack.py       # 确定性 zip 打包脚本
```

## 打包

```bash
python tools/pack.py
```

产物在 `dist/kugou-concept-lite-<version>.zip`，顶层是单个 `kugou-concept-lite/` 目录，符合 Folia 安装器要求。发布到 Awesome-Folia 时，GitHub Release 的资产文件名需与登记 id 一致，即 `kugou-concept-lite-<version>.zip`。

## 许可

本模组代码采用 MIT；`vendor/kugou-api` 内嵌的 KuGouMusicApi v1.6.3 保持其上游 MIT 许可（见 `vendor/kugou-api/UPSTREAM-LICENSE`）。仅供个人学习与技术研究，请尊重版权、支持正版。
