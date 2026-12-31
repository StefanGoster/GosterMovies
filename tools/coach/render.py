"""Build the fixed parts of a train compartment with Cycles (no UI or network).

Run in a fresh Blender process. Units are metres and +Y looks out of the window.
The optical opening remains transparent. Parallax, steam, lighting changes and
the controls are rendered live in the wallpaper.
"""
import argparse
import math
import random
import sys
from math import cos, sin, pi, radians, tau
from pathlib import Path

import bpy
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument('vault', type=Path)
parser.add_argument('shot', choices=['window', 'seat', 'grove'])
parser.add_argument('--samples', type=int, default=20)
parser.add_argument('--size', type=int, default=1280)
parser.add_argument('--light', choices=['sun', 'shade', 'both'], default='sun')
parser.add_argument('--out', type=Path, default=Path('scratch/coach'))
parser.add_argument('--trees', type=Path)
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
root = Path(__file__).resolve().parents[2]
vault = args.vault
dst = args.out.resolve()
dst.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
devices = bpy.context.preferences.addons['cycles'].preferences
for dtype in ('OPTIX', 'HIP', 'METAL', 'CUDA'):
    try:
        devices.compute_device_type = dtype
        devices.get_devices()
        if any(d.type == dtype for d in devices.devices):
            sc.cycles.device = 'GPU'
            for d in devices.devices:
                d.use = d.type == dtype
            break
    except (TypeError, RuntimeError):
        continue
sc.cycles.samples = args.samples
sc.cycles.use_denoising = True
sc.cycles.use_adaptive_sampling = True
sc.cycles.adaptive_threshold = .012
sc.cycles.max_bounces = 8
sc.cycles.diffuse_bounces = 4
sc.cycles.glossy_bounces = 4
sc.cycles.sample_clamp_indirect = 16
sc.render.film_transparent = True
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
sc.render.image_settings.compression = 18
sc.render.resolution_percentage = 100
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'
sc.view_settings.exposure = -.2
wide = args.shot == 'window'
sc.render.resolution_x, sc.render.resolution_y = (args.size, args.size*9//16) if wide else (args.size*9//16, args.size)
random.seed(173)
bpy.ops.object.camera_add()
cam = sc.camera = bpy.context.object
cam.data.clip_start = .005
cam.data.sensor_fit = 'VERTICAL' if args.shot == 'seat' else 'HORIZONTAL'
cam.data.sensor_width = cam.data.sensor_height = 36
cam.data.lens = 21.35 if wide else 51
cam.data.dof.use_dof = False


def orient(obj, point):
    obj.rotation_euler = (Vector(point)-obj.location).to_track_quat('-Z', 'Y').to_euler()


def rgb(color):
    if not isinstance(color, str):
        return tuple(color)
    return tuple((int(color[i:i+2], 16)/255)**2.2 for i in (0, 2, 4))


def material(name, color, rough=.42, metal=0, bump=0, scale=2100, sheen=0, coat=0, glow=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes.get('Principled BSDF')
    for tag, value in [('Base Color', (*rgb(color), 1)), ('Metallic', metal), ('Roughness', rough),
                       ('Sheen Weight', sheen), ('Coat Weight', coat),
                       ('Emission Color', (*rgb(color), 1)), ('Emission Strength', glow)]:
        b.inputs[tag].default_value = value
    if bump:
        tex = t.nodes.new('ShaderNodeTexCoord')
        n = t.nodes.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = 3
        t.links.new(tex.outputs['Object'], n.inputs['Vector'])
        height = t.nodes.new('ShaderNodeBump')
        height.inputs['Strength'].default_value = .47
        height.inputs['Distance'].default_value = bump
        t.links.new(n.outputs['Fac'], height.inputs['Height'])
        t.links.new(height.outputs['Normal'], b.inputs['Normal'])
    return m


def surface(name, slug, color, span, rough=.45, depth=.00045, rotate=(0, 0, 0), coat=0, sheen=0):
    # Local coordinates carry real-world texel scale. The end grain and broad
    # faces have separate projections, with no stretching around the corners.
    m = material(name, color, rough, coat=coat, sheen=sheen)
    t = m.node_tree
    b = t.nodes.get('Principled BSDF')
    coord = t.nodes.new('ShaderNodeTexCoord')
    mapping = t.nodes.new('ShaderNodeMapping')
    t.links.new(coord.outputs['Object'], mapping.inputs['Vector'])
    mapping.inputs['Rotation'].default_value = rotate
    mapping.inputs['Scale'].default_value = (1/span,)*3
    mapping.inputs['Location'].default_value = (.278, .563, .17)
    def texture(channel):
        if slug == 'walnut':
            suffix = {'diff':'', 'rough':'-finish', 'nor_gl':'-grain'}[channel]
            path = root/'.runtime'/'HomeMaterials'/('walnut'+suffix+'.jpg')
        else:
            path = vault/slug/'1k'/'textures'/f'{slug}_{channel}_1k.jpg'
        tex = t.nodes.new('ShaderNodeTexImage')
        tex.image = bpy.data.images.load(str(path), check_existing=True)
        if channel in ('rough', 'nor_gl'):
            tex.image.colorspace_settings.name = 'Non-Color'
        tex.projection = 'BOX'
        tex.projection_blend = .15
        t.links.new(mapping.outputs['Vector'], tex.inputs['Vector'])
        return tex.outputs['Color']
    col = texture('albedo' if slug == 'brown_leather' else 'diff')
    tint = t.nodes.new('ShaderNodeMixRGB')
    tint.blend_type = 'MULTIPLY'
    tint.inputs[0].default_value = 1
    tint.inputs[2].default_value = (*rgb(color), 1)
    t.links.new(col, tint.inputs[1])
    t.links.new(tint.outputs[0], b.inputs['Base Color'])
    polish = t.nodes.new('ShaderNodeMapRange')
    polish.inputs['To Min'].default_value = max(.05, rough-.18)
    polish.inputs['To Max'].default_value = rough+.13
    t.links.new(texture('rough'), polish.inputs[0])
    t.links.new(polish.outputs[0], b.inputs['Roughness'])
    if depth:
        # A box projection has no single tangent basis. Use the actual
        # material's relief as a height field across the bevels too.
        h = t.nodes.new('ShaderNodeBump')
        h.inputs['Strength'].default_value = .52
        h.inputs['Distance'].default_value = depth
        t.links.new(col, h.inputs['Height'])
        t.links.new(h.outputs['Normal'], b.inputs['Normal'])
    return m


def finish(o, name, m=None, bevel=0, smooth=False):
    o.name = name
    if m:
        o.data.materials.append(m)
    if bevel:
        mod = o.modifiers.new('Rolled edge', 'BEVEL')
        mod.width, mod.segments, mod.harden_normals = bevel, 6, True
        mod.limit_method = 'ANGLE'
        mod.angle_limit = .58
        w = o.modifiers.new('Surface normals', 'WEIGHTED_NORMAL')
        w.keep_sharp = True
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def box(name, center, size, m, bevel=0, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    o = bpy.context.object
    o.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.rotation_euler = rot
    return finish(o, name, m, bevel)


def cyl(name, center, r, length, m, bevel=0, rot=(0, 0, 0), count=80):
    bpy.ops.mesh.primitive_cylinder_add(vertices=count, radius=r, depth=length, location=center, rotation=rot)
    return finish(bpy.context.object, name, m, bevel, True)


def mesh(name, verts, faces, m, bevel=0, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    o = bpy.data.objects.new(name, data)
    sc.collection.objects.link(o)
    return finish(o, name, m, bevel, smooth)


def stroke(name, path, r, m, loop=False):
    c = bpy.data.curves.new(name, 'CURVE')
    c.dimensions = '3D'
    c.resolution_u = 16
    c.bevel_depth = r
    c.bevel_resolution = 5
    c.use_fill_caps = True
    spl = c.splines.new('POLY')
    spl.points.add(len(path)-1)
    for p, pt in zip(spl.points, path):
        p.co = (*pt, 1)
    spl.use_cyclic_u = loop
    obj = bpy.data.objects.new(name, c)
    sc.collection.objects.link(obj)
    return finish(obj, name, m)


def lathe(name, center, profile, m, steps=128):
    verts = [(r*cos(i*tau/steps), r*sin(i*tau/steps), z) for r, z in profile for i in range(steps)]
    faces = [(j*steps+i, j*steps+(i+1)%steps, (j+1)*steps+(i+1)%steps, (j+1)*steps+i)
             for j in range(len(profile)-1) for i in range(steps)]
    o = mesh(name, verts, faces, m)
    o.location = center
    return o


def rounded(w, h, r, steps=40):
    return [(sx*(w*.5-r)+r*cos(t), sy*(h*.5-r)+r*sin(t))
            for i, (sx, sy) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)])
            for t in [(i+j/steps)*pi*.5 for j in range(steps+1)]]


def ring(name, center, w, h, r, profile, m):
    # Sweep the actual cross section of the rail, seal or surround.
    verts = [(center[0]+x, center[1]+y, center[2]+z) for d, y in profile
             for x, z in rounded(w+d*2, h+d*2, r+d)]
    n = len(verts)//len(profile)
    faces = [(i*n+j, i*n+(j+1)%n, (i+1)*n+(j+1)%n, (i+1)*n+j)
             for i in range(len(profile)-1) for j in range(n)]
    return mesh(name, verts, faces, m)


def model(slug, at, yaw=0, drop=(), include=None):
    before = set(sc.objects)
    bpy.ops.import_scene.gltf(filepath=str(vault/slug/'1k'/f'{slug}_1k.gltf'))
    group = [o for o in sc.objects if o not in before and o.type == 'MESH']
    keep = []
    for o in group:
        if any(s in o.name for s in drop) or (include and include not in o.name):
            bpy.data.objects.remove(o, do_unlink=True)
        else:
            keep.append(o)
    points = [o.matrix_world @ v.co for o in keep for v in o.data.vertices]
    lo = Vector([min(v[i] for v in points) for i in range(3)])
    hi = Vector([max(v[i] for v in points) for i in range(3)])
    pivot = Vector(((lo.x+hi.x)/2, (lo.y+hi.y)/2, lo.z))
    print('FOOTPRINT', slug, tuple(round(x, 4) for x in hi-lo))
    g = bpy.data.objects.new(slug+' origin', None)
    sc.collection.objects.link(g)
    for o in keep:
        origin = o.matrix_world.copy()
        o.parent = g
        o.matrix_basis = origin
        o.location -= pivot
    g.location = at
    g.rotation_euler.z = yaw
    return hi.z-lo.z


def light(name, kind, pos, target, power, color, size, span=None):
    data = bpy.data.lights.new(name, kind)
    data.energy = power
    data.color = rgb(color)
    if kind == 'AREA':
        data.size = size
        if not wide:
            data.specular_factor = .3
        if span:
            data.shape, data.size_y = 'RECTANGLE', span
    if kind == 'SUN':
        data.angle = radians(size)
    o = bpy.data.objects.new(name, data)
    o.location = pos
    sc.collection.objects.link(o)
    orient(o, target)
    return o


brass = material('Brushed champagne', 'daa862', .255, .92, .000022, 4000)
bright = material('Nickel', 'd1c8b8', .18, .96, .000012, 5350)
black = material('Graphite rubber', '191615', .55, .04, .00008)
bronze = material('Burnished bronze', '815c37', .34, .86, .000036)
cream = material('Ivory porcelain', 'efdfbe', .19, .02, .000023, coat=.42)
leather = surface('Oxblood leather', 'brown_leather', (.9, .52, .345), .36, .38, .003, coat=.12)
timber = surface('Satin veneer', 'walnut', (.57, .39, .294), .88, .435, .005, coat=.2)
tabletop = surface('Oiled walnut', 'walnut', (.56, .385, .27), .513, .49, .007, rotate=(0, 0, pi*.5), coat=.042)

def cup(x, y, z):
    coffee = material('Espresso', '241105', .115, .02, .00003, coat=.15)
    gilt = material('Gilt edge', 'e6ab53', .23, .8)
    crema = material('Crema', 'ab6332', .36, bump=.00018, scale=4500)
    lathe('Saucer', (x, y, z), [(.00001, .002), (.034, 0), (.039, .0004), (.055, .004),
          (.071, .012), (.073, .0155), (.072, .017), (.067, .017), (.049, .009),
          (.036, .005), (.033, .0043), (.0001, .0043)], cream)
    profile = [(.001, .005), (.024, .0043), (.027, .005), (.027, .008), (.034, .011),
               (.037, .015), (.04, .022), (.042, .036), (.043, .061), (.0445, .07),
               (.044, .072), (.043, .0727), (.0415, .0727), (.0405, .072), (.039, .068),
               (.0375, .037), (.035, .025), (.03, .017), (.001, .016)]
    lathe('Cup', (x, y, z), profile, cream)
    lathe('Lip', (x, y, z), [(.04441, .068), (.04458, .0693)], gilt)
    cyl('Coffee', (x, y, z+.056), .0386, .008, coffee)
    lathe('Coffee edge', (x, y, z), [(.034, .06003), (.0386, .0609)], crema)
    for i in range(52):
        a, r = random.random()*tau, random.uniform(.030, .036)
        cyl('Bubble', (x+r*cos(a), y+r*sin(a), z+.0602), random.uniform(.0001, .0009), .00014, crema, count=10)
    angle = .17
    handle = [(.042+.024*cos(a), .038+.018*sin(a)) for a in [-2+i*4/60 for i in range(61)]]
    stroke('Handle', [(x+cos(angle)*r, y+sin(angle)*r, z+h) for r, h in handle], .0051, cream)
    p = bpy_extras.object_utils.world_to_camera_view(sc, cam, Vector((x, y, z+.06)))
    print('STEAM', tuple(p))


def ticket(x, y, z):
    # Printed ticket, perforated stub and a small landscape engraving.
    paper = material('Rag paper', 'd7bc8d', .72, bump=.00006)
    red = material('Vermilion', '932a16', .67)
    indigo = material('Soot ink', '3a2c23', .64)
    a = radians(17)
    def pos(u, v, w):
        return x+u*cos(a)-v*sin(a), y+u*sin(a)+v*cos(a), z+w
    def line(u, v, w, h, m=indigo):
        box('Print', pos(u, v, .00102), (w, h, .000022), m, rot=(0, 0, a))
    box('Sleeper ticket', pos(0, 0, .0005), (.154, .066, .001), paper, .00036, (0, 0, a))
    for v in (-.028, .028):
        line(0, v, .147, .0007)
    line(-.056, .022, .031, .005, red)
    line(.058, .022, .025, .005, red)
    for i in range(34):
        line(.046+i*.0007, -.018, random.uniform(.00014, .00057), .014)
    for i in range(16):
        line(.039, -.029+i*.0038, .00041, .0017)
    cyl('Ink sun', pos(.012, .011, .00102), .0105, .000012, red)
    for j in range(8):
        path = [pos(-.072+i*.001, -.008-.0015*j+.015*math.exp(-((i-65)/13)**2)
                    +.003*sin(i*.11)+.0005*sin(i*.87+j/3), .001061) for i in range(105)]
        stroke('Engraving', path, .00034, indigo)
    for i in range(13):
        line(-.069+.008*i, -.023, .006, .0017)
    for i in range(3):
        line(.056, .01-.003*i, .024, .001)


def carriage():
    cam.location = (.031, -1.111, 1.284)
    orient(cam, (.071, 0, 1.146))
    z, cx = 1.297, .086
    w, h, r = 1.594, .804, .125
    pos = (cx, 0, z)
    ring('Cabin wall', pos, w, h, r, [(.9, -.057), (.068, -.057), (.065, -.056), (.063, -.05)], timber)
    ring('Edge inlay', pos, w, h, r, [(.063, -.053), (.062, -.059), (.059, -.061),
         (.057, -.06), (.054, -.057)], brass)
    ring('Window recess', pos, w, h, r, [(.055, -.057), (.052, -.057), (.046, -.055),
         (.036, -.048), (.024, -.028), (.015, -.018), (.012, -.005), (.012, .012)], bronze)
    ring('Retainer', pos, w, h, r, [(.012, -.006), (.009, -.004), (.007, -.003), (.006, .012)], bright)
    ring('Weather seal', pos, w, h, r, [(.007, .002), (.002, .003), (0, .007), (0, .023)], black)
    for sign in (-1, 1):
        x = cx+sign*(w/2+.083)
        for i in range(5):
            zz = z-.32+i*.16
            cyl('Escutcheon', (x, -.058, zz), .005, .002, bronze, .0006, (pi/2, 0, 0))
            box('Slot', (x, -.059, zz), (.0058, .0004, .0008), black, rot=(0, i*.312, 0))
    box('Inlaid rail', (cx, -.058, .868), (1.76, .006, .004), brass, .0018)
    # Body panels outside the crop are necessary for bounced light and reflections.
    box('Roof', (0, -.91, 1.976), (3.24, 1.935, .034), cream)
    box('Floor', (0, -1, .005), (3.1, 2.05, .02), timber)
    box('Back wall', (0, -1.61, 1), (3.1, .044, 2.02), timber)
    for sign in (-1, 1):
        x = sign*.86+cx
        for i in range(10):
            box('Tuck and roll', (x, -.204-i*.091, 1.04), (.143, .094, .87), leather, .046)
        box('Seat crown', (x, -.63, 1.421), (.155, .952, .213), leather, .069)
        box('Seat base', (x*.93, -.63, .52), (.5, .988, .19), leather, .053)
    # Fold-down table is fixed against the wall, clear of both seat backs.
    zt = .858
    box('Table', (.258, -.331, zt-.024), (.958, .534, .048), tabletop, .023)
    box('Table apron', (.258, -.331, zt-.054), (.905, .51, .012), bronze, .005)
    size = model('binder_notebook', (.42, -.302, zt), -.296, include='closed')
    model('Camera_01', (.42, -.302, zt+size), -.46, drop=['strap'])
    cup(.187, -.246, zt)
    ticket(-.009, -.334, zt)
    # Curtain is gathered with a tie. Warp and weft come from a real cotton scan.
    fabric = surface('Twill', 'waffle_pique_cotton', (.297, .145, .063), .247, .805, .004, sheen=.063)
    verts, faces = [], []
    rows, cols = 192, 184
    for i in range(rows+1):
        u = i/rows
        gather = 1-math.exp(-((u-.32)*6)**2)
        for j in range(cols+1):
            v = j/cols
            wave = tau*(v*5.93+sin(u*6+v*10)*.082+sin(v*10)*.059+.03*sin(u*26+v*5)*(1-gather))
            verts.append((-.713+(.136+.102*gather)*v+.009*sin(u*9), -.135+(.018+.016*gather+.006*cos(v*8))*sin(wave),
                          .748+u*1.133+.008*cos(wave)*(1-u)))
            p = i*(cols+1)+j
            if i and j:
                faces.append((p-cols-2, p-cols-1, p, p-1))
    mesh('Pleated curtain', verts, faces, fabric)
    box('Curtain strap', (-.652, -.174, 1.113), (.161, .026, .061), leather, .009, (0, -.08, 0))
    for z in (1.094, 1.134):
        stroke('Strap seam', [(-.724, -.188, z-.006), (-.578, -.188, z+.006)], .00075, brass)
    cyl('Brass fastener', (-.593, -.189, 1.116), .0115, .005, brass, .002, (pi/2, 0, 0))
    sc.world = bpy.data.worlds.new('Exterior')
    sc.world.color = (.75, .64, .54)
    light('Camera bounce', 'AREA', (.6, -.99, 1.12), (.38, -.2, .99), 4, 'ffdbbc', .325, .65)
    light('Bounce', 'AREA', (-.68, -1.3, 1.71), (.1, -.1, 1), 39, 'ffedca', 1.9, .4)
    return light('Last light', 'SUN', (.365, 1, .198), (0, 0, 0), 19, 'ffca83', 2.48)


import bpy_extras.object_utils

def bezier(path, steps=36):
    for k in range(0, len(path)-3, 3):
        for j in range(steps):
            t = j/steps
            u = 1.-t
            yield tuple(sum(w*p[i] for w,p in zip((u*u*u, 3*u*u*t, 3*u*t*t, t*t*t), path[k:k+4])) for i in range(3))
    yield path[-1]


def bud(x, y, angle, end, cord, plastic, grille):
    def q(u, v, w):
        return x+u*cos(angle)-v*sin(angle), y+u*sin(angle)+v*cos(angle), w
    body = bpy.data.objects.new('Earpiece', None)
    sc.collection.objects.link(body)
    body.location = q(0, 0, .00556)
    body.rotation_euler = (.13, -.16, angle)
    def attach(o):
        o.parent = body
    # Slightly convex perforated diaphragm and injection moulded housing.
    attach(lathe('Shell', (0,0,0), [(.001,-.0048),(.003,-.0047),(.0056,-.003),
        (.0071,-.0016),(.00765,-.0002),(.0078,.001),(.00777,.002),(.0075,.0029),
        (.007,.00325),(.0066,.0033),(.0063,.0031),(.0059,.0027)], plastic))
    attach(cyl('Cushion', (0,0,.0026), .00635, .00069, grille, .00021))
    attach(cyl('Membrane', (0,0,.00295), .00595, .00038, bright, .00011))
    v, f = [], []
    for j in range(-9, 10):
        for k in range(-9, 10):
            a,b = (k+.5*(j%2))*.00061,j*.00055
            if a*a+b*b>.00568**2:
                continue
            n = len(v)
            v.extend([(a+.000217*cos(m*tau/10), b+.000217*sin(m*tau/10), .003151) for m in range(10)])
            f.append(tuple(range(n,n+10)))
    attach(mesh('Acoustic ports', v, f, grille, 0, False))
    attach(cyl('Stem', (0,-.0131,-.002), .002, .022, plastic, .0005, (pi/2,0,0)))
    attach(cyl('Vent', (0,-.019,-.002), .002014, .00057, grille, 0, (pi/2,0,0)))
    attach(cyl('Flex relief', (0,-.026,-.002), .00134, .005, cord, .00045, (pi/2,0,0)))
    tail = list(bezier([q(0,-.028,.00075), q(0,-.032,.00071), end[0], end[1]]))
    def follow(u,v):
        # A soft bend over the lip of the leather. The wire clears the
        # stitching, then lands on the tabletop beyond the rounded edge.
        local = v*cos(.092) - u*sin(.092)
        t = max(0., min(1., (-local-.08935)/.011))
        return (u,v,.000805-.007*t*t*(3.-2.*t))
    stroke('Bifurcated cable', [follow(u,v) for u,v,_ in tail], .00061, cord)


def seat():
    # Map the 200 mm field exactly to the six-unit camera on the desktop.
    cam.data.lens = 54
    cam.location = (0, 0, .30)
    cam.rotation_euler = (0, 0, 0)
    cover = surface('Saddle leather','brown_leather',(.414,.262,.185), .196,.589,.0033,coat=.0)
    liner = surface('Lining','denim_fabric',(.164,.12,.061), .152,.68,.00044)
    wax = material('Waxed linen', 'b28153', .76, bump=.000075)
    plastic = material('Pearl resin', 'ede9df', .234, .064, coat=.38)
    cord = material('Warm silicone', 'e5e0d4', .487, .04, bump=.000011)
    grille = material('Speaker grille', '25201e', .64, .21)
    box('Fold out table', (0, 0, -.022), (.36,.42,.03), timber, .01)
    alpha = .092
    def leatherPoint(a,b,z):
        return a*cos(alpha)-b*sin(alpha), a*sin(alpha)+b*cos(alpha), z
    box('Lining', (0,0,-.0051),(.124,.179,.0038),liner,.00173,(0,0,alpha))
    box('Travel wallet', (0,0,-.0016),(.124,.179,.0032),cover,.0015,(0,0,alpha))
    stitch = rounded(.1165,.171,.005,8)
    for a,b in zip(stitch,stitch[1:]+stitch[:1]):
        count=max(1,round(math.hypot(b[0]-a[0],b[1]-a[1])/.00283))
        for j in range(count):
            def along(t,k):
                return leatherPoint(*(aa+(bb-aa)*(j+t)/count for aa,bb in zip(a,b)), k)
            path = [along(.0,-.00017), along(.135,.000081), along(.79,.000081), along(.94,-.00017)]
            stroke('Stitch',list(bezier(path,9)),.000158,wax)
    # Receiver-only body for bounced light. The actual anodised player,
    # optical LCD and controls are separate live geometry.
    proxy=box('Player shadow',(-.005,-.0195,.0064),(.06178,.1036,.0128),bright,.0059,(0,0,.066))
    proxy.visible_camera=False
    # The cable begins at the plug, and exits to the right for its full
    # length before both branches return from out of frame below the case.
    k=.02543
    start=(-.005+k*(.804*cos(.066)-2.547*sin(.066)),
           -.0195+k*(.804*sin(.066)+2.547*cos(.066)),.00666-.04*k)
    path=[start,(start[0]-.00013,.0546,.00562),(.029,.053,.00126),(.034,.039,.000843),
          (.039,.025,.00084),(.026,.006,.00088),(.0355,-.0046,.0012),
          (.042,-.013,.00122),(.057,-.008,.001),(.071,-.012,-.002)]
    stroke('Earphone cord',list(bezier(path)),.000739,cord)
    bud(.041,-.029,-.28,[(.017,-.089,.00141),(.018,-.117,-.011)],cord,plastic,grille)
    bud(.0444,-.057,.114,[(.051,-.094,.0007),(.042,-.123,-.004)],cord,plastic,grille)
    # The flip clock and its escapement are rendered in real time.
    sc.world=bpy.data.worlds.new('Window light')
    sc.world.color=(.47,.393,.355)
    light('Plaster return','AREA',(-.154,-.185,.34),(0,0,0),.514,'ffeadd',.245,.172)
    light('Carriage window','AREA',(.163,.083,.25),(0,0,0),.8,'ffe2bc',.237,.34)
    light('Metallic glint','AREA',(-.16,.093,.044),(0,0,0),.25,'fff4d9',.02,.24)
    return light('Passing sun','SUN',(.82,.41,.673),(0,0,0),4.2,'ffcb91',7.2)


def grove():
    # Eight views of real, three-dimensional branch networks seen against
    # the sunset. Terrain and each tree's position remain live geometry.
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 4.0
    sc.render.resolution_x = args.size
    sc.render.resolution_y = args.size * 3 // 4
    cam.location = (0, -5, 0)
    orient(cam, (0, 0, 0))
    sc.world = bpy.data.worlds.new('Sunset')
    sc.world.color = (.66, .627, .571)
    global vault
    vault = (args.trees or args.vault).resolve()
    for row, name in enumerate(['fir_sapling_medium', 'tree_small_02']):
        model(name, (0, 0, 0))
        container = sc.objects[name+' origin']
        bpy.context.view_layer.update()
        children = sorted(container.children, key=lambda n: n.name)
        for i in range(4):
            o = children[i % len(children)]
            pose = .217+i*1.53
            instance = o.copy()
            instance.parent = None
            sc.collection.objects.link(instance)
            instance.matrix_world = o.matrix_world.copy()
            instance.location = (0, 0, 0)
            instance.rotation_euler.z += pose
            bpy.context.view_layer.update()
            vertices = [instance.matrix_world @ v.co for v in instance.data.vertices]
            lo = Vector([min(p[j] for p in vertices) for j in range(3)])
            hi = Vector([max(p[j] for p in vertices) for j in range(3)])
            scale = Vector((.944/(hi.x-lo.x), .944/(hi.x-lo.x), 1.445/(hi.z-lo.z)))
            pivot = Vector(((lo.x+hi.x)/2, (lo.y+hi.y)/2, lo.z))
            instance.scale = tuple(a*b for a,b in zip(instance.scale,scale))
            instance.location = Vector((-1.5+i, 0, .023-row*1.5))-Vector(tuple(a*b for a,b in zip(pivot,scale)))
            print('GROVE', name, i, round((hi.x-lo.x)/(hi.z-lo.z), 3))
        for o in list(container.children):
            o.hide_render = True
    light('Bounce', 'AREA', (-1, -2, 2.8), (0, 0, 0), 95, 'fff7e6', 4)
    return light('Sun', 'SUN', (1.6, 1, 1.6), (0, 0, 0), 10, 'ffe2b4', 4.5)


sun = carriage() if wide else (grove() if args.shot == 'grove' else seat())
sc.view_layers[0].use_pass_combined = True
bpy.context.view_layer.update()
print('FOV', cam.data.lens, cam.data.angle*180/pi)
for light_pass in (['sun', 'shade'] if args.light == 'both' else [args.light]):
    sun.hide_render = light_pass == 'shade'
    sc.render.filepath = str(dst/f'{args.shot}-{light_pass}.png')
    bpy.ops.render.render(write_still=True)
