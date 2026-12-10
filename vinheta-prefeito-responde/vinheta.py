import sys, math, random, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
W,H,FPS=1080,1920,30
D=sys.argv[1]; OUT=sys.argv[2]; DUR=float(sys.argv[3]) if len(sys.argv)>3 else 4.0
FD='/tmp/claude-0/s/712962194888/scratchpad/fonts/'
rng=np.random.default_rng(7)
G_BRIGHT=(46,224,112); G_DARK=(6,58,28); G_LIME=(150,255,170)
def ease_out_back(t,s=1.6):
    t=min(max(t,0),1); t-=1; return t*t*((s+1)*t+s)+1
def ease_out(t): t=min(max(t,0),1); return 1-(1-t)**3
# ---------- background
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
bg=np.zeros((H,W,3),np.float32)+np.array([3,14,8],np.float32)
for cx,cy,r,a in [(-100,2000,1100,1.0),(1200,-150,1000,0.8)]:
    d=np.sqrt((xx-cx)**2+(yy-cy)**2)/r; g=np.clip(1-d,0,1)**2.2*a
    bg+=g[...,None]*np.array([20,170,80],np.float32)
sp=rng.random((H,W))>0.9975; bg[sp]+=np.array([70,110,85])
bg=Image.fromarray(np.clip(bg,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
# ---------- cutout with white sticker border
cut=Image.open(D+'/f0_cut.png').convert('RGBA')
bb=cut.getchannel('A').point(lambda v:255 if v>40 else 0).getbbox()
cut=cut.crop((0,bb[1],W,1370))           # head to just above knee/overlays
a=cut.getchannel('A')
border=a.filter(ImageFilter.MaxFilter(31)).filter(ImageFilter.GaussianBlur(1.2)).point(lambda v:255 if v>110 else 0)
sticker=Image.new('RGBA',cut.size,(255,255,255,0)); sticker.putalpha(border)
sticker.alpha_composite(cut)
S=1.12; sticker=sticker.resize((int(sticker.width*S),int(sticker.height*S)),Image.LANCZOS)
SX=(W-sticker.width)//2+20; SY=H-sticker.height+70
# ---------- title
def grunge(img,density=0.0035,seed=1):
    r=np.random.default_rng(seed); al=np.array(img.getchannel('A')).astype(np.float32)
    holes=(r.random(al.shape)<density).astype(np.uint8)*255
    holes=np.array(Image.fromarray(holes).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(2.2)))
    al=al*(1-np.clip(holes/255*2.2,0,1)*0.9); img.putalpha(Image.fromarray(al.astype(np.uint8))); return img
fT=ImageFont.truetype(FD+'Anton-Regular.ttf',250)
word="RESPONDE"; letters=[]; x=0
for i,ch in enumerate(word):
    w=fT.getbbox(ch)[2]+(10 if i<len(word)-1 else 0)
    L=Image.new('RGBA',(w+40,360),(0,0,0,0)); d=ImageDraw.Draw(L)
    d.text((14,14),ch,font=fT,fill=G_DARK+(255,))        # hard offset (3D slab)
    d.text((0,0),ch,font=fT,fill=G_BRIGHT+(255,))
    letters.append((grunge(L,seed=i),x)); x+=w
TW=x; TX=(W-TW)//2; TY=330
fP=ImageFont.truetype(FD+'Montserrat-VF.ttf',62); fP.set_variation_by_name('ExtraBold')
ptxt="O PREFEITO"; pb=fP.getbbox(ptxt); pw,ph=pb[2]-pb[0]+64,pb[3]+30
pill=Image.new('RGBA',(pw,ph),(0,0,0,0)); d=ImageDraw.Draw(pill)
d.rounded_rectangle((0,0,pw-1,ph-1),radius=14,fill=(255,255,255,255))
d.text((32,12-pb[1]+6),ptxt,font=fP,fill=G_DARK+(255,))
PX=(W-pw)//2; PY=TY+150
# ---------- burst lines (two stop-motion states)
def burst(seed):
    im=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(im); r=random.Random(seed)
    for cx,cy,angs in [(410,930,[195,222,250]),(840,950,[-25,-2,22])]:
        for a in angs:
            a=math.radians(a+r.uniform(-5,5)); r0=r.uniform(95,115); r1=r0+r.uniform(110,150)
            p0=(cx+r0*math.cos(a),cy+r0*math.sin(a)); p1=(cx+r1*math.cos(a),cy+r1*math.sin(a))
            d.line([p0,p1],fill=G_LIME+(255,),width=r.randint(20,26))
    return grunge(im,0.008,seed)
bursts=[burst(1),burst(2)]
def place(canvas,im,x,y,scale=1.0,alpha=1.0):
    if scale!=1.0:
        nw,nh=max(1,int(im.width*scale)),max(1,int(im.height*scale))
        x+= (im.width-nw)//2; y+=(im.height-nh)//2; im=im.resize((nw,nh),Image.BILINEAR)
    if alpha<1.0:
        im=im.copy(); im.putalpha(im.getchannel('A').point(lambda v:int(v*alpha)))
    canvas.alpha_composite(im,(int(x),int(y)))
TR0=3.05
VF=Image.open(sys.argv[4]).convert('RGB') if len(sys.argv)>4 else None
def frame_base(t):
    return frame(t,True)
def frame(t,base=False):
    if not base and t>=TR0: return glitch(t)
    c=bg.convert('RGBA').copy()
    # sticker slide-up
    p=ease_out_back((t-0.12)/0.45,1.2); place(c,sticker,SX,SY+(1-p)*1300 if t>0.12 else H)
    if t>0.55:
        k=int((t-0.55)/0.22)%2; pb_=ease_out_back((t-0.55)/0.2,2.5)
        b=bursts[k]
        if pb_<1: b=b.resize((W,H)); 
        place(c,b,0,0,1.0,min(1,(t-0.55)/0.1))
    for i,(L,lx) in enumerate(letters):
        t0=0.28+i*0.06; q=(t-t0)/0.16
        if q<=0: continue
        s=1+(1-ease_out(q))*0.9; place(c,L,TX+lx,TY,s,min(1,q*1.5))
    q=(t-0.85)/0.25
    if q>0: place(c,pill,PX,PY,ease_out_back(q,2.2)*1.0 if q<1 else 1.0,min(1,q*2))
    # subtle breathing zoom on whole frame
    z=1+0.015*max(0,t-0.9)/3
    if z>1:
        nw,nh=int(W*z),int(H*z); c=c.resize((nw,nh),Image.BILINEAR).crop(((nw-W)//2,(nh-H)//2,(nw-W)//2+W,(nh-H)//2+H))
    return c.convert('RGB')
def rgbsplit(im,off):
    r,g,b=im.split()
    r=ImageChops.offset(r,off,0); b=ImageChops.offset(b,-off,int(off*0.4))
    return Image.merge('RGB',(r,g,b))
LAST=None
def glitch(t):
    global LAST
    if LAST is None: LAST=frame_base(TR0-1/FPS)
    q=(t-TR0)/0.5               # 0..1
    if VF is None: q=min(q,1)*0.5
    k=math.sin(math.pi*min(q,1))  # peak mid
    src=LAST if (q<0.5 or VF is None) else VF
    blur=src.filter(ImageFilter.GaussianBlur(2+38*k))
    out=rgbsplit(blur,int(6+70*k))
    z=1+0.18*k; nw,nh=int(W*z),int(H*z)
    out=out.resize((nw,nh),Image.BILINEAR).crop(((nw-W)//2,(nh-H)//2,(nw-W)//2+W,(nh-H)//2+H))
    tint=Image.new('RGB',(W,H),(60,255,140))
    out=Image.blend(out,tint,0.25*k)
    if VF is not None and q>=0.85: out=Image.blend(out,VF,(q-0.85)/0.15)
    return out
import subprocess
pp=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
   '-c:v','libx264','-crf','16','-preset','medium','-pix_fmt','yuv420p',OUT],stdin=subprocess.PIPE)
for n in range(int(DUR*FPS)):
    pp.stdin.write(frame(n/FPS).tobytes())
pp.stdin.close(); pp.wait()
