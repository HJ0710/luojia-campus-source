# 珞珈漫游 · 离线光照计算

## 哪部分交给超算

场景使用一幅覆盖 2881 × 3265 个采样点的可见度图。离线程序按地面、屋顶和树冠高度，分块求出晴昼、环境遮蔽与日落三个通道。晴昼与日落使用和浏览器中平行光一致的方向。换树种或只改界面通常可以继续使用现有图。调整地形、树的位置或建筑体量后建议重新生成。

超算需要运行的只有 `bake.py`。手机和电脑继续在本地用 WebGL 2 画出实时视点、近景阴影和交互。网页、离线 HTML 和源码包中的 `public/survey/ambient.jpg` 已含本次结果，漫游时不连接超算。

## 本机测试记录

2026 年 12 月 13 日通过本机 SSH 配置只读查询实验室私有 V100 分区。四个节点均返回 down*、Not responding。此次没有传文件、提交作业或切换到收费分区。使用 CPU 单线程在本机完成整幅精度计算，每块 32 行。末次运行用时约 149 秒，光照计算进程峰值工作集约 372 MiB。浏览器、地形预处理和系统其他软件的内存另计。

## 准备工作

所有示例从项目根目录运行。网页开发只需要 Node.js，以下步骤供重算离线光照时使用。

1. 先按项目根目录 DATA.md 安装地形依赖，并生成 `research/gis/work/elevation.npy`。已有同版本地面网格时可复用它。确认 `public/survey/atlas.bin`、`groves.bin` 和地形来自同一版。
2. 远端路径和私有分区按本机超算手册配置，SSH 别名为 `whu`，需要已有密钥和登录节点主机指纹。脚本仅接受密钥或代理的非交互登录。不要将密钥、密码或配置文件放进项目。
3. 在远端仅检查作业、读写项目目录和提交 Slurm 作业。执行文件 `light.sbatch` 使用已有的 Python 3.10、PyTorch 2.6 CUDA 环境，具体路径在脚本内。换机器时应改用本课题组有权访问的计算环境和账户。

## 私有分区

```powershell
# 仅查询节点，默认不传输也不提交
.\tools\hpc\Invoke-LuojiaBake.ps1

# 私有分区有空闲节点时，可单独运行下列一条
.\tools\hpc\Invoke-LuojiaBake.ps1 -Run -Account <已授权的私有账户>
.\tools\hpc\Invoke-LuojiaBake.ps1 -Run -Install -Account <已授权的私有账户>
```

先把尖括号整体换成对应的账户名。本机脚本可以沿用已设置的账户。对外分发的源码包将默认账户留空。第二条命令会在本地工作目录生成带任务标识的预览 JPEG。第三条在验证完成后直接替换网站源图。二者各提交一次，请按需要选择其一。

- 只使用集群 `priv`、分区 `priv_v100x4`、1 张 GPU、4 个 CPU、最长 20 分钟。没有空闲节点时直接退出。分区查询与实际调度之间可能发生排队，作业脚本会等待 Slurm 结束。
- 上传文件仅限 `surface.npz`、`bake.py` 和 `light.sbatch`。输入为 3 层无符号 16 位高度栅格，单位厘米。目录位于用户私有 scratch 的独立子目录。终端会打印实际目录和作业号。计算完成后取回 `light.npz`，日志保留在该任务目录。
- 若等待时 SSH 中断，可先用 `ssh whu "squeue -M priv -u <用户名>"` 确认作业状态，并在任务目录查看 `job-*.log` 与 `job-*.err`。避免相同作业重复排队。
- 校验程序检查输入 SHA-256、精度、覆盖范围、通道变化、矩阵形状与数据类型。通过后才会安装。旧图按内容哈希备份为 `research/gis/work/ambient-*.jpg`。

## CPU 备用流程

本机地形虚拟环境负责准备与校验。中间的一行可指向任何装有 PyTorch 和 NumPy 的本地 Python。本次使用 Python 的 CPU 版 PyTorch 2.12。无需安装本地 CUDA。

```powershell
.\.terrain\Scripts\python.exe tools/hpc/prepare.py
python -u tools/hpc/bake.py --input research/gis/work/surface.npz --output research/gis/work/light.npz --device cpu --quality full --tile 32
.\.terrain\Scripts\python.exe tools/hpc/finish.py --install
npm run build
```

`--crop x0 z0 x1 z1` 用于按像素调试小块。脚本自带区块边缘所需的采样范围。裁片或 `--quality draft` 会被安装程序拒绝。重算耗时受 CPU 和当前负载影响，请以终端记录为准。

## 内存紧张时

使用网页的 `?mode=lite` 或直接双击离线文件。省内存模式串行解码小纹理，限制绘图区像素数，停用浮点多采样后处理并降低近景树冠复杂度。不要同时打开多个场景标签。离线版内嵌所有资源，同一机器上使用小纹理静态站点通常更省内存。
