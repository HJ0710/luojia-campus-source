# 珞珈漫游 3.0 · 开发与构建

## 从源码启动

以下 PowerShell 命令从源码根目录执行。开发环境使用 Node.js 24.15.0 和 npm 11.12.1。`npm ci` 按 `package-lock.json` 安装 Three.js 0.180.0、Vite 7.1.12、fflate、Lucide、Sharp 和 Playwright Core。网页运行需要 WebGL 2。浏览器测试使用本机安装的 Chrome。

```powershell
npm ci
npm run dev
```

开发站点默认使用 [5288 端口](http://127.0.0.1:5288/?review=1&view=stadium)。可将 `view=stadium` 换成 `view=info` 从信图启动。只有开发模式带 `review` 参数时才提供 `window.survey`。在控制台执行 `survey.world.stream.stats()` 可查看当前地标、待处理任务、创建与回收次数及地形分区状态。`await survey.world.stream.idle()` 等待地标和地形队列稳定，截图前还要等待材质更新，参见 `tests/settle.mjs`。

## 版本管理

源码仓库的 `main` 分支跟踪程序、场景输入、可复建脚本和选定验收记录。`v3.0.0` 对应更新前的源码包，`v3.0.0-spring.1` 标记春季场景快照。两次交付沿用校园版 3.0 的包名和 `package.json` 版本号。用 `git diff --stat v3.0.0 v3.0.0-spring.1` 查看差异。公开演示站点单独维护，提交源码不会触发上线。

源码仓库中的 `authoring/` 保存定稿的可编辑 Blender 场景。运行网页只依赖 `src/`、`public/` 和构建文件。交付的源码 ZIP 内有 Blender 生成脚本，单独的 `.blend` 文件仅在源码仓库提供。编辑场景后导出到工作目录，再更新对应网页资产。导出时先检查 Blender 工程中的输出路径。

构建目录、离线 HTML、压缩包、视频、测试截图和本地配置不进入 Git。`reports/release-index.json` 与 `MANIFEST.sha256` 在打包时生成，归档内保存的校验值以该次交付为准。

## 构建与分发

源码包已含预处理数据，常规构建可直接执行。另开一个终端运行预览。

```powershell
npm run build
npm run preview
```

`dist/` 用于开发预览，多次构建后会保留旧哈希脚本。对外部署推荐解压经过校验的网站 ZIP，使用其中的入口及当前引用的脚本。[本地预览](http://127.0.0.1:4288/) 固定使用 4288 端口。单文件 `珞珈漫游·校园版3.0.html` 内嵌脚本、样式、Worker 与运行素材，可双击离线体验。网站首屏的渐进贴图和网络测试以 `dist/` 为准。

分发前执行 `python scripts/package.py`，仅需 Python 标准库。脚本生成名称以 `-网站.zip` 和 `-源码.zip` 结尾的两个压缩包及 `DELIVERY-SHA256.txt`。各包内有独立的 `MANIFEST.sha256`。`reports/release-index.json` 记录网站入口、脚本、离线 HTML 和报告的交付哈希。不同阶段的测试适用范围见验收记录。执行 `python -X utf8 scripts/verify-release.py` 验证每一项文件，再用 `python -X utf8 scripts/rebuild.py` 在独立目录重建并比较运行文件。修改资源或验收报告后需重新打包。

## 春季场景回归

樱花、花坛、桂园操场和星湖的地形细节，各自在离线脚本中检查。每项检查以独立 Node 进程运行，避免全域地形和几何验证同时驻留。

```powershell
node scripts/avenue-floor-check.mjs
node scripts/spring-checks.mjs
```

总表保存到 `reports/spring-checks.json`。脚本保留每条命令的退出码和标准输出。只要有一项失败，总进程以非零码退出。要复拍桌面和触屏漫游，可让开发服务运行，再执行 `node tests/detail.mjs roots dorm avenue sakura canopy spring terrace courtyard terraceSide approach old eaves portico colonnade librarySide oldDusk wall wallHigh courts steps stair gym petals pondEdge lake bridge sunset osmanthus`。触屏固定机位可通过环境变量 `PHONE=1` 和 `PREFIX=final-phone-` 运行相同脚本，使用 `MODE=lite` 复测轻量画质并另设输出前缀。触屏自动化在桌面 Chrome GPU 上执行，不作为真机帧率结论。

修改树形贴图或树干参数后，先用 Blender 资产工程渲染枝条与花簇，再检查四种樱花画质组合和透视机位。水面反射与固定岸线分开验收。修改工程文件前先保留生成图集和三角面预算，避免在手机和桌面造成不必要的纹理或绘制开销。春季素材和实景取景方法记录于 `research/ying/spring-methods.md`。

## 场景加载与资源回收

| 模块 | 运行方式 |
| --- | --- |
| `main.js`、`site.js`、`optics.js` | 并行读取地理数据、远景轮廓和材质，根据入口机位提前调度地标，分批预编译着色器。`turf.worker.js` 在地形下载期间绘制两块足球场草皮，支持回退到相同的同步绘制逻辑。标准网站先加载部分地表与光照预览贴图，再补齐清晰版本。日落天空按需读取。 |
| `geo.js`、`terrain-data.js`、`navigation.js`、`path.js` | 地形 Worker 解码全校不规则三角网，建立 8 米网格索引。全分辨率顶点、三角形和查询索引常驻 CPU 内存。行走、拾取和路径检查使用同一地面，并叠加建筑碰撞、台阶、桥面、跑道与看台规则。卸载地标不会移除通行约束。 |
| `terrain-mesh.js`、`terrain-stream.js` | 常驻远景地表。根据脚下位置、视线、高度和行进方向，从内存中的三角网生成近景绘制缓冲区，最多保留 12 个近景分区。离开时先切回远景，再释放近景几何。当前版本仍需在启动时读取全域地形。 |
| `stream.js`、`models.js`、`landmark-worker.js` | 19 个地标共享一份远景轮廓文件。按相机与路线优先级在 Worker 中生成近景，准备完成后替换远景。过期任务的结果会丢弃。几何、材质和贴图按引用关系回收。 |
| `city.js`、`city.worker.js`、`forest.js` | 普通街区按建筑轮廓分组，后台生成网格与立面贴图，启动时整体挂载。植被采用实例化与近景细化。街区与植被的常驻开销需单独计量。 |

文件均位于 `src/`。`quality.js` 默认选择 `balanced`，手机和离线文件沿用相同默认值。设备条件主要改变预取距离、贴图并发与近景地标缓存上限，常规为 9 个，受限为 7 个。可通过 `?mode=lite` 或界面手动选择轻量模式。Worker 不可用时，地形、地标与街区支持主线程回退。

## 数据更新

`public/survey/relief.bin` 保存原始衍生地形。`hud.js` 导出 `luojia-geodata.zip` 时按 [数据格式说明](DATA.md) 直接写入这份地形，以及同目录的 `groves.bin`、`atlas.bin` 和 `walking.bin`。保留该文件可以让既有工具继续读取导出包，也便于复核新编码的还原结果。

网站启动优先请求 `public/terrain/relief.bin` 对应的站点资源。它用 Morton 空间排序和差分编码减小传输量，可无损还原原始地形字节。`terrain/overview.bin` 只负责远景简化。离线 HTML 内嵌原始地形并复用于采样和导出，省去第二份地形副本。

修改地标几何或 `public/survey/relief.bin` 后，按顺序更新派生资源和构建产物。

```powershell
npm run prepare-assets
npm run build
```

`prepare-assets` 依次运行 `scripts/skyline.mjs`、`terrain-overview.mjs`、`terrain-pack.mjs` 与 `terrain-check.mjs`，生成地标剪影、远景地表映射和传输版地形，并检查字节还原、法线、采样和分区切换。新增地标时，请同步更新 `navigation.js` 与 `landmark-builders.js` 中同名的通行规则和建模入口。

从 GIS 输入重新生成地形时，按 [DATA.md](DATA.md) 使用 Python 3.12 与 `tools/requirements.txt`。光照烘焙见 [离线计算说明](tools/hpc/README.md)。

### 更新春季花枝、樱顶构件和窗景

源码包已含生成后的 WebP 和构件 JSON。仅修改界面或重建网站时可跳过本节。取景与形态依据见[春季校园的建模与验收参考](research/ying/spring-methods.md)。

制作花枝和檐下构件时使用带 Cycles 的 Blender，本项目花枝在 Blender 5.1.1 中生成。下例假定 `blender` 已在 PATH 中。两个脚本都依赖 Blender 内置的 `bpy` 和 `mathutils`，从 `--` 后读取第一个目录参数并自动建立目录。脚本会重置当前场景，请用独立后台进程执行。先在源码根目录完成 `npm ci`，再按需运行对应命令。每条命令成功后再继续。

```powershell
$work = Join-Path (Get-Location).Path 'shots/authoring'
blender --background --python-exit-code 1 --python tools/cherry.py -- $work
node scripts/cherry.mjs $work
blender --background --python-exit-code 1 --python tools/ying-bracket.py -- $work
```

- 花枝脚本在工作目录生成 `cherry.blend` 和带透明通道的 `cherry.png`。将同一目录传给 `scripts/cherry.mjs`，由 Sharp 校色、检查透明覆盖率并写入 `public/survey/cherry.webp`。
- 檐下构件脚本在工作目录生成 `ying-bracket.blend` 和 `ying-bracket.png`，同时直接覆盖源码中的 `src/campus/ying-bracket.json`。该文件包含毫米坐标、三角面、色表和遮蔽值。保留 `tools/` 与 `src/` 的相对位置，确保源码目录可写。

构件定稿后先运行 `npm run prepare-assets` 更新远景。接着保持 `npm run dev` 在 `127.0.0.1:5288` 运行，另开 PowerShell，使用本机 Chrome 按顺序更新树冠、窗景和地点缩略图。保留源码包已有的贴图作为开发站点首次加载时的输入。

```powershell
node tests/canopy.mjs
node scripts/ying-views.mjs
npm run thumbnails
npm run build
```

树冠图集 `public/survey/trees.webp` 取材于当前树形和花枝。窗景脚本从两个窗外机位分别采集白天与黄昏的场景，写入 `public/survey/ying-views.webp`，预览图为 `shots/ying-probes.jpg`。最后刷新 `public/places/` 下的 25 张缩略图。`shots/` 内的工程、预览和截图留在本机。网站与源码压缩包收录四篇[建模资料](REFERENCES.md)及其链接的樱顶复建依据、北区 OSM 数据。这些资料供查阅，离线 HTML 仅内嵌运行所需素材及许可文本。

## 复现检查

浏览器测试建议串行执行。先确认开发站点使用 5288，构建预览使用 4288。下面各组可分别运行。实测结果和适用范围统一见 [验收记录](ACCEPTANCE.md)。

| 运行环境 | 命令 | 检查内容 |
| --- | --- | --- |
| 仅 Node.js | `node scripts/terrain-check.mjs`、`node scripts/terrain-arrival.mjs`、`node tests/faults.mjs --unit` | 地形分区与牌坊贴图请求生命周期 |
| 仅 Node.js | `node scripts/cherry-check.mjs`、`node scripts/ying-garden-check.mjs` | 分枝连接、近景花簇、树池和梯口。两项均可追加 `--lite` 复查轻量模式。 |
| 仅 Node.js | `node scripts/ying-check.mjs`、`node scripts/guiyuan-check.mjs`、`node scripts/xinghu-bank-check.mjs` | 樱顶几何与 Worker、桂操坡面与台阶、星湖岸线与通行 |
| 开发站点 | `node tests/detail.mjs canopy eaves oldDusk wallHigh steps stair water` | 固定机位检查樱花、檐下、窗景、桂操护坡和湖面，保存截图与 WebGL 状态。 |
| 开发站点 | `npm run routes -- --all` | 25 个地点间的 300 个无序点对 |
| 开发站点 | `node tests/trails.mjs`、`node tests/guide.mjs` | 8 条路线与 18 段自动导览 |
| 开发站点 | `node tests/faults.mjs --worker-error` | 贴图中断、恢复与地标 Worker 故障回退 |
| 开发站点 | `npm run stream -- --minutes=15` | 跨区、升空、快速切换，采样帧间隔、JS 堆、WebGL 资源释放与上下文状态 |
| 开发站点 | `node tests/streaming.mjs --retained --rounds=6` | 在固定回访点触发垃圾回收，单独观察主线程保留堆与外部缓冲区。该次运行的帧率不能用于正常帧率验收。 |
| 离线文件 | `npm test` | 未设置 `TEST_URL` 时，断网检查桌面与触控交互、地图、照片及数据导出 |
| 构建预览 | `npm run bench -- --view=stadium,info --runs=5` | 冷、热启动与首次拖动响应，分别测试本地网络和模拟下行 20 Mbps、上行 10 Mbps、时延 80 ms 的条件 |
| 构建预览 | `node tests/diagnose.mjs` | 触屏模拟，验证检测面板默认关闭、两种方向的界面和 JSON 导出 |
| 构建预览 | `node tests/arrival-faults.mjs` | 注入地形首个请求与高清材质失败，检查恢复和就绪标志 |
| 仅 Node.js | `node scripts/terrain-transfer.mjs` | 用近期的漫游记录或随包报告重放分区选择，比较独立分块与整包传输字节数 |
| 构建预览 | `node tests/profile.mjs` | 观测帧率、JS 堆和上下文状态，Windows 另采样浏览器 GPU 进程的专用显存 |
| 双版本预览 | `node tests/compare.mjs` | 对比同机位画面。默认旧版在 4188，3.0 在 4288，可用 `BASELINE_URL` 和 `TEST_URL` 覆盖 |

在网站上重复端到端检查时，临时设置环境变量，完成后清除，避免后续离线检查误用网站。

```powershell
$env:TEST_URL = 'http://127.0.0.1:4288/'
try { npm test } finally { Remove-Item Env:\TEST_URL }
```

上述五项场景专项检查把结果写到终端。`tests/detail.mjs` 默认将桌面截图和 `detail-scene-check.json` 写入 `shots/`。分发脚本只收录 `reports/` 根目录的 JSON 报告，打包时会重建 `release-index.json`。如需分发本轮结果，请将核对过的 JSON 存入 `reports/` 并注明测试时间、版本、画质与范围。保留历史报告时请区分测试日期和打包日期。

`body[data-ready=true]` 标记首次可操作阶段，`data-detail-ready=true` 表示当前关键地标、近景地形与渐进贴图已就绪。切换机位时后者可能回到 `false`。启动测试另记录拖动后的画面响应。`--phone` 使用桌面 Chrome 的触控和视口模拟，实际手机的 GPU、内存与温控仍需真机测量。WebGL 删除计数、JS 堆和进程显存应分别解读。

## 手机与桌面实测

从同一个起点打开网站，给参数加上 `diagnose=1`。建议先漫游一条跨区路线再回到原地点，随后点击帧率小窗下载报告。每份报告保留整段活动的平均帧率和长帧计数，以及最近最多 3,600 个有效间隔的分位数。关闭页面会清空未导出的数据。检测面板不收集设备身份、网址或轨迹，测试人员需自行注明机型、浏览器、网络、起点和冷启动或复访条件。

```powershell
node scripts/device-summary.mjs luojia-device.json
node scripts/device-summary.mjs reports/diagnose.json
```

第一条命令读入本机下载的报告，也可传入多份文件。第二条命令读取随包的横竖屏模拟样例。短样例只适合验证采集和导出流程。测试时先固定标准画质，再分别比较首次访问、缓存复访和连续漫游。各设备的主动省内存模式另记。
