#!/bin/zsh
# Day 1 audio: the VO as generated (it sets the timing of the film), over the music, ducked, -14 LUFS.
set -e
cd "${0:A:h}/audio"
LEN=38.6
ffmpeg -v error -y -i day1/vo.mp3 -af "aresample=48000,highpass=f=70,acompressor=threshold=-20dB:ratio=3:attack=5:release=120,apad=whole_dur=${LEN},pan=stereo|c0=c0|c1=c0" -t $LEN -c:a pcm_s16le day1/vo_track.wav
ffmpeg -v error -y -i day1/vo_track.wav -ss 6 -i music.mp3 -filter_complex "[1:a]aresample=48000,volume=0.55,afade=t=in:d=0.6,afade=t=out:st=$(( LEN - 2.2 )):d=2.2[mus];[0:a]asplit=2[vo][key];[mus][key]sidechaincompress=threshold=0.025:ratio=7:attack=15:release=450[duck];[vo][duck]amix=inputs=2:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5:LRA=11[out]" -map "[out]" -t $LEN -ar 48000 -c:a aac -b:a 256k day1/final.m4a
echo wrote day1/final.m4a
