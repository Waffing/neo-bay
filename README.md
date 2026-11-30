# NEO BAY · 暮光新湾

<div align="center">

**一座完全程序化生成的黄金黄昏城市 —— 每一扇窗、每一条街、每一棵树、每一朵浪花都在运行时算出来。**

React 18 · TypeScript · Three.js r170 · React Three Fiber · WebGL2 · postprocessing

[![在线演示](https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E6%BC%94%E7%A4%BA-GitHub%20Pages-ffb36b)](https://waffing.github.io/neo-bay/)
[![build](https://img.shields.io/badge/build-tsc%20%2B%20vite-brightgreen)](https://github.com/Waffing/neo-bay/actions/workflows/deploy.yml)
[![three](https://img.shields.io/badge/three-r170-000)](https://threejs.org)
[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![assets](https://img.shields.io/badge/%E5%A4%96%E9%93%BE%E7%B4%A0%E6%9D%90-0-orange)](#设计原则)

### ▶ [**打开在线演示：waffing.github.io/neo-bay**](https://waffing.github.io/neo-bay/)

</div>

![NEO BAY 黄金黄昏首屏](docs/screens/hero-dusk.webp)

> 默认状态：**18:43 · 黄金黄昏** —— 蓝调天空、贴着天际线的暖金色夕阳、楼宇灯光刚刚亮起，
> 机位是三分之四鸟瞰：**前景河面 → 中景斜拉桥 → 远景 CBD 塔群**。
> 想直接点开玩：[在线演示](https://waffing.github.io/neo-bay/) · 想看夜景/正午/清晨：[画面集](#画面集) ·
> 想了解实现：[架构说明](docs/ARCHITECTURE.md) · [制作过程与工具](docs/MAKING-OF.md) · [原始提示词](docs/PROMPT.md)

---

## 快速开始

```bash
npm install            # 只需一次
npm run dev            # http://localhost:5173
npm run build          # tsc --noEmit && vite build  → dist/
npm run preview        # 本地预览生产构建，http://localhost:4173
```

需要支持 **WebGL2** 的 Chrome / Edge / Firefox（请开启硬件加速）。
没有后端、没有 API Key、不请求任何外部素材。

---

## 你能做什么

| 控件 | 行为 |
| --- | --- |
| **时刻滑杆（0–24 时）** | 同一个 `timeOfDay` 同时驱动：太阳方位与高度、天空四段渐变、雾色与浓度、主光颜色强度、半球补光、窗光亮灭、路灯、Bloom 强度、水面反射色、星空与城市辉光 —— 全部一起变。 |
| **时刻预设** | 清晨 / 正午 / 黄昏 / 夜晚，默认黄昏。 |
| **画质** | 高 / 中 / 低，**原地切换：不刷新页面、不重建城市**（种子不变）。旁边的小标签「自动」表示当前档位是开机自动检测得到的。 |
| **镜头** | 漫游（自由环绕）· 巡游（五机位环线，缓动转场）· 滨水（贴河面低空前进）。 |
| **视角** | 全景（宽画幅三分之四机位）/ 影棚（更近的电影机位）。 |
| **车流** | 暂停 / 继续全城车流。 |
| **重播运镜** | 重放 9.5 秒开场运镜，结束后平滑交回轨道控制。 |
| **鼠标** | 拖拽旋转、滚轮缩放、右键平移（漫游模式）。 |

---

## 画面集

| 夜晚 | 正午 |
| --- | --- |
| ![夜晚](docs/screens/night.webp) | ![正午](docs/screens/noon.webp) |

| 清晨 | 巡游镜头 |
| --- | --- |
| ![清晨](docs/screens/dawn.webp) | ![巡游](docs/screens/tour.webp) |

| 滨水飞行 | 影棚机位 |
| --- | --- |
| ![滨水](docs/screens/river.webp) | ![影棚](docs/screens/cinema.webp) |

<details>
<summary>加载页</summary>

![加载页](docs/screens/loading.webp)

</details>

---

## 设计原则

1. **确定性**：整座城来自 `mulberry32(20261129)` —— 同一个种子，永远同一片天际线。
2. **零外部素材**：全部立面用 `<canvas>` 画成图集（1024 漫反射 + 512 自发光 + 256 粗糙度），
   地面/路网贴图 2048²，光晕贴图与广告牌同样是 Canvas 产物。
3. **天生实例化**：建筑按「原型 × 分区」分批 `InstancedMesh`，用实例色做色调微差；
   树、路灯、栏杆、长椅、公交亭、屋顶设备、汽车全部实例化。
4. **为一张"英雄图"服务**：五栋地标不复用几何 —— 每层旋转 1.2° 的扭转塔、三级退台带绿色屋顶的阶梯塔、
   顶部发光连廊的双塔、40 段径向开窗的圆柱塔，以及斜拉桥主塔。

---

## 架构

```
src/
  config.ts               冻结参数：种子、尺寸、路网、桥位、画质档、机位
  store.ts                zustand UI 状态 + 纯函数大气模型（timeOfDay → 光/色/强度）

  lib/rng.ts              mulberry32 + value noise / fbm
  lib/cityLayout.ts       路网、S 形河流（CatmullRom）、分区、地块与退界、地标、空间哈希、车道
  lib/textures.ts         8 套立面图集、2048² 城市地面图、铺装、屋顶、混凝土、光晕、霓虹招牌
  lib/geometry.ts         五面盒、扭转塔、树冠、车身、路灯、桥梁、路面标线等程序化几何
  lib/assets.ts           共享材质 + 三平面立面着色器补丁 + 大气 → 材质广播
  lib/skyMaterial.ts      天空着色器：四段渐变、太阳盘与光晕、fbm 薄云、星空、夜间城市辉光
  lib/waterMaterial.ts    河水着色器：双向流动噪声、Fresnel、夕阳高光带、岸边泡沫、平面反射
  lib/riverReflect.ts     半分辨率平面反射（镜像相机 → HDR 目标）
  lib/perf.ts             跨边界性能记录（画布内写入，HUD 读取）

  components/
    Scene.tsx             组装整个世界
    AtmosphereDriver.tsx  唯一把 timeOfDay 推给光/雾/天空/水/材质的地方
    Sky.tsx · Environment.tsx · Lighting.tsx · Ground.tsx
    River.tsx · RiverReflection.tsx · City.tsx · Vegetation.tsx
    StreetLights.tsx · Furniture.tsx · Traffic.tsx · Particles.tsx
    CameraRig.tsx         开场运镜 / 漫游 / 巡游 / 滨水 / 视角切换
    Effects.tsx           后期链
    StatsProbe.tsx        FPS / 绘制调用 / 三角形

  ui/                     标题、控制面板、性能面板、加载页
```

更细的数据流、着色器拆解与性能手法见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

---

## 渲染管线

- `canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' })`
- `outputColorSpace = SRGBColorSpace`，`shadowMap.type = PCFSoftShadowMap`，`autoUpdate = false`（时刻变化时才重算阴影）
- ACES 色调映射放在后期链里执行（`EffectComposer` 会关闭渲染器自带的色调映射）
- 固定顺序：

```
N8AO → Bloom（阈值 0.78，mipmapBlur）→ 景深（仅巡游/开场）
     → 色差（0.00022）→ 胶片颗粒（0.032）→ 暗角（0.30 / 0.50）
     → 亮度对比（+0.018 / +0.06）→ ACES 色调映射 → SMAA
```

- **水面** = 解析天空反射 + Fresnel + 夕阳高光带 + 岸边泡沫，再与**半分辨率平面反射**混合
- **玻璃**反射的是用程序化天空烘焙出的 PMREM 环境贴图 —— 它会随时刻一起变化

### 画质三档

| | 高 | 中 | 低 |
| --- | --- | --- | --- |
| DPR | ≤ 2 | ≤ 1.5 | 1 |
| 阴影贴图 | 4096 | 2048 | 关闭 |
| N8AO | 半分辨率 / performance | 关 | 关 |
| Bloom · 颗粒 · 暗角 | 开 | 开 | Bloom + 暗角 |
| SMAA | 开 | 开 | 关 |
| 水面平面反射 | 开 | 开 | 关（回落到解析反射） |
| 车 / 树 / 尘埃 | 100% | 70% | 40% |

首次加载会按 GPU 字符串自动选档（软件光栅 → 低，核显 → 中，独显 → 高），之后仍可手动切换。

---

## 实测数据（如实）

测试机：AMD Radeon 集成显卡，Windows 11，Edge（ANGLE / D3D11），1920×1080。

| 档位 | FPS | 绘制调用 | 三角形 |
| --- | --- | --- | --- |
| 高 | 27–49（随画面内容变化） | 197–269 | 843k–849k |
| 中 *（本机自动档）* | 52 | 263 | 764k |
| 低 | 60 | 139 | 340k |

同一构建在这台机器上帧率波动很大（共享核显 + 自动化浏览器 + 后台进程）。
绘制调用和三角形数稳定且在预算内 —— **集成显卡上的高画质瓶颈在填充率，不在 CPU 提交**，
所以自动检测在这类 GPU 上会落到「中」。

---

## 已知限制

1. **高画质在集成显卡上到不了 60 FPS**（本机 27–49），这类 GPU 会自动选中画质。
2. **高画质的绘制调用是 263–281**，略超 250 的目标，因为水面平面反射会把场景再渲染一遍。
3. 车辆按车道匀速循环，没有跟车距离、避让和红绿灯 —— 路口会出现交叉车流。
4. 车辆会跟随桥面坡度，但车身不做俯仰。
5. 水面反射是镜面投影 + 噪声扰动，不是 SSR，近岸有轻微拉伸。
6. 城市止于 900 × 900；高/中画质被雾遮住，低画质雾更薄时能看见"城边"。
7. 地形完全平坦（建筑都落在基座上，全部贴地、全部退界）。
8. 夜间画面刻意压暗最深的阴影以获取对比度。

---

## 仓库结构

```
docs/            截图、架构说明、制作记录、原始提示词
scripts/         Playwright 验收脚本（需先启动预览服务）
tools/           截图采集与后处理
src/             应用本体
.github/         GitHub Pages 部署工作流 + 社交预览图
```

## 这是怎么做出来的

整个仓库由 AI 编码 Agent 依据一段长提示词端到端完成 —— 使用的工具、模型、工作流以及
**原始提示词全文**都归档在 [docs/MAKING-OF.md](docs/MAKING-OF.md) 与 [docs/PROMPT.md](docs/PROMPT.md)。
三分之四机位、去饱和调色、窗格密度、水面着色器、平面反射以及"雨棚横插进邻楼"这个 bug，
都是通过自动截图评审发现并修掉的。

## 部署

推送到 `main` 即触发 [.github/workflows/deploy.yml](.github/workflows/deploy.yml)：
`npm ci` → 类型检查 → 构建 → 发布到 GitHub Pages。
演示地址：**https://waffing.github.io/neo-bay/**

## 许可证

MIT —— 见 [LICENSE](LICENSE)。代码、程序化美术与截图均为原创。
