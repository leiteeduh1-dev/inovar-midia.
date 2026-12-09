from PIL import Image, ImageDraw, ImageFont
def xcmg_logo(h,col=(255,255,255)):
    SS=4; H_=h*SS
    F=ImageFont.truetype('/usr/share/fonts/opentype/inter/InterDisplay-Black.otf',int(H_*1.18))
    word='XCMG'
    # measure with tracking
    tr=int(-H_*0.02)
    ws=[F.getbbox(ch) for ch in word]
    tw=sum(b[2]-b[0] for b in ws)+tr*(len(word)-1)
    gap=int(H_*0.28)
    W_=H_+gap+tw
    im=Image.new('L',(W_,H_),0); d=ImageDraw.Draw(im)
    # emblem
    d.rounded_rectangle([0,0,H_-1,H_-1],radius=int(H_*0.06),fill=255)
    c=H_/2; R=H_*0.40
    import math
    tri=[(c+R*math.cos(math.radians(a)),c*1.0+R*math.sin(math.radians(a))) for a in (210,330,90)]
    # truncated inverted triangle (light ring) -> hexagon
    def trunc(p,k):
        out=[]
        for i in range(3):
            a=p[i]; b=p[(i+1)%3]
            out+= [(a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k),(a[0]+(b[0]-a[0])*(1-k),a[1]+(b[1]-a[1])*(1-k))]
        return out
    tri=[(x,y-H_*0.04) for x,y in tri]
    d.polygon(trunc(tri,0.17),fill=0)
    ci=(sum(p[0] for p in tri)/3,sum(p[1] for p in tri)/3)
    inner=[(ci[0]+(x-ci[0])*0.52,ci[1]+(y-ci[1])*0.52) for x,y in tri]
    d.polygon(inner,fill=255)
    # wordmark
    x=H_+gap
    for ch,b in zip(word,ws):
        d.text((x-b[0],(H_-(F.getbbox('XCMG')[3]-F.getbbox('XCMG')[1]))//2-F.getbbox('XCMG')[1]),ch,font=F,fill=255)
        x+=b[2]-b[0]+tr
    # split in the X (thin diagonal cut)
    xb=ws[0]; x0=H_+gap
    th=H_
    im=im.resize((W_//SS,H_//SS),Image.LANCZOS)
    layer=Image.new('RGBA',im.size,col+(0,)); layer.putalpha(im)
    return layer

