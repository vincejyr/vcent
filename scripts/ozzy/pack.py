# Packs the filmed frames into one picture per move: python3 pack.py frames_dir out_dir
import sys,json,glob,os,re,time; from PIL import Image; import numpy as np
src,out=sys.argv[1:3]; os.makedirs(out,exist_ok=True); m=json.load(open(src+'/meta.json')); J={'v':int(time.time())}
names={}
for p in sorted(glob.glob(src+'/*-*.png')): names.setdefault(re.match(r'(.+)-\d+\.png',os.path.basename(p))[1],[]).append(p)
for tag,k,q in(('l',1,int(os.environ.get('Q','80'))),('s',.55,78)):
    ox,oy=m['origin']; J[tag]=dict(ppu=m['ppu']*k,origin=[ox*k,oy*k],clips={}); tot=0
    for c,ps in names.items():
        fr=[Image.open(p) for p in ps]; b=np.array([Image.fromarray((np.asarray(f)[...,3]>6).astype('u1')*255).getbbox() for f in fr]); x0,y0=b[:,0].min(),b[:,1].min(); x1,y1=b[:,2].max(),b[:,3].max(); x0-=x0%2; y0-=y0%2
        w,h=int(round((x1-x0)*k)),int(round((y1-y0)*k)); cols=max(1,min(len(fr),4000//w)); W=Image.new('RGBA',(cols*w,-(-len(fr)//cols)*h))
        for i,f in enumerate(fr):
            a=np.asarray(f.crop((x0,y0,x1,y1)),float); a=a.copy(); a[...,:3]*=a[...,3:]/255; g=[Image.fromarray(a[...,j].astype('f')).resize((w,h),Image.LANCZOS) if k!=1 else Image.fromarray(a[...,j].astype('f')) for j in range(4)]; a=np.stack([np.asarray(z) for z in g],-1).clip(0,255); a[...,:3]=np.minimum(255,a[...,:3]/np.maximum(a[...,3:],1)*255)
            W.paste(Image.fromarray(a.round().astype('u1')),(i%cols*w,i//cols*h))
        n='side' if c=='left' else c; p=f'{out}/{tag}-{n}.webp'; W.save(p,quality=q,method=6,alpha_quality=80); tot+=os.path.getsize(p); J[tag]['clips'][n]=dict(n=len(fr),w=w,h=h,x=float(x0*k),y=float(y0*k),cols=cols)
    print(tag,tot//1024,'KB')
json.dump(J,open(out+'/ozzy.json','w'),separators=(',',':'))
