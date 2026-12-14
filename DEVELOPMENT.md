# 珞珈漫游 3.0 · 开发与构建

## 从源码启动

以下 PowerShell 命令从源码根目录执行。开发环境使用 Node.js 24.15.0 和 npm 11.12.1。`npm ci` 按 `package-lock.json` 安装 Three.js 0.180.0、Vite 7.1.12、fflate、Lucide、Sharp 和 Playwright Core。网页运行需要 WebGL 2。浏览器测试使用本机安装的 Chrome。

```powershell
npm ci
npm run dev
```

开发站点默认使用 [5288 端口](http://127.0.0.1:5288/?review=1&view=stadium)。可将 `view=stadium` 换成 `view=info` 从信图启动。只有开发模式带 `review` 参数时才提供 `window.survey`。在控制台执行 `survey.world.stream.stats()` 可查看当前地标、待处理任务、创建与回收次数及地形分区状态。`await survey.world.stream.idle()` 等待地标和地形队列稳定，截图前还要等待材质更新，参见 `tests/settle.mjs`。

## 构建与分发

源码包已含预处理数据，常规构建可直接执行。另开一个终端运行预览。

```powershell
npm run build
npm run preview
```

`dist/` 用于开发预览，多次构建后会保留旧哈希脚本。对外部署推荐解压经过校验的网站 ZIP，使用其中的入口及当前引用的脚本。[本地预览](http://127.0.0.1:4288/) 固定使用 4288 端口。单文件 `珞珈漫游·校园版3.0.html` 内嵌脚本、样式、Worker 与运行素材，可双击离线体验。网站首屏的渐进贴图和网络测试以 `dist/` 为准。

分发前执行 `python scripts/package.py`，仅需 Python 标准库。脚本生成名称以 `-网站.zip` 和 `-源码.zip` 结尾的两个压缩包及 `DELIVERY-SHA256.txt`。各包内有独立的 `MANIFEST.sha256`。`reports/release-index.json` 记录网站入口、脚本、离线 HTML 和报告的交付哈希。不同阶段的测试适用范围见验收记录。执行 `python -X utf8 scripts/verify-release.py` 验证每一项文件，再用 `python -X utf8 scripts/rebuild.py` 在独立目录重建并比较运行文件。修改资源或验收报告后需重新打包。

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

从 GIS 输入重新生成地形时，按 [DATA.md](DATA.md) 使用 Python 3.12 与 `tools/requirements.txt`。光照烘焙见 [离线计算说明](tools/hpc/README.md)。更新树冠图集或地点缩略图时，保持开发站点运行，按需执行 `node tests/canopy.mjs` 或 `npm run thumbnails` 后重建网站。

## 复现检查

浏览器测试建议串行执行。先确认开发站点使用 5288，构建预览使用 4288。下面各组可分别运行。实测结果和适用范围统一见 [验收记录](ACCEPTANCE.md)。

| 运行环境 | 命令 | 检查内容 |
| --- | --- | --- |
| 仅 Node.js | `node scripts/terrain-check.mjs`、`node scripts/terrain-arrival.mjs`、`node tests/faults.mjs --unit` | 地形分区与牌坊贴图请求生命周期 |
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

截图与运行记录写入 `shots/`。`body[data-ready=true]` 标记首次可操作阶段，`data-detail-ready=true` 表示当前关键地标、近景地形与渐进贴图已就绪。切换机位时后者可能回到 `false`。启动测试另记录拖动后的画面响应。`--phone` 使用桌面 Chrome 的触控和视口模拟，实际手机的 GPU、内存与温控仍需真机测量。WebGL 删除计数、JS 堆和进程显存应分别解读。

## 手机与桌面实测

从同一个起点打开网站，给参数加上 `diagnose=1`。建议先漫游一条跨区路线再回到原地点，随后点击帧率小窗下载报告。每份报告保留整段活动的平均帧率和长帧计数，以及最近最多 3,600 个有效间隔的分位数。关闭页面会清空未导出的数据。检测面板不收集设备身份、网址或轨迹，测试人员需自行注明机型、浏览器、网络、起点和冷启动或复访条件。

```powershell
node scripts/device-summary.mjs luojia-device.json
node scripts/device-summary.mjs reports/diagnose.json
```

第一条命令读入本机下载的报告，也可传入多份文件。第二条命令读取随包的横竖屏模拟样例。短样例只适合验证采集和导出流程。测试时先固定标准画质，再分别比较首次访问、缓存复访和连续漫游。各设备的主动省内存模式另记。
