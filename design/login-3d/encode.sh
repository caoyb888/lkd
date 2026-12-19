#!/usr/bin/env bash
# 把 Blender 渲染出的 PNG 帧序列编码为登录页背景素材。
# 用法：encode.sh <帧目录> <输出目录>
#   输出 login-bg.webm（VP9）、login-bg.mp4（H.264）、login-bg.jpg（首帧海报）、
#   login-bg-mobile.jpg（手机竖屏海报：从首帧裁出 608×1080 竖幅）
# 码率按 10 秒 ≤ 3MB 设定；改了时长请同步调整 VBITRATE。
set -euo pipefail

FRAMES=${1:?帧目录}
OUT=${2:?输出目录}
VBITRATE=${VBITRATE:-1900k}
mkdir -p "$OUT"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# 帧可能以 75% 分辨率渲染，统一放大到 1080p
SCALE="scale=1920:1080:flags=lanczos"
IN=(-framerate 30 -i "$FRAMES/f_%04d.png" -vf "$SCALE")

# H.264：两遍编码，yuv420p + faststart，兼容 Safari / 旧浏览器
ffmpeg -y -hide_banner -loglevel error "${IN[@]}" -c:v libx264 -preset veryslow -b:v "$VBITRATE" \
  -pass 1 -passlogfile "$TMP/x264" -pix_fmt yuv420p -an -f mp4 /dev/null
ffmpeg -y -hide_banner -loglevel error "${IN[@]}" -c:v libx264 -preset veryslow -b:v "$VBITRATE" \
  -pass 2 -passlogfile "$TMP/x264" -pix_fmt yuv420p -movflags +faststart -an "$OUT/login-bg.mp4"

# VP9：两遍编码
ffmpeg -y -hide_banner -loglevel error "${IN[@]}" -c:v libvpx-vp9 -b:v "$VBITRATE" -deadline good -cpu-used 1 \
  -row-mt 1 -pass 1 -passlogfile "$TMP/vp9" -pix_fmt yuv420p -an -f webm /dev/null
ffmpeg -y -hide_banner -loglevel error "${IN[@]}" -c:v libvpx-vp9 -b:v "$VBITRATE" -deadline good -cpu-used 1 \
  -row-mt 1 -pass 2 -passlogfile "$TMP/vp9" -pix_fmt yuv420p -an "$OUT/login-bg.webm"

# 海报：首帧（与视频第一帧一致，视频加载完成时无跳变）
ffmpeg -y -hide_banner -loglevel error -i "$FRAMES/f_0001.png" -vf "$SCALE" -q:v 3 "$OUT/login-bg.jpg"
MOBILE_X=${MOBILE_X:-520}  # 竖幅裁切的左边界（像素），取画面中纸页与光带最集中的一段
ffmpeg -y -hide_banner -loglevel error -i "$FRAMES/f_0001.png" -vf "$SCALE,crop=608:1080:$MOBILE_X:0" -q:v 3 "$OUT/login-bg-mobile.jpg"

ls -la "$OUT"
