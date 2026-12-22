"""Lists rendered frames where part of the picture went pure black (a texture failed to load).
Delete the listed frames and run render.sh again."""
import glob
from PIL import Image
for d in sorted(glob.glob('frames/*')):
    fs = sorted(glob.glob(d + '/*.png')); n = []
    for f in fs:
        im = Image.open(f); n.append(100 * sum(im.convert('L').histogram()[:2]) / (im.width * im.height))
    print(d, [fs[i][-7:-4] for i in range(len(n)) if n[i] - min(n[max(0, i-1):i] + n[i+1:i+2]) > .8])
