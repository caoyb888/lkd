"""
灵动档案 · 登录页 3D 流动背景（Blender 场景脚本）

无界面运行：
    blender -b -P scene.py -- --out /path/frames/ [选项]

选项（均可省略）：
    --out DIR          帧输出目录（PNG 序列，文件名 f_0001.png …）
    --frames N         循环总帧数，默认 300（30fps × 10s）
    --start S          从第 S 帧开始渲染（1 起），默认 1
    --step K           每隔 K 帧渲染一帧（多 GPU 并行拆分用），默认 1
    --only F[,F...]    只渲染指定帧（预览用）
    --samples N        Cycles 最大采样数，默认 512（低采样时降噪器会在暗部留下色块，视频里会闪）
    --threshold T      自适应采样噪声阈值，默认 0.002
    --percent P        分辨率百分比（基准 1920×1080），默认 100；画面大部分在景深外，
                       用 75 渲染再由 encode.sh 放大到 1080p 几乎看不出差别
    --device GPU|CPU   默认 GPU（OptiX → CUDA → CPU 自动回退）
    --gpu-index I      只用第 I 块 GPU（多进程各占一块），默认全部

设计约束：
- 画面只有抽象丝绸曲面、光带与无字纸页，严禁任何文字、logo、单位名。
- 色调取自前端「静谧深靛」：#1E3A5F（--brand）、#2B5282（--brand-hover）、#152B47（--brand-strong）。
- 所有运动都是相位 phase = 2π·(f-1)/N 的整数倍正弦，首尾帧严格相接，可无缝循环。
- 主光从左侧掠射，左侧偏亮（放品牌文案），右侧相对安静（放登录卡片）。
"""

import math
import os
import sys

import bpy
import numpy as np
from mathutils import Euler, Vector

# ---------------------------------------------------------------- 参数解析
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def arg(name, default=None, cast=str):
    if name in argv:
        return cast(argv[argv.index(name) + 1])
    return default


OUT = arg("--out", "/tmp/login3d/frames/")
FRAMES = arg("--frames", 300, int)
START = arg("--start", 1, int)
STEP = arg("--step", 1, int)
ONLY = arg("--only", None)
SAMPLES = arg("--samples", 512, int)
THRESHOLD = arg("--threshold", 0.002, float)
PERCENT = arg("--percent", 100, int)
DEVICE = arg("--device", "GPU")
GPU_INDEX = arg("--gpu-index", None, int)

TAU = math.tau


def srgb(hex_str):
    """#RRGGBB → 线性 RGBA。"""
    h = hex_str.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (*lin, 1.0)


BRAND = srgb("#1E3A5F")
BRAND_HOVER = srgb("#2B5282")
BRAND_STRONG = srgb("#152B47")
NIGHT = srgb("#0C1829")
MIST = srgb("#A9BDD6")  # 与 logo 纸页同色

# ---------------------------------------------------------------- 清空场景
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start, scene.frame_end = 1, FRAMES
scene.render.fps = 30
scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
scene.render.resolution_percentage = PERCENT
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.render.image_settings.color_depth = "16"

scene.render.engine = "CYCLES"
cy = scene.cycles
cy.samples = SAMPLES
cy.use_adaptive_sampling = True
cy.adaptive_threshold = THRESHOLD
cy.adaptive_min_samples = max(64, SAMPLES // 4)
cy.use_denoising = True
cy.denoiser = "OPENIMAGEDENOISE"
cy.denoising_prefilter = "ACCURATE"
cy.denoising_input_passes = "RGB_ALBEDO_NORMAL"
if hasattr(cy, "denoising_use_gpu"):
    cy.denoising_use_gpu = True
cy.max_bounces = 8
cy.transmission_bounces = 8
cy.glossy_bounces = 4
cy.diffuse_bounces = 3
cy.caustics_reflective = False
cy.caustics_refractive = False
cy.blur_glossy = 1.0
cy.seed = 7  # 固定种子：帧间噪点分布一致，减少闪烁

view = scene.view_settings
view.view_transform = "AgX"
view.look = "AgX - Base Contrast"
view.exposure = 0.0


def setup_device():
    if DEVICE.upper() != "GPU":
        cy.device = "CPU"
        return "CPU"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for backend in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
            gpus = [d for d in prefs.devices if d.type == backend]
            if not gpus:
                continue
            for d in prefs.devices:
                d.use = False
            for i, d in enumerate(gpus):
                d.use = GPU_INDEX is None or i == GPU_INDEX
            cy.device = "GPU"
            return backend
        except Exception:  # noqa: BLE001
            continue
    cy.device = "CPU"
    return "CPU"


print("[login3d] render device:", setup_device())

# ---------------------------------------------------------------- 世界
world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
wn = world.node_tree.nodes
wn["Background"].inputs["Color"].default_value = NIGHT
wn["Background"].inputs["Strength"].default_value = 0.35

# ---------------------------------------------------------------- 相机
cam_data = bpy.data.cameras.new("Cam")
cam_data.lens = 42
cam_data.dof.use_dof = True
cam_data.dof.aperture_fstop = 3.5
cam = bpy.data.objects.new("Cam", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
CAM_BASE = Vector((0.0, -11.0, 0.4))
CAM_ROT = Euler((math.radians(88), 0.0, 0.0))
cam.rotation_euler = CAM_ROT
FOCUS_DIST = 13.0
cam_data.dof.focus_distance = FOCUS_DIST

# ---------------------------------------------------------------- 丝绸曲面
SILK_W, SILK_H = 34.0, 22.0
NX, NY = 420, 272
xs = np.linspace(-SILK_W / 2, SILK_W / 2, NX)
ys = np.linspace(-SILK_H / 2, SILK_H / 2, NY)
GX, GY = np.meshgrid(xs, ys)
GX, GY = GX.ravel(), GY.ravel()

verts = np.column_stack([GX, GY, np.zeros_like(GX)])
faces = []
for j in range(NY - 1):
    row, nxt = j * NX, (j + 1) * NX
    for i in range(NX - 1):
        faces.append((row + i, row + i + 1, nxt + i + 1, nxt + i))
silk_mesh = bpy.data.meshes.new("Silk")
silk_mesh.from_pydata(verts.tolist(), [], faces)
silk_mesh.shade_smooth()
silk = bpy.data.objects.new("Silk", silk_mesh)
scene.collection.objects.link(silk)
# 曲面大致正对相机、上沿后仰；左低右高的斜向放置，让褶皱成为对角流线
silk.location = (0.0, 6.0, -0.6)
silk.rotation_euler = (math.radians(62), math.radians(-6), math.radians(-14))

# 正弦波组：(kx, ky, 相位速度(整数), 初相, 振幅)
WAVES = [
    (0.42, 0.16, 1, 0.0, 0.95),
    (0.66, -0.22, -1, 1.3, 0.45),
    (1.05, 0.38, 2, 2.1, 0.20),
    (1.60, -0.55, -2, 0.7, 0.07),
    (2.40, 0.80, 3, 4.0, 0.025),
]


def silk_height(phase, gx=None, gy=None):
    gx = GX if gx is None else gx
    gy = GY if gy is None else gy
    # 域扭曲：让平行波变成丝绸般的弯曲褶皱
    wx = gx + 2.2 * np.sin(0.26 * gy + phase + 0.4) + 0.8 * np.sin(0.47 * gy - 2 * phase)
    wy = gy + 1.4 * np.sin(0.21 * gx - phase + 1.7)
    z = np.zeros_like(gx)
    for kx, ky, sp, ph, amp in WAVES:
        z += amp * np.sin(kx * wx + ky * wy + sp * phase + ph)
    return z


def update_silk(phase):
    co = np.column_stack([GX, GY, silk_height(phase)]).astype(np.float32).ravel()
    silk_mesh.vertices.foreach_set("co", co)
    silk_mesh.update()


def principled(name, **kw):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    for k, v in kw.items():
        bsdf.inputs[k].default_value = v
    return mat, bsdf


silk_mat, silk_bsdf = principled(
    "SilkMat",
    **{
        "Base Color": BRAND,
        "Roughness": 0.34,
        "Specular IOR Level": 0.6,
        "Sheen Weight": 0.9,
        "Sheen Roughness": 0.35,
        "Sheen Tint": MIST,
        "Coat Weight": 0.15,
        "Coat Roughness": 0.2,
    },
)
# 底色随曲面坐标在 brand-strong ↔ brand-hover 之间缓慢过渡（只在深靛色系内）
nt = silk_mat.node_tree
tex = nt.nodes.new("ShaderNodeTexCoord")
sep = nt.nodes.new("ShaderNodeSeparateXYZ")
mr = nt.nodes.new("ShaderNodeMapRange")
mr.inputs["From Min"].default_value = -SILK_W / 2
mr.inputs["From Max"].default_value = SILK_W / 2
ramp = nt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].color = BRAND_HOVER
ramp.color_ramp.elements[1].color = BRAND_STRONG
nt.links.new(tex.outputs["Object"], sep.inputs[0])
nt.links.new(sep.outputs["X"], mr.inputs["Value"])
nt.links.new(mr.outputs["Result"], ramp.inputs["Fac"])
nt.links.new(ramp.outputs["Color"], silk_bsdf.inputs["Base Color"])
silk_mesh.materials.append(silk_mat)

# ---------------------------------------------------------------- 光带（贴着丝绸流动的柔光带）
RIBBON_N = 900
ribbon_specs = [
    # (曲面 y 基线, 摆幅, 横向波数, 半宽, 亮度, 相位速度)
    (-3.4, 1.4, 0.16, 0.11, 0.8, 1),
    (-1.3, 1.0, 0.21, 0.07, 0.6, -1),
]
ribbons = []
glow_mat = bpy.data.materials.new("Glow")
glow_mat.use_nodes = True
gt = glow_mat.node_tree
gn = gt.nodes
gn.remove(gn["Principled BSDF"])
em = gn.new("ShaderNodeEmission")
em.inputs["Color"].default_value = srgb("#C9D8EC")
transp = gn.new("ShaderNodeBsdfTransparent")
mix = gn.new("ShaderNodeMixShader")
uv_node = gn.new("ShaderNodeTexCoord")
sep2 = gn.new("ShaderNodeSeparateXYZ")
gt.links.new(uv_node.outputs["UV"], sep2.inputs[0])
# 沿长度（U）：左侧出现、中段最亮、过画面中线后淡出，右侧登录区保持安静
fade = gn.new("ShaderNodeFloatCurve")
pts = fade.mapping.curves[0].points
pts[0].location = (0.0, 0.0)
pts[1].location = (1.0, 0.0)
for x, y in ((0.12, 0.85), (0.36, 1.0), (0.66, 0.0)):
    pts.new(x, y)
fade.mapping.update()
gt.links.new(sep2.outputs["X"], fade.inputs["Value"])
# 沿宽度（V）：中间实、边缘透明的钟形，避免“电线感”
bell = gn.new("ShaderNodeFloatCurve")
bp = bell.mapping.curves[0].points
bp[0].location = (0.0, 0.0)
bp[1].location = (1.0, 0.0)
bp.new(0.5, 1.0)
bell.mapping.update()
gt.links.new(sep2.outputs["Y"], bell.inputs["Value"])
alpha = gn.new("ShaderNodeMath")
alpha.operation = "MULTIPLY"
gt.links.new(fade.outputs[0], alpha.inputs[0])
gt.links.new(bell.outputs[0], alpha.inputs[1])
mul = gn.new("ShaderNodeMath")
mul.name = "Strength"
mul.operation = "MULTIPLY"
gt.links.new(alpha.outputs[0], mul.inputs[0])
mul.inputs[1].default_value = 1.0
gt.links.new(mul.outputs[0], em.inputs["Strength"])
gt.links.new(alpha.outputs[0], mix.inputs["Fac"])
gt.links.new(transp.outputs[0], mix.inputs[1])
gt.links.new(em.outputs[0], mix.inputs[2])
gt.links.new(mix.outputs[0], gn["Material Output"].inputs["Surface"])

for idx, (y0, swing, k, width, strength, sp) in enumerate(ribbon_specs):
    me = bpy.data.meshes.new(f"Ribbon{idx}")
    n = RIBBON_N
    vs = [(0.0, 0.0, 0.0)] * (2 * n)
    fs = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n - 1)]
    me.from_pydata(vs, [], fs)
    uv = me.uv_layers.new()
    for poly in me.polygons:
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            uv.data[li].uv = ((vi // 2) / (n - 1), vi % 2)
    m = glow_mat.copy()
    m.node_tree.nodes["Strength"].inputs[1].default_value = strength
    me.materials.append(m)
    ob = bpy.data.objects.new(f"Ribbon{idx}", me)
    ob.parent = silk
    ob.visible_shadow = False
    ob.visible_diffuse = False
    ob.visible_glossy = True
    scene.collection.objects.link(ob)
    ribbons.append((me, y0, swing, k, width, sp))


def update_ribbons(phase):
    for me, y0, swing, k, width, sp in ribbons:
        n = RIBBON_N
        x = np.linspace(-SILK_W / 2 + 1, SILK_W / 2 - 1, n)
        y = y0 + swing * np.sin(k * x + sp * phase + y0)
        # 在同一位移场上取高度，略抬高避免穿插
        z = silk_height(phase, x, y) + 0.03
        # 宽度方向近似沿 y
        co = np.empty((2 * n, 3), dtype=np.float32)
        co[0::2, 0] = x
        co[0::2, 1] = y - width
        co[1::2, 0] = x
        co[1::2, 1] = y + width
        co[0::2, 2] = z
        co[1::2, 2] = z
        me.vertices.foreach_set("co", co.ravel())
        me.update()


# ---------------------------------------------------------------- 漂浮的无字纸页
card_mat, card_bsdf = principled(
    "CardMat",
    **{
        "Base Color": srgb("#E4ECF6"),
        "Roughness": 0.22,
        "Transmission Weight": 0.85,
        "IOR": 1.45,
        "Coat Weight": 0.5,
        "Coat Roughness": 0.05,
    },
)
# 纸页上极淡的抽象横线（像目录行，但不是文字）：横线处略不透明、略亮
ct = card_mat.node_tree
cn = ct.nodes
c_tex = cn.new("ShaderNodeTexCoord")
c_sep = cn.new("ShaderNodeSeparateXYZ")
ct.links.new(c_tex.outputs["Generated"], c_sep.inputs[0])


def cmath(op, a, b=None):
    n = cn.new("ShaderNodeMath")
    n.operation = op
    for i, v in enumerate((a, b)):
        if v is None:
            continue
        if isinstance(v, (int, float)):
            n.inputs[i].default_value = v
        else:
            ct.links.new(v, n.inputs[i])
    return n.outputs[0]


zc = c_sep.outputs["Z"]
xc = c_sep.outputs["X"]
rows = cmath("LESS_THAN", cmath("FRACT", cmath("MULTIPLY", zc, 16.0)), 0.28)
in_z = cmath("MULTIPLY", cmath("GREATER_THAN", zc, 0.16), cmath("LESS_THAN", zc, 0.78))
# 行长度随行号变化：右端界限 0.55~0.88
row_id = cmath("FLOOR", cmath("MULTIPLY", zc, 16.0))
right = cmath("ADD", 0.70, cmath("MULTIPLY", cmath("SINE", cmath("MULTIPLY", row_id, 2.3)), 0.17))
in_x = cmath("MULTIPLY", cmath("GREATER_THAN", xc, 0.14), cmath("LESS_THAN", xc, right))
title = cmath("MULTIPLY", cmath("MULTIPLY", cmath("GREATER_THAN", zc, 0.82), cmath("LESS_THAN", zc, 0.87)),
              cmath("MULTIPLY", cmath("GREATER_THAN", xc, 0.14), cmath("LESS_THAN", xc, 0.5)))
lines = cmath("MAXIMUM", cmath("MULTIPLY", cmath("MULTIPLY", rows, in_z), in_x), title)
c_mix = cn.new("ShaderNodeMix")
c_mix.data_type = "FLOAT"
c_mix.inputs["A"].default_value = 0.85
c_mix.inputs["B"].default_value = 0.6
ct.links.new(lines, c_mix.inputs["Factor"])
ct.links.new(c_mix.outputs["Result"], card_bsdf.inputs["Transmission Weight"])

# (位置, 欧拉角度, 尺寸系数, 漂浮幅度, 相位速度, 初相)
# 左侧中部是视觉焦点（品牌文案区下方），右侧只放远处虚化的小纸页
CARDS = [
    ((-0.4, 1.0, -1.25), (10, -28, 14), 1.15, 0.16, 1, 0.0),
    ((-0.2, 3.6, 2.2), (-8, 32, -10), 0.95, 0.20, -1, 1.7),
    ((-2.8, 4.8, -2.6), (22, 14, 30), 0.85, 0.22, 1, 3.1),
    ((-2.7, -3.6, -1.45), (6, -40, 40), 0.50, 0.12, -1, 4.4),
    ((6.2, 5.5, 3.0), (-20, 26, -30), 0.60, 0.14, 1, 2.4),
]
card_objs = []
for i, (loc, rot, s, _, _, _) in enumerate(CARDS):
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    ob = bpy.context.active_object
    ob.name = f"Card{i}"
    ob.scale = (0.84 * s, 0.006, 1.188 * s)  # A4 比例 1:1.414
    bpy.ops.object.transform_apply(scale=True)
    bev = ob.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.05 * s
    bev.segments = 6
    bev.affect = "EDGES"
    bev.limit_method = "ANGLE"
    ob.data.materials.append(card_mat)
    ob.visible_shadow = False
    bpy.ops.object.shade_smooth()
    card_objs.append(ob)


def update_cards(phase):
    for ob, (loc, rot, _, amp, sp, ph) in zip(card_objs, CARDS):
        p = sp * phase + ph
        ob.location = (
            loc[0] + amp * 0.6 * math.sin(p + 0.8),
            loc[1] + amp * 0.4 * math.sin(p + 2.0),
            loc[2] + amp * math.sin(p),
        )
        ob.rotation_euler = (
            math.radians(rot[0] + 6 * math.sin(p + 1.1)),
            math.radians(rot[1] + 5 * math.sin(p + 0.3)),
            math.radians(rot[2] + 8 * math.sin(p)),
        )


# ---------------------------------------------------------------- 灯光
def area(name, loc, target, size, energy, color):
    ld = bpy.data.lights.new(name, "AREA")
    ld.shape = "DISK"
    ld.size = size
    ld.energy = energy
    ld.color = color[:3]
    ob = bpy.data.objects.new(name, ld)
    ob.location = loc
    d = Vector(target) - Vector(loc)
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(ob)
    return ob


# 主光：左上方掠射，形成左亮右暗的丝绸高光
area("Key", (-15.0, -2.0, 7.0), (-2.0, 6.0, 0.0), 6.0, 2600, srgb("#C8D6EA"))
# 轮廓光：右后方低位，勾出右侧褶皱边缘，保持安静
area("Rim", (14.0, 12.0, 4.0), (2.0, 6.0, -1.0), 5.0, 700, srgb("#6F8DB8"))
# 补光：相机方向极弱，提亮纸页正面
area("Fill", (0.0, -14.0, 2.0), (0.0, 0.0, 0.0), 6.0, 120, srgb("#B8C8DE"))


# ---------------------------------------------------------------- 相机运动
def update_camera(phase):
    # 缓慢推拉 + 轻微横移，整数倍相位保证首尾一致
    cam.location = CAM_BASE + Vector((
        0.35 * math.sin(phase),
        0.9 * (0.5 - 0.5 * math.cos(phase)),
        0.12 * math.sin(phase + 1.0),
    ))
    cam.rotation_euler = Euler((
        CAM_ROT.x + math.radians(0.6 * math.sin(phase + 0.5)),
        0.0,
        math.radians(0.8 * math.sin(phase)),
    ))
    cam_data.dof.focus_distance = FOCUS_DIST - 0.9 * (0.5 - 0.5 * math.cos(phase))


def set_frame(f):
    phase = TAU * (f - 1) / FRAMES
    scene.frame_set(f)
    update_silk(phase)
    update_ribbons(phase)
    update_cards(phase)
    update_camera(phase)


# ---------------------------------------------------------------- 渲染
os.makedirs(OUT, exist_ok=True)
if ONLY:
    todo = [int(x) for x in ONLY.split(",")]
else:
    todo = list(range(START, FRAMES + 1, STEP))

for f in todo:
    path = os.path.join(OUT, f"f_{f:04d}.png")
    lock = path + ".lock"
    if not ONLY:
        if os.path.exists(path):
            continue  # 断点续渲
        try:  # 多个渲染进程（多 GPU / CPU）共用一个帧目录，按锁文件抢帧
            os.close(os.open(lock, os.O_CREAT | os.O_EXCL))
        except FileExistsError:
            continue
    set_frame(f)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    if not ONLY:
        os.remove(lock)
    print(f"[login3d] frame {f} -> {path}", flush=True)
