import bpy,numpy as np,math,sys
from cat import *
class Stage:
    def __init__(s,oz,res=(440,440),samples=32,az=.10,el=.72,dist=20,scale=None,shadow=True):
        s.oz=oz; bpy.ops.wm.read_factory_settings(use_empty=True); sc=s.sc=bpy.context.scene; sc.render.engine='CYCLES'; c=sc.cycles; c.device='CPU'; c.samples=samples; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.use_adaptive_sampling=True; c.adaptive_threshold=.03
        c.max_bounces=5; c.diffuse_bounces=2; c.glossy_bounces=3; c.transmission_bounces=4; c.transparent_max_bounces=4; c.caustics_reflective=c.caustics_refractive=False; sc.cycles_curves.shape='RIBBONS'
        sc.render.threads_mode='AUTO'; sc.render.use_persistent_data=False; sc.render.film_transparent=True; sc.render.resolution_x,sc.render.resolution_y=res; sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'
        w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; bg=w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground'); bg.inputs[0].default_value=(.80,.86,1,1); bg.inputs[1].default_value=.42
        def light(loc,to,size,e,col):
            l=bpy.data.lights.new('l','AREA'); l.shape='DISK'; l.size=size; l.energy=e; l.color=col; o=bpy.data.objects.new('l',l); sc.collection.objects.link(o); s.aim(o,loc,to); return o
        light((-2.5,8,4.5),(0,1,0),3.2,1500,(1,.95,.87)); light((4,4,6),(0,1.3,0),4,330,(1,.93,.85)); light((-3,4.5,-5),(0,1.4,0),2.5,520,(.92,.96,1))
        cam=bpy.data.cameras.new('c'); s.cam=bpy.data.objects.new('c',cam); sc.collection.objects.link(s.cam); sc.camera=s.cam; s.view(az,el,dist)
        s.me=s.mesh('body',oz.f,len(oz.v)); a=s.me.attributes.new('col','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.concatenate([oz.col*.8,np.ones((len(oz.v),1))],1).ravel().astype('f'))
        s.me.materials.append(s.mat('skin',lambda n,b:s.link(n,s.attr(n,'col'),b.inputs['Base Color']),Roughness=.75))
        s.hair=None; s.hm=s.hairmat(); s.wm=s.mat('whisker',None,**{'Base Color':(.95,.93,.9,1),'Roughness':.3})
        s.parts={}
        eye=s.mat('eye',s.iris,Roughness=.12,**{'Coat Weight':1.,'Coat Roughness':.01,'Specular IOR Level':.5})
        for n,z in(('R',1),('L',-1)): s.parts['eye'+n]=s.sphere('eye'+n,eye)
        s.nose()
        if shadow:
            bpy.ops.mesh.primitive_plane_add(size=40); p=bpy.context.object; p.is_shadow_catcher=True
    # Blender is z up: (x,y,z) here -> (x,-z,y) there
    @staticmethod
    def up(a): a=np.asarray(a,float); return np.stack([a[...,0],-a[...,2],a[...,1]],-1)
    def aim(s,o,loc,to):
        from mathutils import Vector
        l,t=Vector(s.up(loc)),Vector(s.up(to)); o.location=l; o.rotation_euler=(t-l).to_track_quat('-Z','Y').to_euler()
    def view(s,az,el,dist,at=(-.1,1.25,0),width=5.0):
        d=V(math.sin(az)*math.cos(el),math.sin(el),math.cos(az)*math.cos(el)); s.aim(s.cam,V(*at)+d*dist,at); s.cam.data.angle=2*math.atan(width/2/dist)
    def mesh(s,n,f,nv):
        me=bpy.data.meshes.new(n); me.from_pydata(np.zeros((nv,3)).tolist(),[],f.tolist()); me.shade_smooth(); o=bpy.data.objects.new(n,me); s.sc.collection.objects.link(o); return me
    def link(s,n,a,b): n.links.new(a,b)
    def attr(s,n,k): a=n.nodes.new('ShaderNodeAttribute'); a.attribute_name=k; return a.outputs['Color']
    def mat(s,name,fn,**k):
        m=bpy.data.materials.new(name); m.use_nodes=True; b=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED')
        for a,v in k.items(): b.inputs[a].default_value=v
        if fn: fn(m.node_tree,b)
        return m
    def hairmat(s):
        m=bpy.data.materials.new('hair'); m.use_nodes=True; n=m.node_tree; n.nodes.clear(); o=n.nodes.new('ShaderNodeOutputMaterial'); h=n.nodes.new('ShaderNodeBsdfHairPrincipled'); h.parametrization='COLOR'; h.inputs['Roughness'].default_value=.38; h.inputs['Radial Roughness'].default_value=.6
        a=n.nodes.new('ShaderNodeAttribute'); a.attribute_name='col'; n.links.new(a.outputs['Color'],h.inputs['Color']); d=n.nodes.new('ShaderNodeBsdfDiffuse'); n.links.new(a.outputs['Color'],d.inputs['Color']); x=n.nodes.new('ShaderNodeMixShader'); x.inputs[0].default_value=.55; n.links.new(h.outputs[0],x.inputs[1]); n.links.new(d.outputs[0],x.inputs[2]); n.links.new(x.outputs[0],o.inputs['Surface']); return m
    def iris(s,n,b):
        # drawn on the eyeball: +x looks out. Angle from the axis -> pupil, iris, dark ring, white
        t=n.nodes.new('ShaderNodeTexCoord'); sp=n.nodes.new('ShaderNodeSeparateXYZ'); n.links.new(t.outputs['Object'],sp.inputs[0])
        cb=n.nodes.new('ShaderNodeCombineXYZ'); mu=n.nodes.new('ShaderNodeMath'); mu.operation='MULTIPLY'; mu.inputs[1].default_value=1.22; n.links.new(sp.outputs[1],mu.inputs[0]); n.links.new(mu.outputs[0],cb.inputs[1]); n.links.new(sp.outputs[2],cb.inputs[2])
        cc=n.nodes.new('ShaderNodeCombineXYZ'); n.links.new(sp.outputs[1],cc.inputs[1]); n.links.new(sp.outputs[2],cc.inputs[2])
        L=[]
        for q in(cb,cc): l=n.nodes.new('ShaderNodeVectorMath'); l.operation='LENGTH'; n.links.new(q.outputs[0],l.inputs[0]); L.append(l.outputs['Value'])
        r=n.nodes.new('ShaderNodeValToRGB'); n.links.new(L[1],r.inputs[0]); e=r.color_ramp.elements; e[0].position=.40; e[0].color=(.50,.47,.10,1); e[1].position=.70; e[1].color=(.27,.33,.07,1)
        for p,c in((.80,(.10,.13,.03,1)),(.86,(.015,.015,.01,1)),(.93,(.02,.018,.015,1))): k=e.new(p); k.color=c
        no=n.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value=9; n.links.new(t.outputs['Object'],no.inputs['Vector']); mx=n.nodes.new('ShaderNodeMixRGB'); mx.blend_type='OVERLAY'; mx.inputs[0].default_value=.5; n.links.new(r.outputs[0],mx.inputs[1]); n.links.new(no.outputs[0],mx.inputs[2])
        s.pupil=n.nodes.new('ShaderNodeMapRange'); s.pupil.inputs[1].default_value=.47; s.pupil.inputs[2].default_value=.52; n.links.new(L[0],s.pupil.inputs[0])
        m2=n.nodes.new('ShaderNodeMixRGB'); n.links.new(s.pupil.outputs[0],m2.inputs[0]); m2.inputs[1].default_value=(.003,.003,.003,1); n.links.new(mx.outputs[0],m2.inputs[2]); n.links.new(m2.outputs[0],b.inputs['Base Color'])
    def sphere(s,n,m):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,radius=1); o=bpy.context.object; o.name=n; bpy.ops.object.shade_smooth(); o.data.materials.append(m); return o
    def nose(s):
        q=np.linspace(-1,1,34); G=np.stack(np.meshgrid(q,q,q,indexing='ij'),-1); m=G.copy(); m[...,2]=np.abs(m[...,2])
        d=ell(m,(0,.08,.18),(.30,.27,.34)); d=smin(d,ell(G,(.02,-.22,0),(.26,.34,.22)),.16); d=smax(d,-ell(m,(.16,-.10,.36),(.22,.13,.13)),.07)
        v,f,_,_=marching_cubes(d.astype('f'),0,spacing=(2/33,)*3); v=v-1; f=f[:,::-1] if (np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])*v[f[:,0]]).sum()<0 else f
        s.nv=h2w(v*V(.17,.20,.275)+V(s.front(-.17)-.045,-.180,0)); s.nm=s.mesh('nose',f,len(v)); s.nm.materials.append(s.mat('nose',None,**{'Base Color':(.62,.24,.21,1),'Roughness':.42,'Subsurface Weight':.2,'Subsurface Scale':.05}))
        r=np.random.default_rng(3); s.wh=[]
        for z in(1,-1):
            for i in range(9): y=-.29-.05*(i%3); x=.97-.075*(i//3); L=.85+.25*r.random(); a=V(x,y,.20*z+.02*(i//3)*z); s.wh.append((a,a+V(.10-.18*(i//3),.10-.10*(i%3)+.05*r.random(),.55*z)*L,a+V(-.12-.28*(i//3),.02-.22*(i%3),1.05*z)*L,.0042))
            for i in range(4): a=V(.62-.03*i,.36,(.30+.05*i)*z); L=.6+.2*r.random(); s.wh.append((a,a+V(.12,.30,.10*z)*L,a+V(.0,.62,(.25+.12*i)*z)*L,.0032))
    @staticmethod
    def front(y):
        x=np.linspace(.6,1.4,800); d=head(np.stack([x,x*0+y,x*0],-1)); return x[d<0].max()
    @staticmethod
    def app(M,p): return p@M[:3,:3].T+M[:3,3]
    def curves(s,name,P,rad,col,mat):
        c=bpy.data.hair_curves.new(name); n,k=P.shape[:2]; c.add_curves([k]*n); c.position_data.foreach_set('vector',s.up(P).ravel().astype('f')); a=c.attributes.get('radius') or c.attributes.new('radius','FLOAT','POINT'); a.data.foreach_set('value',rad.ravel().astype('f'))
        if col is not None: a=c.attributes.new('col','FLOAT_COLOR','CURVE'); a.data.foreach_set('color',np.concatenate([col,np.ones((n,1))],1).ravel().astype('f'))
        c.materials.append(mat); o=bpy.data.objects.new(name,c); s.sc.collection.objects.link(o); return o
    def set(s,M,look=(0,0),pupil=.60,**k):
        from mathutils import Matrix
        oz=s.oz; v,n,P=oz.pose(M,**k); s.me.vertices.foreach_set('co',s.up(v).ravel().astype('f')); s.me.update()
        for q in(s.hair,getattr(s,'wo',None)):
            if q: d=q.data; bpy.data.objects.remove(q); bpy.data.hair_curves.remove(d)
        tp=np.array([1,1,.95,.8,.55,.12]); s.hair=s.curves('hair',P,oz.rad[:,None]*tp,oz.hc,s.hm); H=M[ID['head']]
        t=np.linspace(0,1,12)[:,None]; w=np.array([s.app(H,h2w(a*(1-t)**2+2*b*t*(1-t)+c*t*t)) for a,b,c,_ in s.wh]); s.wo=s.curves('wh',w,np.array([r*(1-.85*t.ravel()) for *_,r in s.wh]),None,s.wm)
        s.nm.vertices.foreach_set('co',s.up(s.app(H,s.nv)).ravel().astype('f')); s.nm.update()
        for m,z in(('R',1),('L',-1)):
            R=H[:3,:3]@RY(look[0])@RZ(look[1])@RY(-EA*z*.88); c=s.app(H,h2w(EY*V(1,1,z))); U=np.array([[1,0,0],[0,0,-1],[0,1,0]],float); A=np.eye(4); A[:3,:3]=U@R@U.T*ER*HS*.992; A[:3,3]=U@c; s.parts['eye'+m].matrix_world=Matrix(A.tolist())
        s.pupil.inputs[1].default_value=pupil; s.pupil.inputs[2].default_value=pupil+.05
    def shoot(s,path): s.sc.render.filepath=path; bpy.ops.render.render(write_still=True)
