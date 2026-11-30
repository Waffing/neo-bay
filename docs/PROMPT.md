# 原始提示词 · The brief that produced this repository

这就是驱动整个仓库的**唯一输入**（用户原话，未删改；`##` 之后是后续在同一会话里追加的指令）。
它包含技术栈冻结件、CONFIG 常量、布局/建筑/水体/大气/后期/镜头/性能的硬性要求，以及一份红线清单。

---

```
你现在是一个资深的 3D 图形 + 前端工程 Agent，运行在 DeepSeek Harness 中。
请自主完成全部工作，不要向我提问、不要只给方案、不要给伪代码、不要留 TODO。
有可用 Skill / Tool / MCP 就主动调用，没有就用官方库实现，严禁假装调用过。

## 0. 技能与工具调用规则（强制）
- 开工前先检索你当前可用的 skills / tools，凡与以下关键词相关的全部优先调用：
three.js, WebGL2, GLSL / Shader, React Three Fiber, postprocessing, procedural generation, performance optimization, vite, typescript
- 调用顺序：先查文档/技能确认 API 版本 → 再写代码。Three.js 只用当前稳定版 API，禁止使用已废弃的 Geometry、禁止 sRGBEncoding 等旧写法（用 outputColorSpace）。
- 每完成一个阶段，自行运行：安装依赖 → 类型检查 → build → 启动 dev/preview → 检查控制台无红色报错。
- build 失败必须自己修到通过为止，不得把报错原样丢给我结束任务。

## 1. 最终目标
用 React + WebGL2 + Three.js 从零建造一座，单页应用打开即是成品级 3D 场景，
第一眼效果对标：电影级黄昏城市概念图 + AAA 游戏城市漫游，不是教学 Demo、不是白盒、不是方块堆砌。
城市定名：NEO BAY · 暮光新湾
默认时刻：Golden Dusk 黄金黄昏（蓝调天空 + 暖金夕阳 + 建筑灯光刚亮起），这是全场最好看的时刻，首屏必须是它。

## 2. 技术栈（冻结，不许替换）
- Vite + React 18 + TypeScript（strict: true）
- three（当前稳定版）+ @react-three/fiber + @react-three/drei + @react-three/postprocessing + postprocessing
- zustand（仅做 UI 状态：时刻/画质/镜头模式）
- 不引入后端、不引入登录、不引入任何付费 API / 付费素材 / 需 Key 的服务
- 渲染器强制 WebGL2：canvas gl 上下文 webgl2，antialias: true，powerPreference: "high-performance"
- 所有素材程序化生成（Canvas 纹理 + 程序化几何 + 自定义 Shader），禁止外链图片、禁止引用会跨域/失效的网络素材

## 3. CONFIG（冻结参数，集中写在 src/config.ts，组件内禁止散落魔法数）
CITY_SEED = 20261129 // 固定种子，保证每次生成同一座城，可复现验收
CITY_SIZE = 900 // 城市地面 900 x 900
GRID = 18 // 主路网 18 x 18 区块骨架
RIVER_WIDTH = 78 // S 形河流宽度
BUILDING_COUNT_TARGET = 1800-2600 栋（含实例化）
TREE_COUNT = 1200-1800
CAR_COUNT = 220-320（移动中）
DEFAULT_TIME = 0.78 // 0-1 全天时刻映射，0.78 = 黄昏
PIXEL_RATIO = min(devicePixelRatio, 2)
SHADOW_MAP = 4096（高画质）/ 2048（中画质自动降级）
TARGET_FPS = 60，TARGET_DRAW_CALLS < 250

随机数必须用 mulberry32(CITY_SEED) 实现，禁止直接 Math.random() 生成城市布局（动画粒子除外）。

## 4. 城市布局（必须有规划感，禁止均匀撒方块）
采用「一河 + 一核 + 四区」结构：
- 一河：一条 S 形河流（用 CatmullRom 曲线定义中心线）从北向南穿城，水面略低于地面，河岸有堤岸、栏杆、滨水步道和灯带；3 座桥跨河（1 座地标斜拉桥：桥塔+拉索+暖光，2 座普通拱/梁桥）。
- 一核：市中心 CBD 在河流东岸偏中位置，建筑高度按「距中心高斯衰减 + 噪声扰动」生成：中心 90-160m， outward 递减到 12-30m，禁止全城等高。
- 四区：① CBD 高层区（玻璃幕墙、塔冠灯光）② 中层商业区（石材/金属立面、广告灯牌微光）③ 低层居住区（暖色立面、阳台感、小尺度）④ 滨水公园 + 绿地（大面积草地、树阵、广场、圆形观景平台）。
- 路网：主干道宽 14、次干道宽 9、支路宽 6；街区先划地块再在地块内生成建筑，建筑必须退界、朝向街道，禁止建筑压路、重叠、悬空；每栋建筑底部必须贴地（y 基准对齐）。
- 地标建筑至少 5 栋且造型互不相同（用独立几何，不是普通方块拉高）：
1) 扭转塔 Twist Tower（每层旋转 1.2°，玻璃幕墙，顶部光环）
2) 阶梯塔 Stepped Tower（3 级退台，屋顶花园发绿光弱光）
3) 双塔门式建筑（顶部连廊发光）
4) 圆柱塔（径向窗格，顶部航空障碍灯红光闪烁）
5) 斜拉桥主塔本身作为第 5 地标
- 公共空间：中心广场 1 个（喷泉/圆形铺装/旗杆或雕塑抽象体）、滨水步道全线贯通、公园里有小湖或环形跑道（二选一做精，不要都做半成品）。

## 5. 建筑生成（好看的核心，重点投入）
- 建筑原型至少 8 类：玻璃塔、石材办公楼、住宅楼、商住裙楼+塔楼、圆柱塔、阶梯塔、扭转塔、低层商铺。每类有独立的立面纹理、配色和屋顶。
- 立面纹理全部用离屏 Canvas 程序化绘制生成纹理图集（每类 1024x1024）：
包含：窗格网格（横竖线、窗框深度感）、材质底色与污渍/竖向条纹微噪声、裙楼与标准层区别。
同时生成对应的 emissiveMap：窗户随机亮灭（亮窗比例黄昏约 45%），亮窗颜色分暖黄 2700K / 冷白 5000K 两类按建筑类型分配，禁止全城同色窗光。
同时生成 roughnessMap 或用统一 roughness 分区：玻璃 0.15-0.3 / 石材 0.7-0.9 / 金属 0.35。
- 普通建筑用 InstancedMesh 按原型分组实例化（同原型共享几何与材质，用 instanceColor 做色调微差），地标建筑用独立 Mesh。
- 每栋建筑必须有：主体 + 屋顶细节（女儿墙边框 + 1-3 个屋顶盒子：水箱/机房/空调箱中随机）+ 底部裙边/入口雨棚（至少 CBD 与商业区要有）。
- 建筑配色走克制的电影 palette，禁止彩虹色：深蓝灰玻璃、暖灰石材、米白、陶土红点缀、深青金属。饱和度整体压低，靠灯光提亮。

## 6. 地面、道路与街道家具
- 地面分层：城市基底（深灰）→ 人行道（浅灰，略高于路面 0.15）→ 车行道（近黑沥青，带微噪声纹理）→ 标线（白色车道虚线、斑马线、路口停止线，用纹理或薄平面绘制，禁止用粗白方块代替）。
- 路灯：沿主干道双侧等距布置，用 InstancedMesh（灯杆+灯头），灯头用 emissive + 假光晕 Sprite，黄昏后亮起；真实 PointLight 全城不超过 6 盏，其余全靠 emissive + Bloom 营造，禁止逐灯开光源。
- 其他街道家具（实例化，克制投放）：行道树、公交站亭（主干道）、护栏（滨水）、长椅（公园/滨水）。
- 交通：汽车用低多边形车身（盒体+圆角感车厢+车轮可省略细节）InstancedMesh 或分组 Mesh，沿道路车道线做闭环/往返运动，车速分车道，车头白光点、车尾红光点（emissive 小面片），黄昏时形成流动光点；禁止汽车穿建筑、逆行到人行道、静止堵在路口。

## 7. 植被与水体
- 树：实例化，2 种树形（球冠乔木 + 圆锥针叶），树干圆柱 + 树冠用 icosahedron 低多边形并做顶点噪声扰动，颜色深绿到黄绿渐变，黄昏受光面带暖色。禁止用十字面片树冒充。
- 草地：公园区用略带噪声的绿色材质 + 散布小色块模拟草坪分区，不要荧光绿。
- 河水：自定义 ShaderMaterial（或 onBeforeCompile 改 StandardMaterial）：
必须有：流动法线扰动（2 层噪声/正弦叠加反向流动）、Fresnel 天空反射色（随时刻变色）、夕阳高光带（specular glitter）、岸边浅色泡沫/浅滩过渡带。
禁止用纯蓝色平面当水。性能允许时可用平面反射，但若导致 FPS < 50 立即降级为 Shader 假反射方案。

## 8. 天空、光照与大气（决定“高级感”，不许偷懒）
- 天空：自定义大球 Shader 渐变天空（地平线暖橙 → 天顶深蓝，黄昏版），太阳位置与 DirectionalLight 严格一致；有太阳光盘 + 光晕；夜晚自动出现星点（同一 Shader 按时刻混合）。
- 云：用大尺度噪声 Shader 在天空上做薄云层缓慢漂移，或用 8-12 片半透明程序化云面片在高空缓慢移动，二选一做精；禁止贴一张云图片。
- 主光：DirectionalLight 暖金色（黄昏 #ffb36b 附近），开启阴影，阴影相机覆盖市中心 500 范围，PCFSoftShadowMap，bias 与 normalBias 调到无条纹、无漏光为止。
- 辅光：HemisphereLight（天蓝/地面暖灰）+ 极弱 Ambient；环境反射用 RoomEnvironment 或程序化 PMREM 环境（scene.environment），玻璃建筑必须有环境反射，没有反射的玻璃直接判不合格。
- 雾：scene.fog 用 Fog 或 FogExp2，颜色与地平线天空同色，黄昏为蓝紫灰，能见度做到远景建筑柔和消失，禁止硬切远景。
- 氛围粒子：空气中漂浮微尘/光尘 300-500 点（Points + 加色混合，黄昏逆光可见），缓慢漂移；可选远处飞鸟 1 群（简单 V 形点/小三角，缓慢掠过），不做则不扣分，做错穿帮则扣分。

## 9. 渲染管线与后期（WebGL2 最佳画质，强制全开高画质档）
renderer 设置：
- toneMapping = ACESFilmicToneMapping，toneMappingExposure = 1.12
- outputColorSpace = SRGBColorSpace
- shadowMap.type = PCFSoftShadowMap
- antialias = true（且后期再叠 SMAA/FXAA 二选一防闪烁）

后期链（用 @react-three/postprocessing 的 EffectComposer，顺序不可乱）：
1. SSAO 或 N8AO（中高画质开，强度克制，只压暗角落/建筑根部，禁止全屏发黑）
2. Bloom（重点：只让灯光/窗光/水面高光发光）luminanceThreshold ≈ 0.55-0.7，intensity ≈ 0.65-0.9，mipmapBlur = true
3. DepthOfField（仅电影镜头模式开，焦点在市中心，焦外轻柔；漫游模式关闭以保性能）
4. ChromaticAberration（极轻，offset ≤ 0.0004，禁止重影感）
5. Noise（极轻 0.025-0.04，胶片颗粒）+ Vignette（0.28-0.38）+ BrightnessContrast 微调对比
- 任一后期导致画面明显发灰/过曝/糊成一片，必须调参到干净通透为止，不能以“特效全开”为借口牺牲清晰度。

画质三档（UI 可切换，默认 High，自动检测：移动端/弱 GPU 默认 Medium）：
- High：DPR≤2、阴影 4096、SSAO 开、Bloom 全效、车/树全量
- Medium：DPR≤1.5、阴影 2048、SSAO 关、Bloom 保留、车/树 70%
- Low：DPR=1、阴影 1024 或关、仅 Bloom+Vignette、车/树 40%
切换画质不得刷新页面、不得重建城市布局（种子不变）。

## 10. 镜头与交互（第一印象靠镜头）
- 默认镜头：开场电影运镜（自动执行一次，约 9 秒）：从河面低空（高 18，远景）缓慢推近并抬升，掠过斜拉桥，落到 CBD 对岸三分之四俯瞰机位（高约 130，俯角约 28°），ease 用 smoothstep / cubic 缓动，全程看向市中心地标塔。运镜期间禁止用户操作打断后跳变，运镜结束平滑交接控制权。
- 运镜结束后启用 OrbitControls：enableDamping、maxPolarAngle < 地平线以下禁止钻地、minDistance 30、maxDistance 650、target 在市中心。
- 镜头模式 UI 三选一：漫游 Orbit / 电影巡游 Tour（沿预设 5 机位环线自动慢速巡游，每机位停留+平滑转场）/ 滨水低空 River（贴河面低空前进）。
- UI 控件（极简编辑风，半透明深色毛玻璃小面板，不要做成后台管理系统样式）：
时刻滑杆（0-24h，拖动实时改变太阳/天空/灯光/窗光亮灭比例）、时刻预设按钮 4 个（清晨/正午/黄昏/夜晚，黄昏默认选中）、画质切换、镜头模式切换、暂停交通开关。
- 左上角：标题「NEO BAY 暮光新湾」+ 一行小字副标题；右下角：FPS + Draw Calls 小字（可折叠）。
- 时刻系统必须真实联动：太阳角度与颜色、天空 Shader、雾色、主光强度、路灯/窗光 emissiveIntensity、Bloom 强度、水面反射色，全部由同一个 timeOfDay 状态驱动，禁止只改背景色糊弄。

## 11. 性能与稳定性（硬指标）
- 普通建筑/树/路灯/汽车全部实例化或合并几何，全场 Draw Calls < 250（High 档）。
- 纹理复用图集，禁止每栋建筑单独建纹理；几何复用，禁止每栋新建 BufferGeometry 副本。
- useFrame 中禁止新建对象（Vector3 等用模块级临时变量复用），禁止在渲染循环里 setState 高频触发 React 重渲染（汽车/粒子动画走 ref / 直接改 instanceMatrix）。
- 页面离开/组件卸载要 dispose 几何、材质、纹理。
- 首屏加载要有 Loading 遮罩（城市名 + 细进度线），生成完成后淡出，禁止白屏超过 1 秒无反馈。
- 1920x1080 High 档目标 60 FPS，最低可接受 45 FPS；达不到先降粒子/车数/阴影范围，不许降建筑数量到肉眼可见变空城。

## 12. 工程结构（按此建，不要单文件堆完）
src/
config.ts // 第 3 节 CONFIG
lib/rng.ts // mulberry32 + 噪声（value noise / fbm）
lib/cityLayout.ts // 路网/河流曲线/地块/高度场计算（纯数据，不含渲染）
lib/textures.ts // Canvas 程序化纹理：立面 x8、沥青、人行道、草地
components/City.tsx // 建筑实例化 + 地标
components/Ground.tsx// 地面/道路/标线/广场
components/River.tsx // 河水 Shader + 桥 x3
components/Vegetation.tsx / Traffic.tsx / StreetLights.tsx
components/Sky.tsx // 天空 Shader + 太阳/星/云
components/Effects.tsx // 后期链
components/CameraRig.tsx // 开场运镜 + 巡游
ui/ControlPanel.tsx // 时刻/画质/镜头 UI
store.ts // zustand
App.tsx / main.tsx / index.css
README.md：写清启动命令、操作说明、画质说明、已知限制（如实写，不许编造未实现功能）

## 13. 验收标准（你必须逐项自检并在最后汇报结果，不许只说“已完成”）
[] npm run build 通过，控制台无红色报错、无 Three.js 警告刷屏
[] 首屏即黄昏 CBD 三分之四俯瞰，无黑屏/白屏/建筑重叠/建筑悬空
[] 远景有雾柔化、天空有渐变与夕阳、水面有流动与高光（截图自检三处）
[] 窗光亮灭随机且分暖/冷两色，Bloom 只在灯光处发光，画面不过曝
[] 河流穿城、3 座桥可通行视觉成立，汽车在路上动且不穿模
[] 时刻滑杆拖到夜晚：路灯与窗光变主导、星空出现；拖到正午：阴影短、天空变蓝（两端都要自检）
[] 画质三档可切换且不刷新，High 档 FPS 与 Draw Calls 数值如实汇报
[] 开场运镜完整播放一次且结束平滑交接 OrbitControls

## 14. 禁止事项（红线）
禁止：占位灰盒交差、建筑全等高全同色、用纯色平面当水/天空、逐盏路灯开 PointLight、
用 Math.random 做布局导致每次不一样、留 console.log 刷屏、留 TODO/未实现按钮、
引用付费/外链素材、为了跑通而关掉 Bloom/阴影/雾偷工减料（降档可以，默认档不许砍核心效果）。

现在开始执行：先输出你调用了哪些 skill/tool（没有就写“无可用技能，按官方库实现”），
然后按 工程结构 依次写完全部文件，装依赖，build，自检第 13 节清单，
最后用简短清单汇报：启动命令、预览方式、FPS/Draw Calls 实测、13 节逐项结果、仍存在的真实不足。
```

---

# 追加指令 · follow-up turns in the same session

## Turn 2 — 视觉精修（不重建城市）

```
不要重建城市，不要改布局种子和工程结构，只做视觉精修，逐项执行并重新 build 自检：
1. 通透感：检查曝光/雾/SSAO，若画面发灰：降低雾密度 15%、SSAO 强度降 30%、对比度 +0.06，ACES 曝光在 1.05-1.2 内微调到天空不过曝、暗部不死黑。
2. 灯光层次：窗光亮窗比例黄昏调到 40-50%，暖窗:冷窗 ≈ 7:3；Bloom threshold 提到只让灯光发光，建筑立面本体绝不发光。
3. 水面：夕阳高光带必须出现在太阳方位一侧，加大 Fresnel，天空反射色与当前天空地平线同色。
4. 天空：地平线到天顶至少 3 段渐变，夕阳侧暖、背阳侧冷，薄云受夕阳染成粉金色。
5. 镜头：默认机位改为能同时看到河流+斜拉桥+CBD 天际线的三分之四俯瞰，画面前景留河面、中景桥与滨水、远景塔群，符合三层景深。
6. 色彩：全场做一次去饱和检查，任何荧光绿/纯蓝水/彩虹建筑色立即换回电影 palette。
改完逐项汇报改了哪个参数（改前→改后），并给出 1920x1080 下 FPS。
```

## Turn 3 — 性能优化（不删建筑、不改风格）

```
不要删建筑、不要改视觉风格，只做性能优化，目标 High 档 1920x1080 ≥ 55 FPS、Draw Calls < 250：
1. 先汇报当前 FPS、Draw Calls、三角形数和最耗时的前 3 项（用 renderer.info 实测，不许猜）。
2. 按序优化：未实例化的重复物体全部 InstancedMesh 化 → 合并静态地面/标线几何 → 阴影只让 CBD 500 范围投射且远处建筑 castShadow 关闭 → useFrame 零分配检查 → 纹理尺寸审计（立面图集最大 1024）。
3. 每做一步复测 FPS 并记录，无增益的改动回滚。
4. 最后汇报优化前后对照表，视觉差异如实说明（降了什么、肉眼是否可见）。
```

## Turn 4 — 排查修复首屏

```
先不要改功能，按序排查并修复到能正常显示黄昏城市首屏：
1. 贴出控制台第一条红色报错的完整堆栈，定位到文件与行号再改，禁止大面积重写碰运气。
2. 依次检查：WebGL2 上下文是否创建成功 → 相机 near/far 与位置是否在城外看向中心 → 主光与环境光是否存在 → 天空球半径是否小于相机 far → 后期 EffectComposer 任一 pass 报错时逐个禁用定位（定位后修复，不许永久关掉该效果交差）。
3. 若建筑重叠/悬空：回到 cityLayout 数据层检查地块退界与贴地计算，只修数据层，不在渲染层打补丁。
修复后重新 build，并汇报：根因是什么、改了哪几处、首屏自检结果。
```

## Turn 5 — 发布与中文化

```
帮我上传到我的GitHub仓库 并且设置为公开 并且附带制作工具和提示词 做到最好
```

```
在线 Demo帮我加进去 并且页面使用中文的
```

> 这一轮的结果：仓库 [github.com/Waffing/neo-bay](https://github.com/Waffing/neo-bay)（Public）、
> GitHub Actions 自动部署到 [waffing.github.io/neo-bay](https://waffing.github.io/neo-bay/)、
> 界面文案全部改为中文（`lang="zh-CN"`、中文标题、中文按钮与 HUD、WebGL2 缺失时的中文提示页），
> 并新增 `docs/MAKING-OF.md`（制作工具清单）与本文档（原始提示词归档）。

---

# 用这个提示词复刻的要点

1. **先冻结 CONFIG**：所有魔法数进 `src/config.ts`，后面每一轮精修都只改数值和着色器，不改结构。
2. **把“评审”写进流程**：提示词里要求“截图自检”，实际做法是把截图交给视觉桥打分 + 用像素统计兜底，
   再把批评翻译成参数（见 [MAKING-OF.md](MAKING-OF.md) 的对照表）。
3. **数据和渲染分层**：`cityLayout.ts` 只产出数据，重叠/退界类问题永远在数据层修。
4. **诚实汇报**：帧率、Draw Calls、未达标项按实测写，不美化。
