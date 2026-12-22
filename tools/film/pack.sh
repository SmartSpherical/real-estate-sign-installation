#!/bin/zsh
# Compresses the rendered PNG frames into ../../film (only new or changed ones).
cd "${0:h}"
for d in frames/*(/); do
  mkdir -p ../../film/${d:t}
  for f in $d/*.png; do o=../../film/${d:t}/${f:t:r}.webp; [[ $o -nt $f ]] || echo $f $o; done
done | xargs -P 3 -L 1 sh -c 'cwebp -quiet -q 74 -m 6 -sharp_yuv "$0" -o "$1"'
du -sh ../../film/*
