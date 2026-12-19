# 登录页 3D 流动背景

登录页背景是 Blender 预渲染的 10 秒无缝循环视频，前端只播放成品，不引入 Three.js。
这是界面规范「静谧深靛」唯一的例外（见根目录 CLAUDE.md），只用于登录页。

| 文件 | 说明 |
|---|---|
| `scene.py` | Blender 场景脚本：丝绸曲面、光带、无字纸页、灯光、相机，逐帧渲染 PNG |
| `encode.sh` | 把 PNG 帧编码为 webm / mp4 / 海报，输出到 `lkda-web-react/public/login/` |

成品（已提交）：`lkda-web-react/public/login/` 下的 `login-bg.webm`（VP9）、`login-bg.mp4`（H.264）、
`login-bg.jpg`（首帧海报）、`login-bg-mobile.jpg`（手机竖幅海报）。PNG 帧等中间产物不提交。

## 画面设计

- 深靛色丝绸曲面占满画面，由 5 组正弦波 + 域扭曲形成斜向褶皱；底色只在 `#2B5282 → #152B47`
  （`--brand-hover` → `--brand-strong`）之间过渡，主色 `#1E3A5F`。
- 两条贴着丝绸流动的柔光带，从左侧出现、过画面中线后淡出。
- 5 枚半透明玻璃纸页缓慢漂浮，纸面只有抽象的横线（像卷内目录行），**没有任何文字、logo、单位名**。
- 主光从左上方掠射：左侧偏亮放品牌文案，右侧相对安静放登录卡片，但是同一个连续画面，没有左右分界。
- 景深 f/3.5，镜头以正弦方式缓慢推近再退回。
- 所有运动都是 `phase = 2π·(帧-1)/总帧数` 的整数倍正弦，第 N+1 帧与第 1 帧完全相同，循环播放无跳变。

## 重新渲染

在测试机上执行（本机不装 Blender）。Blender 4.2 LTS 官方 tarball 解压在 `/opt/blender`，ffmpeg 用系统包。

```bash
cd /root/lkda-login3d/design/login-3d
# 预览：半分辨率、少量采样，只渲几帧
/opt/blender/blender -b -P scene.py -- --out /tmp/login3d/prev --only 1,76,151,226 --percent 50 --samples 96

# 正式：多进程共用一个帧目录（按 .lock 文件抢帧，可随时中断续渲）
B=/opt/blender/blender; C="-b -P scene.py -- --out /tmp/login3d/frames --percent 75"
nohup $B $C --gpu-index 0 > r0.log 2>&1 &
nohup $B $C --gpu-index 1 > r1.log 2>&1 &
nohup $B $C --device CPU  > r2.log 2>&1 &

# 编码（帧会放大到 1920×1080）
./encode.sh /tmp/login3d/frames ../../lkda-web-react/public/login
```

参数见 `scene.py` 顶部注释：`--frames`（默认 300 = 30fps × 10s）、`--samples`（默认 512）、
`--threshold`（自适应采样阈值，默认 0.002）、`--percent`、`--device`、`--gpu-index`。
采样不足时降噪器会在暗部留下色块，视频里表现为闪烁，不要为了提速把采样降到 200 以下。

`encode.sh` 可用环境变量调整：`VBITRATE`（默认 1900k，10 秒约 2.4MB）、`MOBILE_X`（竖幅海报的裁切左边界）。
素材体积要求：webm / mp4 各 ≤ 3MB，海报 ≤ 200KB。

## 前端用法

`src/views/auth/LoginView.tsx`：宽屏（≥ lg）且未开启“减少动态效果”、未开启省流量时才加载视频，
否则只显示海报（手机用竖幅海报）。视频可播放后淡入，海报与视频首帧一致，切换无跳变。
