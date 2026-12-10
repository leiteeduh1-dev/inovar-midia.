import numpy as np, wave, sys
SR=48000; DUR=3.55; N=int(SR*DUR)
rng=np.random.default_rng(3)
L=np.zeros(N); R=np.zeros(N)
def add(sig,t,gain=1.0,pan=0.0):
    i=int(t*SR); sig=sig[:max(0,N-i)]
    L[i:i+len(sig)]+=sig*gain*(1-max(0,pan)); R[i:i+len(sig)]+=sig*gain*(1+min(0,pan))
def env(n,a=0.002,d=0.2):
    t=np.arange(n)/SR; e=np.minimum(1,t/a)*np.exp(-t/d); return e
def lp(x,a):  # one-pole lowpass, a in (0,1)
    y=np.zeros_like(x); s=0.0
    for i in range(len(x)): s+=a*(x[i]-s); y[i]=s
    return y
def kick(dur=0.35,f0=150,f1=45,g=1.0):
    n=int(dur*SR); t=np.arange(n)/SR
    f=f1+(f0-f1)*np.exp(-t/0.04); ph=2*np.pi*np.cumsum(f)/SR
    return np.tanh(2.2*np.sin(ph)*np.exp(-t/0.12))*g
def snap(dur=0.18,bright=0.6):
    n=int(dur*SR); x=rng.standard_normal(n); x=x-lp(x,bright)
    return x*env(n,0.001,0.045)*0.6
def clap():
    s=np.zeros(int(0.25*SR))
    for k,o in enumerate([0,0.009,0.018]):
        c=snap(0.2,0.35)*(0.6 if k<2 else 1.0); i=int(o*SR); s[i:i+len(c)]+=c[:len(s)-i]
    return s*0.8
def hat(o=False):
    n=int((0.12 if o else 0.04)*SR); x=rng.standard_normal(n); x=x-lp(x,0.7)
    return x*env(n,0.0005,0.05 if o else 0.012)*0.35
def tone(freq,dur,shape='saw',d=0.3,a=0.003):
    n=int(dur*SR); t=np.arange(n)/SR; out=0
    for det in (-0.08,0,0.08):
        ph=(freq*(1+det/100*12/12)*t)%1.0
        out=out+((2*ph-1) if shape=='saw' else np.sign(np.sin(2*np.pi*freq*t)))
    return out/3*env(n,a,d)
def whoosh(dur,f_from=0.02,f_to=0.5,rev=False,g=1.0):
    n=int(dur*SR); x=rng.standard_normal(n); t=np.linspace(0,1,n)
    # time-varying lowpass sweep
    a=f_from+(f_to-f_from)*(t if not rev else 1-t)
    y=np.zeros(n); s=0.0
    for i in range(n): s+=a[i]*(x[i]-s); y[i]=s
    shape=np.sin(np.pi*t)**1.5 if not rev else t**2
    return y*shape*g
# 1) entrada: whoosh subindo com a foto
add(whoosh(0.55,0.005,0.12,g=1.0),0.0,0.45,-0.2)
add(kick(0.5,90,38,0.9),0.5,0.8)                       # peso quando a foto assenta
# 2) letras R-E-S-P-O-N-D-E: batida curta com tom subindo
notes=[220,247,262,294,330,349,392,440]
for i,f in enumerate(notes):
    t0=0.28+i*0.06
    add(kick(0.12,260,110,0.55),t0,0.7)
    add(snap(0.08,0.5),t0,0.5,(-0.4 if i%2 else 0.4))
    add(tone(f*2,0.12,'square',0.05),t0,0.12)
# 3) impacto do "O PREFEITO" + brilho
add(kick(0.7,160,40,1.0),0.85,1.1)
add(clap(),0.85,0.9)
sp=np.zeros(int(0.6*SR))
for k,f in enumerate([1760,2217,2637,3520]):
    s=np.sin(2*np.pi*f*np.arange(int(0.5*SR))/SR)*env(int(0.5*SR),0.002,0.12); i=int(k*0.035*SR); sp[i:i+len(s)]+=s[:len(sp)-i]
add(sp,0.86,0.12,0.3)
# 4) batida animada 128 bpm (0.9 a 3.05)
bpm=128; b=60/bpm; t=0.85; bars=0
chord=[(146.8,220,293.7,349.2),(130.8,196,261.6,329.6)]   # Dm / C
while t<3.0:
    beat=round((t-0.85)/b)
    if beat>0: add(kick(0.3,140,45,0.85),t,0.85)
    if beat%2==1: add(clap(),t,0.55)
    add(hat(),t+b/2,0.6,0.3); add(hat(),t+b/4,0.3,-0.3); add(hat(),t+3*b/4,0.3,-0.3)
    root=chord[(beat//4)%2][0]
    add(tone(root/2,b*0.9,'saw',0.12),t+b/2,0.35)       # baixo no contratempo
    if beat%4==0:
        st=sum(tone(f,b*1.2,'saw',0.25) for f in chord[(beat//4)%2]); add(st,t,0.18,0.0)
    t+=b
# 5) final: riser + glitch digital + whoosh e queda
add(whoosh(0.8,0.005,0.15,g=1.0),2.25,0.25,0.2)
for k in range(10):
    tt=3.05+k*0.035
    if tt<3.45:
        n=int(0.03*SR); s=np.sign(np.sin(2*np.pi*(600+k*180)*np.arange(n)/SR))*env(n,0.0005,0.02)
        add(s,tt,0.18,(-0.6 if k%2 else 0.6))
add(whoosh(0.45,0.15,0.005,g=1.0),3.05,0.5)
add(kick(0.5,70,30,1.0),3.05,0.9)
# mix: delay/eco leve, limiter e normalização
def echo(x,d=0.14,fb=0.28):
    y=x.copy(); k=int(d*SR)
    for i in range(k,len(y)): y[i]+=y[i-k]*fb
    return y
L=L+0.25*echo(L,0.141); R=R+0.25*echo(R,0.157)
mix=np.stack([L,R],1); mix=np.tanh(mix/np.max(np.abs(mix))*1.4)
fade=np.ones(N); fn=int(0.08*SR); fade[-fn:]=np.linspace(1,0,fn); mix*=fade[:,None]
mix=mix/np.max(np.abs(mix))*0.89
w=wave.open(sys.argv[1],'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((mix*32767).astype(np.int16).tobytes()); w.close()
