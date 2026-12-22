"""The estate, the sign and the crew's kit, modelled at real scale (metres).
Street side is -Y, the house is +Y, the post stands at the origin."""
import bpy, math, random, os
import numpy as np
from mathutils import Vector, Matrix, Euler
HERE = os.path.dirname(os.path.abspath(__file__)); ART = HERE + "/art/"
pi = math.pi

# ------------------------------------------------------------------ helpers
def col(h):
    c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c) + (1,)
def link(o, coll=None): (coll or bpy.context.scene.collection).objects.link(o); return o
def mesh(name, v, f, mat=None, smooth=False, coll=None):
    m = bpy.data.meshes.new(name); m.from_pydata(v, [], f); m.update()
    if mat:
        for x in (mat if isinstance(mat, list) else [mat]): m.materials.append(x)
    if smooth: m.shade_smooth()
    return link(bpy.data.objects.new(name, m), coll)
def box(name, size, loc, mat, bevel=0.0, parent=None, rot=(0, 0, 0), coll=None):
    x, y, z = (s / 2 for s in size)
    o = mesh(name, [(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)],
             [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)], mat, coll=coll)
    o.location = loc; o.rotation_euler = rot
    if bevel:
        b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = 2; b.harden_normals = False
    if parent: o.parent = parent
    return o
def cyl(name, r, h, loc, mat, n=20, r2=None, rot=(0, 0, 0), parent=None, coll=None):
    r2 = r if r2 is None else r2; v = []; f = []
    for i in range(n):
        a = 2 * pi * i / n; v += [(r*math.cos(a), r*math.sin(a), -h/2), (r2*math.cos(a), r2*math.sin(a), h/2)]
    for i in range(n): j = (i+1) % n; f.append((2*i, 2*j, 2*j+1, 2*i+1))
    f += [tuple(2*i for i in reversed(range(n))), tuple(2*i+1 for i in range(n))]
    o = mesh(name, v, f, mat, coll=coll); o.location = loc; o.rotation_euler = rot
    m = o.data; m.shade_smooth()
    for p in m.polygons: p.use_smooth = len(p.vertices) == 4
    if parent: o.parent = parent
    return o
def quad(name, w, h, loc, mat, rot=(pi/2, 0, 0), parent=None):
    o = mesh(name, [(-w/2,-h/2,0),(w/2,-h/2,0),(w/2,h/2,0),(-w/2,h/2,0)], [(0,1,2,3)], mat)
    uv = o.data.uv_layers.new(); 
    for i, c in enumerate([(0,0),(1,0),(1,1),(0,1)]): uv.data[i].uv = c
    o.location = loc; o.rotation_euler = rot
    if parent: o.parent = parent
    return o
def empty(name, loc=(0,0,0), parent=None):
    o = link(bpy.data.objects.new(name, None)); o.location = loc
    if parent: o.parent = parent
    return o

class N:
    """tiny node-tree builder"""
    def __init__(s, name):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.t.nodes.clear()
        s.out = s.n("OutputMaterial"); s.b = s.n("BsdfPrincipled"); s.l(s.b.outputs[0], s.out.inputs[0])
    def n(s, k, **kw):
        x = s.t.nodes.new("ShaderNode" + k)
        for a, v in kw.items(): setattr(x, a, v)
        return x
    def l(s, a, b): s.t.links.new(a, b)
    def set(s, **kw):
        for k, v in kw.items(): s.b.inputs[k.replace("_", " ")].default_value = v
        return s
    def coord(s, kind="Object", scale=(1,1,1)):
        c = s.n("TexCoord"); m = s.n("Mapping"); m.inputs["Scale"].default_value = scale; s.l(c.outputs[kind], m.inputs[0]); return m.outputs[0]
    def noise(s, vec, scale, detail=5, rough=.55):
        x = s.n("TexNoise"); x.inputs["Scale"].default_value = scale; x.inputs["Detail"].default_value = detail; x.inputs["Roughness"].default_value = rough
        s.l(vec, x.inputs["Vector"]); return x.outputs[0]
    def ramp(s, fac, stops):
        r = s.n("ValToRGB"); e = r.color_ramp.elements
        while len(e) < len(stops): e.new(.5)
        for i, (p, c) in enumerate(stops): e[i].position = p; e[i].color = c
        s.l(fac, r.inputs[0]); return r.outputs[0]
    def bump(s, h, strength, dist=.01):
        x = s.n("Bump"); x.inputs["Strength"].default_value = strength; x.inputs["Distance"].default_value = dist; s.l(h, x.inputs["Height"]); s.l(x.outputs[0], s.b.inputs["Normal"])
G = lambda v: (v, v, v, 1)

def simple(name, c, rough=.5, metal=0, **kw):
    return N(name).set(Base_Color=col(c), Roughness=rough, Metallic=metal, **kw).m
def textured(name, c1, c2, scale, rough=(.5, .8), bump=.3, stretch=(1,1,1), dist=.01, metal=0):
    k = N(name); v = k.coord("Object", stretch); f = k.noise(v, scale, 7)
    k.l(k.ramp(f, [(.3, col(c1)), (.72, col(c2))]), k.b.inputs["Base Color"])
    k.l(k.ramp(f, [(.3, G(rough[0])), (.7, G(rough[1]))]), k.b.inputs["Roughness"])
    k.bump(k.noise(v, scale * 3, 8, .65), bump, dist); k.set(Metallic=metal); return k.m
def emit(name, c, s):
    k = N(name); k.set(Base_Color=(0,0,0,1), Emission_Color=col(c), Emission_Strength=s); k.m.cycles.emission_sampling = "NONE"; return k.m
def strength(m, v): m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = v

# ------------------------------------------------------------------ materials
def materials():
    M = {}
    M["paint"] = textured("paint", "e9e5da", "f3f0e8", 6, (.28, .4), .10, (1,1,.12), .002)
    M["brass"] = simple("brass", "b98a45", .28, 1); M["steel"] = simple("steel", "8d9096", .35, 1)
    M["black"] = simple("black", "111214", .42, .6); M["plastic"] = simple("plastic", "17181b", .45)
    M["stone"] = textured("stone", "8d867a", "b3ab9c", 1.6, (.7, .9), .35, (1,1,1), .015)
    M["concrete"] = textured("concrete", "7d7b77", "98958f", 1.1, (.55, .85), .12, (1,1,1), .006)
    M["sidewalk"] = textured("sidewalk", "5f5d58", "7a7770", .9, (.35, .8), .18, (1,1,1), .005)
    M["plaster"] = textured("plaster", "d8d2c6", "e6e1d7", 2, (.8, .9), .05)
    k = N("asphalt"); v = k.coord(); wet = k.noise(v, .35, 4)
    k.l(k.ramp(k.noise(v, 90, 3), [(.35, col("101113")), (.7, col("2b2c2e"))]), k.b.inputs["Base Color"])
    k.l(k.ramp(wet, [(.42, G(.09)), (.6, G(.62))]), k.b.inputs["Roughness"]); k.bump(k.noise(v, 120, 4), .35, .004); M["asphalt"] = k.m
    k = N("cedar"); v = k.coord("Object", (1, 1, .06)); oi = k.n("ObjectInfo"); f = k.noise(v, 14, 8, .7)
    mix = k.n("Mix", data_type="RGBA", blend_type="MULTIPLY"); mix.inputs[0].default_value = 1
    k.l(k.ramp(f, [(.3, col("5a3a22")), (.7, col("9a6a40"))]), mix.inputs[6]); geo = k.n("NewGeometry"); k.l(k.ramp(geo.outputs["Random Per Island"], [(0, G(.55)), (1, G(1))]), mix.inputs[7])
    k.l(mix.outputs[2], k.b.inputs["Base Color"]); k.set(Roughness=.55); k.bump(f, .25, .004); M["cedar"] = k.m
    M["floor"] = textured("floor", "7a5434", "a97c51", 5, (.25, .4), .05, (.2, 2, 1))
    k = N("soil"); v = k.coord(); k.l(k.ramp(k.noise(v, 30), [(.3, col("241910")), (.7, col("4e3826"))]), k.b.inputs["Base Color"]); k.set(Roughness=.95); k.bump(k.noise(v, 55, 8), .9, .02); M["soil"] = k.m
    k = N("lawn"); v = k.coord(); k.l(k.ramp(k.noise(v, 3), [(.3, col("2c3f18")), (.7, col("455a26"))]), k.b.inputs["Base Color"]); k.set(Roughness=1); M["lawn"] = k.m
    def leaf(name, a, b, trans=.35):
        k = N(name); oi = k.n("ObjectInfo"); geo = k.n("NewGeometry"); add = k.n("Math", operation="ADD"); fr = k.n("Math", operation="FRACT")
        k.l(oi.outputs["Random"], add.inputs[0]); k.l(geo.outputs["Random Per Island"], add.inputs[1]); k.l(add.outputs[0], fr.inputs[0])
        c = k.ramp(fr.outputs[0], [(0, col(a)), (1, col(b))]); k.l(c, k.b.inputs["Base Color"]); k.set(Roughness=.5)
        tr = k.n("BsdfTranslucent"); k.l(c, tr.inputs[0]); mx = k.n("MixShader"); mx.inputs[0].default_value = trans
        k.l(k.b.outputs[0], mx.inputs[1]); k.l(tr.outputs[0], mx.inputs[2]); k.l(mx.outputs[0], k.out.inputs[0]); return k.m
    M["grass"] = leaf("grass", "5d7d36", "9caf60", .45); M["leaf"] = leaf("leaf", "2c4419", "5b7430"); M["leaf2"] = leaf("leaf2", "4a4a1c", "80702f")
    M["box"] = leaf("box", "1f3315", "3d5524", .2); M["straw"] = leaf("straw", "8a7a4a", "b7a56e", .4)
    M["bark"] = textured("bark", "2a221b", "51453a", 9, (.8, .95), .8, (1,1,.25), .02)
    # clean architectural glass: reflects at grazing angles, otherwise lets light straight through
    k = N("glass"); k.t.nodes.remove(k.b); g = k.n("BsdfGlossy"); g.inputs["Roughness"].default_value = .01; t = k.n("BsdfTransparent"); t.inputs[0].default_value = (.86,.9,.9,1)
    fr = k.n("Fresnel"); fr.inputs[0].default_value = 1.5; mx = k.n("MixShader"); k.l(fr.outputs[0], mx.inputs[0]); k.l(t.outputs[0], mx.inputs[1]); k.l(g.outputs[0], mx.inputs[2]); k.l(mx.outputs[0], k.out.inputs[0]); M["glass"] = k.m
    k = N("acrylic"); k.set(Base_Color=(.9,.93,.95,1), Roughness=.08, Alpha=.28); M["acrylic"] = k.m
    k = N("curtain"); k.set(Base_Color=col("d9cfbd"), Roughness=.9); tr = k.n("BsdfTranslucent"); tr.inputs[0].default_value = col("e9dcc4"); mx = k.n("MixShader"); mx.inputs[0].default_value = .6
    k.l(k.b.outputs[0], mx.inputs[1]); k.l(tr.outputs[0], mx.inputs[2]); k.l(mx.outputs[0], k.out.inputs[0]); M["curtain"] = k.m
    def art(name, f, mask=None, rough=.35):
        k = N(name); t = k.n("TexImage"); t.image = bpy.data.images.load(ART + f); t.interpolation = "Cubic"; k.l(t.outputs[0], k.b.inputs["Base Color"]); k.set(Roughness=rough, Coat_Weight=.4, Coat_Roughness=.12)
        if mask:
            m = k.n("TexImage"); m.image = bpy.data.images.load(ART + mask); m.image.colorspace_settings.name = "Non-Color"
            k.l(k.ramp(m.outputs[0], [(0, G(0)), (1, G(.85))]), k.b.inputs["Metallic"]); k.l(k.ramp(m.outputs[0], [(0, G(.42)), (1, G(.3))]), k.b.inputs["Roughness"]); k.bump(m.outputs[0], .3, .0015)
        return k.m
    M["panel"] = art("panel", "panel.png", "panel_mask.png"); M["sold"] = art("sold", "sold.png"); M["open"] = art("open", "open.png"); M["arrow"] = art("arrow", "arrow.png")
    M["navy"] = simple("navy", "0d182e", .4)
    M["laser"] = emit("laser", "ff3a22", 0); M["bollard"] = emit("bollard", "ffc98f", 0); M["lamp"] = emit("lamp", "ffd2a0", 0); M["down"] = emit("down", "ffd9ae", 0)
    return M

# ------------------------------------------------------------------ plants
def scatter(name, pts, rots, scales, coll, tilt=None):
    """instances of the objects in coll on points, via geometry nodes"""
    n = len(pts); m = bpy.data.meshes.new(name); m.vertices.add(n); m.vertices.foreach_set("co", np.asarray(pts, "f").ravel())
    r = np.zeros((n, 3), "f"); r[:, 2] = rots
    if tilt is not None: r[:, 0] = tilt
    a = m.attributes.new("rot", "FLOAT_VECTOR", "POINT"); a.data.foreach_set("vector", r.ravel())
    a = m.attributes.new("scl", "FLOAT", "POINT"); a.data.foreach_set("value", np.asarray(scales, "f"))
    o = link(bpy.data.objects.new(name, m)); g = bpy.data.node_groups.new(name, "GeometryNodeTree")
    g.interface.new_socket("G", in_out="INPUT", socket_type="NodeSocketGeometry"); g.interface.new_socket("G", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    nn = g.nodes.new; i, u, inst, ci = nn("NodeGroupInput"), nn("NodeGroupOutput"), nn("GeometryNodeInstanceOnPoints"), nn("GeometryNodeCollectionInfo")
    ci.inputs[0].default_value = coll; ci.inputs["Separate Children"].default_value = True; ci.inputs["Reset Children"].default_value = True
    rnd = nn("FunctionNodeRandomValue"); rnd.data_type = "INT"; rnd.inputs['Min'].default_value = 0; rnd.inputs['Max'].default_value = max(0, len(coll.objects) - 1)
    def attr(nm, t): x = nn("GeometryNodeInputNamedAttribute"); x.data_type = t; x.inputs[0].default_value = nm; return x.outputs[0]
    e2r = nn("FunctionNodeEulerToRotation"); L = g.links.new
    m2p = nn("GeometryNodeMeshToPoints"); L(i.outputs[0], m2p.inputs[0]); L(m2p.outputs[0], inst.inputs["Points"])
    L(ci.outputs[0], inst.inputs["Instance"]); inst.inputs["Pick Instance"].default_value = True
    L(rnd.outputs[0], inst.inputs["Instance Index"])
    L(attr("rot", "FLOAT_VECTOR"), e2r.inputs[0]); L(e2r.outputs[0], inst.inputs["Rotation"]); L(attr("scl", "FLOAT"), inst.inputs["Scale"]); L(inst.outputs[0], u.inputs[0])
    o.modifiers.new("gn", "NODES").node_group = g; return o
def hidden(name):
    c = bpy.data.collections.new(name); return c           # not linked to the scene: source only
def blades(name, coll, mat, count, radius, h, w, bend, rs, seg=3):
    v = []; f = []
    for _ in range(count):
        a, r = rs.uniform(0, 2*pi), radius * math.sqrt(rs.random()); x, y = r*math.cos(a), r*math.sin(a); d = rs.uniform(0, 2*pi)
        H = h * rs.uniform(.6, 1.1); B = bend * rs.uniform(.3, 1.2) * H; ww = w * rs.uniform(.7, 1.2); px, py = -math.sin(d)*ww/2, math.cos(d)*ww/2; b0 = len(v)
        for s in range(seg):
            t = s / seg; q = 1 - t*.55; cx, cy = x + math.cos(d)*B*t*t, y + math.sin(d)*B*t*t; v += [(cx-px*q, cy-py*q, H*t), (cx+px*q, cy+py*q, H*t)]
        v.append((x + math.cos(d)*B, y + math.sin(d)*B, H * .96))
        for s in range(seg-1): k = b0 + 2*s; f.append((k, k+1, k+3, k+2))
        k = b0 + 2*(seg-1); f.append((k, k+1, k+2))
    return mesh(name, v, f, mat, True, coll)
def leaves_mesh(name, centres, size, mat, rs, coll=None, up=.4):
    n = len(centres); shape = np.array([(0,0,0),(.32,.28,.05),(.75,.22,.02),(1,0,-.08),(.75,-.22,.02),(.32,-.28,.05)], "f")
    rng = np.random.default_rng(rs.randrange(1 << 30)); a, b, c = rng.uniform(0, 2*pi, n), rng.normal(-up, .5, n), rng.normal(0, .6, n); s = size * rng.uniform(.65, 1.25, n)
    ca, sa, cb, sb, cc, sc = np.cos(a), np.sin(a), np.cos(b), np.sin(b), np.cos(c), np.sin(c)
    R = np.stack([np.stack([ca*cb, ca*sb*sc-sa*cc, ca*sb*cc+sa*sc], -1), np.stack([sa*cb, sa*sb*sc+ca*cc, sa*sb*cc-ca*sc], -1), np.stack([-sb, cb*sc, cb*cc], -1)], 1)
    V = np.einsum("nij,kj->nki", R, shape) * s[:, None, None] + np.asarray(centres, "f")[:, None, :]
    m = bpy.data.meshes.new(name); m.vertices.add(n*6); m.vertices.foreach_set("co", V.astype("f").ravel()); m.loops.add(n*6); m.loops.foreach_set("vertex_index", np.arange(n*6))
    m.polygons.add(n); m.polygons.foreach_set("loop_start", np.arange(0, n*6, 6)); m.materials.append(mat); m.update(calc_edges=True); return link(bpy.data.objects.new(name, m), coll)
def tree(name, M, h, seed, coll, leafmat="leaf", nleaf=26000, spread=1.0):
    rs = random.Random(seed); cu = bpy.data.curves.new(name + "_w", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = 1; cu.bevel_resolution = 1; tips = []
    def grow(p, d, L, r, lvl):
        n = 6 if lvl < 2 else 4; pts = [(p.copy(), r)]; q = p.copy(); dd = d.copy()
        for i in range(n):
            dd = (dd + Vector((rs.gauss(0, .13), rs.gauss(0, .13), rs.gauss(.05, .08)))).normalized(); q = q + dd * L / n; pts.append((q.copy(), r * (1 - .62 * (i + 1) / n)))
        sp = cu.splines.new("POLY"); sp.points.add(len(pts) - 1)
        for k, (c, rr) in enumerate(pts): sp.points[k].co = (*c, 1); sp.points[k].radius = rr
        if lvl >= 3: tips.extend(c for c, _ in pts[1:])
        if lvl == 4: return
        kids = [9, 6, 5, 4][lvl]
        for k in range(kids):
            t = rs.uniform(.36 if lvl == 0 else .22, 1); i = min(n - 1, int(t * n)); fr = t * n - i; c = pts[i][0].lerp(pts[i+1][0], fr); rr = pts[i][1] * .55
            a = 2.4 * k + rs.uniform(-.4, .4); ang = rs.uniform(.55, .95) * spread; e1 = dd.orthogonal().normalized(); e2 = dd.cross(e1)
            nd = (dd * math.cos(ang) + (e1 * math.cos(a) + e2 * math.sin(a)) * math.sin(ang)).normalized(); grow(c, nd, L * rs.uniform(.5, .68) * (1.15 - .4 * t), rr, lvl + 1)
    grow(Vector((0, 0, -.1)), Vector((0, 0, 1)), h * .72, h * .022, 0)
    w = link(bpy.data.objects.new(name + "_w", cu), coll); cu.materials.append(M["bark"])
    c = np.array([tips[rs.randrange(len(tips))] for _ in range(nleaf)], "f") + np.random.default_rng(seed).normal(0, h * .017, (nleaf, 3))
    leaves_mesh(name + "_l", c, h * .0125 + .03, M[leafmat], rs, coll)
def inst(coll, loc, rot=0, s=1, name="inst"):
    o = link(bpy.data.objects.new(name, None)); o.instance_type = "COLLECTION"; o.instance_collection = coll; o.location = loc; o.rotation_euler = (0, 0, rot); o.scale = (s, s, s); return o

# ------------------------------------------------------------------ the set
WALK_X = -3.6
def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    M = materials(); A = {"M": M}; rs = random.Random(4); rng = np.random.default_rng(4)
    # ground, sidewalk, curb, road
    quad("lawn", 120, 90, (0, 43.3, 0), M["lawn"], (0, 0, 0))
    for i in range(-14, 15): box("walk", (1.794, 1.5, .12), (i * 1.8, -2.5, -.03), M["sidewalk"], .008)
    box("bed", (90, 1.7, .05), (0, -2.5, -.07), M["soil"])                             # so no sky shows through the joints
    box("curb", (90, .18, .3), (0, -3.36, -.10), M["concrete"], .02); quad("road", 90, 14, (0, -10.45, -.12), M["asphalt"], (0, 0, 0))
    quad("verge", 90, 1.0, (0, -1.9, -.004), M["lawn"], (0, 0, 0))
    # stepping slabs to the front door
    for i in range(12): box("slab", (1.5, .82, .09), (WALK_X, -1.1 + i * 1.02, .01), M["concrete"], .012)
    # ---- lawn: real blades, mown short
    gc = hidden("grass_src")
    for i in range(5): blades(f"g{i}", gc, M["grass"], 280, .15, .062, .0042, .55, rs)
    def lawn(name, x0, x1, y0, y1, dens, s0, s1, hole=True):
        n = int((x1-x0) * (y1-y0) * dens); p = np.zeros((n, 3)); p[:, 0] = rng.uniform(x0, x1, n); p[:, 1] = rng.uniform(y0, y1, n)
        keep = ~((np.abs(p[:, 0] - WALK_X) < .84) & (np.abs(((p[:, 1] + 1.1 + .51) % 1.02) - .51) < .47) & (p[:, 1] < 10.8))
        if hole: keep &= np.hypot(p[:, 0], p[:, 1]) > .27
        p = p[keep]; return scatter(name, p, rng.uniform(0, 2*pi, len(p)), rng.uniform(s0, s1, len(p)), gc, rng.normal(0, .12, len(p)))
    lawn("near", -4.5, 4.5, -1.72, 4.5, 84, .85, 1.15); lawn("mid", -9, 9, 4.5, 11, 40, 1.1, 1.5); lawn("midL", -12, -4.5, -1.72, 4.5, 40, 1.1, 1.5); lawn("midR", 4.5, 12, -1.72, 4.5, 40, 1.1, 1.5)
    sc = hidden("turf_small")
    for i in range(3): blades(f"s{i}", sc, M["grass"], 60, .06, .062, .0042, .55, rs)
    n = 170; a, r = rng.uniform(0, 2*pi, n), rng.uniform(.15, .34, n); scatter("collar", np.stack([r*np.cos(a), r*np.sin(a), 0*r], 1), a, rng.uniform(.85, 1.1, n), sc)
    n = 40; a, r = rng.uniform(0, 2*pi, n), .125*np.sqrt(rng.random(n)); A["plug"] = scatter("plug", np.stack([r*np.cos(a), r*np.sin(a), 0*r], 1), a, rng.uniform(.8, 1.1, n), sc)
    house(M, A); 
    # ---- planting
    T = []
    for i, (h, sd, lf, sp) in enumerate([(8.5, 11, "leaf", 1), (7, 23, "leaf", 1.1), (5.2, 37, "leaf2", 1.05)]):
        c = hidden(f"tree{i}"); tree(f"t{i}", M, h, sd, c, lf, 30000 if i < 2 else 18000, sp); T.append(c)
    for t, x, y, r, s in [(0,-9.6,8,0,1),(1,11.8,10,1,1.05),(2,-6.6,4.6,2,1),(0,15.5,17,3,1.2),(1,-14.5,14,4,1.3),(0,-19,22,2,1.5),(1,20,25,5,1.6),(0,-11,29,1,1.6),(1,-2,31,3,1.6),(0,7,31,5,1.7),(1,14,33,2,1.6),(0,-22,34,4,1.7),(1,27,16,0,1.3),(0,-27,14,1.4,1.3),(2,8.8,5.6,4,.8)]:
        inst(T[t], (x, y, 0), r, s, "tree")
    for i in range(40): x = -58 + i*3; inst(T[i % 2], (x + rs.uniform(-1, 1), 40 + rs.uniform(-3, 5), -.6), i*1.7, rs.uniform(1.1, 1.7), "belt")
    for s in (-1, 1):
        for i in range(9): inst(T[(i + 1) % 2], (s*(24 + rs.uniform(-2, 6)), 4 + i*4.2, -.4), i*2.1, rs.uniform(.9, 1.4), "belt")
    for i in range(70): box("fence", (1.0, .03, 1.9), (-35 + i*1.01, 24, .95), M["cedar"])
    for s in (-13.5, 14.5):
        for i in range(22): box("fence", (.03, 1.0, 1.7), (s, 3 + i*1.01, .85), M["cedar"])
    bx = hidden("boxwood"); p = rng.normal(0, 1, (5200, 3)); p /= np.linalg.norm(p, axis=1)[:, None]; p *= .5 * rng.uniform(.86, 1.02, (5200, 1)); p[:, 2] = p[:, 2] * .85 + .36; leaves_mesh("bx", p, .05, M["box"], rs, bx)
    for i in range(9): inst(bx, (2.4 + i * 1.02 + rs.uniform(-.1, .1), 11.35 + rs.uniform(-.1, .1), 0), i, rs.uniform(.9, 1.15), "bx")
    for i in range(5): inst(bx, (-10.6 + i * 1.05, 11.3, 0), i * 2, rs.uniform(.9, 1.2), "bx")
    og = hidden("ornament"); 
    for i in range(3): blades(f"o{i}", og, M["straw"], 170, .13, .95, .007, .75, rs, 5)
    p = [(-5.2 + rs.uniform(-.25, .25), y + rs.uniform(-.2, .2), 0) for y in np.arange(4.8, 10.6, .62)] + [(-2.1 + rs.uniform(-.2, .2), y, 0) for y in np.arange(7.6, 10.6, .7)]
    scatter("orn", p, rng.uniform(0, 6, len(p)), rng.uniform(.75, 1.1, len(p)), og)
    # ---- path bollards
    A["bollights"] = []
    for i, (x, y) in enumerate([(-4.65, -.6), (-2.55, 1.4), (-4.65, 3.4), (-2.55, 5.4), (-4.65, 7.4), (-2.55, 9.4)]):
        cyl("boll", .035, .5, (x, y, .25), M["black"]); cyl("bollc", .055, .02, (x, y, .56), M["black"]); cyl("bolle", .03, .05, (x, y, .525), M["bollard"])
        A["bollights"].append(light("POINT", (x, y, .47), 0, "ffc48a", .04))
    merge_static(); sign(M, A); kit(M, A, rs); sky(A)
    return A
def merge_static():
    """everything that never moves becomes one mesh: far less to synchronise per frame"""
    import bmesh
    dg = bpy.context.evaluated_depsgraph_get(); obs = [o for o in bpy.context.scene.objects if o.type == "MESH" and not any(m.type == "NODES" for m in o.modifiers)]
    bm = bmesh.new(); mats = []; tmp = []
    for o in obs:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world); idx = []
        for m in me.materials:
            if m not in mats: mats.append(m)
            idx.append(mats.index(m))
        for p in me.polygons: p.material_index = idx[p.material_index]
        bm.from_mesh(me); tmp.append(me)
    me = bpy.data.meshes.new("static"); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    for o in obs: bpy.data.objects.remove(o)
    for t in tmp: bpy.data.meshes.remove(t)
    link(bpy.data.objects.new("static", me))
def light(kind, loc, power, c="ffd2a0", size=.1, rot=(0, 0, 0), size_y=None):
    d = bpy.data.lights.new("L", kind); d.energy = power; d.color = col(c)[:3]
    if kind == "AREA":
        d.size = size
        if size_y: d.shape = "RECTANGLE"; d.size_y = size_y
    elif kind != "SUN": d.shadow_soft_size = size
    o = link(bpy.data.objects.new("L", d)); o.location = loc; o.rotation_euler = rot; return o

def house(M, A):
    Y = 12.4; A["rooms"] = []            # front face of the ground-floor glazing
    B = lambda *a, **k: box("h", *a, **k)
    B((17, 11, .4), (-.6, Y + 4.2, .1), M["stone"], .02)                              # plinth
    for i in range(3): B((3.2, .38, .13), (WALK_X, Y - 1.2 - i * .36, .23 - i * .1), M["stone"], .01)
    B((17, 9.4, .02), (-.6, Y + 4.4, .315), M["floor"])
    B((14.6, .25, 3), (-.9, Y + 8.4, 1.8), M["plaster"]); B((.25, 8.6, 3), (6.3, Y + 4.2, 1.8), M["plaster"])
    B((.16, 5.0, 3), (-1.5, Y + 5.8, 1.8), M["plaster"])                               # room divider
    # stone fin wall, coursed blocks
    r = random.Random(2)
    B((.44, 9.3, 3.1), (-8.2, Y + 3.3, 1.85), M["stone"])                              # solid core behind the coursing
    for z in range(11):
        y = Y - 1.5 + (.3 if z % 2 else 0)
        while y < Y + 8:
            L = r.choice([.6, .9, 1.2]); B((.5 + r.uniform(-.012, .012), L - .008, .272), (-8.2, y + L/2, .44 + z * .28), M["stone"], .008); y += L
    B((16.4, 10, .34), (-.6, Y + 3.8, 3.47), M["concrete"], .015)                      # floor slab
    B((15.2, 8.4, .04), (-.8, Y + 4.4, 3.27), M["plaster"])                            # ceiling
    # ground glazing
    x0, w = -7.8, 1.72
    for i in range(9):
        x = x0 + i * w
        if i < 8: B((w - .06, .02, 2.86), (x + w/2, Y, 1.82), M["glass"])
        B((.06, .12, 2.95), (x, Y, 1.8), M["black"], .004)
    B((8 * w, .12, .07), (x0 + 4 * w, Y, .36), M["black"]); B((8 * w, .12, .1), (x0 + 4 * w, Y, 3.25), M["black"])
    B((1.15, .07, 2.75), (WALK_X + .05, Y - .03, 1.75), M["cedar"], .01); cyl("h", .014, 1.3, (WALK_X + .5, Y - .11, 1.6), M["brass"])
    # upper storey: cedar box, deep reveals
    UY, UZ0, UZ1, X0, X1 = Y - 1.4, 3.64, 6.7, -3.4, 8.6
    holes = [(-2.7, .1), (1.3, 4.3), (5.4, 7.9)]; bw = .118; n = int((X1 - X0) / bw)
    for i in range(n):
        x = X0 + (i + .5) * bw; ins = any(a < x < b for a, b in holes)
        if ins: B((bw - .007, .04, .34), (x, UY, UZ0 + .17), M["cedar"]); B((bw - .007, .04, .42), (x, UY, UZ1 - .21), M["cedar"])
        else: B((bw - .007, .04, UZ1 - UZ0), (x, UY, (UZ0 + UZ1)/2), M["cedar"])
    for i in range(int(8 / bw)): B((.04, bw - .007, UZ1 - UZ0), (X0, UY + (i + .5) * bw, (UZ0 + UZ1)/2), M["cedar"])
    B((X1-X0, .1, UZ1-UZ0), (0, 99, 0), M["black"])
    prev = X0
    for a, b in holes + [(X1, X1)]: B((a - prev, .1, UZ1 - UZ0), ((a+prev)/2, UY + .08, (UZ0+UZ1)/2), M["black"]); prev = b
    B((.1, 8, UZ1-UZ0), (X0 + .08, UY + 4, (UZ0+UZ1)/2), M["black"]); B((.1, 8, UZ1-UZ0), (X1, UY + 4, (UZ0+UZ1)/2), M["plaster"]); B((X1-X0, .1, UZ1-UZ0), (2.6, UY + 5, (UZ0+UZ1)/2), M["plaster"])
    B((X1-X0+.02, 8.2, .06), (2.6, UY + 4.1, UZ0 + .0), M["floor"]); B((X1-X0-.1, 8, .05), (2.6, UY + 4.1, UZ1 - .05), M["plaster"])
    B((X1-X0+.9, 9.2, .2), (2.6, UY + 4.1, UZ1 + .1), M["black"], .01)                 # roof blade
    B((X1-X0, 1.4, .03), (2.6, UY + .72, UZ0 - .015 - .17 - .02), M["cedar"])          # soffit
    for a, b in holes:
        B((b-a, .02, UZ1-UZ0-.76), ((a+b)/2, UY + .16, (UZ0+UZ1)/2 - .04), M["glass"]); B((.05, .1, UZ1-UZ0-.76), ((a+b)/2, UY + .16, (UZ0+UZ1)/2 - .04), M["black"])
        for s, e in ((a, a + .62), (b - .62, b)): curtain(M, s, e, UY + .4, UZ0 + .06, UZ1 - .1)
        B((.06, 4.5, UZ1-UZ0), (b + .35, UY + 2.7, (UZ0+UZ1)/2), M["plaster"])
        A["rooms"].append((light("AREA", ((a+b)/2, UY + 2.3, UZ1 - .15), 0, "ffc488", 1.6), 95)); B((1.7, 1.9, .5), ((a+b)/2 + .2, UY + 3.4, UZ0 + .3), M["curtain"], .06); B((2, .1, 1.1), ((a+b)/2 + .2, UY + 4.6, UZ0 + .7), M["cedar"], .03)
        cyl("h", .15, .24, ((a+b)/2 - 1.0, UY + 4.3, UZ0 + .95), M["lamp"], r2=.11)
    # ground-floor rooms: living left, kitchen and dining right
    for s, e in ((-7.7, -7.0), (6, 6.2)): curtain(M, s, e, Y + .3, .33, 3.25)
    sofa = simple("sofa", "8c8274", .9); dark = simple("dark", "2b211a", .4)
    B((2.6, .95, .42), (-5.6, Y + 3.6, .55), sofa, .06); B((2.6, .25, .8), (-5.6, Y + 4.0, .75), sofa, .07); B((1.2, .7, .06), (-5.4, Y + 2.2, .72), M["cedar"], .01); B((1.0, .5, .3), (-5.4, Y + 2.2, .5), dark)
    for i in range(5):
        B((1.9, .34, .035), (-4.2, Y + 8.05, .9 + i * .48), M["cedar"])
        for j in range(16):
            if r.random() < .8: B((.05, .2, r.uniform(.2, .32)), (-5.05 + j * .11, Y + 8, 1.06 + i * .48), simple("bk", r.choice(["7a2e24", "2f4858", "c9b48a", "3c3c34", "a8763e", "ded6c4"]), .8))
    a = simple("art", "b8552f", .7); B((1.5, .04, 1.05), (-6.6, Y + 8.24, 1.95), a); B((.8, .05, .5), (-6.7, Y + 8.23, 2.0), simple("art2", "e6c98f", .7))
    B((2.7, 1, .06), (3.6, Y + 6.1, 1.24), M["stone"], .008); B((2.5, .8, .9), (3.6, Y + 6.1, .77), M["cedar"]); B((4.4, .6, 2.6), (3.6, Y + 7.95, 1.6), dark); B((3.0, .04, .5), (3.6, Y + 7.63, 1.5), M["stone"])
    B((2.6, 1.05, .05), (1.6, Y + 2.5, 1.06), M["cedar"], .01)
    for x in (.5, 2.7): B((.06, .8, .75), (x, Y + 2.5, .7), M["black"])
    for i in range(4):
        for s in (-1, 1): B((.45, .45, .05), (.65 + i * .63, Y + 2.5 + s * .75, .78), dark, .01); B((.45, .04, .5), (.65 + i * .63, Y + 2.5 + s * .97, 1.05), dark, .01); B((.38, .38, .44), (.65 + i * .63, Y + 2.5 + s * .75, .54), M["black"])
    for x in (.9, 1.6, 2.3): cyl("h", .012, 1.0, (x, Y + 2.5, 2.75), M["black"], 6); cyl("h", .15, .2, (x, Y + 2.5, 2.15), M["lamp"], r2=.05)
    for x in (2.8, 3.6, 4.4): cyl("h", .07, .16, (x, Y + 6.1, 2.3), M["lamp"]); cyl("h", .006, .9, (x, Y + 6.1, 2.8), M["black"], 6)
    cyl("h", .012, 1.5, (-6.95, Y + 4.1, 1.1), M["brass"], 8); cyl("h", .2, .3, (-6.95, Y + 4.1, 1.95), M["lamp"], r2=.15)
    for x in np.arange(-7, 6, 1.45):
        for yy in (1.1, 4.4): cyl("h", .045, .012, (x, Y + yy, 3.245), M["down"], 12)
    for x, w2, e in ((-4.8, 5, 260), (2.4, 6.5, 330)): A["rooms"].append((light("AREA", (x, Y + 3.8, 3.2), 0, "ffc184", w2, size_y=4), e))
    A["soffit"] = [light("SPOT", (x, UY + .7, 3.38), 0, "ffc890", .04) for x in (-2.6, -.2, 2.2, 4.6, 7)]
    for l in A["soffit"]: l.data.spot_size = 1.5; l.data.spot_blend = .8
    A["wash"] = light("SPOT", (-9.1, Y - 1.1, .15), 0, "ffc48a", .05, (0, -2.55, .3)); A["wash"].data.spot_size = 1.3; A["wash"].data.spot_blend = 1

def curtain(M, a, b, y, z0, z1):
    n = 60; v = []; f = []
    for i in range(n + 1): x = a + (b-a)*i/n; yy = y + .035 * math.sin(i * 1.05) + .012 * math.sin(i * .37); v += [(x, yy, z0), (x, yy, z1)]
    for i in range(n): f.append((2*i, 2*i+2, 2*i+3, 2*i+1))
    mesh("curtain", v, f, M["curtain"], True)

def sign(M, A):
    """4x4 post 1.9 m out of the ground and 24in in it; 36x24in panel"""
    root = A["post"] = empty("post"); W = .092
    box("p", (W, W, 2.5), (0, 0, .64), M["paint"], .005, root)
    cap = A["cap"] = empty("cap", (0, 0, 1.89), root); box("p", (.125, .125, .022), (0, 0, .011), M["paint"], .004, cap); box("p", (.108, .108, .02), (0, 0, .031), M["paint"], .003, cap)
    k = .054; mesh("p", [(-k,-k,0),(k,-k,0),(k,k,0),(-k,k,0),(0,0,.062)], [(0,1,4),(1,2,4),(2,3,4),(3,0,4),(3,2,1,0)], M["paint"]).parent = cap; cap.children[-1].location.z = .041
    arm = A["arm"] = empty("arm", (0, 0, 1.70), root); box("p", (1.16, .07, .07), (.626, 0, 0), M["paint"], .005, arm); box("p", (.02, .084, .084), (1.214, 0, 0), M["paint"], .004, arm)
    br = A["brace"] = empty("brace", (0, 0, 1.70), root); L = .34; box("p", (L, .045, .045), (.046 + .118, 0, -.035 - .118), M["paint"], .004, br, (0, -pi/4, 0))
    A["bolts"] = []
    for z in (1.685, 1.715, ): 
        b = cyl("bolt", .008, .012, (0, -W/2 - .006, z), M["brass"], 6, rot=(pi/2, 0, 0), parent=root); A["bolts"].append(b)
    sw = A["swing"] = empty("swing", (.66, 0, 1.655), root); pw, ph = .914, .61
    for x in (-.36, .36):
        for z in range(3):
            t = bpy.data.meshes.new("ring"); import bmesh
            bm = bmesh.new(); R, rr = .017, .0032
            vs = [[bm.verts.new(((R + rr*math.cos(q*pi/3))*math.cos(p*pi/8), rr*math.sin(q*pi/3), (R*1.35 + rr*math.cos(q*pi/3))*math.sin(p*pi/8))) for q in range(6)] for p in range(16)]
            for p in range(16):
                for q in range(6): bm.faces.new((vs[p][q], vs[(p+1)%16][q], vs[(p+1)%16][(q+1)%6], vs[p][(q+1)%6]))
            bm.to_mesh(t); bm.free(); t.materials.append(M["brass"]); t.shade_smooth(); o = link(bpy.data.objects.new("ring", t)); o.parent = sw; o.location = (x, 0, .012 - z * .036); o.rotation_euler.z = pi/2 * (z % 2)
    zc = -.105 - ph/2; box("p", (pw, .008, ph), (0, 0, zc), M["navy"], .002, sw)
    fr = simple("frame", "b98a45", .3, 1)
    for s in (-1, 1): box("p", (pw + .02, .02, .014), (0, 0, zc + s*(ph/2)), fr, .002, sw); box("p", (.014, .02, ph + .014), (s*pw/2, 0, zc), fr, .002, sw)
    quad("face", pw - .012, ph - .012, (0, -.0046, zc), M["panel"], parent=sw); quad("back", pw - .012, ph - .012, (0, .0046, zc), M["panel"], (pi/2, 0, pi), sw)
    for key, art in (("sold", "sold"), ("open", "open")):
        r = A[key] = empty(key, (0, 0, zc - ph/2), sw); box("p", (.76, .006, .19), (0, 0, -.135), M["navy"], .002, r); quad("f", .756, .186, (0, -.0036, -.135), M[art], parent=r)
        for x in (-.3, .3): cyl("p", .0022, .05, (x, 0, -.022), M["brass"], 6, parent=r)
    bc = A["brochure"] = empty("bro", (0, -W/2 - .03, 1.02), root); box("p", (.24, .055, .3), (0, 0, 0), M["acrylic"], .006, bc); box("p", (.21, .025, .27), (0, .005, .03), M["plaster"], .001, bc); box("p", (.26, .075, .012), (0, 0, .19), M["acrylic"], .003, bc, (.18, 0, 0))
    A["uplights"] = []; A["cans"] = []
    for x, y in ((.15, -.95), (1.15, -.95)):
        A["cans"] += [cyl("u", .022, .06, (x, y, .06), M["black"], rot=(-.5, 0, 0)), cyl("u", .005, .06, (x, y, .02), M["black"], 6)]
        l = light("SPOT", (x, y - .0, .13), 0, "ffdcb4", .02); l.data.spot_size = .95; l.data.spot_blend = .9
        l.rotation_euler = (Vector((.62, 0, 1.3)) - l.location).to_track_quat("-Z", "Y").to_euler(); A["uplights"].append(l)

def kit(M, A, rs):
    """locate flags, marking paint, laser level, spoil heap and flying soil"""
    A["flags"] = []; wire = simple("wire", "d6d8da", .4)
    for x, y, c in [(-1.15, .55, "e8b71a"), (-.62, 1.25, "e8b71a"), (-1.65, -.2, "e8b71a"), (1.0, -.75, "d9481f"), (1.55, .2, "d9481f"), (2.05, 1.15, "d9481f")]:
        f = empty("flag", (x, y, 0)); cyl("f", .0032, .5, (0, 0, .25), wire, 6, parent=f); v = []; q = []
        for i in range(9): u = i/8; w = .012 * math.sin(u * 5 + x) * u; v += [(u*.115, w, .40), (u*.115, w * .6, .49)]
        for i in range(8): q.append((2*i, 2*i+2, 2*i+3, 2*i+1))
        k = N("fl"); k.set(Base_Color=col(c), Roughness=.5); tr = k.n("BsdfTranslucent"); tr.inputs[0].default_value = col(c); mx = k.n("MixShader"); k.l(k.b.outputs[0], mx.inputs[1]); k.l(tr.outputs[0], mx.inputs[2]); k.l(mx.outputs[0], k.out.inputs[0])
        g = mesh("f", v, q, k.m, True); g.parent = f; f.rotation_euler.z = rs.uniform(-.6, .4); A["flags"].append(f)
    # sprayed locate lines and the X that marks the spot: tinted blade clumps, so the paint sits on the grass
    A["paint"] = {}
    for key, c, segs in [("yel", "f0c21c", [((-1.95,-.75), (-.3, 1.9))]), ("org", "f0561e", [((.75,-1.25), (2.35, 1.75))]), ("x", "f4f2ec", [((-.17,-.17), (.17,.17)), ((-.17,.17), (.17,-.17))])]:
        cc = hidden("pt" + key); 
        for i in range(3): blades(f"{key}{i}", cc, simple("spray" + key, c, .8), 40, .03, .066, .0044, .5, rs)
        pts = []
        for a, b in segs:
            L = math.dist(a, b); n = int(L / .011)
            for i in range(n):
                t = i / n
                if key != "x" and (t * L) % .55 > .34: continue
                pts.append((a[0] + (b[0]-a[0])*t + rs.gauss(0, .012), a[1] + (b[1]-a[1])*t + rs.gauss(0, .012), .001))
        A["paint"][key] = (scatter("paint" + key, pts, [rs.uniform(0, 6) for _ in pts], [rs.uniform(.85, 1.08) for _ in pts], cc))
    # self-levelling laser on a tripod
    t = A["laser"] = empty("laser", (-1.35, -.72, 0))
    for i in range(3):
        a = i * 2 * pi / 3 + .4; top = Vector((.03*math.cos(a), .03*math.sin(a), .98)); bot = Vector((.3*math.cos(a), .3*math.sin(a), 0)); d = top - bot
        cyl("t", .011, d.length, (top+bot)/2, M["steel"], 10, rot=d.to_track_quat("Z", "Y").to_euler(), parent=t); cyl("t", .015, d.length * .5, bot.lerp(top, .74), M["black"], 10, rot=d.to_track_quat("Z", "Y").to_euler(), parent=t)
    cyl("t", .045, .03, (0, 0, .99), M["black"], parent=t); cyl("t", .012, .12, (0, 0, 1.06), M["steel"], parent=t)
    body = empty("tb", (0, 0, 1.17), t); body.rotation_euler.z = math.atan2(.72, 1.35); box("t", (.085, .075, .115), (0, 0, 0), simple("lz", "c4a21d", .45), .012, body); box("t", (.03, .05, .06), (.036, 0, .01), M["plastic"], .006, body); cyl("t", .012, .004, (.053, 0, .01), M["laser"], rot=(0, pi/2, 0), parent=body)
    # the projected line: rides on the post's lit faces, and grazes the turf between
    d = Vector((-1.35, -.72, 0)).normalized(); A["line"] = [box("ln", (.0035, .0035, 1.86), (0, -.105, .97), M["laser"])]
    L = math.hypot(1.35, .72); g = box("ln", (L - .1, .006, .002), (-.675, -.36, .055), M["laser"], rot=(0, 0, math.atan2(.72, 1.35))); A["line"].append(g)
    # spoil
    rng = np.random.default_rng(8); n, rings = 48, 14; v = []; f = []
    for j in range(rings):
        R = .055 + .27 * j / (rings-1); h = .062 * math.exp(-((R - .145) / .062) ** 2)
        for i in range(n): a = 2*pi*i/n; k = 1 + .22*math.sin(3*a+1) + .15*math.sin(5*a) + .12*math.sin(9*a + R*30); v.append((R*math.cos(a)*(1+.08*math.sin(4*a)), R*math.sin(a)*(1+.08*math.sin(4*a)), h*k + .006*rng.normal() - .004))
    for j in range(rings-1):
        for i in range(n): f.append((j*n+i, j*n+(i+1)%n, (j+1)*n+(i+1)%n, (j+1)*n+i))
    A["mound"] = mesh("mound", v, f, M["soil"], True); A["hole"] = cyl("hole", .075, .02, (0, 0, .002), simple("void", "060403", 1), 32)
    A["clods"] = []
    for i in range(130):
        bm = bpy.data.meshes.new("clod"); s = rng.uniform(.004, .017); u = [(1,0,0),(-1,0,0),(0,1,0),(0,-1,0),(0,0,1),(0,0,-1),(.6,.6,.5),(-.6,.5,.6),(.5,-.6,.6),(-.5,-.6,.5)]
        import bmesh; b = bmesh.new(); [b.verts.new([c*s*rng.uniform(.6, 1.2) for c in q]) for q in u]; bmesh.ops.convex_hull(b, input=b.verts); b.to_mesh(bm); b.free(); bm.materials.append(M["soil"])
        o = link(bpy.data.objects.new("clod", bm)); A["clods"].append((o, rng.uniform(0, 2*pi), rng.uniform(.25, 1.15), rng.uniform(1.3, 3.1), rng.uniform(0, .45), rng.uniform(-9, 9, 3)))
    A["arrows"] = []
    for x, y, rz in ((-.8, -1.0, .22), (1.72, -.95, .12)):
        a = empty("arr", (x, y, 0)); box("a", (.6, .006, .4), (0, 0, .46), M["navy"], .002, a); quad("a", .596, .396, (0, -.0036, .46), M["arrow"], parent=a)
        for s in (-.2, .2): cyl("a", .004, .62, (s, .006, .31), M["steel"], 6, parent=a)
        a.rotation_euler.z = rz; A["arrows"].append(a)

def sky(A):
    w = bpy.data.worlds.new("w"); bpy.context.scene.world = w; w.use_nodes = True; t = w.node_tree; t.nodes.clear(); n = t.nodes.new; L = t.links.new
    tc = n("ShaderNodeTexCoord"); sp = n("ShaderNodeSeparateXYZ"); L(tc.outputs["Generated"], sp.inputs[0]); A["ramps"] = []
    def ramp():
        r = n("ShaderNodeValToRGB"); r.color_ramp.interpolation = "B_SPLINE"; L(sp.outputs[2], r.inputs[0]); return r
    def fill(r, stops):
        e = r.color_ramp.elements
        while len(e) < len(stops): e.new(.5)
        for i, (p, c) in enumerate(stops): e[i].position = p; e[i].color = col(c)
    r1, r2 = ramp(), ramp()
    fill(r1, [(0, "d98a55"), (.07, "d99a72"), (.2, "8d8aa0"), (.45, "4a6390"), (1, "25406e")]); fill(r2, [(0, "c07a58"), (.05, "96708a"), (.17, "4a5f93"), (.42, "243c6c"), (1, "142346")])
    mx = A["skymix"] = n("ShaderNodeMix"); mx.data_type = "RGBA"; L(r1.outputs[0], mx.inputs[6]); L(r2.outputs[0], mx.inputs[7])
    # long thin clouds catching the last light
    mp = n("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1.2, 1.2, 9); L(tc.outputs["Generated"], mp.inputs[0]); ns = n("ShaderNodeTexNoise"); ns.inputs["Scale"].default_value = 2.1; ns.inputs["Detail"].default_value = 7; L(mp.outputs[0], ns.inputs["Vector"])
    cr = n("ShaderNodeValToRGB"); cr.color_ramp.elements[0].position = .5; cr.color_ramp.elements[1].position = .78; cr.color_ramp.elements[1].color = (.5,.5,.5,1); L(ns.outputs[0], cr.inputs[0])
    m2 = n("ShaderNodeMix"); m2.data_type = "RGBA"; L(cr.outputs[0], m2.inputs[0]); L(mx.outputs[2], m2.inputs[6]); m2.inputs[7].default_value = col("c98d7c")
    m3 = n("ShaderNodeMix"); m3.data_type = "RGBA"; m3.inputs[0].default_value = .55; L(mx.outputs[2], m3.inputs[6]); L(m2.outputs[2], m3.inputs[7])
    bg = A["bg"] = n("ShaderNodeBackground"); L(m3.outputs[2], bg.inputs[0]); o = n("ShaderNodeOutputWorld"); L(bg.outputs[0], o.inputs[0])
    A["sun"] = light("SUN", (0, 0, 10), 0, "ffb27a"); A["sun"].data.angle = .06; A["sun"].rotation_euler = (1.33, 0, -2.2)
    A["fill"] = light("AREA", (-3, -9, 6), 0, "c3c9da", 7); A["fill"].visible_glossy = False; A["fill"].rotation_euler = (Vector((0, 1, .8)) - A["fill"].location).to_track_quat("-Z", "Y").to_euler()
