#!/bin/zsh
# Builds audio/final.m4a: the VO cut into its 9 lines, each placed on its scene,
# over the music, which ducks under the voice. Then loudness-normalised for Instagram (-14 LUFS).
#
# Each line: cut start, cut end (in vo.mp3) and the delay (seconds into the video) where the cut begins.
# The cuts sit in the pauses between lines (found with ffmpeg silencedetect + whisper timings).
set -e
cd "${0:A:h}/audio"
LEN=48

lines=(
  "0.00  2.66  0.29"   # That's home. And we're stuck up here.
  "2.66  6.20  4.31"   # One room. One person. Me.
  "6.20  9.63  7.86"   # And the air drops five percent every day.
  "9.63  14.29 12.74"  # Every follow adds a panel. Twenty panels, a new room.
  "14.29 18.28 18.31"  # Comment your name and your job, and tomorrow you move in.
  "18.28 20.55 25.04"  # Share it, and we get more air.
  "20.55 23.05 29.31"  # The hardest workers get their own pods.
  "23.05 29.79 33.68"  # And together we build the Beacon ... we go home.
  "29.79 33.88 42.62"  # Day one starts now. Comment your name and your job.
)

n=${#lines}
graph="[0:a]aresample=48000,highpass=f=70,acompressor=threshold=-20dB:ratio=3:attack=5:release=120,asplit=$n"
for i in {1..$n}; do graph+="[s$i]"; done
graph+=";"
mixin=""
for i in {1..$n}; do
  parts=(${=lines[$i]})
  a=$parts[1]; b=$parts[2]; d=$(printf "%.0f" $(( parts[3] * 1000 )))
  graph+="[s$i]atrim=start=${a}:end=${b},asetpts=PTS-STARTPTS,afade=t=in:d=0.03,afade=t=out:st=$(( b - a - 0.05 )):d=0.05,adelay=${d}:all=1[l$i];"
  mixin+="[l$i]"
done
graph+="${mixin}amix=inputs=$n:normalize=0:duration=longest,apad=whole_dur=${LEN},pan=stereo|c0=c0|c1=c0[out]"

# pass 1: the placed voice track
ffmpeg -v error -y -i vo.mp3 -filter_complex "$graph" -map "[out]" -t $LEN -ar 48000 -c:a pcm_s16le vo_track.wav
# pass 2: music ducked under the voice, then mixed and normalised
ffmpeg -v error -y -i vo_track.wav -i music.mp3 -filter_complex "[1:a]aresample=48000,volume=0.55,afade=t=in:d=0.6,afade=t=out:st=$(( LEN - 2.2 )):d=2.2[mus];[0:a]asplit=2[vo][key];[mus][key]sidechaincompress=threshold=0.025:ratio=7:attack=15:release=450[duck];[vo][duck]amix=inputs=2:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5:LRA=11[out]" -map "[out]" -t $LEN -ar 48000 -c:a aac -b:a 256k final.m4a
echo "wrote $(pwd)/final.m4a"
