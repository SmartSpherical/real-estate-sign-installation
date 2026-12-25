"""Writes the camera (and where the post stands) for every frame to film/motion.json. film.js uses it to slide
   each part of the picture by its true depth between frames, so scrolling glides without mixing pictures.
   Run after changing CAM, COUNT or the timings:  blender -b --factory-startup -P motion.py"""
import sys, os, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
from film import CAM, COUNT, path, sm, rg, lerp, clamp
out_ = lambda t: 1 - (1 - clamp(t)) ** 3
def parts(film, p):
    """where the near objects are; same timings and formulas as T, assemble() and hero() in film.py"""
    T = dict(drop=(.225, .315), tamp=(.315, .385), plumb=(.425, .50), arm=(.525, .58), hang=(.625, .685), bro=(.70, .735)) if film == "hero" else dict(drop=(.42, .47), tamp=(.47, .5), plumb=(.49, .53), arm=(.50, .54), hang=(.55, .595), bro=(.60, .625))
    k = rg(*T["drop"], p); lift = lerp(1.5, .14, 1 - (1 - k) ** 2.2) - .14 * rg(*T["tamp"], p) if k > 0 else 9     # 9 = not there
    arm = lerp(.9, 0, out_(rg(*T["arm"], p))) if p > T["arm"][0] else 9
    laser = 1.9 * (1 - out_(rg(.345, .385, p)) + rg(.535, .56, p) ** 2) if film == "hero" and .345 < p < .56 else 9
    return [.07 * (1 - sm(*T["plumb"], p)), lift, arm, int(rg(*T["hang"], p) > .5) + int(p > T["bro"][0]), laser]
out = {}
for (film, o), keys in CAM.items():
    x, P = path(keys); n = COUNT[film]; rows = []
    for i in range(n):
        p = i / (n - 1); rows += [round(float(np.interp(p, x, r)), 5) for r in P]
        rows += [round(v, 4) for v in parts(film, p)]
    out[f"{film}-{o}"] = rows
os.makedirs(HERE + "/../../film", exist_ok=True); json.dump(out, open(HERE + "/../../film/motion.json", "w"), separators=(",", ":")); print("MOTION ok")
