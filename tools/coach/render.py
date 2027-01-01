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
import bpy_extras.object_utils
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument('vault', type=Path)
parser.add_argument('shot', choices=['window', 'table', 'seat', 'grove', 'linen', 'salon', 'ledge'])
parser.add_argument('--samples', type=int, default=20)
parser.add_argument('--size', type=int, default=1280)
parser.add_argument('--light', choices=['sun', 'shade', 'both', 'reverse'], default='sun')
parser.add_argument('--out', type=Path, default=Path('scratch/coach'))
parser.add_argument('--trees', type=Path)
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
root = Path(__file__).resolve().parents[2]
vault = args.vault.resolve()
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
wide = args.shot in ('window', 'table', 'linen', 'salon')
sc.render.resolution_x, sc.render.resolution_y = (args.size, args.size*9//16) if wide else (args.size*9//16, args.size)
random.seed(173)
bpy.ops.object.camera_add()
cam = sc.camera = bpy.context.object
cam.data.clip_start = .005
cam.data.sensor_fit = 'VERTICAL' if args.shot in ('seat','ledge') else 'HORIZONTAL'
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


def surface(name, slug, color, span, rough=.45, depth=.00045, rotate=(0, 0, 0), coat=0, sheen=0, swept=False):
    # Local coordinates carry real-world texel scale. The end grain and broad
    # faces have separate projections, with no stretching around the corners.
    m = material(name, color, rough, coat=coat, sheen=sheen)
    t = m.node_tree
    b = t.nodes.get('Principled BSDF')
    coord = t.nodes.new('ShaderNodeTexCoord')
    mapping = t.nodes.new('ShaderNodeMapping')
    t.links.new(coord.outputs['UV' if swept else 'Object'], mapping.inputs['Vector'])
    mapping.inputs['Rotation'].default_value = rotate
    mapping.inputs['Scale'].default_value = (1/span,)*3
    mapping.inputs['Location'].default_value = (.278, .563, .17)
    def texture(channel):
        if slug == 'cabinet':
            path = vault/'black_walnut_veneer_02'/'4k'/'textures'/f'black_walnut_veneer_02_{channel}_4k.jpg'
        elif slug == 'walnut':
            suffix = {'diff':'', 'rough':'-finish', 'nor_gl':'-grain'}[channel]
            path = root/'.runtime'/'HomeMaterials'/('walnut'+suffix+'.jpg')
        else:
            path = vault/slug/'1k'/'textures'/f'{slug}_{channel}_1k.jpg'
        tex = t.nodes.new('ShaderNodeTexImage')
        tex.image = bpy.data.images.load(str(path), check_existing=True)
        if channel in ('rough', 'nor_gl'):
            tex.image.colorspace_settings.name = 'Non-Color'
        tex.projection = 'FLAT' if swept else 'BOX'
        tex.projection_blend = .15
        t.links.new(mapping.outputs['Vector'], tex.inputs['Vector'])
        return tex.outputs['Color']
    col = texture('albedo' if slug == 'brown_leather' else 'diff')
    if slug=='waffle_pique_cotton':
        # Use the weave, then dye the stock unbleached flax.
        fabric=t.nodes.new('ShaderNodeRGBToBW')
        t.links.new(col,fabric.inputs[0])
        col=fabric.outputs[0]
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
    obj = mesh(name, verts, faces, m)
    # The veneer follows the perimeter like a bent lamination. Split the
    # UV seam on the unseen upper edge, never at a visible corner.
    uv = obj.data.uv_layers.new(name='Grain along rail')
    path = verts[:n]+[verts[0]]
    offset, arc = [0.0], [0.0]
    for a,b in zip(path,path[1:]):
        arc.append(arc[-1]+math.dist(a,b))
    for a,b in zip(profile,profile[1:]):
        offset.append(offset[-1]+math.dist(a,b))
    for f in obj.data.polygons:
        j = f.index % n
        for index,vi in zip(f.loop_indices,f.vertices):
            row, col = divmod(vi,n)
            uv.data[index].uv = (arc[n if col==0 and j==n-1 else col], offset[row])
    return obj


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
timber = surface('Satin veneer', 'cabinet', (.503, .396, .288), 1.18, .539, .0021, coat=.089)
sill = surface('Burr walnut return', 'cabinet', (.375, .248, .156), 1.02, .49, .00156, coat=.082, swept=True)
tabletop = surface('Oiled walnut', 'cabinet', (.566, .409, .289), .953, .594, .0021,
                   rotate=(0, 0, pi*.5+.057), coat=.013)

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
    # Two-colour letterpress souvenir. The cut edge, clip punch and torn
    # perforations are physical holes, so their shadows read at desk scale.
    paper = material('Pressed pulp', 'ebd5a6', .83, bump=.000095, scale=2770)
    red = material('Oxide ink', '9b301d', .76)
    ink = material('Blue-black ink', '302924', .79)
    a = radians(13)
    def pos(u,v,w):
        return x+u*cos(a)-v*sin(a), y+u*sin(a)+v*cos(a), z+w
    edge = [(-.092,-.037),(.043,-.037),(.045,-.035),(.047,-.037),(.092,-.037)]
    edge += [(.092-.004*cos(pi*k/20),.004*sin(pi*k/20)) for k in range(-10,11)]
    edge += [(.092,.037),(.047,.037),(.045,.035),(.043,.037),(-.092,.037)]
    edge += [(-.092+.004*cos(pi*k/20),-.004*sin(pi*k/20)) for k in range(-10,11)]
    data = bpy.data.curves.new('Coupon stock','CURVE')
    data.dimensions='2D'
    data.fill_mode='BOTH'
    data.extrude=.00034
    def cut(coords):
        path = data.splines.new('POLY')
        path.points.add(len(coords)-1)
        for p,(px,py) in zip(path.points,coords):
            p.co=(px,py,0,1)
        path.use_cyclic_u=True
    cut(edge)
    cut([(.073+.0036*cos(i*tau/40),.019+.0036*sin(i*tau/40)) for i in range(40)])
    for i in range(22):
        t=-.0315+i*.003
        cut([(.04463,t),(.04537,t),(.04537,t+.00138),(.04463,t+.00138)])
    obj=bpy.data.objects.new('Paper coupon',data)
    sc.collection.objects.link(obj)
    obj.location=pos(0,0,.00034)
    obj.rotation_euler.z=a
    finish(obj,'Perforated stock',paper)
    def line(u,v,w,h,m=ink):
        box('Rule',pos(u,v,.000689),(w,h,.000012),m,rot=(0,0,a))
    def stamp(text,u,v,width,height,m=ink,tilt=0):
        font=bpy.data.curves.new('Ink','FONT')
        font.body=text
        font.align_x=font.align_y='CENTER'
        font.space_character=1.08
        label=bpy.data.objects.new('Letterpress',font)
        sc.collection.objects.link(label)
        bpy.context.view_layer.update()
        label.scale=(width/label.dimensions.x,height/label.dimensions.y,.001)
        label.location=pos(u,v,.000713)
        label.rotation_euler.z=a+tilt
        finish(label,'Type',m)
    for u,w in [(-.023,.126),(.066,.038)]:
        for d in (-1,1):
            line(u,.032*d,w,.0012)
            line(u,.0299*d,w,.00031)
            line(u+(w/2)*d,0,.00063,.064)
    line(-.023,.022,.126,.0004)
    line(-.023,-.012,.126,.00054)
    stamp('S C E N I C    R A I L W A Y',-.023,.026,.079,.0048,red)
    stamp('OBSERVATION',-.023,.0057,.116,.019)
    stamp('ONE WAY',-.063,-.0208,.038,.008,red)
    stamp('CAR  02',-.018,-.0208,.034,.008)
    stamp('SEAT  8',.02,-.0208,.032,.008)
    line(-.041,-.021,.00052,.017)
    line(.001,-.021,.00052,.017)
    stamp('02',.059,.017,.018,.013,red)
    line(.066,.006,.037,.00059)
    stamp('8',.066,-.006,.017,.019)
    line(.066,-.018,.037,.00059)
    stamp('SOUVENIR',.066,-.024,.033,.0057,red)
    # Slightly imperfect conductor's cancellation.
    for r in (.0124,.0104):
        stroke('Circular ink', [pos(.031+r*cos(tau*i/80),.017+r*sin(tau*i/80),.000781)
               for i in range(80)],.000212,red,True)
    stamp('DEC',.031,.017,.015,.0056,red,.33)


def carriage():
    cam.location = (.031, -1.111, 1.284)
    orient(cam, (.071, 0, 1.146))
    z, cx = 1.297, .086
    w, h, r = 1.594, .804, .125
    pos = (cx, 0, z)
    ring('Cabin wall', pos, w, h, r, [(.9, -.057), (.068, -.057), (.065, -.056), (.063, -.05)], timber)
    ring('Edge inlay', pos, w, h, r, [(.063, -.053), (.062, -.059), (.059, -.061),
         (.057, -.06), (.054, -.057)], brass)
    # All raised trim follows the same opening, including the four corners.
    ring('Window recess', pos, w, h, r, [(.055, -.057), (.052, -.057), (.049, -.0568),
         (.046, -.0558), (.041, -.053), (.037, -.049), (.033, -.043), (.025, -.026),
         (.022, -.021), (.018, -.018), (.014, -.017), (.012, -.016), (.012, .012)], sill)
    ring('Retainer', pos, w, h, r, [(.012, -.016), (.0115, -.0165), (.009, -.0165),
         (.007, -.0155), (.0065, -.0145), (.006, .012)], bright)
    ring('Weather seal', pos, w, h, r, [(.007, .002), (.002, .003), (0, .007), (0, .023)], black)
    for sign in (-1, 1):
        x = cx+sign*(w/2+.083)
        for i in range(5):
            zz = z-.32+i*.16
            cyl('Escutcheon', (x, -.058, zz), .005, .002, bronze, .0006, (pi/2, 0, 0))
            box('Slot', (x, -.059, zz), (.0058, .0004, .0008), black, rot=(0, i*.312, 0))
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
    # The metal base sits on timber. Using the notebook's maximum height
    # here left a visible air gap below the rangefinder's actual feet.
    props = set(sc.objects)
    model('Camera_01', (.447, -.323, zt), -1.03, drop=['strap'])
    bpy.context.view_layer.update()
    camera = sc.objects['Camera_01 origin']
    # The source glass has full transmission but the model lacks a dark
    # image chamber. Retain a coated reflection without seeing the table.
    lens = bpy.data.materials['Camera_01_lens'].node_tree.nodes.get('Principled BSDF')
    lens.inputs['Base Color'].default_value=(.004, .009, .008, 1)
    lens.inputs['Transmission Weight'].default_value=.136
    lens.inputs['Roughness'].default_value=.088
    lens.inputs['Coat Weight'].default_value=.196
    base = [o.matrix_world @ v.co for o in camera.children for v in o.data.vertices]
    assert abs(min(p.z for p in base)-zt) < .00005
    assert all(.30 < p.x < .596 and -.47 < p.y < -.172 for p in base)
    cup(.187, -.246, zt)
    ticket(-.012, -.346, zt)
    if args.shot == 'table':
        # Same camera, seed, and illumination as the full fallback.
        # The small lower crop holds only the empty tabletop and wood.
        for item in set(sc.objects)-props:
            item.hide_render = True
        sc.render.use_border = sc.render.use_crop_to_border = True
        sc.render.border_min_x, sc.render.border_max_x = .3125, .96875
        sc.render.border_min_y, sc.render.border_max_y = 0, .25
    # The free-hanging textile is drawn separately over the open reveal.
    sc.world = bpy.data.worlds.new('Exterior')
    sc.world.color = (.75, .64, .54)
    light('Camera bounce', 'AREA', (.635, -.85, 1.23), (.45, -.31, .938), 9.7, 'fff0d7', .525, .65)
    light('Window opposite', 'AREA', (-.64, -.81, 1.24), (.45, -.323, .908), 21.2, 'ffefdc', .29, .71)
    light('Bounce', 'AREA', (-.68, -1.3, 1.71), (.1, -.1, 1), 39, 'ffedca', 1.9, .4)
    return light('Last light', 'SUN', (-.301 if args.light=='reverse' else .326, 1, .218), (0, 0, 0), 17.7, 'ffcb90', 5.15)


def ledge():
    # The live devices and the Cycles set share the same camera at z=3.
    # One unit is half the screen height at the iPod, 18 cm. +Z in the
    # renderer points into the cabin. Blender uses Z for up instead.
    u = .18
    cam.data.lens = 54
    cam.location = (0, -3*u, 0)
    orient(cam, (0, 0, 0))
    def at(x,y,z):
        return x*u,-z*u,y*u
    def plank(label,x,y,z,w,h,d,finish,r=.0025):
        return box(label, at(x,y,z), (w*u,d*u,h*u), finish, r*u)
    def screw(x,y,z,size,twist):
        cyl('Domed screw',at(x,y,z),size*u,.003*u,bronze,.00018,(pi/2,0,0),48)
        box('Slot',at(x,y,z+.0015),(1.41*size*u,.0001,.00024),black,rot=(0,twist,0))
    sc.world=bpy.data.worlds.new('Observation bay')
    sc.world.color=(.48,.39,.325)
    # A narrower version of the moulded opening in the other car.
    center = at(0,.449,-.695)
    w,h,r = 1.237*u,1.376*u,.151*u
    def trim(label,profile,mat):
        ring(label,center,w,h,r,[(d*u,y*u) for d,y in profile],mat)
    trim('Flame-cut panels',[(2,-.052),(.062,-.052),(.058,-.048)],timber)
    trim('Outer brass bead',[(.062,-.049),(.061,-.055),(.059,-.058),(.056,-.058),(.054,-.052)],brass)
    trim('Window reveal',[(.055,-.053),(.049,-.054),(.043,-.053),(.037,-.048),(.029,-.033),
         (.026,-.022),(.019,-.016),(.015,-.015),(.012,-.015),(.012,.012)],sill)
    trim('Slip',[(.014,-.014),(.013,-.017),(.01,-.018),(.007,-.017),(.005,-.011),(.005,.009)],bright)
    trim('Seal',[(.006,-.005),(.001,.002),(0,.007),(0,.024)],black)
    # Cabinet carcase. Two stepped edges make a shadow line under each
    # lip. The bottom surface plane is shared with the GPU shadow catcher.
    bottom,top=-.786,-.341
    centre=-.157
    rebated=surface('Satin face', 'cabinet', (.84,.654,.431), .59, .371, .00078, coat=.119)
    plain=surface('Side rail', 'cabinet', (.468,.308,.181), .52, .435, .00068,
                  rotate=(0,0,pi*.5),coat=.085)
    pad=surface('Bottle leather','brown_leather',(.354,.29,.233),.19,.53,.00166,coat=.063)
    ivory=material('Dock polycarbonate','ded9cf',.275,.011,.000002,coat=.25)
    base=material('Dock pad','655e56',.674,0,.00004)
    lining=material('Lamp','fbd099',.21,glow=2.1)
    plank('Back of locker',0,-.624,-.612,1.306,.623,.040,pad,.016)
    for side in (-1,1):
        plank('Carline',side*.591,-.608,-.171,.092,.356,.839,plain,.007)
        plank('Cloth return',side*.544,-.608,-.17,.008,.356,.824,pad)
        plank('Inlay',side*.539,-.765,-.173,.011,.024,.811,bronze)
        for y in (-.359,-.397):
            screw(side*.481,y,.273,.0085,.38 if side==1 else -.36)
    # The dock sits on a lined top. A smoked IR receiver faces forward.
    plank('Top shelf',0,top-.045,centre,1.392,.09,.851,rebated,.011)
    plank('Top side',0,top-.037,centre,1.4,.066,.86,rebated,.0035)
    plank('Overhang',0,top-.096,centre,1.341,.013,.779,bronze,.003)
    plank('Inset desk leather',0,top+.0015,-.165,.965,.003,.693,pad,.0014)
    plank('Reflector',0,top-.102,-.072,.948,.009,.058,lining,.0032)
    for sign in (-1,1):
        plank('Shoe',.138*sign,top+.007,-.029,.071,.009,.271,base,.004)
    plank('Universal Dock',0,top+.043,-.029,.458,.067,.371,ivory,.024)
    plank('Adapter seam',0,top+.076,-.042,.389,.002,.127,base,.001)
    plank('Dock adapter',0,top+.077,-.042,.385,.002,.121,ivory,.001)
    # Shadow proxy for the live Classic. Its size and angle match
    # dockedPose(). Only light bounces and reflections see it.
    silhouette=box('Docked Classic',at(0,.043,-.009),(.358*u,.076*u,.597*u),ivory,
                   .0066,rot=(.105,0,0))
    silhouette.visible_camera=False
    plank('Receiver',0,top+.043,.156,.065,.026,.006,black,.0027)
    plank('Receiver glint',-.011,top+.052,.159,.034,.0017,.0008,bright,.0003)
    plank('Lower ledge',0,bottom-.093,-.093,1.245,.162,.989,rebated,.013)
    plank('Liner',0,bottom-.006,-.093,1.245,.012,.989,tabletop,.004)
    plank('Endgrain',0,bottom-.055,.4,1.24,.088,.019,plain,.0093)
    plank('Foot brass',0,bottom-.043,.41,1.24,.009,.011,brass,.003)
    plank('Lower moulding',0,-.913,.335,1.238,.101,.193,sill,.013)
    # Bounce cards outside of the view frustum.
    plank('Roof',0,1.442,.417,2.732,.24,2.371,cream)
    plank('Opposite',0,.21,3.395,4.75,3.222,.32,cream)
    light('Compartment fill','AREA',at(-1.31,.59,1.71),at(0,-.31,0),1.125,'ffe7cc',.197,.351)
    light('Carriage reflection','AREA',at(1.153,.547,.796),at(0,-.23,0),.713,'ffebcc',.143,.205)
    light('Soffit','AREA',at(0,-.453,-.103),at(0,-.833,-.135),.104,'ffdab0',.168,.012)
    return light('Through glass','SUN',(-.42 if args.light=='reverse' else .42,1,.462),(0,0,0),11.6,'ffd5a5',4.52)


def salon():
    # Virtual eye 1.126 m beyond the window, reflected about the outer
    # laminate. The projection flips X in the shader. The same seats,
    # tabletop and rangefinder are now seen from the back.
    sun = carriage()
    for o in list(sc.objects):
        if o.type == 'LIGHT' or o.name.startswith(('Cabin wall','Edge inlay','Window recess','Retainer',
            'Weather seal','Escutcheon','Slot','Back wall','Floor','Roof')):
            o.hide_render = True
    cam.location = (.031, 1.141, 1.284)
    orient(cam, (.071, .03, 1.146))
    sc.world.color = (.009, .006, .003)
    box('Canopy', (0, -1.12, 2.26), (6.8, 2.66, .08), cream)
    box('Carpet', (0, -1.15, .0), (6.8, 2.73, .06), black)
    box('Bulkhead', (0, -2.325, 1.1), (6.8, .08, 2.26), timber)
    felt = surface('Malachite mohair', 'brown_leather', (.17,.28,.236), .172, .62, .00073, sheen=.28)
    glass = material('Unlit compartment glass', '15100d', .077, .32, coat=.9)
    shade = material('Opaline glass', 'ffcc80', .36, .02, .00007, glow=4.2)
    for i in range(-2, 3):
        x = i*1.82+.086
        box('Lower panel', (x, -2.265, .38), (1.73, .042, .707), sill,.02)
        box('Empire dado', (x,-2.232,.773), (1.815,.07,.056),timber,.011)
        box('Half-round', (x,-2.196,.776), (1.815,.012,.009),brass,.004)
        # A second unlit window across the aisle. Track lights remain
        # dynamic on the exterior, never printed into the compartment.
        box('Oak architrave', (x,-2.23,1.33), (1.45,.105,.982),sill,.048)
        box('Sight-line', (x,-2.171,1.33), (1.317,.02,.85),glass,.01)
        ring('Interior moulding', (x,-2.16,1.33), 1.201,.761,.084,
             [(.115,-.04),(.11,-.008),(.086,.002),(.047,.007),(.035,.006),(.023,.004),(0,-.017)],timber)
        ring('Pinstripe', (x,-2.152,1.33),1.201,.761,.084,[(.039,.0),(.037,.001),(.032,.001)],brass)
        box('Sash', (x,-2.134,1.528), (1.201,.017,.027), bronze,.004)
        box('Sash bead', (x,-2.124,1.533), (1.201,.006,.007),bright,.003)
        for s in (-1,1):
            box('Sash lift', (x+.367*s,-2.109,1.532), (.108,.028,.025),brass,.009)
            box('Foot rest', (x+s*.687,-1.662,.448),(.324,.677,.196),felt,.071)
            box('Club seat', (x+s*.806,-1.648,1.),(.191,.673,.951),felt,.092)
            box('Headrest',(x+s*.776,-1.644,1.427),(.236,.577,.174),leather,.079)
        if i < 2:
            a=x+.91
            box('Column',(a,-2.236,1.132),(.167,.096,2.17),sill,.017)
            for edge in (-1,1):
                box('Pilaster bead',(a+edge*.061,-2.185,1.131),(.008,.008,2.152),brass,.003)
            # Turned reading lights with opaline shades.
            cyl('Back plate',(a,-2.177,1.52),.069,.027,brass,.005,(pi/2,0,0))
            stroke('Lamp arm',[(a,-2.171,1.52),(a,-2.0,1.52),(a,-1.96,1.57),(a,-1.96,1.615)],.012,brass)
            lathe('Bracket',(a,-1.96,1.566),[(.011,0),(.024,.045),(.047,.05),(.053,.061),(.052,.074)],brass)
            lathe('Frosted shade',(a,-1.96,1.634),[(.046,0),(.063,.012),(.074,.05),(.073,.128),(.061,.151),(.045,.159)],shade)
            for h,r in [(.001,.059),(.017,.069),(.128,.074),(.155,.059)]:
                cyl('Opal bezel',(a,-1.96,1.634+h),r,.005,brass,.002)
            light('Wall wash','AREA',(a,-1.872,1.704),(a,-1.48,.924),6.3,'ffb25d',.235)
    for y in [-1.831,-1.903,-1.975,-2.047,-2.119,-2.191]:
        cyl('Luggage rail',(0,y,1.899),.013,6.7,brass,.001,(0,pi/2,0))
    for i in range(-3,4):
        x=i*.91+.086
        stroke('Rack support',[(x,-2.256,1.861),(x,-1.834,1.861),(x,-1.8,1.896),(x,-1.8,1.959)],.016,bronze)
    for x,w in [(-1.49,.511),(-.864,.654),(.742,.685),(2.,.513)]:
        box('Valise',(x,-2.006,2.031),(w,.297,.237),leather,.034)
        for s in (-1,1):
            box('Leather strap',(x+w*s*.322,-2.006,2.033),(.035,.306,.246),sill,.015)
            box('Buckle',(x+w*s*.322,-1.85,2.053),(.048,.013,.056),brass,.006)
        stroke('Handle',[(x-.092,-1.855,2.022),(x-.079,-1.817,2.022),
            (x+.079,-1.817,2.022),(x+.092,-1.855,2.022)],.011,black)
    for x in [-1.254,.076,1.405]:
        box('Reading soffit',(x,-1.246,2.183),(.973,.244,.056),bronze,.022)
        box('Diffuser',(x,-1.246,2.149),(.922,.184,.014),shade,.006)
        light('Overhead','AREA',(x,-1.249,2.117),(x,-1.351,.81),27,'ffda9d',.906,.169)
    light('Aisle','AREA',(-.197,-.835,1.921),(.0,-2.43,1.146),9,'ffbe89',1.714,.143)
    light('Edge','AREA',(.692,.212,1.82),(.098,-.77,.96),12,'ffe8c0',1.28,.286)
    for x in (-.08,.58):
        stroke('Brass table stay',[(x,-.081,.437),(x,-.168,.464),(x,-.505,.799)],.015,bronze)
    for x in (-.774,.946):
        box('Seat pedestal',(x*.93,-.63,.236),(.383,.824,.421),sill,.022)
        for stripe in (-1,1):
            stroke('Piping',[(x+stripe*.072,-1.058,1.451),(x+stripe*.072,-1.032,1.482),
                (x+stripe*.072,-.227,1.482),(x+stripe*.072,-.203,1.451)],.0032,bronze)
    return sun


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
    # The lower rim and the grip rest on the leather. Keep the moulded
    # strain relief above it as the shell tips toward the plug.
    body.location = q(0, 0, .00536)
    body.rotation_euler = (.057, -.16, angle)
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
    # Use the actual tilted stem's exit and tangent. The curve runs in
    # the free slot between the two shells and the radiused player case.
    tip = body.matrix_basis @ Vector((0,-.0282,-.002))
    tangent = body.matrix_basis @ Vector((0,-.0315,-.002))
    tail = list(bezier([tip, tangent, *end]))
    def follow(u,v,w):
        # A soft bend over the lip of the leather. The wire clears the
        # stitching, then lands on the tabletop beyond the rounded edge.
        local = v*cos(.092) - u*sin(.092)
        t = max(0., min(1., (-local-.08935)/.011))
        return (u,v,max(.00066,w)-.007*t*t*(3.-2.*t))
    curve = [follow(*p) for p in tail]
    # Measured in the same player frame as the interactive body. Leave
    # room for the rim, the cable radius and perspective at the corner.
    for u,v,_ in curve:
        a,b = u+.005,v+.0195
        du = abs(a*cos(.066)+b*sin(.066))-.03089
        dv = abs(b*cos(.066)-a*sin(.066))-.0518
        if max(du,dv) < .00105:
            raise ValueError('Earpiece cable intersects player')
    stroke('Bifurcated cable', curve, .00061, cord)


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
    edge = surface('Table edge', 'walnut', (.45, .29, .19), .208, .39, .0024, coat=.13)
    box('Fold out table', (0, 0, -.022), (.36,.42,.03), edge, .01)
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
    path=[start,(start[0]-.00013,.0517,.00562),(.029,.0504,.00126),(.034,.039,.000843),
          (.039,.025,.00084),(.026,.006,.00088),(.0355,-.0046,.0012),
          (.042,-.013,.00122),(.057,-.008,.001),(.071,-.012,-.002)]
    stroke('Earphone cord',list(bezier(path)),.000739,cord)
    bud(.041,-.029,-.27,[(.03198,-.064,.00066),(.03166,-.0699,.00066),
        (.03118,-.07875,.00066),(.01827,-.0898,.00066),(.019,-.113,.00066)],cord,plastic,grille)
    bud(.0444,-.057,.114,[(.051,-.094,.00066),(.042,-.123,.00066)],cord,plastic,grille)
    # The flip clock and its escapement are rendered in real time.
    sc.world=bpy.data.worlds.new('Window light')
    sc.world.color=(.47,.393,.355)
    light('Plaster return','AREA',(-.154,-.185,.34),(0,0,0),.514,'ffeadd',.245,.172)
    light('Carriage window','AREA',(.163,.083,.25),(0,0,0),.8,'ffe2bc',.237,.34)
    light('Metallic glint','AREA',(-.16,.093,.044),(0,0,0),.25,'fff4d9',.02,.24)
    return light('Passing sun','SUN',(.82,.41,.673),(0,0,0),4.2,'ffcb91',7.2)


# Rest pose shared with linen.js. A panel without a hard tieback hangs
# clear of both the seal and the top of the upholstered bench.
def linen():
    panel = surface('Slub cotton', 'waffle_pique_cotton', (.673, .593, .477),
                    .225, .83, .00072, sheen=.28, swept=True)
    tree = panel.node_tree
    t = tree.nodes
    next(n for n in t if n.type=='MAPPING').inputs['Scale'].default_value=(2.84,5.15,1)
    base = t.get('Principled BSDF')
    output = t.get('Material Output')
    scatter = t.new('ShaderNodeBsdfTranslucent')
    tree.links.new(base.inputs['Base Color'].links[0].from_socket, scatter.inputs[0])
    mix = t.new('ShaderNodeMixShader')
    mix.inputs[0].default_value=.152
    tree.links.new(base.outputs[0],mix.inputs[1])
    tree.links.new(scatter.outputs[0],mix.inputs[2])
    tree.links.new(mix.outputs[0],output.inputs['Surface'])
    rows,cols=100,196
    verts,faces,uvs=[],[],[]
    for i in range(rows+1):
        u=i/rows
        for j in range(cols+1):
            v=j/cols
            phase=tau*(4.81*v+.074*sin(11*v+3*u)+.101*cos(7*u+5*v)+.048*sin(v*18+u*3))
            verts.append((-.809+v*(.242+.029*(1-u))+.003*sin(phase+.48)+.005*v*cos(7*u),
                         -.108+(.020+.002*cos(v*15+u*4))*sin(phase),
                         .607+1.26*u+.0038*(1-u)*cos(phase-1)))
            uvs.append((v,u))
            p=i*(cols+1)+j
            if i and j:
                faces.append((p-cols-2,p-cols-1,p,p-1))
    obj=mesh('Linen drop',verts,faces,panel)
    uv=obj.data.uv_layers.new(name='Thread')
    for loop in obj.data.loops:
        uv.data[loop.index].uv=uvs[loop.vertex_index]
    assert all(-.131 < y < -.085 for x,y,z in verts)
    img=bpy.data.images.new('Thread light',width=args.size*3//8,height=args.size,
                            alpha=False,float_buffer=True)
    bake=t.new('ShaderNodeTexImage')
    bake.image=img
    t.active=bake
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    sc.render.bake.margin=2
    sc.render.bake.use_clear=True
    for mode in (['sun','shade'] if args.light=='both' else [args.light]):
        sun.hide_render=mode=='shade'
        bpy.ops.object.bake(type='COMBINED')
        img.save_render(str(dst/f'linen-{mode}.png'),scene=sc)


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


sun = ledge() if args.shot == 'ledge' else salon() if args.shot == 'salon' else carriage() if wide else (grove() if args.shot == 'grove' else seat())
sc.view_layers[0].use_pass_combined = True
bpy.context.view_layer.update()
print('FOV', cam.data.lens, cam.data.angle*180/pi)
if args.shot=='linen':
    linen()
else:
    for light_pass in (['sun', 'shade'] if args.light == 'both' else [args.light]):
        sun.hide_render = light_pass == 'shade'
        sc.render.filepath = str(dst/f'{args.shot}-{light_pass}.png')
        bpy.ops.render.render(write_still=True)
