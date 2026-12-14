# 信息学部主要建筑建模依据

模型按米制建模，Y 朝上，局部 +Z 指向主入口或主席台面向的方向。下表采用工程的 AEQD 平面坐标，其中 X 向东、Z 向南。Y=0 在各模型的入口地坪或场边地坪。各 `*HeightAt` 只返回模型自身的人工地面高度。`*Blocks` 中的矩形使用局部 `[xmin, xmax, zmin, zmax]`。

| 建筑 | OSM 对位 | 本地原点 (X, Z) | `rotation.y` | 人工地面和尺寸 |
|---|---|---|---|---|
| 信息科学分馆 | [104108001](https://www.openstreetmap.org/way/104108001) | (259.286, 395.029) | −0.002416 | 主入口面南。占地约 3,069 m²，五层。门前四级上至 +0.58 m，石铺前场从南门沿中心轴接毕昇路。 |
| 信操主席台 | [664756697](https://www.openstreetmap.org/way/664756697) | (312.357, 551.914) | −1.571982 | 西面信操。白膜棚约 24 × 9 m，OSM 面含两侧平台共约 39.5 × 9.6 m。以跑道场边为 0，台面约 +1.24 m，两侧台阶对接求是一路一侧约 +1.80 m。 |
| 竹园体育馆 | [104219274](https://www.openstreetmap.org/way/104219274) | (369.563, 551.164) | −1.571700 | 西门连操场侧步道，门槛三级约 +0.375 m。单层红褐双坡屋面，主体约 68.5 × 23.5 m。 |
| 珞瑜门 | [1480400146](https://www.openstreetmap.org/way/1480400146)、[1058069940](https://www.openstreetmap.org/way/1058069940) | (260.508, 878.157) | −0.009600 | 面南，校内接友谊广场，校外为珞喻路。预设地坪 33.50 m。车行闸杆处于抬起状态，模型保留两侧人行通道。 |
| 测绘遥感国家重点实验室老楼 | [306407524](https://www.openstreetmap.org/way/306407524) | (168.851, 618.772) | +π/2 | 朝东的门廊位于求是二路西侧，入口约 (182.2, 629.0)。预设地坪 33.50 m，局部连廊从临路端 +0.02 m 到临门端 +0.29 m。 |
| 星湖综合实验大楼 | [505746697](https://www.openstreetmap.org/way/505746697) | (−257.889, 591.491) | +π/2 | 地上 17 层，裙楼 3 层。主步行口朝东，约 (−242.5, 599.7)。预设地坪 31.20 m，入口前阶梯上至 +0.34 m。 |

OSM 标注提供平面约束。楼顶、幕墙、台阶和主席台膜棚的未测尺寸来自照片比例估计。老国重楼保留旧门廊题字，现用机构名称为测绘遥感信息工程全国重点实验室。校方资料记录了老楼仍有仪器，也记录了多位教师在星湖楼办公。

## 图文资料

- 信图五层与楼层轮廓来自校方馆舍说明和平面图。白石面、竖窗、深入口与回纹带参考供应商项目照片。[图书馆分馆介绍](https://oldwww.lib.whu.edu.cn/web/index.asp?menu=v&obj_id=321&r=50898) · [楼层平面图](https://oldwww.lib.whu.edu.cn/web/index.asp?obj_id=111) · [东芝空调项目照片](https://www.toshiba-airconditioning.com.cn/dongzhi/case/detail?case_id=6037430bc88945053a65d6b2)
- 信操主席台采用四个膜尖、连跨轻钢以及实景题字。校方运动会照片取自信操，位置与北面文理学部九一二体育场不同。[2024 年测绘学院运动会](https://www.sgg.whu.edu.cn/info/1365/39301.htm) · [2025 年测绘学院运动会](https://www.sgg.whu.edu.cn/info/1365/42671.htm) · [文理学部九一二体育场改造](https://www.thepaper.cn/newsDetail_forward_24133529)
- 竹园体育馆轮廓及红褐屋顶可在航片核对，西侧步道与邻近 AED 点位印证进门方向。侧窗、门型按该年代校园馆舍样式近似。[竹园体育馆地图](https://mapcarta.com/zh/W104219274) · [校方 AED 点位报道](https://m.thepaper.cn/newsDetail_forward_22142713) · [校方修缮报道](https://news.whu.edu.cn/info/2341/504477.htm)
- 珞瑜门采用较新的白色石材外观。指定建筑节点在 OSM 写作「珞喻门」，实景门柱牌面写作「珞瑜门」。[校方校门介绍](https://www.thepaper.cn/newsDetail_forward_22715546) · [外景](https://imagepphcloud.thepaper.cn/pph/image/247/556/315.jpg) · [门牌](https://imagepphcloud.thepaper.cn/pph/image/247/556/317.jpg)
- 老国重楼门廊用浅色三间牙口、蓝色中英文字和青绿色侧翼腰线，入口桥按 OSM 位置对齐。星湖楼的北侧塔体、东端玻璃与三层裙房参考施工方效果图；立面细部是近似还原。[老楼实景](https://www.sohu.com/a/518611110_121123740) · [学校仪器平台](https://gxpt.whu.edu.cn/genee02/category/equipment?group=121&sort=reserv) · [星湖楼建筑资料](https://www.baoyehb.com/webFrontProjCase/show?id=612976b2-bc94-4e1b-91c7-a2a3a734dced) · [教师办公地点](https://jszy.whu.edu.cn/maailong/zh_CN/index.htm)
- 航片对照仅作建模研究。运行页面的墙面和题字为程序建模，并使用已有的本地 CC0 地面材质。[Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) · [OpenStreetMap 及署名](https://www.openstreetmap.org/copyright)

## 复核

先运行 `npm run dev`，再执行 `node tests/survey.mjs` 核对校园各视角，执行 `node tests/network.mjs --all` 检查 25 个地点之间的步行连接。更完整的界面和离线测试见 [开发说明](../../DEVELOPMENT.md)。
