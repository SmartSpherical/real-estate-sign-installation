#!/bin/zsh
# Renders every frame into ./frames (resumable: finished frames are skipped).
# Coarse passes first, so there is a complete rough film early on.
cd "${0:h}"
for pass in "0 4" "2 4" "1 4" "3 4"; do
  set -- ${=pass}
  for job in "hero l 298" "hero p 298" "process l 118" "process p 118"; do
    j=(${=job}); blender -b --factory-startup -P film.py -- $j[1] $j[2] $1 $j[3] $2 $PWD/frames/$j[1]-$j[2] CYCLES 7 1 | grep --line-buffered -E "FRAME|rror"
  done
done
echo ALLDONE
