# ComiPath

ComiPath 是一份面向 Comic Market 109 的移动端逛展手帐。日程、订单、签名和图片保存在当前设备，支持导出 JSON 备份、单文件 HTML 和可安装的离线 PWA。

**本仓库只包含程序源码、界面图标和示例生成器。** 演示版有 13 条虚构社团记录、4 个示例企业和 12 张示意图，仅供本地开发。真实参展目录、场地图、关注名单、色纸原图和个人进度均未收录。请勿用演示地图导航或导入真实手帐的备份。

## 快速试用

使用 Python 3.10 或更高版本，在仓库根目录运行以下命令。示例和打包程序只使用标准库。

```sh
python3 src/demo.py
python3 src/offline.py
```

双击生成的 `build/ComiPath.html` 即可试用。要边修改边预览，可运行 `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist`，然后打开 [本地预览](http://127.0.0.1:8080/)。

试试从 **购物 → 代购订单 → 添加代购单** 搜索 `D2 东1 ア05a`。这个摊位在全场目录中，最初未加入个人清单。保存订单后再用 `@DemoDesk05` 搜索会找到同一摊位。暂时不知道摊号时，可选「手动添加」并先记录名称和日期。

## 主要功能

| 页面 | 功能 |
| --- | --- |
| 摊位 | 社团与企业检索、地图定位、分日筛选、喜欢与收藏、手动补录 |
| 行程 | 每日路线和站序、时间线、活动提醒及日历导出 |
| 购物 | 自购、代购、委托人编号、签名任务、预算与购买进度 |
| 色纸 | 按获取方式和日期筛选公告、图片查看、个人记录 |

## 构建离线 PWA

在生成示例数据后执行以下命令。`--out` 指定的目录需要为空或尚未创建。

```sh
python3 src/pwa.py --out build/web
python3 -m http.server 8081 --bind 127.0.0.1 --directory build/web
```

打开 [本地 PWA](http://127.0.0.1:8081/) 并等到「离线就绪」。打包程序同时生成 `build/ComiPath-C109-PWA.zip`。只需生成压缩包时，运行 `python3 src/pwa.py` 即可。

在 iPhone 上使用时，将 `build/web/` 内的文件部署到独立的 HTTPS 站点。用 Safari 打开，选择「分享 → 添加到主屏幕」。从图标联网启动一次，等到「离线就绪」再断网。外部链接需要联网。新版下载后，等待 JSON 保存完毕，关闭所有手帐窗口再打开。

各浏览器和主屏幕上的进度各自保存。清理存储或更换设备前，请先导出 JSON。演示版使用独立的浏览器存储名称。

## 源码和数据

- `dist/` 存放直接由浏览器加载的 HTML、CSS 和 JavaScript 源码，无需前端编译。图标许可见 [Lucide 许可](dist/lucide-license.txt)。
- `pwa/` 包含安装图标、应用清单、离线状态界面和 Service Worker 模板。
- `src/demo.py` 展示六个数据模块的字段和关联方式。它会拒绝覆盖内容不同的同名文件。
- `src/prepare.py`、`src/company.py`、`src/catalog.py` 和 `src/export-circles.py` 是针对 C109 特定工作表、PDF 版式和目录结构的辅助工具。处理原始数据需自行准备有权使用的输入文件及完整的 `UPDATE.coords` 坐标索引。Excel 和 PDF 脚本还依赖 openpyxl、PyMuPDF 和 Pillow。

数据模块和构建产物已列入 `.gitignore`。HTML 和 PWA 打包时会嵌入当前目录资料及所引用的图片。使用私人资料构建时，请限制成品的访问范围。

## 测试

生成示例后，使用 Node.js 22 或更高版本运行回归测试。

```sh
for test in src/check*.cjs; do node "$test" || exit 1; done
```

要在一次性浏览器环境中测试离线启动、更新回退、订单、照片和手机布局，请准备 Chrome、Playwright 和 `unzip`。

```sh
npm install --no-save --package-lock=false playwright
python3 src/pwa.py
node src/verify-pwa.cjs
```
