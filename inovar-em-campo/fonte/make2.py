from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
import numpy as np
from logo_fn import xcmg_logo
S=2
def mfont(size,w):
    f=ImageFont.truetype('Montserrat.ttf',size); f.set_variation_by_name(w); return f
bg=Image.open('in.jpg').convert('RGB')
W,H=bg.size
bg=bg.resize((W*S,H*S),Image.LANCZOS); W,H=bg.size
bg=ImageEnhance.Contrast(bg).enhance(1.06); bg=ImageEnhance.Color(bg).enhance(1.08)
m=Image.open('mask.png').convert('L').resize((W,H),Image.LANCZOS)
ma=np.clip((np.asarray(m)/255.-0.12)/0.45,0,1)[...,None]

# ---- big word: solid white block letters, subtle depth, scene lighting
txt='INOVAR'
target_w=1180*S
fs=300*S
while True:
    F=mfont(fs,b'Black'); l,t,r,b=F.getbbox(txt)
    if r-l<=target_w: break
    fs-=2
tw,th=r-l,b-t
if th>235*S:  # keep above the engine housing
    fs=int(fs*235*S/th); F=mfont(fs,b'Black'); l,t,r,b=F.getbbox(txt); tw,th=r-l,b-t
pad=80*S
cw,ch=tw+2*pad,th+2*pad
glyph=Image.new('L',(cw,ch),0); ImageDraw.Draw(glyph).text((pad-l,pad-t),txt,font=F,fill=255)
G=np.asarray(glyph).astype(float)/255
depth=9*S
layer=np.zeros((ch,cw,4))
# soft cast shadow on sky (light from front-left, low sun)
sh=Image.new('L',(cw,ch),0); sh.paste(glyph,(int(depth*1.6),int(depth*1.2)))
sh=np.asarray(sh.filter(ImageFilter.GaussianBlur(14*S))).astype(float)/255*0.35
def over(dst,rgb,a):
    a=a[...,None]; dst[...,:3]=dst[...,:3]*(1-a)+np.array(rgb,float)*a if np.ndim(rgb)==1 else dst[...,:3]*(1-a)+rgb*a
    dst[...,3:]=dst[...,3:]*(1-a)+a
    return dst
layer=over(layer,np.array([20,25,35.]),sh)
# extrusion: graded grey (side faces in shade)
for i in range(depth,0,-1):
    f=i/depth
    shifted=np.zeros_like(G); shifted[i:,i:]=G[:-i,:-i]
    col=np.array([150,156,166.])*(1-f)+np.array([88,94,106.])*f
    layer=over(layer,col,shifted)
# face: white with warm sunlight from left/top, slight falloff
yy,xx=np.mgrid[0:ch,0:cw]
light=1-0.10*(yy/ch)-0.05*(xx/cw)
face=np.stack([255*light,250*light,242*light],-1)
face=np.clip(face,0,255)
layer=over(layer,face,G)
# inner bevel highlight on top-left edges
er=np.asarray(glyph.filter(ImageFilter.MinFilter(5))).astype(float)/255
shift=np.zeros_like(er); shift[3:,3:]=er[:-3,:-3]
edge=np.clip(G-shift,0,1)*0.6
layer=over(layer,np.array([255,255,255.]),edge)
# match photo: tiny blur + grain
L=Image.fromarray(np.clip(layer,0,255).astype('uint8') if False else None) if False else None
rgb=Image.fromarray(np.clip(layer[...,:3],0,255).astype('uint8')).filter(ImageFilter.GaussianBlur(0.8))
alpha=Image.fromarray(np.clip(layer[...,3]*255,0,255).astype('uint8')).filter(ImageFilter.GaussianBlur(0.8))
rgbn=np.asarray(rgb).astype(float)+np.random.normal(0,4.5,(ch,cw,1))
L=Image.fromarray(np.clip(rgbn,0,255).astype('uint8')); L.putalpha(alpha)
x=(W-tw)//2-pad; y=20*S-pad
back=bg.copy().convert('RGBA'); back.alpha_composite(L,(x,y))
out=np.asarray(bg).astype(float)*ma+np.asarray(back.convert('RGB')).astype(float)*(1-ma)
img=Image.fromarray(out.astype('uint8')).convert('RGBA')

# ---- subtle bottom gradient
gh=300*S
ga=(np.linspace(0,1,gh)**1.6*150).astype('uint8')
grad=Image.new('RGBA',(W,gh),(10,16,32,0)); grad.putalpha(Image.fromarray(np.repeat(ga[:,None],W,1)))
img.alpha_composite(grad,(0,H-gh))

# ---- EM CAMPO: clean, wide tracking, soft shadow
def tracked(draw_img,text,font,cx,cy,track,fill,shadow=True):
    widths=[font.getbbox(c)[2]-font.getbbox(c)[0] if c!=' ' else font.getlength(' ') for c in text]
    adv=[font.getlength(c) for c in text]
    total=sum(adv)+track*(len(text)-1)
    bb=font.getbbox(text)
    tl=Image.new('L',(int(total)+40,bb[3]+40),0); d=ImageDraw.Draw(tl); xx=20
    for c,a in zip(text,adv):
        d.text((xx,20),c,font=font,fill=255); xx+=a+track
    gb=tl.getbbox(); tl=tl.crop(gb)
    px,py=int(cx-tl.width/2),int(cy-tl.height/2)
    if shadow:
        s_=Image.new('L',draw_img.size,0); s_.paste(tl,(px+2*S,py+4*S))
        s_=s_.filter(ImageFilter.GaussianBlur(8*S)).point(lambda v:int(v*0.55))
        draw_img.paste((0,0,0,255),(0,0),s_) if False else draw_img.alpha_composite(Image.merge('RGBA',[Image.new('L',draw_img.size,0)]*3+[s_]))
    col=Image.new('RGBA',tl.size,fill+(255,)); col.putalpha(tl)
    draw_img.alpha_composite(col,(px,py))
    return px,py,tl.width,tl.height
F2=mfont(92*S,b'ExtraBold')
cx=W//2
_,py,_,hh=tracked(img,'EM CAMPO',F2,cx,H-215*S,26*S,(255,255,255))

# ---- lockup INOVAR SERVICE | XCMG
by=H-95*S
F3=mfont(30*S,b'Bold')
tag='INOVAR SERVICE'
logo=xcmg_logo(36*S)
# measure tag tracked
adv=sum(F3.getlength(c) for c in tag)+4*S*(len(tag)-1)
sep=30*S
total=adv+sep*2+logo.width
x0=cx-total/2
tracked(img,tag,F3,x0+adv/2,by,4*S,(255,255,255),shadow=False)
d=ImageDraw.Draw(img)
lx=int(x0+adv+sep)
d.rectangle([lx-sep//2-1*S,by-20*S,lx-sep//2+1*S,by+20*S],fill=(255,255,255,200))
img.alpha_composite(logo,(lx+sep//2-10*S,int(by-logo.height/2)))
# thin accent line above
d.rectangle([cx-60*S,py-34*S,cx+60*S,py-29*S],fill=(46,92,230))
img=img.convert('RGB')
img.save('/home/user/inovar-midia./inovar-em-campo/post-inovar-em-campo.jpg',quality=95)
img.resize((W//2,H//2),Image.LANCZOS).save('preview.jpg',quality=90)
