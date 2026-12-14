# 珞珈漫游 · 校园数据说明

## 空间范围与精度

场景覆盖武汉大学文理学部与信息学部的主要道路和地标。东湖、工学部边缘和校外街区提供远景。展示区外接矩形约 2.88 × 3.26 千米，含水面与校外用地。可操作范围为 X 从 −682 至 1770 米、Z 从 −1555 至 1075 米。范围内的建筑实体、水面和部分陡坎不能直接通行。以上矩形都不代表校园占地。

数据采用 WGS 84 椭球，以东经 114.353°、北纬 30.535° 为原点的局部方位等距投影。X 向东，Y 向上，Z 向南，单位米。可用 PROJ 的 `+proj=aeqd +lon_0=114.353 +lat_0=30.535 +ellps=WGS84 +units=m` 投影，经投影的北坐标取负后作为 Z。底图、三维物体与路径在同一平面坐标中计算。

以公开地形栅格估算起伏，结合道路和校内台地作平滑、局部压平与台阶连接。三个例子是牌坊地面约 25.5 米、九一二跑道约 43 米、信操约 32.6 米。珞珈山按 118.5 米校核峰值。樱顶与行政楼楼梯采用人工构造的连续通行面。地面编码的分辨率只表示存储步长。楼层、室外台阶、树冠、绿化带和路线坡度均含推估。没有实测控制点、统一高程基准验收、实景三维实测精度报告或实时门禁数据。请将结果用于虚拟漫游，现实出行、施工或测绘任务请使用相应的正式资料。

## 数据署名

- 路网、建筑、水域及运动场轮廓来自 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)。核心 Overpass 快照时间为 2026 年 12 月 12 日 11:22:51 UTC，另用附近的 OSM 片段补齐范围。经过投影、取舍、补绘、道路面化、切分和通行代价计算，开放街图衍生数据库按 [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。网页右上角「漫游指南 → 场景与资料来源 → 导出衍生数据」可在离线状态下导出四个数据文件。
- 地形基础为 Yufeng Ho、Tom Hengl 的 [GEDTM30 v1.2](https://zenodo.org/records/15645631)。从 [OpenTopography 的裸地栅格](https://opentopography.s3.sdsc.edu/raster/GEDTM30/GEDTM30_be/gedtm_rf_m_30m_s_20060101_20151231_go_epsg.4326.3855_v1.2.tif) 裁切，重投影并调整局部平台。山峰参考[武昌区山体保护资料，第 41 页](https://www.wuchang.gov.cn/ydd/sy_30000/gsgg_30002/202409/P020240923607488882109.pdf#page=41)。
- 楼高采用 Wanben Wu 的 [CNBH-10m，2020 年中国建筑高度数据](https://zenodo.org/records/7923866)。按建筑轮廓取样，以分位数、建筑类型与典型层高估算主体高度。已知层数、专门建模与局部影像校正有优先权。原始时间和地图现状存在差异。
- 树冠参考 [Meta and World Resources Institute (WRI) - 2024. High Resolution Canopy Height Maps (CHM).](https://registry.opendata.aws/dataforgood-fb-forests/) Source imagery for CHM © 2016 Maxar. Accessed 12 December 2026. 已裁切、重采样、分簇并补植行道树与樱花。
- 上述地形、楼高和树冠源数据均按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 署名。请保留各来源和改动说明。模型渲染材质、摄影参考和现场视频的出处另见项目 REFERENCES.md。参考影像未用作底图或分发素材。

## 文件与字段

四个 .bin 文件均采用 gzip 压缩。所有数值字节序为小端。`src/geo.js` 负责请求和装配。`src/terrain-data.js` 读取原始数据，`src/terrain-codec.js` 还原空间排序后的传输数据，`src/terrain-decode.js` 组织解码和远景网格生成。数据目录在项目源文件中为 public/survey，在网站包中为 survey。

| 文件 | 本次内容 | 读取方法 |
| --- | --- | --- |
| atlas.bin | 2,104 条建筑体量记录，1,765 段车道及支路，1,667 段步道，77 条过街标线，9 条桥面中心线 | 解压后按 UTF-8 读取 JSON |
| relief.bin | 431,456 个顶点，859,930 个三角形 | 读取头部和两组差分数据 |
| groves.bin | 37,020 株模拟树木 | 每株 6 字节，按坐标及属性分列 |
| walking.bin | 2,881 × 3,265 个 1 米栅格 | Uint8，行号随 Z 增大 |

网站另有三份运行资源。`terrain/relief.bin` 是地形的无损传输版本，`terrain/overview.bin` 指定远景顶点的简化映射，`survey/skyline.bin` 保存由地标模型生成的轮廓。离线 HTML 使用内嵌的原始地形。导出的地理数据包仍包含表中的四份文件。全域高程和步行数据在启动时读入，运行时按视野切换近景绘制分区。

**平面要素**　atlas.bin 中 buildings 每条依次为 OSM ID、类别、拟合高度、层数、基准地面、墙底、屋面类型、轮廓环、名称。第一个环是外圈。通道可能把同一栋楼拆成多条记录，模型数不能当作实有楼栋数。1,721 条高度参考 CNBH，281 条采用类型推算，92 条依据标签或指定尺寸，10 条另作局部校正。主要地标使用独立模型。roads 每条依次为 ID、道路名、宽度、支路标志、单行标志和交替的 X、Z 坐标。paths 采用同一坐标排列。bridge 保存 ID、宽度和 [X,Z,Y] 采样点。

**地面三角形**　relief.bin 开头的 Uint32 为头部字节数，之后是补空格到 4 字节对齐的 JSON 头。按 positions 个 Uint16 依次读三列 ΔX、ΔZ、ΔY。列内累加后按 65536 取模，X、Z 乘 res 后分别加 minX、minZ，Y 乘 0.01。跳到下一处 4 字节对齐的位置，按头内 ib 选择 2 或 4 字节有符号整数，依次读三列，每列 faces 个值。第一列累加得到索引 A，后两列逐项加 A 得 B、C。tiles 与 counts 标明分块和地面类别，tile 右移 6 位得到 classes 索引。

**树木与步行**　groves.bin 解压后以总字节数除 6 得 N。两列 Uint16 分别是 X 和 Z，乘 0.1 后加各自最小坐标。接下来两列 Uint8 为高度分米数和树型。walking.bin 按行优先，原点为地形最小 X、Z。0 代表阻挡，其他数值为相对通行成本，铺装步道的成本通常较低。实时运行还会叠加门洞、桥梁、操场、屋面和楼梯约束。点位之间的路线长度为平面折线长度。

## 源码包中的再生成流程

网站已经带有处理成果。只调整界面、材质或模型外观时，直接使用 npm run build。要重建地理数据时可使用 Python 3.12 x64，依次运行以下命令。初次重建会在 research/gis/work 生成缓存。缓存包含本机生成的 Python pickle，请只使用自己生成的缓存。

```powershell
py -3.12 -m venv .terrain
.\.terrain\Scripts\python.exe -m pip install -r tools/requirements.txt
$env:OPENBLAS_NUM_THREADS = '1'
$env:OPENCV_FOR_THREADS_NUM = '1'
.\.terrain\Scripts\python.exe tools/roads.py
.\.terrain\Scripts\python.exe tools/mesh.py --update
.\.terrain\Scripts\python.exe tools/features.py
.\.terrain\Scripts\python.exe tools/greenery.py
```

最后一步会生成基础光照。若要恢复成发行版使用的逐采样点光照，请再按 tools/hpc/README.md 进行完整分块计算，或以 `--keep-atlas` 保留原图。安装光照后先运行 `npm run prepare-assets` 更新派生数据，再运行 `npm run build` 构建网页。树冠图集和地点缩略图由开发站点渲染，重新生成的命令见源码说明。
