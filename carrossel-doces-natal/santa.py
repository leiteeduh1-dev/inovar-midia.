import sys, math
from PIL import Image, ImageDraw, ImageFilter
K=2  # supersample
W,H=760,900
im=Image.new('RGBA',(W*K,H*K),(0,0,0,0)); d=ImageDraw.Draw(im)
def S(*v): return [x*K for x in v]
OL=(70,20,30); ow=6*K
RED=(208,36,52); RED_D=(165,22,38); WHITE=(255,255,255); FUR=(236,232,236)
SKIN=(246,196,160); SKIN_D=(226,160,130); BLACK=(40,30,35); GOLD=(240,190,60)
def ell(b,fill,out=True): d.ellipse(S(*b),fill=fill,outline=OL if out else None,width=ow if out else 0)
def rr(b,r,fill,out=True): d.rounded_rectangle(S(*b),radius=r*K,fill=fill,outline=OL if out else None,width=ow if out else 0)
def poly(pts,fill,out=True):
    p=[(x*K,y*K) for x,y in pts]; d.polygon(p,fill=fill)
    if out: d.line(p+[p[0]],fill=OL,width=ow,joint='curve')
def thick(a,b,w,fill):
    d.line(S(*a,*b),fill=OL,width=(w+12)*K); 
    for p in (a,b): d.ellipse(S(p[0]-(w+12)/2,p[1]-(w+12)/2,p[0]+(w+12)/2,p[1]+(w+12)/2),fill=OL)
    d.line(S(*a,*b),fill=fill,width=w*K)
    for p in (a,b): d.ellipse(S(p[0]-w/2,p[1]-w/2,p[0]+w/2,p[1]+w/2),fill=fill)
# --- legs (leaning back: feet forward to the right, body back to the left)
thick((250,640),(380,790),70,RED)         # back leg
thick((300,620),(470,760),70,RED)         # front leg
rr((330,760,460,830),30,BLACK)            # back boot
rr((430,730,575,800),30,BLACK)            # front boot
# --- body (tilted back)
body=Image.new('RGBA',(W*K,H*K),(0,0,0,0)); bd=ImageDraw.Draw(body)
bd.ellipse(S(130,330,430,700),fill=RED)
inner=Image.new('RGBA',(W*K,H*K),(0,0,0,0)); idr=ImageDraw.Draw(inner)
idr.rectangle(S(100,560,460,610),fill=BLACK)
idr.rectangle(S(268,300,298,720),fill=WHITE)
idr.rectangle(S(100,560,460,610),fill=BLACK)
idr.rounded_rectangle(S(255,550,315,620),radius=8*K,fill=GOLD,outline=OL,width=4*K)
idr.rounded_rectangle(S(270,565,300,605),radius=4*K,fill=BLACK)
mask=Image.new('L',(W*K,H*K),0); ImageDraw.Draw(mask).ellipse(S(130,330,430,700),fill=255)
body.paste(inner,(0,0),Image.composite(inner.getchannel('A'),Image.new('L',mask.size,0),mask))
bd=ImageDraw.Draw(body); bd.ellipse(S(130,330,430,700),outline=OL,width=ow)
body=body.rotate(14,center=(280*K,520*K),resample=Image.BICUBIC)
im.alpha_composite(body); d=ImageDraw.Draw(im)
# --- arms reaching to the right holding the rope
thick((330,430),(560,470),58,RED)          # back arm
thick((310,470),(545,505),58,RED)          # front arm
for cx,cy in ((560,470),(545,505)):
    ell((cx-12,cy-36,cx+28,cy+36),WHITE)  # cuffs
rr((585,440,660,500),26,BLACK); rr((570,478,648,538),26,BLACK)   # mittens
# --- head
ell((150,160,330,350),SKIN)                                        # face
ell((300,250,340,300),SKIN_D)                                      # ear-ish/cheek side
BEARD=[(140,280),(170,250),(330,250),(360,290),(350,380),(300,440),(240,450),(180,420),(140,360)]
BC=((160,330,40),(210,400,45),(280,410,45),(330,340,40),(250,440,35))
for x,y,r in BC: d.ellipse(S(x-r-6,y-r-6,x+r+6,y+r+6),fill=OL)
poly(BEARD,WHITE)
for x,y,r in BC:
    d.ellipse(S(x-r,y-r,x+r,y+r),fill=WHITE)
poly([(185,265),(245,250),(305,265),(290,295),(245,282),(200,295)],FUR)   # mustache
d.ellipse(S(166,228,196,248),fill=(240,140,140));d.ellipse(S(282,228,312,248),fill=(240,140,140));d.ellipse(S(232,232,262,262),fill=(232,110,110),outline=OL,width=4*K)        # nose
d.arc(S(192,200,226,224),200,340,fill=OL,width=6*K); d.arc(S(264,200,298,224),200,340,fill=OL,width=6*K)  # squint eyes
d.line(S(188,192,224,199),fill=OL,width=6*K); d.line(S(266,199,302,192),fill=OL,width=6*K)          # effort brows
# hat (flopping back)
poly([(150,160),(330,155),(300,65),(220,30),(120,60),(70,120)],RED)
ell((40,90,100,150),WHITE)                                        # pompom
rr((135,140,345,188),24,WHITE)                                     # brim
# effort marks
for a,b in (((70,300),(30,290)),((80,350),(40,360)),((95,250),(60,225))):
    d.line(S(*a,*b),fill=(214,90,170),width=8*K)
out=im.resize((W,H),Image.LANCZOS); out.save(sys.argv[1])
print('rope_anchor',615,495)
