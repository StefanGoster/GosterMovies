"""Bake the distant terrain only. Live parallax, sky, weather, shadows
and the near shore are handled by Three.js. Run inside a fresh Blender.
"""
import argparse
import json
import math
import random
import sys
from math import sin,cos,atan,tan,radians,pi
from pathlib import Path
import numpy as np
import bpy
from mathutils import Vector

worlds = json.loads(Path(__file__).with_name('worlds.json').read_text())
parser = argparse.ArgumentParser()
parser.add_argument('tiles', type=Path)
parser.add_argument('place', choices=list(worlds))
parser.add_argument('--size', type=int, default=1920)
parser.add_argument('--samples', type=int, default=24)
parser.add_argument('--out', type=Path, default=Path('scratch/worlds'))
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
key = args.place
stats = worlds[key]
rng = random.Random(68723)
dst=args.out.resolve()
dst.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'
devices=bpy.context.preferences.addons['cycles'].preferences
for dtype in ('OPTIX','METAL','CUDA','HIP'):
    try:
        devices.compute_device_type=dtype
        devices.get_devices()
        if any(d.type==dtype for d in devices.devices):
            sc.cycles.device='GPU'
            for d in devices.devices:
                d.use=d.type==dtype
            break
    except (TypeError, RuntimeError):
        continue
sc.cycles.samples=args.samples
sc.cycles.use_adaptive_sampling=True
sc.cycles.adaptive_threshold=.014
sc.cycles.use_denoising=True
sc.cycles.max_bounces=4
sc.cycles.diffuse_bounces=2
sc.cycles.glossy_bounces=1
sc.cycles.sample_clamp_indirect=4
sc.render.film_transparent=True
sc.render.image_settings.file_format='PNG'
sc.render.image_settings.color_mode='RGBA'
sc.render.image_settings.compression=18
sc.render.resolution_x=args.size
sc.render.resolution_y=args.size*9//16
sc.render.resolution_percentage=100
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
sc.view_settings.exposure=-.19

# Different seasons and weather. Horizontal distance, vertical relief,
# far clipping at the near shore, sun direction, incident wattage, ambient.
lens,height,cut,sun,power,light,sky,haze,reach={
 'fuji':(1.46,1.014,3650,(-1,-.36,.329),8.4,'ffb884','aba8b7','f7bba1',29100),
 'matterhorn':(1.24,1.,1350,(1,-.23,.311),9.1,'ffb68c','776f80','ae91a0',18430),
 'giza':(1.326,1.,325,(-1,.24,.317),12.3,'ffcf8e','baa18e','edb478',7780),
 'picchu':(1.04,.728,785,(-.87,.17,.57),8.61,'fff0d4','858979','c2bc9c',7420),
 'amalfi':(.976,.615,420,(1,-.28,.516),10.1,'ffe0bb','89859b','ecc5a4',8630),
}[key]
def rgb(hex_value):
    return tuple((int(hex_value[i:i+2],16)/255)**2.2 for i in (0,2,4))
sc.world=bpy.data.worlds.new('Scattered sky')
sc.world.color=rgb(sky)
bpy.ops.object.camera_add()
cam=sc.camera=bpy.context.object
cam.data.sensor_fit='HORIZONTAL'
cam.data.sensor_width=36
cam.data.lens=21.35*lens
cam.data.clip_start=5
cam.data.clip_end=68000
cam.rotation_euler=(pi*.5-atan(tan(.12358)/lens),0,0)
bpy.ops.object.light_add(type='SUN',location=sun)
day=bpy.context.object
day.rotation_euler=(-Vector(sun)).to_track_quat('-Z','Y').to_euler()
day.data.energy=power
day.data.color=rgb(light)
day.data.angle=radians(1.75)


# Convert each measured sample from Web Mercator to metres about our eye,
# then change basis from east/north to across/along the camera.
size=2**(stats['zoom']+8)
m=40075017*cos(radians(stats['lat']))/size
ox=((stats['lon']+180)/360)*size-.5-stats['x']*256
oy=(1-math.asinh(tan(radians(stats['lat'])))/pi)*.5*size-.5-stats['y']*256
yaw=radians(stats['az'])
w,h=stats['nx']*256,stats['ny']*256
z=np.fromfile(args.tiles/(key+'.f32'),dtype='<f4').reshape(h,w)
dy,dx=np.mgrid[0:h,0:w].astype('f')
east=(dx-ox)*m
north=(oy-dy)*m
x=east*cos(yaw)-north*sin(yaw)
y=north*cos(yaw)+east*sin(yaw)
dry=z>2.
z=(z-stats['alt'])*height
def ramp(a,b,t):
    v=np.clip((t-a)/(b-a),0,1)
    return v*v*(3-2*v)
# Sub-grid rock breaks add silhouette variation without moving the surveyed
# peaks. The source cannot resolve fissures smaller than one cell.
random=np.random.default_rng(82039)
rise,run=np.gradient(z)
slope=np.hypot(rise,run)/m
frequency=np.clip(.12+1.12*slope,0,1.4)
if key!='giza':
    grit=random.normal(0,1,(h,w)).astype('f')
    z+=grit*frequency*dict(fuji=6.75,matterhorn=8.6,amalfi=5.1,picchu=7.8)[key]
if key=='fuji':
    z-=42
    z=z*ramp(3650,4840,y)-85*(1-ramp(3650,4110,y))
elif key=='matterhorn':
    z=z*ramp(1350,2780,y)-103*(1-ramp(1350,2510,y))
elif key=='amalfi':
    z=np.where(dry,z,-35.)
elif key=='giza':
    plateau=1-ramp(1500,2580,y)
    z=plateau*(-5.2+.0048*(y-1170)+1.09*np.sin(x*.016)+.45*np.sin(.027*y))+(1-plateau)*z
    z+=.39*np.sin(.021*y+.029*x)+.15*random.normal(0,1,(h,w))
    z-=80*(1-ramp(325,520,y))
elif key=='picchu':
    z+=206*np.exp(-((x+242)/187)**2-((y-1340)/341)**2)
    z-=635*(1-ramp(785,1030,y))
keep=(y>=cut)&(np.abs(x)<y*1.5/lens+295)
if key=='amalfi':
    keep&=dry
# Native mesh cells only, never stitch across missing ground.
cells=keep[:-1,:-1]&keep[:-1,1:]&keep[1:,:-1]&keep[1:,1:]
ii,jj=np.where(cells)
base=ii*w+jj
indices=np.column_stack([base,base+w,base+w+1,base,base+w+1,base+1]).reshape(-1,3)
used,small=np.unique(indices.flatten(),return_inverse=True)
pts=np.column_stack([x.ravel()[used],y.ravel()[used],z.ravel()[used]])
def geometry(name,points,faces,material,smooth=False):
    mesh=bpy.data.meshes.new(name)
    mesh.vertices.add(len(points))
    mesh.vertices.foreach_set('co',np.asarray(points,dtype='f').ravel())
    faces=np.asarray(faces,dtype=np.int32).reshape(-1,3)
    mesh.loops.add(faces.size)
    mesh.loops.foreach_set('vertex_index',faces.ravel())
    mesh.polygons.add(len(faces))
    mesh.polygons.foreach_set('loop_start',np.arange(0,faces.size,3,dtype=np.int32))
    if smooth:
        mesh.polygons.foreach_set('use_smooth',np.ones(len(faces),dtype=bool))
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    sc.collection.objects.link(obj)
    obj.data.materials.append(material)
    return obj

class Surface:
    def __init__(self,name):
        self.mat=bpy.data.materials.new(name)
        self.mat.use_nodes=True
        self.tree=self.mat.node_tree
        self.t=self.tree.nodes
        self.t.clear()
        surface=self.t.new('ShaderNodeNewGeometry')
        self.pos=surface.outputs['Position']
        self.n=surface.outputs['Normal']
        self.up=self.node('SeparateXYZ',self.n).outputs['Z']
        self.z=self.node('SeparateXYZ',self.pos).outputs['Z']
    def arg(self,v,target):
        if isinstance(v,str):
            target.default_value=(*rgb(v),1)
        elif isinstance(v,(float,int)):
            target.default_value=v
        else:
            self.tree.links.new(v,target)
    def node(self,name,*values):
        n=self.t.new('ShaderNode'+name)
        for i,v in enumerate(values):
            self.arg(v,n.inputs[i])
        return n
    def op(self,kind,*values):
        n=self.node('Math',*values)
        n.operation=kind
        return n.outputs[0]
    def add(self,a,b):
        return self.op('ADD',a,b)
    def mul(self,a,b):
        return self.op('MULTIPLY',a,b)
    def noise(self,rate,detail=6,rough=.62):
        n=self.node('TexNoise',self.pos)
        n.inputs['Scale'].default_value=rate
        n.inputs['Roughness'].default_value=rough
        n.inputs['Detail'].default_value=detail
        return n.outputs[0]
    def step(self,a,b,var):
        n=self.node('MapRange',var,a,b)
        n.interpolation_type='SMOOTHSTEP'
        return n.outputs[0]
    def mix(self,f,a,b):
        return self.node('MixRGB',f,a,b).outputs[0]
    def finish(self,color,rough=.828,bump=None,meters=.5,air=1):
        bs=self.node('BsdfPrincipled',color)
        bs.inputs['Roughness'].default_value=rough
        if bump is not None:
            bump_map=self.node('Bump')
            bump_map.inputs['Distance'].default_value=meters
            bump_map.inputs['Strength'].default_value=.77
            self.arg(bump,bump_map.inputs['Height'])
            self.arg(bump_map.outputs[0],bs.inputs['Normal'])
        depth=self.node('CameraData').outputs['View Distance']
        # More aerosol close to the shore. Preserve higher-contrast peaks.
        valley=self.step(980,0,self.z)
        extinct=self.mul(self.mul(depth,-air/reach),self.add(.59,self.mul(valley,.84)))
        fog=self.op('SUBTRACT',1,self.op('EXPONENT',extinct))
        scatter=self.node('Emission',haze,.78)
        layer=self.node('MixShader',fog,bs.outputs[0],scatter.outputs[0])
        self.node('OutputMaterial',layer.outputs[0])
        return self.mat

def terrain():
    mtl=Surface('Stone, tree line and snow')
    pattern=mtl.noise(.0053,9,.684)
    ledge=mtl.noise(.053,6,.654)
    sand=mtl.noise(.26,5,.653)
    up=mtl.add(mtl.up,mtl.mul(mtl.add(ledge,-.5),1.367))
    altitude=mtl.add(mtl.z,mtl.mul(mtl.add(pattern,-.5),626))
    strata=mtl.step(.292,.687,mtl.add(mtl.mul(pattern,.53),mtl.mul(ledge,.47)))
    if key=='fuji' or key=='matterhorn':
        alpine=key=='matterhorn'
        rock=mtl.mix(strata,'26222a' if alpine else '473438','776964' if alpine else '756067')
        # Snow remains on the high shelves and falls into gullies.
        snow=mtl.add(altitude,mtl.mul(mtl.add(up,-.77),1590))
        ice=mtl.step(-96 if alpine else 1570,133 if alpine else 1870,snow)
        snowpack=mtl.mul(ice,mtl.step(.327 if alpine else .42,.674 if alpine else .886,up))
        cold=mtl.mix(ledge,'c9c9df','fff9ee')
        rock=mtl.mix(snowpack,rock,cold)
        tree=mtl.step(1055 if not alpine else 65,603 if not alpine else -141,altitude)
        rock=mtl.mix(tree,rock,mtl.mix(strata,'262324','585035' if not alpine else '615954'))
    elif key=='giza':
        rock=mtl.mix(strata,'b57d44','dfb783')
    else:
        cliff=mtl.mix(strata,'514537','a69975' if key=='amalfi' else '716d53')
        leaf=mtl.mix(strata,'16201a','696934' if key=='amalfi' else '687330')
        rock=mtl.mix(mtl.step(.315,.74,up),cliff,leaf)
        rock=mtl.mix(mtl.mul(.58,mtl.step(.405,.632,sand)),rock,leaf)
    return mtl.finish(rock,bump=mtl.add(ledge,mtl.mul(sand,.84)),meters=8.81 if key!='giza' else .54)

geometry('Elevation surface',pts,small,terrain(),True)
print('DISTANT',key,len(pts),len(indices))

# Group every face by finish. Thousands of masonry courses can share
# a handful of draw calls and one set of shadow rays.
parts={}
def face(tint,*coords):
    v,f=parts.setdefault(tint,([],[]))
    start=len(v)
    v.extend(coords)
    for i in range(2,len(coords)):
        f.append((start,start+i-1,start+i))
def quad(tint,row1,row2):
    for i in range(len(row1)):
        j=(i+1)%len(row1)
        face(tint,row1[i],row1[j],row2[j],row2[i])
def around(px,py,pz,width,depth,a=0):
    return [(px+dx*cos(a)-dy*sin(a),py+dy*cos(a)+dx*sin(a),pz)
            for dx,dy in [(-width/2,-depth/2),(width/2,-depth/2),(width/2,depth/2),(-width/2,depth/2)]]
def block(tint,px,py,pz,width,depth,high,a=0,top=1):
    q=around(px,py,pz+high,width*top,depth*top,a)
    quad(tint,around(px,py,pz,width,depth,a),q)
    face(tint,*q)
def dome(tint,px,py,pz,levels,n=16):
    last=None
    for height,r in levels:
        row=[(px+r*cos(2*pi*i/n),py+r*sin(2*pi*i/n),pz+height) for i in range(n)]
        if last:
            quad(tint,last,row)
        last=row
    face(tint,*last)
def site(latitude,longitude):
    e=(longitude-stats['lon'])*111320*cos(radians(latitude))
    n=(latitude-stats['lat'])*111320
    return e*cos(yaw)-n*sin(yaw),e*sin(yaw)+n*cos(yaw)
def ground(px,py):
    i=ox+(px*cos(yaw)+py*sin(yaw))/m
    j=oy+(px*sin(yaw)-py*cos(yaw))/m
    ix,iy=math.floor(i),math.floor(j)
    fx,fy=i-ix,j-iy
    if ix<0 or ix+1>=w or iy<0 or iy+1>=h:
        return -9999
    return float((1-fy)*((1-fx)*z[iy,ix]+fx*z[iy,ix+1])+fy*((1-fx)*z[iy+1,ix]+fx*z[iy+1,ix+1]))
def monuments():
    sandstone=['cf9f66','d2a36a','c19362','cda579','bd9160']
    def pyramid(px,py,width,peak,top,cap=False):
        # Oriented base, stepped exposed courses and a cap of dressed
        # limestone on the second pyramid. The centre heights are distinct.
        pz=ground(px,py)
        n=max(13,int(top/.726))
        stone=around(px,py,pz-6,width,width,yaw)
        for i in range(1,n+1):
            a=top*i/n
            size=width*(1-a/peak)
            if cap and a>peak*.78:
                stone2=around(px,py,pz+top,width*(1-top/peak),width*(1-top/peak),yaw)
                quad('ead6aa',stone,stone2)
                stone=stone2
                break
            lip=around(px,py,pz+a,size+1.30,size+1.30,yaw)
            quad(rng.choice(sandstone),stone,lip)
            stone=around(px,py,pz+a,size,size,yaw)
            quad('d2ac76',lip,stone)
        face('d0a475',*stone)
    a,b=site(29.979235,31.13423)
    d,e=site(29.97611,31.13083)
    g,k=site(29.9725,31.12825)
    pyramid(a,b,230.35,146.6,138.5)
    pyramid(d,e,215.3,143.5,136.4,True)
    pyramid(g,k,102.2,65.5,60.85)
    for dx in [-1,0,1]:
        pyramid(a+69+45*dx,b-177,41.7,26.3,19.8)
        pyramid(g-66+41*dx,k-86,33.2,21.7,16.)
    for i in range(365):
        px,py=rng.uniform(-825,910),rng.uniform(770,1480)
        if min(math.hypot(px-u,py-v)-r for u,v,r in [
            (a,b,187),(d,e,177),(g,k,133),(a+69,b-177,94),(g-66,k-86,79)])<0:
            continue
        ground_level=ground(px,py)
        width=rng.uniform(4,14)
        block(rng.choice(sandstone),px,py,ground_level-3,width,width*rng.uniform(.57,1.55),
              rng.uniform(3.5,10.2),yaw,.86)
    # Low causeway leading to the valley temples.
    for px,py,length in [(a-124,b-103,310),(d+75,e-106,491)]:
        for j in range(0,length,8):
            xx,yy=px+.517*j,py-.857*j
            block('ca9558',xx,yy,ground(xx,yy)-1.,9.,9.,1.63,.542)
    for p in range(930):
        xx,yy=rng.uniform(-485,452),rng.uniform(379,950)
        ground_z=ground(xx,yy)
        if ground_z<-10:continue
        dome(rng.choice(sandstone),xx,yy,ground_z-.54,[(0,1.7),(.73,1.4),
             (rng.uniform(.764,1.93),.53)],6)



# Use the crowns of the real broadleaf trees rendered for the train, with
# two crossed lobes at the rim of the slope for irregular leaf silhouettes.
def canopy(plants):
    points,triangles,coords=[],[],[]
    for px,py,pz,r in plants:
        for k in range(2):
            i=len(points)
            t=(k-.5)*.99+rng.uniform(-.56,.56)
            u,v=r*1.36*cos(t),r*1.36*sin(t)
            s=px+rng.uniform(-r,r)*.29
            high=pz+r*rng.uniform(1.2,2.33)
            points.extend([(s-u,py-v,pz-4.71),(s+u,py+v,pz-4.71),
                           (s+u+r*.16,py+v,high),(s-u+r*.16,py-v,high)])
            triangles.extend([(i,i+1,i+2),(i,i+2,i+3)])
            left=rng.randint(0,3)*.25+.001
            coords.extend([(left,.208),(left+.248,.208),(left+.248,.498),(left,.498)])
    n=Surface('Crown')
    atlas=n.node('TexImage')
    atlas.image=bpy.data.images.load(str(Path(__file__).resolve().parents[2]/'.runtime/HomeStudio/grove-sun.png'))
    atlas.interpolation='Linear'
    tint=n.mix(.367,atlas.outputs['Color'],'556128')
    m=n.finish(tint,air=.76)
    surface=n.t.get('Material Output').inputs['Surface']
    clear=n.node('BsdfTransparent')
    mask=n.step(.16,.65,atlas.outputs['Alpha'])
    alpha=n.node('MixShader',mask,clear.outputs[0],surface.links[0].from_socket)
    n.arg(alpha.outputs[0],surface)
    tree=geometry('Slope foliage',points,triangles,m)
    uv=tree.data.uv_layers.new(name='Crown')
    uv.data.foreach_set('uv',np.asarray(coords,dtype='f')[np.asarray(triangles).ravel()].ravel())

def citadel():
    # A saddle of fitted retaining walls and earth-filled platforms in front
    # of the Huayna Picchu ridge. Leave the roofs of the ruins open.
    ashlar=['9a9077','827c69','8d8267','a69679','676150']
    pasture=['72742b','728039','829145','859044']
    def hut(x,y,z,ww,dd,hh,a,covered):
        def q(u,v,h):
            return (x+u*cos(a)-v*sin(a),y+v*cos(a)+u*sin(a),z+h)
        c=rng.choice(ashlar)
        for j in [-1,1]:
            p=q(j*ww*.48,0,-.32)
            block(c,*p,.61,dd,hh+.32,a,.925)
            e=j*ww*.48
            for k in (-.264,.264):
                face(c,q(e+k,-dd/2,hh),q(e+k,dd/2,hh),q(e+k,0,hh+dd*.51))
        for i in [-1,1]:
            for u in (-1,1):
                p=q(u*(ww/4+.42),i*dd*.46,-.27)
                block(c,*p,ww/2-.77,.65,hh+.27,a,.97)
            block(c,*q(0,i*dd*.46,hh*.711),2.,.74,hh*.289,a)
            if covered:
                v=i*(dd*.5+.45)
                face('99703f',q(-ww*.564,v,hh-.23),q(ww*.564,v,hh-.23),
                     q(ww*.564,0,hh+dd*.57),q(-ww*.564,0,hh+dd*.57))
    # Anchor each compound in the same ridge as the green terraces. Ranks
    # follow the slope, breaking around the central plaza and stepped paths.
    def hill(u,v):
        d=(u-19-31*np.sin(v*.016))/np.maximum(100,169+(v-630)*.183)
        return (-99+np.tanh((v-639)*.007)*59 - 105*(d*d*.731)
            - .013*np.maximum(0,501-v)**2 + 4.2*np.sin(u*.052+v*.024)
            + 6.8*np.sin(v*.075) + 3*np.cos(.096*u-.027*v))
    yy,xx=np.mgrid[245:1075:3,-510:512:3].astype('f')
    levels=hill(xx,yy)+random.normal(0,1.23,xx.shape)
    base=np.arange(xx.size,dtype='i').reshape(xx.shape)[:-1,:-1].ravel()
    q=xx.shape[1]
    faces=np.column_stack([base,base+1,base+q,base+q,base+1,base+q+1]).reshape(-1,3)
    skirt=np.full_like(levels,-1e4)
    roofs=np.full_like(levels,1e4)
    protected=np.zeros_like(xx,dtype=bool)
    sites=[]
    def farm(start,stop,count,x0,width,z0,dz,drift,direction,build=0):
        nonlocal protected
        step=(stop-start)/count
        def rim(i):
            mid=x0+i*drift+6*sin(i*.37)
            span=width*(1+.125*sin(.38*i+1.8))
            return mid-span/2,mid+span/2
        for j in range(count):
            level=z0+dz*j
            xa,xb=rim(j)
            la,lb=rim(j+1)
            ya=start+j*step
            t=direction
            # Fitted stones follow a shallow diagonal, to break up the
            # straight sight line and make the adjoining paths legible.
            def node(x,y,z):
                return (x,y+(x-x0)*t,z)
            lip=[node(xa,ya,level),node(xb,ya,level),node(lb,ya+step,level),node(la,ya+step,level)]
            # Blend the retaining wall into this part of the saddle, keeping
            # a clearance mask under each walkable floor.
            loc=yy-ya-(xx-x0)*t
            d=np.maximum(np.maximum(xa-xx,xx-xb),np.maximum(-loc,loc-step))
            outside=np.maximum(0,d)
            surface=level-1.57-outside*(.71+.12*np.sin(xx*.073+yy*.119))
            np.maximum(skirt,surface,out=skirt)
            np.minimum(roofs,np.where(d<2.14,level-.65,1e4),out=roofs)
            protected|=(d<2.67)
            quad(rng.choice(ashlar),[(u,v,w-18) for u,v,w in lip],lip)
            face(rng.choice(pasture),*lip)
            for k in range(4):
                block('777255',*node(xa+5,ya+(k+.45)*step/4,level+dz*k/4),
                      3.62,step/4+.32,.236,-.07)
            if not build or j%6==4:continue
            u=xa+15
            while u+10<xb:
                size=rng.uniform(11.,16.)
                tx,ty= u,ya+step/2+(u-x0)*direction
                if rng.random()<.963:
                    hut(tx,ty,level,size,rng.uniform(6.12,9.74),rng.uniform(5.6,8.34),
                        atan(t)+rng.uniform(-.047,.047),build==2 and j in (3,4) and u<xa+46)
                    sites.append((tx,ty))
                u+=size+4.29
    # Crop terraces on the lower slopes. Neighbouring blocks climb in
    # different directions, leaving the centre open for the long lawn.
    farm(458,613,15,-104,103,-172,5.11,1.41,.29)
    farm(464,599,12,33,93,-155,4.16,-1.21,-.21)
    farm(539,698,16,137,64,-160,5.19,1.02,.21)
    farm(606,857,13,-76,102,-92,5.73,-.46,.132,2)
    farm(597,817,12,71,106,-99,5.72,1.49,-.16,1)
    farm(632,805,6,-4,34,-84,8.54,-.89,.019)
    farm(793,933,7,15,73,-31,1.91,.5,-.23,1)
    farm(706,846,11,166,65,-85,3.11,1.28,-.19)
    # Do not expose any unsupported straight-cut base. Native rock grows
    # up the margins and between the adjoining groups of stone terraces.
    levels=np.minimum(roofs,np.maximum(levels,skirt+.54*np.sin(xx*.53+yy*.27)))
    geometry('Green saddle',np.stack((xx,yy,levels),axis=-1).reshape(-1,3),faces,terrain(),True)
    plants=[]
    hut(-91,524,-140,17.7,9.23,5.8,.28,True)
    for i in range(24028):
        px,py=rng.uniform(-400,420),rng.uniform(387,957)
        i,j=round((py-245)/3),round((px+510)/3)
        if protected[i,j]:continue
        elevation=levels[i,j]
        if elevation< -316:continue
        plants.append((px,py,elevation,rng.uniform(1.22,4.28)))
    canopy(plants)
    print('COURTS',len(sites))


def coast_town():
    # Stagger houses on the measured cliff. Bases extend into the slope,
    # while loggias, shutters, terraces and the belfry face the water.
    lime=['f3c88d','e7cfa5','f1deba','e8ac95','f0cca5','cb8871','c4aa89','f5e6d4']
    roofs=['a0522c','b96b3e','895341','c98452']
    glass=['352628','354638','73573e','452a1e']
    tree=['27311a','272718','263d23']
    plots=[]
    def home(px,py,g):
        a=rng.uniform(-.21,.21)
        width=rng.uniform(9,15)
        deep=rng.uniform(7.7,12)
        h=rng.randint(1,4)*3.52+1.6
        level=max(-27,g-1.)
        z=level+h
        color=rng.choice(lime)
        def q(u,v,l):
            return (px+u*cos(a)-v*sin(a),py+u*sin(a)+v*cos(a),level+l)
        block(color,px,py,level-15,width,deep,h+15,a)
        cap=rng.choice(roofs if rng.random()<.52 else lime)
        block(cap,px,py,z,width+.66,deep+.66,.48,a)
        if rng.random()>.55:
            block(color,*q(-width*.21,1.57,h+.48),width*.52,deep*.48,3.93,a)
            block(cap,*q(-width*.21,1.57,h+4.41),width*.52+.5,deep*.48+.5,.44,a)
        for j in range(int(h/3.5)):
            z0=h-3.62*j-3.26
            for u in [-.298,0,.298]:
                block(rng.choice(glass),*q(u*width,-deep*.5,z0),1.21,.29,2.15,a)
            if j%2==0:
                block('ddceb8',*q(0,-deep*.5-.57,z0-.12),width*.91,1.34,.29,a)
                block('665041',*q(0,-deep*.5-1.17,z0+.64),width*.86,.107,.12,a)
                for u in [-.43,-.12,.12,.43]:
                    block('6b554b',*q(u*width,-deep*.5-1.17,z0),.105,.11,.68,a)
        return z
    for i in range(5700):
        py=rng.uniform(730,2490)
        px=rng.uniform(-1325,1230)
        if abs(px)>py*.886:continue
        g=ground(px,py)
        if g< -18 or g>235:continue
        change=ground(px,py+12)-ground(px,py-12)
        if abs(change)>23 or rng.random()<(g+24)/325:continue
        if abs((px+57)%337-173)<38:continue
        if any(abs(px-a)<18 and abs(py-b)<16 for a,b in plots):continue
        plots.append((px,py))
        home(px,py,g)
    plants=[]
    for i in range(14500):
        py=rng.uniform(580,2460)
        px=rng.uniform(-1400,1400)
        if abs(px)>py*.87:continue
        g=ground(px,py)
        if g<-18 or g>540:continue
        plants.append((px,py,g,rng.uniform(2.15,6.33)))
    canopy(plants)
    # A low seawall joins the coastline, including areas where cells
    # at sea level were excluded from the terrain mesh.
    block('90745d',0,854,-54,1660,317,33.5)
    block('cab288',0,697,-21.7,1661,4.,2.75)
    print('CLIFF HOMES',len(plots))

if key=='giza':
    monuments()
elif key=='picchu':
    citadel()
elif key=='amalfi':
    coast_town()

for tint,(points,triangles) in parts.items():
    n=Surface(tint)
    dirt=n.noise(.39,5,.75)
    stone=n.mix(n.step(.035,.725,dirt),'443628',tint)
    geometry('Detail '+tint,points,triangles,n.finish(stone,bump=dirt,meters=.115))

sc.render.filepath=str(dst/f'{key}.png')
bpy.ops.render.render(write_still=True)
