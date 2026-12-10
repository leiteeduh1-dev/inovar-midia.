import sys, math, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
D=sys.argv[1]; OUT=sys.argv[2]; FD='/tmp/claude-0/s/712962194888/scratchpad/fonts/'
SW,SH,NS=1080,1350,5; W=SW*NS
PINK=(224,92,178); PINK_D=(186,58,145); PINK_L=(247,170,218); INK=(70,52,62)
def font(name,size,var=None):
    f=ImageFont.truetype(FD+name,size)
    if var: f.set_variation_by_name(var)
    return f
F_SANS=lambda s:font('Montserrat-VF.ttf',s,'ExtraBold')
F_SANS_M=lambda s:font('Montserrat-VF.ttf',s,'SemiBold')
F_IT=lambda s:font('PlayfairDisplay-Italic-VF.ttf',s,'Bold Italic')
# ---------- background
yy,xx=np.mgrid[0:SH,0:W].astype(np.float32)
bg=np.zeros((SH,W,3),np.float32)+np.array([250,246,243],np.float32)
for k in range(NS):
    cx=k*SW+SW/2; d=np.sqrt(((xx-cx)/SW)**2+((yy-SH*0.45)/SH)**2)
    bg-= (np.clip(d-0.35,0,1)**1.5*28)[...,None]*(np.abs(xx-cx)<SW/2)[...,None]
rng=np.random.default_rng(5); bg+=rng.normal(0,1.6,bg.shape)
canvas=Image.fromarray(np.clip(bg,0,255).astype(np.uint8)).convert('RGBA')
# soft snow/confetti dots
cd=ImageDraw.Draw(canvas)
for _ in range(140):
    x=rng.uniform(0,W); y=rng.uniform(0,SH*0.42); r=rng.uniform(2,5)
    cd.ellipse((x-r,y-r,x+r,y+r),fill=PINK_L+(int(rng.uniform(60,140)),))
# ---------- helpers
def text_line(img,parts,cx,y):
    """parts: list of (text,font,color); drawn centered on cx, baseline-aligned"""
    d=ImageDraw.Draw(img); widths=[d.textlength(t,font=f) for t,f,c in parts]
    gap=18; tot=sum(widths)+gap*(len(parts)-1); x=cx-tot/2
    asc=max(f.getmetrics()[0] for t,f,c in parts)
    for (t,f,c),w in zip(parts,widths):
        d.text((x,y+asc-f.getmetrics()[0]),t,font=f,fill=c); x+=w+gap
def catmull(pts,n=40):
    P=[pts[0]]+pts+[pts[-1]]; out=[]
    for i in range(1,len(P)-2):
        p0,p1,p2,p3=map(np.array,(P[i-1],P[i],P[i+1],P[i+2]))
        for t in np.linspace(0,1,n,endpoint=False):
            out.append(0.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t**3))
    out.append(np.array(pts[-1])); return np.array(out)
def resample(c,step=3):
    seg=np.sqrt((np.diff(c,axis=0)**2).sum(1)); s=np.concatenate([[0],np.cumsum(seg)])
    t=np.arange(0,s[-1],step); return np.stack([np.interp(t,s,c[:,0]),np.interp(t,s,c[:,1])],1)
def draw_rope(img,pts,w=26):
    c=resample(catmull(pts)); 
    sh=Image.new('RGBA',img.size,(0,0,0,0)); d=ImageDraw.Draw(sh)
    d.line([tuple(p+[6,14]) for p in c],fill=(90,40,70,70),width=w,joint='curve')
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(9)))
    d=ImageDraw.Draw(img)
    d.line([tuple(p) for p in c],fill=PINK,width=w,joint='curve')
    for p in c: d.ellipse((p[0]-w/2,p[1]-w/2,p[0]+w/2,p[1]+w/2),fill=PINK)
    # twist stripes
    for i in range(0,len(c)-2,5):
        p=c[i]; q=c[min(i+2,len(c)-1)]; tdir=(q-p)/ (np.linalg.norm(q-p)+1e-6); n=np.array([-tdir[1],tdir[0]])
        a=p+n*w*0.45-tdir*4; b=p-n*w*0.45+tdir*4
        d.line([tuple(a),tuple(b)],fill=PINK_D,width=3)
        d.line([tuple(a+tdir*3),tuple(b+tdir*3)],fill=PINK_L,width=2)
def bow(img,cx,cy,s=1.0,ang=0):
    L=Image.new('RGBA',(400,400),(0,0,0,0)); d=ImageDraw.Draw(L); c=200
    for side in (-1,1):
        d.polygon([(c,c),(c+side*120,c-75),(c+side*135,c+5),(c+side*110,c+55)],fill=PINK)
        d.polygon([(c,c),(c+side*95,c-48),(c+side*105,c+5),(c+side*88,c+35)],fill=PINK_D)
        d.polygon([(c-side*6,c+10),(c+side*55,c+150),(c+side*85,c+135),(c+side*18,c+5)],fill=PINK)
    d.ellipse((c-26,c-24,c+26,c+28),fill=PINK); d.ellipse((c-14,c-14,c+8,c+4),fill=PINK_L)
    L=L.rotate(ang,resample=Image.BICUBIC).resize((int(400*s),int(400*s)),Image.LANCZOS)
    shd=Image.new('RGBA',L.size,(0,0,0,0)); shd.putalpha(L.getchannel('A').point(lambda v:v*0.3))
    img.alpha_composite(shd.filter(ImageFilter.GaussianBlur(6)),(int(cx-L.width/2+5),int(cy-L.height/2+10)))
    img.alpha_composite(L,(int(cx-L.width/2),int(cy-L.height/2)))
def place_cut(img,path,cx,bottom,maxw,maxh):
    im=Image.open(path).convert('RGBA'); bb=im.getchannel('A').point(lambda v:255 if v>60 else 0).getbbox(); im=im.crop(bb)
    s=min(maxw/im.width,maxh/im.height); im=im.resize((int(im.width*s),int(im.height*s)),Image.LANCZOS)
    x=int(cx-im.width/2); y=int(bottom-im.height)
    sh=Image.new('RGBA',img.size,(0,0,0,0)); d=ImageDraw.Draw(sh)
    d.ellipse((x+im.width*0.08,bottom-40,x+im.width*0.92,bottom+30),fill=(80,40,50,90))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(22)))
    img.alpha_composite(im,(x,y)); return (x,y,im.width,im.height)
# ---------- rope path (through all slides), drawn under desserts
X=lambda k,x:k*SW+x
rope=[(330,1125),(X(0,520),1150),(X(0,900),1060),(X(1,150),930),(X(1,540),900),
      (X(1,960),930),(X(2,120),1120),(X(2,540),930),(X(2,980),960),(X(3,140),1130),
      (X(3,540),930),(X(3,960),950),(X(4,130),1100),(X(4,230),1060)]
draw_rope(canvas,rope)
# ---------- photo cards
def make_card(path,tw,th,fy=0.5,fx=0.5,rad=30,pad=18):
    ph=Image.open(path).convert('RGB'); sc=max(tw/ph.width,th/ph.height)
    ph=ph.resize((int(ph.width*sc),int(ph.height*sc)),Image.LANCZOS)
    ox=int((ph.width-tw)*fx); oy=int((ph.height-th)*fy); ph=ph.crop((ox,oy,ox+tw,oy+th))
    card=Image.new('RGBA',(tw+2*pad,th+2*pad),(255,255,255,0))
    m=Image.new('L',card.size,0); ImageDraw.Draw(m).rounded_rectangle((0,0,card.width-1,card.height-1),radius=rad+pad,fill=255)
    card.paste((255,255,255,255),(0,0),m)
    pm=Image.new('L',ph.size,0); ImageDraw.Draw(pm).rounded_rectangle((0,0,tw-1,th-1),radius=rad,fill=255)
    card.paste(ph,(pad,pad),pm); return card
def put_card(card,cx,top,ang):
    c=card.rotate(ang,resample=Image.BICUBIC,expand=True)
    sh=Image.new('RGBA',canvas.size,(0,0,0,0)); sh.paste((90,40,70,85),(int(cx-c.width/2+10),top+26),c.getchannel('A'))
    canvas.alpha_composite(sh.filter(ImageFilter.GaussianBlur(22)))
    canvas.alpha_composite(c,(int(cx-c.width/2),top))
put_card(make_card(D+'/banoffee.png',800,700,fy=0.42),X(1,540),470,2.5)
put_card(make_card(D+'/brigadeirao.png',840,680,fy=0.55,fx=0.45),X(2,540),480,-2.5)
put_card(make_card(D+'/morango.png',840,680,fy=0.5,fx=0.5),X(3,540),560,2.5)
put_card(make_card(D+'/juntos.png',800,760,fy=0.35),X(4,540),330,-2)
bow(canvas,X(1,140),930,0.6,10); bow(canvas,X(2,140),1110,0.6,-8); bow(canvas,X(3,140),1120,0.6,8); bow(canvas,X(4,170),1070,0.6,-12)
# ---------- slide 1: santa mitten pulling the rope (original drawing)
RED=(206,38,52); RED_D=(150,20,36); RED_L=(236,90,96)
M=Image.new('RGBA',(700,520),(0,0,0,0)); d=ImageDraw.Draw(M); OL=(120,14,28); ow=6
d.rectangle((-40,170,200,380),fill=RED,outline=OL,width=ow)                        # sleeve
d.rectangle((-40,345,200,380),fill=(186,30,46))
d.rounded_rectangle((235,130,470,400),radius=100,fill=RED,outline=OL,width=ow)      # fist
d.pieslice((235,250,470,400),0,180,fill=(186,30,46))                                      # bottom shade
d.rounded_rectangle((235,130,470,400),radius=100,outline=OL,width=ow)
for yy_ in (205,265,325):                                                           # knuckle lines
    d.arc((395,yy_-28,455,yy_+28),300,60,fill=OL,width=5)
d.rounded_rectangle((300,200,455,280),radius=40,fill=RED,outline=OL,width=ow)       # thumb across rope
d.ellipse((318,212,350,236),fill=RED_L)
fur=(255,255,255); fo=(215,205,210)
for i in range(8):                                                                  # fluffy cuff
    yy_=150+i*32; d.ellipse((170,yy_-6,262,yy_+60),fill=fur,outline=fo,width=3)
d.rounded_rectangle((185,150,250,410),radius=30,fill=fur)
sh=Image.new('RGBA',M.size,(0,0,0,0)); sh.putalpha(M.getchannel('A').point(lambda v:v*0.35))
M=M.rotate(8,resample=Image.BICUBIC,expand=False)
sh=sh.rotate(8,resample=Image.BICUBIC,expand=False)
canvas.alpha_composite(sh.filter(ImageFilter.GaussianBlur(14)),(-60+10,880+18))
canvas.alpha_composite(M,(-60,880))
# ---------- texts
text_line(canvas,[('Se você',F_SANS(130),PINK)],X(0,540),300)
text_line(canvas,[('bobear...',F_IT(210),PINK)],X(0,540),440)
ImageDraw.Draw(canvas).text((X(0,800),1290),'arrasta pro lado  →',font=F_SANS_M(34),fill=(170,140,155),anchor='mm')
text_line(canvas,[('...alguém leva a sua',F_SANS(64),INK)],X(1,540),150)
text_line(canvas,[('Banoffee!',F_IT(150),PINK)],X(1,540),240)
text_line(canvas,[('...e o seu',F_SANS(64),INK)],X(2,540),150)
text_line(canvas,[('Brigadeirão!',F_IT(150),PINK)],X(2,540),240)
text_line(canvas,[('...e até a sua',F_SANS(64),INK)],X(3,540),150)
text_line(canvas,[('Torta de',F_IT(140),PINK)],X(3,540),235)
text_line(canvas,[('Morango!',F_IT(140),PINK)],X(3,540),390)
text_line(canvas,[('Não',F_SANS(96),PINK),('bobeia!',F_IT(112),PINK)],X(4,540),95)
d=ImageDraw.Draw(canvas)
d.text((X(4,540),1185),'Garanta os três para o seu Natal',font=F_SANS_M(44),fill=INK,anchor='mm')
pw,ph_=640,96; px,py=X(4,540)-pw/2,1225
d.rounded_rectangle((px,py,px+pw,py+ph_),radius=48,fill=PINK)
d.text((X(4,540),py+ph_/2+2),'FAÇA SUA ENCOMENDA',font=F_SANS(44),fill=(255,255,255),anchor='mm')
# ---------- export
canvas=canvas.convert('RGB'); canvas.save(OUT+'/panorama.jpg',quality=92)
for k in range(NS): canvas.crop((k*SW,0,(k+1)*SW,SH)).save(f'{OUT}/slide-{k+1}.jpg',quality=95)
