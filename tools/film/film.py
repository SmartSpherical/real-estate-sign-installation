"""Choreography + renderer.
   blender -b --factory-startup -P film.py -- <hero|process> <l|p> <start> <end> <step> <outdir> [engine] [samples] [scale]"""
import sys, os, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from mathutils import Vector
import scene as K
pi = math.pi
COUNT = {"hero": 299, "process": 119}; SIZE = {"l": (1600, 900), "p": (800, 1600)}
clamp = lambda v, a=0., b=1.: max(a, min(b, v))
def rg(a, b, v): return clamp((v - a) / (b - a))
def sm(a, b, v): t = rg(a, b, v); return t*t*t*(t*(6*t - 15) + 10)
out = lambda t: 1 - (1 - clamp(t)) ** 3
lerp = lambda a, b, t: a + (b - a) * t
def swing(t, f, k): return 0 if t <= 0 else math.exp(-k * t) * math.sin(f * t)

# camera: key poses, resampled and heavily smoothed so speed never drops to zero between shots
CAM = {
 ("hero", "l"): [(0,(3.6,-8.6,1.75),(-1.3,4.5,2.05),32,(-.10,0)), (.13,(1.9,-4.3,1.75),(.05,.35,.25),36,(-.14,0)), (.26,(1.35,-2.75,.72),(0,.1,.42),36,(-.15,0)), (.40,(-1.0,-3.7,1.0),(.0,0,.98),38,(-.16,0)), (.53,(-2.2,-3.3,1.45),(.2,0,1.15),40,(-.15,0)), (.68,(-.75,-2.75,1.95),(.52,0,1.42),38,(-.13,0)), (.84,(1.75,-3.4,1.1),(.45,.8,1.38),36,(-.14,0)), (1,(2.5,-4.7,1.2),(-.25,2.6,1.72),33,(-.13,0))],
 ("hero", "p"): [(0,(3.0,-9.0,1.8),(-.6,4.5,1.8),34,(0,-.12)), (.13,(1.8,-5.0,2.3),(.0,.2,.3),36,(0,-.12)), (.26,(1.3,-3.7,.95),(0,.1,.5),36,(0,-.12)), (.40,(-1.0,-5.0,1.15),(-.1,0,1.0),38,(0,-.12)), (.53,(-2.1,-4.9,1.5),(.1,0,1.1),40,(0,-.12)), (.68,(-.6,-4.3,1.9),(.5,0,1.3),38,(0,-.12)), (.84,(1.7,-4.5,1.2),(.5,.6,1.3),36,(0,-.12)), (1,(2.1,-5.7,1.3),(.3,2.4,1.6),35,(0,-.12))],
 ("process", "l"): [(0,(.6,-6.2,1.9),(-.1,2,1.2),32,(-.15,0)), (1,(1.7,-5.3,1.5),(.1,2,1.4),32,(-.15,0))],
 ("process", "p"): [(0,(.9,-8.4,1.9),(.2,2,1.25),32,(0,-.10)), (1,(1.7,-7.4,1.6),(.4,2,1.4),32,(0,-.10))],
}
def path(keys, n=2001, sig=.032):
    x = np.linspace(-.3, 1.3, int(n*1.6)); t = [k[0] for k in keys]; rows = np.array([[*k[1], *k[2], k[3], *k[4]] for k in keys]); g = np.exp(-.5*(np.arange(-300, 301)/n/sig)**2); g /= g.sum(); res = []
    m = [np.gradient(rows[:, c], t) if len(t) > 2 else np.zeros(len(t)) for c in range(rows.shape[1])]
    for c in range(rows.shape[1]):
        y = np.interp(x, t, rows[:, c]); 
        for i in range(len(t)-1):                                   # cubic hermite between keys
            s = (x >= t[i]) & (x <= t[i+1]); h = t[i+1]-t[i]; u = (x[s]-t[i])/h; m0 = 0 if i == 0 else m[c][i]; m1 = 0 if i == len(t)-2 else m[c][i+1]
            y[s] = (2*u**3-3*u**2+1)*rows[i,c] + (u**3-2*u**2+u)*h*m0 + (-2*u**3+3*u**2)*rows[i+1,c] + (u**3-u**2)*h*m1
        res.append(np.convolve(y, g, "same"))
    return x, np.array(res)

def show(o, on):
    for c in [o, *o.children_recursive]: c.hide_render = not on
def soil(A, k):
    for o, a, sp, up, d, sp3 in A["clods"]:
        t = clamp((k - d) / (1 - d)) * .75; z = .03 + up*t - 4.9*t*t; on = 0 < k and t > 0
        T = t if z > .045 else (up + math.sqrt(up*up + 4*4.9*(-.015))) / 9.8 if up*up > .3 else t
        o.location = (math.cos(a)*(.05+sp*T), math.sin(a)*(.05+sp*T), max(z, .045) if T == t else .045); o.rotation_euler = [s*T for s in sp3]; o.hide_render = not on
def lights(A, dusk, house, garden, up, bg=None):
    M = A["M"]; A["skymix"].inputs[0].default_value = dusk; A["bg"].inputs[1].default_value = lerp(1.75, 1.45, dusk) if bg is None else bg
    A["sun"].data.energy = lerp(1.6, 0, clamp(dusk * 1.6)); A["fill"].data.energy = lerp(300, 330, dusk)
    n = len(A["rooms"])
    for i, (l, e) in enumerate(A["rooms"]): l.data.energy = e * house(i / n)
    h = house(.5); K.strength(M["lamp"], 9 * h); K.strength(M["down"], 26 * h)
    for l in A["soffit"]: l.data.energy = 120 * garden(0)
    A["wash"].data.energy = 260 * garden(.1)
    for i, l in enumerate(A["bollights"]): l.data.energy = 34 * garden(i / 8)
    K.strength(M["bollard"], 14 * garden(.4))
    for l in A["uplights"]: l.data.energy = 62 * up
def flags(A, f):
    for i, o in enumerate(A["flags"]):
        k = f(i); show(o, k > 0); o.location.z = lerp(.5, 0, out(k)); o.rotation_euler.x = .12 * swing(k*1.4 - .6, 24, 5)
def assemble(A, p, T):
    """T maps each beat to a (start, end) range of p"""
    r = lambda n: rg(*T[n], p); post = A["post"]; k = r("drop"); show(post, k > 0)
    tamp = r("tamp"); post.location.z = lerp(1.5, .14, 1 - (1-k)**2.2) - .14 * (tamp + .11*math.sin(tamp*pi*6)*(1-tamp)); lean = .07 * (1 - sm(*T["plumb"], p)); post.rotation_euler = (lean*.35, -lean, 0)
    o = r("open"); show(A["mound"], o > 0); A["mound"].scale = (lerp(.5, 1, out(o)),)*2 + (max(.01, out(o)),); show(A["hole"], o > 0); show(A["plug"], o < .25); show(A["paint"]["x"], p > T["mark"][0] and o < .25)
    a = out(r("arm")); show(A["arm"], a > 0); A["arm"].location = (lerp(.9, 0, a), 0, lerp(1.78, 1.70, a)); b = out(r("brace")); show(A["brace"], b > 0); A["brace"].location = (lerp(.3, 0, b), lerp(-.25, 0, b), lerp(1.5, 1.70, b))
    c = out(r("cap")); show(A["cap"], c > 0); A["cap"].location.z = lerp(2.25, 1.89, c)
    for i, bl in enumerate(A["bolts"]): u = out(rg(T["brace"][0] + i*.012, T["brace"][1] + .02 + i*.012, p)); show(bl, u > 0); bl.location.y = lerp(-.16, -.052, u); bl.rotation_euler.y = 14*u
    h = r("hang"); show(A["swing"], h > 0); e = out(h); s = (p - T["hang"][1]) / .1; A["swing"].location = (.66, lerp(-.75, 0, out(rg(.1, 1, h))), lerp(1.2, 1.655, out(rg(0, .8, h)))); A["swing"].rotation_euler = (.22*(1-e) + .2*swing(s, 9, 2.6), .012*swing(s, 7, 2.6), 0)
    q = out(r("bro")); show(A["brochure"], q > 0); A["brochure"].location.y = lerp(-.45, -.076, q)
    for n in ("open_r", "sold"):
        obj = A["open" if n == "open_r" else n]; g = r(n); show(obj, g > 0); obj.location.z = -.715 - .12*(1-out(g)); obj.rotation_euler.x = -.9*(1-out(g)) + .22*swing((p-T[n][1])/.08, 9, 2.6); 
def tidy(A, p, t):
    """the crew clears up: flags pulled, spoil raked in, paint gone"""
    for i, o in enumerate(A["flags"]):
        k = rg(t + i*.006, t + .035 + i*.006, p)
        if k > 0: o.location.z = .9*k*k; show(o, k < 1)
    k = sm(t, t + .08, p)
    for n in ("yel", "org"): A["paint"][n].location.z = -.075 * k; show(A["paint"][n], not A["paint"][n].hide_render and k < 1)
    A["mound"].scale.z *= max(.01, 1 - .8*k)
    if k > .5:
        for c in A["clods"]: c[0].hide_render = True
def hero(A, p):
    T = dict(mark=(.10,.12), open=(.205,.26), drop=(.225,.315), tamp=(.315,.385), plumb=(.425,.50), arm=(.525,.58), brace=(.565,.61), cap=(.595,.635), hang=(.625,.685), bro=(.70,.735), open_r=(9,10), sold=(.885,.925))
    assemble(A, p, T); flags(A, lambda i: rg(.05 + i*.012, .09 + i*.012, p)); soil(A, rg(.205, .33, p))
    for i, k in enumerate(("yel", "org")): show(A["paint"][k], p > .06 + i*.03)
    tidy(A, p, .66)
    show(A["laser"], .345 < p < .56); A["laser"].location.z = 1.9 * (1 - out(rg(.345, .385, p)) + rg(.535, .56, p)**2)
    on = .385 < p < .53; K.strength(A["M"]["laser"], 12 if on else 0)
    for l in A["line"]: l.hide_render = not on
    for a in A["arrows"]: show(a, False)
    for c in A["cans"]: c.hide_render = p < .6
    lights(A, sm(.0, .72, p), lambda i: .3 + .7*sm(.74 + i*.07, .80 + i*.07, p), lambda i: sm(.77 + i*.07, .82 + i*.07, p), sm(.735, .79, p))
def process(A, p):
    T = dict(mark=(.10,.14), open=(.40,.44), drop=(.42,.47), tamp=(.47,.5), plumb=(.49,.53), arm=(.50,.54), brace=(.52,.56), cap=(.53,.565), hang=(.55,.595), bro=(.60,.625), open_r=(.655,.70), sold=(.85,.90))
    assemble(A, p, T); flags(A, lambda i: rg(.22 + i*.02, .265 + i*.02, p)); soil(A, rg(.40, .49, p))
    if p > .8: k = rg(.8, .84, p); A["open"].location.z -= .25*k*k; show(A["open"], k < 1)
    for i, k in enumerate(("yel", "org")): show(A["paint"][k], p > .24 + i*.06)
    tidy(A, p, .57)
    show(A["laser"], False); [setattr(l, "hide_render", True) for l in A["line"]]
    for c in A["cans"]: c.hide_render = p < .57
    for i, a in enumerate(A["arrows"]): k = rg(.67 + i*.03, .71 + i*.03, p) * (1 - rg(.80 + i*.01, .83 + i*.01, p)); show(a, k > 0); a.location.z = -.7*(1-out(k))
    lights(A, sm(.45, 1, p), lambda i: .12 + .88*sm(.72, .92, p), lambda i: sm(.8, .92, p), sm(.84, .92, p))

def setup(orient, engine, samples, scale):
    s = bpy.context.scene; r = s.render; r.resolution_x, r.resolution_y = SIZE[orient]; r.resolution_percentage = int(scale*100); r.engine = engine; r.use_persistent_data = True
    r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGB"; r.image_settings.compression = 20
    s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - Medium High Contrast"; s.view_settings.exposure = 1.6
    if engine == "CYCLES":
        c = s.cycles; pr = bpy.context.preferences.addons["cycles"].preferences; pr.compute_device_type = "METAL"; pr.get_devices()
        for d in pr.devices: d.use = d.type == "METAL"
        c.device = "GPU"; c.samples = samples; c.use_adaptive_sampling = True; c.adaptive_threshold = .03; c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"; c.denoising_use_gpu = True
        c.max_bounces = 4; c.diffuse_bounces = 2; c.glossy_bounces = 2; c.transmission_bounces = 3; c.transparent_max_bounces = 5; c.sample_clamp_indirect = 4; c.caustics_reflective = c.caustics_refractive = False; c.sampling_pattern = "TABULATED_SOBOL"; c.denoising_prefilter = "ACCURATE"; c.use_light_tree = True; c.seed = 1
    else:
        e = s.eevee; e.taa_render_samples = samples; e.use_raytracing = True; e.use_shadows = True
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); s.collection.objects.link(cam); s.camera = cam; cam.data.sensor_width = 36; cam.data.sensor_fit = "AUTO"; cam.data.clip_start = .02; cam.data.dof.use_dof = True; return cam

if __name__ == "__main__":
    film, orient, a, b, step, dst = sys.argv[sys.argv.index("--")+1:][:6]; rest = sys.argv[sys.argv.index("--")+7:]
    engine = rest[0] if rest else "CYCLES"; samples = int(rest[1]) if len(rest) > 1 else 40; scale = float(rest[2]) if len(rest) > 2 else 1
    t = time.time(); A = K.build(); cam = setup(orient, engine, samples, scale); os.makedirs(dst, exist_ok=True); print("BUILD", round(time.time()-t, 1), flush=True)
    x, P = path(CAM[(film, orient)]); n = COUNT[film]
    for i in range(int(a), min(int(b), n-1) + 1, int(step)):
        f = f"{dst}/{i:03d}.png"
        if os.path.exists(f): continue
        t = time.time(); p = i / (n-1); (hero if film == "hero" else process)(A, p); q = [float(np.interp(p, x, row)) for row in P]
        cam.location = q[:3]; d = Vector(q[3:6]) - cam.location; cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler(); cam.data.lens = q[6]; cam.data.shift_x, cam.data.shift_y = q[7], q[8]
        near = (Vector((.3, 0, 1)) - cam.location).length; cam.data.dof.focus_distance = near; cam.data.dof.aperture_fstop = 14   # deep focus: grass and house both stay crisp
        bpy.context.scene.render.filepath = f; bpy.ops.render.render(write_still=True); print("FRAME", i, round(time.time()-t, 1), flush=True)
