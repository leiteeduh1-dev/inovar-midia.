#!/bin/sh
# Joins the rendered segments and muxes the soundtrack into the final file.
set -e
cd "$(dirname "$0")/.."
printf "file 'seg0.mp4'\nfile 'seg1.mp4'\nfile 'seg2.mp4'\n" > build/list.txt
ffmpeg -y -v error -f concat -safe 0 -i build/list.txt -i build/mix.wav \
  -map 0:v -map 1:a -c:v copy -c:a aac -b:a 320k -ar 48000 -movflags +faststart -shortest \
  EDU-CELL-comercial-4K.mp4
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate:format=duration,size -of default=nw=1 EDU-CELL-comercial-4K.mp4
