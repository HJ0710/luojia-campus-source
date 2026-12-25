# 珞珈漫游 · AI 开发与维护交接

## 接手卡

**目标**　让访客在电脑和手机浏览器里连续步行、俯瞰武汉大学文理学部与信息学部。优先让熟悉校园的人认得出、走得通，再看近景材质、光照和加载速度。保留地图、路线、自动导览、拍照、昼昏切换、触控横屏和离线打开能力。

**第一次接手只读到「任务索引」即可。** 先核对当前代码，再按本轮要求选择入口。下文的数字、截图和提交均注明所属版本。用户新指令和可复现的新证据优先。

```powershell
Set-Location -LiteralPath 'E:\AIGC\luojia-campus-v3'
node docs/handoff.mjs
```

在其他电脑上从私有源码仓库根目录执行，跳过第一行。[只读检查](docs/handoff.mjs) 只依赖 Node 内置模块和 Git。它列出本机提交、改动、构建文件和交付校验结果。没有 Node 时运行 `git status --short --branch`、`git log -3 --oneline --decorate`。有改动再看 `git diff --stat` 和 `git diff --cached --stat`。

`git status` 显示的上游状态来自本机最近一次同步。涉及远端时，另用 `git remote -v` 与 `git ls-remote --symref origin HEAD 'refs/tags/*'` 核对。断网时保留本地进度，记下哪个提交尚未核验。

| 位置 | 用途 |
| --- | --- |
| [私有源码仓库](https://github.com/Lucyio02-dev/luojia-campus-source) · 本机 `E:\AIGC\luojia-campus-v3` | 日常开发入口，默认分支 `main`。这里的 `public/` 是打包输入。`E:\AIGC` 是父目录，旁边的 `luojia-campus`、`luojia` 是旧工程。 |
| [公开静态仓库](https://github.com/Lucyio02-dev/luojia-campus) · 本机 `E:\AIGC\sites\luojia-campus` | 独立发布到 [GitHub Pages](https://lucyio02-dev.github.io/luojia-campus/)。保留 `.nojekyll` 和独立视频页 `tour/`。两个仓库各自有 `main`，提交源码不会更新公网。 |
| [authoring/](authoring/) · 本机另有 `E:\AIGC\luojia-blender-lab` | 三份定稿的 Blender 工程随 Git 保存。相邻实验目录存放本机 Blender、参考照片、试验渲染和旧原型。换机只靠源码仓库即可构建网页。 |

## 工作断点

**2026-12-25 · HJ0710 个人体验站。** [首页](https://hj0710.github.io/luojia-campus-source/) 和 [环山北路](https://hj0710.github.io/luojia-campus-source/?view=hillroad) 只对应 `origin` 的 `HJ0710/luojia-campus-source`。原作者的 `upstream` 和独立站点不参与。源码 `9f00769` 的干净构建首次经 `gh-pages` 提交 `6e20492` 发布，公网 HTML、JS 字节匹配，Chrome 试骑、下车、返回操场通过。网络慢时曾有地形请求超时，重试成功。

个人站改用 [Campus preview](.github/workflows/campus-pages.yml) 自动部署。推送到 `feature/campus-player` 即触发，GitHub Actions 仅上传构建后的 `dist/`。发布后按提交号查看 [运行记录](https://github.com/HJ0710/luojia-campus-source/actions)，核验首页及环山北路上车。首次静态分支保留为回退版本。下文原作者的历史发布流程不适用于个人站。

**2026-12-25 · 主干道电动车，feature/campus-player，起点 8d13941。** 源码与本地构建已更新，公开站点未变。默认九一二操场禁骑。用校园地图直达环山北路，按 B 或点「骑电动车」。[街道](src/streets.js) 按标线道路名、支路标志和宽度索引主干道，[导航](src/navigation.js) 仅放行沥青路面并排除台阶、操场、桥面和碰撞区。[角色](src/player.js) 负责车模与坐姿，[移动](src/visitor.js) 按最长 18 厘米的子步判断边界，越界前下车。点地面步行、路线、导览、传送和俯瞰不继承骑行。

已通过 `npm run build`、`node scripts/guiyuan-check.mjs` 和 5288 开发站上的 [骑行测试](tests/riding.mjs)（Chrome 桌面与触屏模拟，含横屏）。本机 `shots/ride/` 保留环山北路 before / after 及 side 对照、follow、touch、landscape 和 offline 截图。单文件断网专项实测从操场经地图前往环山北路，骑行和下车通过，HTTP 请求和页面错误均为零。未跑全量回归。下一步在实体手机上从地图直达环山北路，连续转向至路边，确认自动下车及横屏操作。

### 既往发布记录

**2026-12-15 · 首轮公网版本已上线；公网验收记录正在并入正式交付。** 本地验收所据的私有源码提交为 `bfaf772`，远端 `main` 已核实一致。公开站点已在独立仓库部署；应用内容提交 `b2a6f418` 的 Pages build 为 `built`，实际 URL 返回 200，脚本哈希与发布索引一致。公开仓库保留 `tour/`、`.nojekyll`，两个源树在发布前均干净。

| 当前证据 | 结果与边界 |
| --- | --- |
| [本地地标复核](reports/public-iteration-2026-12-15.json) | 25 处俯览与 25 处可步行视角、触屏模拟下 25 处俯览；各处关键地标进入流送，行人落点可行走，访问往返触发资源回收；浏览器和流送错误为零。完整图像记录位于本机忽略目录 `shots/dec15-final/`、`shots/dec15-public/`。 |
| [实际公网复验](reports/live-publication-2026-12-15.json) | 以公开 HTTPS URL 运行 `npm test`，Chrome 159 桌面 1440 × 855 和触屏模拟 393 × 852 / 横屏均通过。地图、8 条路线、自动导览、横屏、截图及地理导出通过；错误为零。单次首次可操作读数分别为 6,237 ms、4,755 ms，仅作公网观察值，不当作统计性能基准。 |
| 冷启动基线 | 每个代表地点/设备/缓存模式各测两次。20 Mbps、80 ms 模拟网络下触屏首次可操作中位 5.13–5.30 秒、细节就绪 6.96–7.14 秒；**3 秒目标仍未达成，首轮发布未解决该性能问题**。未测试实体手机的帧率、内存和温控。 |
| 当前发布队列 | 新增公网报告后，执行 `python -X utf8 scripts/package.py`、`python -X utf8 scripts/verify-release.py`、`python -X utf8 scripts/rebuild.py`。将交付包增量覆盖到独立 Pages 仓库；保留老哈希资产、视频、`tour/`、`.nojekyll`。确认新 Pages `built` 提交，并再核一次 `index.html` 和入口哈希。 |

本轮没有改写经 `v3.0.0-spring.1` 验收的运行时代码、地形或建筑。首发用已验收春季版，不以发布速度掩盖几何误差或冷启动瓶颈。**下一轮第一项**：基于 [冷启动资料](reports/public-iteration-2026-12-15.json) 分别测 `relief.bin` 下载、解码和 WebGL 首屏就绪，先在手机实机建立新基线，再决定分区传输或渐进初始化，不先改默认画质。
| 已知快照 | 可核对的事实 |
| --- | --- |
| `v3.0.0` · `fa4f5b3` | 从更新前的源码 ZIP 还原的基线。用 [版本差异](https://github.com/Lucyio02-dev/luojia-campus-source/compare/v3.0.0...v3.0.0-spring.1) 回看本轮修改。 |
| `003549a` → `v3.0.0-spring.1` · `6fa9b5f` | 前者包含场景、脚本与测试，后者补齐三个 `.blend`。这是已验收的场景版本。文档提交可使 `HEAD` 继续前进，`package.json` 仍是 `3.0.0`。 |
| 公开站点仓库 `1f325ad` | 交接日核对到的公开分支提交。春季版尚未在该站发布。用户反馈旧画面时，先查他打开的是公网、本地开发站、构建预览还是旧 HTML。 |
| 本机交付 | 根目录 `珞珈漫游·校园版3.0.html`、同名前缀的 `-网站.zip`、`-源码.zip` 和 `DELIVERY-SHA256.txt` 已验证。它们随构建生成，新克隆缺少这些文件属正常情况。 |

**从中断恢复**　先比对上表、Git 差异、最近文件时间及命令退出状态。`shots/` 中可能已有成功的分组结果。若网络在推送时中断，用 `git rev-parse HEAD` 和 `git ls-remote origin refs/heads/main` 比较完整提交号。若相同，保留该结果。若不同，先查远端进展再补缺项，避免盲目覆盖。

## 任务索引

| 这次要做什么 | 最少先读什么 | 第一个动作 |
| --- | --- | --- |
| 看画面、改某个地标 | [视觉对照](docs/baselines/spring-2026-12-14/compare.webp)、下文「场景定位表」 | 选一个行人视角和一个侧向或俯视机位，保留修改前截图。 |
| 改高程、路线、台阶或碰撞 | [DATA.md](DATA.md)、[导航实现](src/navigation.js) | 确认世界坐标、实际地面和可行走面分别在哪里。 |
| 优化手机性能或启动 | [验收记录](ACCEPTANCE.md)、[加载流程](src/site.js) | 用目标设备和固定入口重新计时，分开报告可操作与细节就绪。 |
| 从 Blender 改资产 | [开发说明](DEVELOPMENT.md)、[春季方法与依据](research/ying/spring-methods.md) | 找到对应的生成脚本、可编辑文件和网页消费路径。 |
| 交付、上线、排查版本错位 | 下文「构建、验收与上线」、[打包脚本](scripts/package.py) | 核对目标仓库、部署内容和入口哈希。 |
| 只想了解项目或使用方式 | [README.md](README.md)、[竖屏预览](docs/baselines/spring-2026-12-14/touch.webp) | 可直接打开已有离线文件，也可按下节启动开发站。 |

## 从源码看到画面

本次使用 Windows PowerShell、Node.js 24.15.0、npm 11.12.1、Chrome 和 WebGL 2。依赖由 [package-lock.json](package-lock.json) 锁定，Three.js 0.180.0、Vite 7.1.12。打包和校验脚本使用 Python 标准库。GIS 全量重建另用 Python 3.12 环境，见 [数据再生成流程](DATA.md)。

1. 新克隆缺依赖或锁文件改变时运行 `npm ci`。已有可用环境时直接复用。`npm ci` 会重建 `node_modules/`。
2. 检查现有 5288 服务是否属于本项目。没有可用服务时运行 `npm run dev -- --strictPort`，另开终端执行测试。多个脚本固定访问 5288，若端口冲突先核对占用进程。
3. 从 [樱花大道](http://127.0.0.1:5288/?review=1&view=sakura&mode=balanced)、[樱顶](http://127.0.0.1:5288/?review=1&view=old&mode=balanced)、[桂操](http://127.0.0.1:5288/?review=1&view=osmanthus&mode=balanced)、[星湖](http://127.0.0.1:5288/?review=1&view=star&mode=balanced) 或 [跨校区路线](http://127.0.0.1:5288/?trail=between) 进入。`view=star` 是博望亭，`view=xinghu` 是星湖综合实验大楼。`trail` 会影响起始机位。
4. 仅开发模式带 `review=1` 时提供 `window.survey`。用 `survey.world.stream.stats()` 看队列和回收，`await survey.world.stream.idle()` 等流式任务。截图还需等贴图、过渡和实际绘制，参考 [settle.mjs](tests/settle.mjs)。性能测试使用构建预览，避免把调试模式当成访客环境。

## 场景定位表

用户关心实景辨识、步行时的连续感、春季花量和两端设备的默认画质。先看多角度实拍、航拍和地图，再判断误差来自几何、材质、地形还是相机。照片无法证实的尺寸、树种、覆绿范围写明推定。主要来源见 [REFERENCES.md](REFERENCES.md)。

| 场景 | 代码和依据 | 春季版保留的决定与容易复发的问题 |
| --- | --- | --- |
| 樱花大道与老斋舍树下 | [树形与细节层级](src/forest.js)、[地表](src/campus/avenue-floor.js)、[飘落动画](src/campus/blossoms.js) | 盛花期树冠连续，门洞仍能辨认。花枝结合三维枝干与图集，极近景侧看仍可能出现薄片感。25 处树穴贴合三角网，静态落瓣避开台阶。离开林荫区要释放资源。 |
| 樱顶平台与花坛 | [建筑和高程](src/campus/ying.js)、[庭院绿化](src/campus/ying-garden.js)、[老斋舍依据](research/ying/oldhall-photos.md) | `YING_SITE` 提供锚点和两层台地高度。曾因局部坐标和高度引用异常导致花坛空置。检查局部转世界、有限高程、14 个树池、34 棵树、中轴净空与侧向视线。 |
| 老图书馆、老斋立面 | [石材](src/campus/ying-materials.js)、[玻璃](src/campus/ying-glass.js)、[实拍依据](research/ying/oldlibrary-photos.md) | 主线程装配昼昏窗景。看门廊明暗与石缝，正视和仰视都检查横梁、斗拱与竖匾是否遮挡。志德门镜像檐底曾因读取未生成的下一排顶点而露瓦。 |
| 桂园操场与宋卿体育馆 | [局部整平和通行](src/guiyuan.js)、[场地](src/sports.js)、[街区分类](src/city-data.js)、[挡墙](src/campus/guiyuan-green.js)、[体育馆](src/campus/songqing.js)、[照片和地图依据](research/ying/songqing-photos.md) | 用户曾称这里为羽毛球场。现按 OSM 1382713355 至 1382713360 保留六片排球场。1445675331 是中央挡墙，1445854275、1445854277 是两侧看台。防止又生成带窗楼体，保留两端楼梯和绕行。照片中的文字不清，未补写。新实测优先。 |
| 星湖、折桥与博望亭 | [湖面与桥面标高](src/xinghu-level.js)、[岸线](src/campus/xinghu-bank.js)、[水面](src/campus/xinghu-water.js)、[亭桥资产](src/campus/xinghu-asset.js)、[公园](src/campus/xinghu-park.js) | 水面网格在地形切换时保持独立。保留亭桥倒影、桥墩附近的弱扰动、近岸落樱和昼昏差异。横移检查反射，离湖再看反射纹理与落瓣是否释放。 |
| 其他地标与路线 | [地标工厂](src/landmark-builders.js)、[地点与相机](src/views.js)、[路线](src/trails.js)、[路线求解](src/path.js) | 按地标中文名查工厂和 `navigation.js` 注册。地点、新地标、路线是三个不同集合。增加地点还要补缩略图，复查打包和验证脚本中的 25 个地点约束。 |

## 代码如何连接

- **启动与资源**　[index.html](index.html) → [main.js](src/main.js) → [site.js](src/site.js) 的 `makeSite`。入口处理画质、贴图、光照、首屏与渲染循环。场景装配并行准备地理数据、树木、街区、草皮和地标。`body.dataset.ready` 表示可交互，`detailReady` 随机位切换可重新变为 `false`。两者分开计时。
- **地标流送**　[stream.js](src/stream.js) 按视野、距离和前进方向调度。[models.js](src/models.js) 管理 [地标 Worker](src/landmark-worker.js)、主线程回退和资源引用。新增材质要同时验证 Worker 序列化和主线程装配。更新建筑轮廓后用 `node scripts/skyline.mjs` 刷新 `public/survey/skyline.bin`，再看远近切换。
- **坐标与通行**　WGS 84 局部方位等距投影，原点东经 114.353°、北纬 30.535°，米制，X 东、Y 上、Z 南。用 [geo.js](src/geo.js) 的 `uvToWorld`、`localXY`、`orient` 转换局部坐标，锚点高度只加一次。`world.ground(x,z)` 采样地形，`world.elevation(x,z)` 叠加台阶、桥面和平台，`world.walkable(x,z)` 检查通行。步行视高见 [visitor.js](src/visitor.js)。原始坡面与场地功能冲突时，保留原始数据，在解码副本上整平、接坡，复核通行与远景。
- **地形与资源**　[terrain-decode.js](src/terrain-decode.js) 还原精细地形并处理桂操和星湖，近远景由 [terrain-stream.js](src/terrain-stream.js) 切换。春季版共 42 个地形分区，近景最多 12 区。19 组地标的近景缓存常规上限 9、受限设备 7。检验资源释放时分别记录 JS 堆、GPU 资源句柄和进程显存。
- **界面与触控**　[HUD](src/hud.js)、[地图](src/map.js)、[横屏](src/orientation.js)、[输入坐标](src/coordinates.js)、[画质](src/quality.js)、[光照与显示](src/optics.js)。触屏和电脑初始均为 `balanced`，`lite` 来自显式参数或本机偏好。复现画质问题时明确传 `mode`。模拟横屏需核对旋转后的触点，特别是地图拖动后的首次点击。
- **离线与网站**　[scripts/build.mjs](scripts/build.mjs) 同时生成网站和单文件。离线版用 `window.__STOCK`，网站用相对资源路径与渐进贴图。`public/survey/relief.bin` 用于原始衍生数据导出和离线地形，`public/terrain/relief.bin` 是网站传输版。新增资源同时检查加载端、构建、打包、校验和离线零请求。四个内联 Worker 分别处理地形、地标、街区与草皮。

## Blender 与数据更新

场景由 Three.js 运行时组装。Blender 用于可单独修改的局部资产。现有网页输入已提交，普通界面改动可直接构建。需要重做资产时，先保存手改工程，再按 [DEVELOPMENT.md](DEVELOPMENT.md) 用独立后台进程和新的输出目录执行。生成脚本会重置场景，部分脚本还会覆盖源码资产。手改 `.blend` 后应同步导出逻辑或记录差异，网页不会自动读取工程修改。

| 定稿工程 | 从编辑到网页的路径 |
| --- | --- |
| [cherry.blend](authoring/cherry.blend) | [cherry.py](tools/cherry.py) 生成四组共 841 朵花的花枝原型和透明 PNG。[cherry.mjs](scripts/cherry.mjs) 写 `public/survey/cherry.webp`。树形或花枝变化后，用 5288 上的 [canopy.mjs](tests/canopy.mjs) 重投影 `trees.webp`。841 是原型中的数量。 |
| [ying-bracket.blend](authoring/ying-bracket.blend) | [ying-bracket.py](tools/ying-bracket.py) 直接写 [毫米制斗拱网格](src/campus/ying-bracket.json)。窗外景观变动后，开发站运行时用 `node scripts/ying-views.mjs` 更新两机位、昼昏共四格 `ying-views.webp`。 |
| [xinghu.blend](authoring/xinghu.blend) | [xinghu.py](tools/xinghu.py) 使用 `public/survey/relief.bin`，在指定目录导出 `xinghu.bin`。核对标高、亭桥和通行后再替换 `public/survey/xinghu.bin`。水面实时反射单独在网页检查。 |

本机曾用 `E:\AIGC\luojia-blender-lab\.runtime\blender-5.1.1-windows-x64\blender.exe`。运行前用 `Test-Path -LiteralPath` 核实。三份 Git 工程已用 Blender 5.1.1 独立打开。新电脑可从脚本及已生成素材开始，不依赖实验目录。两条抖音参考仅核对到作品页，未取得可验证工程或完整帧，具体依据和局限见 [建模资料](research/ying/spring-methods.md)。

地理输入在 [research/gis/](research/gis/)。整套 GIS 再生成按 [DATA.md](DATA.md) 的顺序执行。`npm run prepare-assets` 更新远景剪影、地形映射与传输包，并检查地形。`node tests/thumbnails.mjs sakura old osmanthus gym star` 只重拍指定卡片，依赖 5288，会写入 `public/places/`。保留 OSM 署名、数据许可、可导出数据与 [软件许可](LICENSES.txt)。公开照片用于校核，逐株位置和尺寸仍需实地测量才能作为测绘成果。

## 怎样验证一次改动

**纯文档改动**　核对相对链接、命令、Git 差异和涉及的历史证据。只改交接资料时可以跳过场景构建。涉及代码时按改动范围选下面的检查，浏览器任务建议串行跑。

| 改动 | 快速检查 | 建议机位或后续验证 |
| --- | --- | --- |
| 花枝与落瓣 | `node scripts/cherry-check.mjs`、`node scripts/avenue-floor-check.mjs` | `roots dorm avenue sakura canopy spring`，横移看花片和树根。 |
| 樱顶建筑与植被 | `node scripts/ying-check.mjs`、`node scripts/ying-garden-check.mjs` | `terrace courtyard terraceSide approach old eaves portico colonnade librarySide oldDusk`。Windows 上 `courtyard` 和旧名 `courtYard` 路径冲突，侧向机位用 `terraceSide`。 |
| 桂操 | `node scripts/guiyuan-check.mjs`、`node scripts/terrain-check.mjs` | `wall wallHigh courts steps stair gym osmanthus`，看网柱接地、中央高坎和两端通行。 |
| 星湖 | `node scripts/xinghu-check.mjs`、`node scripts/xinghu-bank-check.mjs` | `petals pondEdge lake bridge sunset`，离开湖区回访。 |
| 通行、地图或导览 | 5288 上 `npm run routes -- --all`、`node tests/trails.mjs`、`node tests/guide.mjs` | 触控横屏跑 `node tests/landscape.mjs`，地图拖拽后再点选。 |
| 启动、内存、网络恢复 | 4288 上 `npm run bench -- --view=stadium,info --runs=5`、`node tests/arrival-faults.mjs` | 5288 上 `npm run stream -- --minutes=15`。真机用 `?view=stadium&mode=balanced&diagnose=1`，导出后用 `node scripts/device-summary.mjs luojia-device.json` 汇总。 |

**复拍例子**　另开干净的 PowerShell，当前目录为源码根目录，5288 运行中。给每次前后对照设置不同 `PREFIX`。默认桌面标准，触屏模拟设 `$env:PHONE = '1'`，轻量画质设 `$env:MODE = 'lite'`。`PHONE` 按是否有非空值判断，`'0'` 也会启用触屏。完成后关闭该临时终端或清理变量。

```powershell
$env:PREFIX = 'before-desktop-'
node tests/detail.mjs roots sakura terrace old wall courts lake sunset
```

截图和 `*-scene-check.json` 在 `shots/`。检查控制台、`gl`、`err`、`fallbacks`、画面与回访，保留相同相机、画质、时段和视口。完整的 28 个机位及四种组合见 [开发说明](DEVELOPMENT.md)。`node scripts/spring-checks.mjs` 串行跑 15 项几何与导航检查，会覆盖受控的 [spring-checks.json](reports/spring-checks.json)。[spring-browser.json](reports/spring-browser.json) 是已核对的春季汇总，单次截图命令只写 `shots/`，不会刷新汇总。新报告注明时间、版本、设备、范围和实际产物哈希，保留旧报告对应的版本或 Git 标签。

## 构建、验收与上线

1. 原有离线文件和 ZIP 会被同名覆盖。若需要保留交付原件，先归档原件及 `DELIVERY-SHA256.txt`。只接手已有版本时，优先检查现有产物。
2. 交付新版本时运行 `npm run build`。在干净终端用 `npm test` 检查断网单文件，先确认 `TEST_URL` 未设置。另一个终端用 `npm run preview` 启动 4288，再运行下列网站检查。每步确认退出码为零后再继续。

```powershell
$env:TEST_URL = 'http://127.0.0.1:4288/'
try { npm test } finally { Remove-Item Env:\TEST_URL }
```

3. 核对本轮测试证据并更新 [ACCEPTANCE.md](ACCEPTANCE.md)。分发时依次运行 `python -X utf8 scripts/package.py`、`python -X utf8 scripts/verify-release.py`、`python -X utf8 scripts/rebuild.py`。最后一项只对可信源码包执行，默认离线使用 npm 缓存，缺包才考虑 `--allow-network`。校验与复建报告分别看 `DELIVERY-SHA256.txt`、包内 `MANIFEST.sha256`、`reports/release-index.json`、`shots/rebuild.json`。打包会收录 `reports/` 根目录 JSON，先检查内容适合分发。
4. Git 是长期开发资料的来源。`.blend`、本交接文档、`AGENTS.md` 和 `docs/` 仅随私有源码仓库保存。源码 ZIP 有生成脚本和网页所需输入。`shots/`、视频、依赖、`dist/`、交付压缩包和本地配置均未纳入 Git。运行源码和分发文件的对应关系以具体交付的校验记录为准。
5. **仅当任务涉及公网发布时**，在独立静态仓库记录原提交并检查工作区。按已验证网站包的入口及引用文件同步运行资源和署名，检查公开范围，保留 `tour/`、`.nojekyll` 和已有独立内容。`dist/` 可能残留旧哈希文件。上线后核对 Pages 返回的入口和 JS 哈希，再试樱花大道、地图、触屏横屏、星湖和视频页。记录源码与部署两个提交号。需要回退时以对应仓库的已知可用版本为依据，保留其他人的未提交修改。

## 当前证据与可选优化方向

**2026-12-14 春季版**　[15 项专项检查](reports/spring-checks.json) 全通过。[浏览器记录](reports/spring-browser.json) 覆盖 28 个机位 × 桌面及触屏模拟 × 标准及轻量画质，共 112 组，WebGL 和流式错误、回退计数均为零。单文件与网站两端交互通过，离线两次均为零 HTTP 请求。本机独立复建时 81 份运行文件、3 份文档及离线 HTML 一致。仓库保存的两张 WebP 为便携预览，原始截图哈希只适用于当时的原图。

**2026-12-13 性能基线**　[启动记录](reports/startup.json)、[长测](reports/streaming-desktop-15min.json) 和 [300 个地点对](reports/all-routes.json) 属于较早阶段。测试主机为 16 GB 内存、GTX 1660 SUPER 6 GB。旧基线未达冷启动 3 秒可交互、5 秒关键细节就绪的目标。春季版的实体手机持续 30 fps、发热和峰值内存仍待测。历史帧率不可直接移用到后续版本。

若用户未指定优化点，可从以下建议中选择。它们不代表已获授权的发布任务。

1. **先补真机数据**。按同一设备、同一入口分别记录冷启动、复访、跨区漫游和回到原点后的长帧与内存。使用真实手机能访问的网站，手机上的 `127.0.0.1` 指向手机自己。
2. **减少首屏必须下载的数据**。GPU 已分区装卸近景，CPU 仍需要全域精细地形。可先选九一二和信图，预计算静态树木、路缘及设施的落点，检验精确步行面能否按需取得。旧 [分块传输实验](reports/terrain-transfer.json) 中，桌面和模拟触屏累计地形传输量分别增加 18.79% 和 24.49%。8,895 个三角面跨区，选块需考虑实际边界。复测首屏、跨区累计字节、脚下误差和绕行后再决定是否采用。
3. **提高近景可信度**。优先用行人高度的侧移镜头检查花枝薄片感、树干重复、材质磨损和星湖近岸倒影。每轮只改变一组主要变量，记录同机位画面和新增开销。保留移动端标准画质作为比较基准。

## 下次交接怎样更新

在有实质进展、阻塞或接近上下文上限时，直接更新文首「工作断点」。已提交的旧进展可在 Git 历史中回看。长期决策写入对应小节，详细数据放在验收记录。将仍在进行的任务与可选建议分开。新会话不知道上次聊天的隐含条件，尽量给出可定位的文件名、机位、命令和可观察的通过条件。

```text
日期、分支、起点提交、当前任务
已完成的改动及其文件
已验证的命令、退出状态、报告或截图
未提交改动、尚未验证的部分、阻塞原因
下一步的第一条命令或具体动作，以及验收条件
本地交付、私有源码、公开站点各自的版本及差异
```

新会话开场可以直接使用这段话。

> 请接手珞珈漫游。先读仓库根目录的 AGENTS.md 和 AI_HANDOFF.md 前三节，运行 node docs/handoff.mjs 核对当前 Git 状态与工作断点，再根据本轮需求查对应小节。保留已完成的工作，直接从第一个未完成的动作继续。本轮目标是……
