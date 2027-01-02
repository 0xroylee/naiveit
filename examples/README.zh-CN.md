# 示例与排错

[快速开始](../README.zh-CN.md#快速开始) · [指南目录](../docs/README.md#中文指南) · [English](README.md)

## 准备工作

安装 [Bun](https://bun.sh/) 1.4.4 及以上版本和 [Node.js](https://nodejs.org/) 22.18+ 或 24 LTS，然后在存放项目的目录里克隆仓库：

```sh
git clone https://github.com/0xroylee/naiveit.git
cd naiveit
```

接着完成[安装](../docs/advanced.md#install-the-cli-globally)。创建短剧《递杯子》的方法见[示例游戏（英文）](../docs/advanced.md#starter-games)。要运行下面的 Chomp! 示例，请在工具包根目录运行 `naiveit create ../chomp --2d`。在同一个终端里继续输入命令前，请按 **Ctrl+C** 停止正在运行的预览。

### 终端找不到 naiveit

推荐全局安装，这样在新建终端和无状态智能体 shell 中都能直接找到 `naiveit`。在**工具包根目录**运行以下命令，并确认 Bun 的全局可执行文件目录（`~/.bun/bin`）已加入 `PATH`：

```sh
bun run pack:cli && bun add -g ./naiveit-0.3.0.tgz
naiveit --help
```

如果只想在当前单个交互终端里临时使用，先在**工具包根目录**运行以下命令，再回到游戏目录：

```sh
export PATH="$PWD/bin:$PATH"
naiveit --help
```

也可以直接用绝对路径 `/path/to/naiveit/bin/naiveit` 运行，不修改 `PATH`。

在其他工作区使用技能时，先在目标目录执行 `naiveit init`，再重启智能体。命令会在 `.agents/skills/` 和 `.claude/skills/` 下安装技能文件。如果已有的同名技能内容不同，命令会停止并保留原文件。

## Horn OK Please

在本地仓库里[开一趟节奏巴士](horn-ok-please/README.md)。跟着节拍点按左右两侧接木偶上车，同时点按两侧鸣笛。乘客越多，车顶乐队就越热闹。示例包含一分钟的原创配乐、谱面和可导出的影片。

## 替换小兔子

在 **chomp** 目录里查看[小狐狸](buddy.svg)的素材信息，导入后重新启动预览。

```sh
art=../naiveit/examples
naiveit asset inspect "$art/buddy.svg"
naiveit asset import "$art/buddy.svg"
naiveit dev --lan
```

标题画面会出现小狐狸。角色外观变了，闪避时机和碰撞范围保持不变。导入其他文件即可再次更换角色。

## 试试立体小蜜蜂

在同一个终端里回到 **naiveit** 目录，创建一个独立的 Three.js 游戏。[Sculta 源文件](bumble.sculta)定义了蜜蜂的身体、翅膀、眼睛和条纹。修改源文件后，重新运行建模和导入命令即可更新角色。

```sh
art=../naiveit/examples
naiveit create ../chomp-3d --3d &&
  cd ../chomp-3d &&
  naiveit model "$art/bumble.sculta" \
    --out bee.glb &&
  naiveit asset import bee.glb &&
  naiveit dev --lan --port 5174
```

扫描新的二维码，栈桥上应该会出现带光影的小蜜蜂。停止预览后，在 **chomp-3d** 里运行以下命令，查看模型信息并渲染八个角度的透明精灵图。

```sh
naiveit browsers
naiveit asset inspect bee.glb
naiveit sprites bee.glb \
  --frames 8 --size 256 \
  --out views.png
```

打开 `views.png`，可以看到一张 2048 × 256 的横向图集。每一帧都是同一姿势的不同视角。建模和渲染命令会覆盖指定的输出文件。

## 使用自己的素材

| 文件 | 二维游戏 | 三维游戏 |
| --- | --- | --- |
| PNG、WebP 或 SVG | 精灵图 | 随角色移动的平面图像 |
| 内嵌资源的 GLB | 由 Chromium 渲染的正面图 | 播放内嵌动画或整体移动的模型 |

- 图片请控制在 1600 万像素以内。导入后会转成最长边不超过 1024 像素的 PNG。裁掉多余留白，让角色占满图片。
- 导出未压缩的 GLB，内嵌纹理，+Y 朝上，正面朝向 +Z。移除背景场景并使用原地动画。游戏优先播放跑步或行走片段，其次是第一个可用片段。没有动画的模型会随移动上下起伏并倾斜。
- `naiveit asset inspect` 会显示图片尺寸，或以米为单位的模型包围盒尺寸、几何数据、材质和动画名称。估算的包围盒不包含骨骼变形。多次复用同一个网格时，画面中的实例数可能更多。
- 生成图片或重建三维模型时，使用智能体已有的工具。工具包可以导入成品文件，也能在本地编译 Sculta 脚本。

## 预览与测试排错

| 问题 | 解决办法 |
| --- | --- |
| 扫不出二维码 | 打开游戏目录里的 `.scratch/qr.png`，或在手机浏览器里输入终端显示的网址。 |
| 手机无法连接 | 保持预览运行，确认两台设备在同一 Wi-Fi 下能互相访问。访客网络可能会隔离设备。如果 VPN 影响了地址选择，把 `NAIVEIT_HOST` 设为电脑的 Wi-Fi IPv4 地址。 |
| 端口被占用 | 换一个端口，例如 `naiveit dev --lan --port 5180`。 |
| 智能体无法启动浏览器或监听端口 | 在电脑终端里进入游戏目录，直接运行 `naiveit playtest` 或 `naiveit dev --lan`。 |
| 游戏目录里已有文件 | 为 `naiveit create` 换一个目录，或打开现有游戏。如需稍后安装依赖，用 `--no-install` 创建项目，之后在新游戏目录运行 `bun install`。 |

## 开发工具包

CLI 工作区在 `packages/cli`，游戏模板在 `packages/game`。修改模板只影响以后创建的游戏。已有的游戏保留独立的源代码和依赖锁文件。

在工具包根目录运行 `bun run lint` 执行 Oxlint，运行 `bun run format` 应用 Biome 格式，运行 `bun run check` 执行完整的本地检查。单独运行 `bun run test:e2e` 会在临时目录创建游戏，测试浏览器操作，解码二维码并从本机访问预览网址。
