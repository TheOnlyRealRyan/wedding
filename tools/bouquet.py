"""Draws the bouquet artwork as SVG. Usage: python3 bouquet.py [all|back|berry|rose|blush] > out.svg
"all" is the whole bouquet; the others are the layers the site animates.
Every flower is generated: change SEED, the palettes or the FLOWERS list to redraw it."""
import math, random, sys
SEED = 27
R = random.Random(SEED)
defs, body = [], []
PAL = {  # deep (throat), mid, light (tip), vein
  'blush': ('#b8606c', '#eeb3b6', '#fbe6e1', '#c97f86'),
  'rose':  ('#7d1f3c', '#cf5f80', '#f0a3b6', '#8f2b4a'),
  'berry': ('#3f0a1c', '#8f2042', '#c9476a', '#5a1029'),
  'white': ('#c9a08f', '#f3e4db', '#ffffff', '#d7bbae'),
}
def h2r(h): return [int(h[i:i+2],16) for i in (1,3,5)]
def mix(a,b,t): return '#%02x%02x%02x'%tuple(round(x+(y-x)*t) for x,y in zip(h2r(a),h2r(b)))
def shade(c,l): return mix(c,'#ffffff',l) if l>0 else mix(c,'#2a0f12',-l)
gid = 0
def petal(L,W,rot,pal,depth,curl):
    """One petal pointing up from the origin, then rotated. depth 0 outer .. 1 centre."""
    global gid; gid += 1
    deep,mid,light,vein = PAL[pal]
    lit = 0.16*math.cos(math.radians(rot+40)) - 0.05 + R.uniform(-.05,.05)   # light from upper left
    a,b,c = shade(deep,lit*.6), shade(mid,lit), shade(light,min(lit,.1)-depth*.10)
    defs.append(f'<linearGradient id="p{gid}" x1="0" y1="0" x2="0" y2="{-L:.1f}" gradientUnits="userSpaceOnUse"><stop offset=".18" stop-color="{a}"/><stop offset=".58" stop-color="{b}"/><stop offset="1" stop-color="{c}"/></linearGradient>')
    k = curl*W
    d = (f'M0 0C{-W*.35:.1f} {-L*.2:.1f} {-W*.62+k*.3:.1f} {-L*.52:.1f} {-W*.46+k*.6:.1f} {-L*.78:.1f}'
         f'C{-W*.34+k*.8:.1f} {-L*.92:.1f} {-W*.1+k:.1f} {-L*.96:.1f} {k:.1f} {-L:.1f}'
         f'C{W*.12+k:.1f} {-L*.96:.1f} {W*.36+k*.8:.1f} {-L*.92:.1f} {W*.47+k*.6:.1f} {-L*.78:.1f}'
         f'C{W*.62+k*.3:.1f} {-L*.52:.1f} {W*.35:.1f} {-L*.2:.1f} 0 0Z')
    half = (f'M0 0C{W*.02:.1f} {-L*.4:.1f} {k*.4:.1f} {-L*.7:.1f} {k:.1f} {-L:.1f}'
            f'C{W*.12+k:.1f} {-L*.96:.1f} {W*.36+k*.8:.1f} {-L*.92:.1f} {W*.47+k*.6:.1f} {-L*.78:.1f}'
            f'C{W*.62+k*.3:.1f} {-L*.52:.1f} {W*.35:.1f} {-L*.2:.1f} 0 0Z')
    veins = ''.join(f'<path d="M0 {-L*.2:.1f}Q{W*x*.9:.1f} {-L*.55:.1f} {W*x*.55+k*.9:.1f} {-L*.9:.1f}" stroke="{vein}" stroke-opacity=".22" stroke-width="{max(.5,W*.012):.2f}" fill="none"/>' for x in (-.32,-.16,.18,.34))
    return (f'<g transform="rotate({rot:.2f})"><g filter="url(#sh)"><path d="{d}" fill="url(#p{gid})"/></g>'
            f'<path d="{half}" fill="{deep}" fill-opacity=".13"/>{veins}'
            f'<path d="{d}" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="{max(.6,W*.014):.2f}"/></g>')
def dahlia(x,y,r,pal,rings=9,tilt=.9,turn=0):
    out=[]; n0=17
    for i in range(rings):
        t=i/(rings-1); L=r*(1-t)**.80*.94+r*.10; n=max(5,round(n0*(1-t*.62)))
        W=2*math.pi*L/n*(.80 if t<.75 else .95)
        for j in R.sample(range(n),n):
            rot=360/n*(j+.5*(i%2))+R.uniform(-4,4)+i*7
            out.append(petal(L*R.uniform(.94,1.05),W*R.uniform(.92,1.08),rot,pal,t,R.uniform(-.16,.16)))
    deep=PAL[pal][0]
    glow=f'<circle r="{r*.52:.1f}" fill="url(#c-{pal})"/>'
    body.append(f'<g transform="translate({x} {y}) rotate({turn}) scale(1 {tilt})"><g filter="url(#big)"><circle r="{r*.66:.1f}" fill="{deep}"/></g>{"".join(out)}{glow}</g>')
def ranunculus(x,y,r,pal,turn=0,tilt=.93):
    """Tight, rounded, layered like tissue."""
    out=[]; deep,mid,light,_=PAL[pal]; N=8
    for i in range(N):
        t=i/(N-1); rr=r*(1-t*.80); n=[6,6,5,5,4,4,3,3][i]
        for j in range(n):
            global gid; gid+=1
            a=360/n*j+i*41+R.uniform(-14,14); lit=.20*math.cos(math.radians(a+40))-.05*t
            defs.append(f'<radialGradient id="p{gid}" cx="50%" cy="104%" r="104%"><stop offset=".30" stop-color="{shade(deep,lit*.5)}"/><stop offset=".72" stop-color="{shade(mid,lit)}"/><stop offset=".97" stop-color="{shade(light,min(lit,.05))}"/></radialGradient>')
            h=rr*R.uniform(.90,1.10); w=rr*R.uniform(.98,1.2); q=R.uniform(-.14,.14)*w
            out.append(f'<g transform="translate({R.uniform(-.05,.05)*r:.1f} {R.uniform(-.05,.05)*r:.1f}) rotate({a:.1f})"><path filter="url(#sh)" d="M0 {rr*.2:.1f}C{-w*.72:.1f} {rr*.05:.1f} {-w*.80:.1f} {-h*.78:.1f} {-w*.26+q:.1f} {-h*.97:.1f}C{-w*.1+q:.1f} {-h*1.03:.1f} {-w*.02+q:.1f} {-h*.93:.1f} {w*.08+q:.1f} {-h*.99:.1f}C{w*.30:.1f} {-h*1.02:.1f} {w*.82:.1f} {-h*.72:.1f} 0 {rr*.2:.1f}Z" fill="url(#p{gid})" stroke="#fff" stroke-opacity=".35" stroke-width="{r*.011:.2f}"/></g>')
    body.append(f'<g transform="translate({x} {y}) rotate({turn}) scale(1 {tilt})"><g filter="url(#big)"><circle r="{r*.7:.1f}" fill="{deep}"/></g>{"".join(out)}<circle r="{r*.09:.1f}" fill="{deep}" fill-opacity=".7"/></g>')
def leaf(x,y,L,rot,c='#4d5a3a'):
    global gid; gid+=1; W=L*.4
    defs.append(f'<linearGradient id="p{gid}" x1="-1" x2="1" y1="0" y2="0"><stop offset=".5" stop-color="{shade(c,.12)}"/><stop offset=".5" stop-color="{shade(c,-.28)}"/></linearGradient>')
    v=''.join(f'<path d="M0 {-L*s:.1f}Q{sg*W*.25:.1f} {-L*(s+.06):.1f} {sg*W*.4*(1-abs(s-.42)):.1f} {-L*(s+.15):.1f}" stroke="#a9b184" stroke-opacity=".28" fill="none" stroke-width="{L*.006:.2f}"/>' for s in (.2,.32,.44,.56,.68) for sg in (-1,1))
    body.append(f'<g transform="translate({x} {y}) rotate({rot})"><path filter="url(#sh)" d="M0 0C{-W*.7:.1f} {-L*.25:.1f} {-W*.6:.1f} {-L*.7:.1f} 0 {-L}C{W*.6:.1f} {-L*.7:.1f} {W*.7:.1f} {-L*.25:.1f} 0 0Z" fill="url(#p{gid})"/><path d="M0 0L0 {-L*.96:.1f}" stroke="#b9c08f" stroke-opacity=".4" stroke-width="{L*.009:.2f}"/>{v}</g>')
LAYER = sys.argv[1] if len(sys.argv) > 1 else 'all'
BOX = '420 0 1120 1560'
if LAYER in ('all','back'):
    for a in [(760,470,340,-58),(705,640,262,-84),(900,330,330,-24),(1130,330,340,14),(1230,430,330,38),(720,900,290,-112),(760,1080,330,-138),(880,1260,310,-160),(1010,1330,212,178),(1130,1230,320,150),(1300,1130,310,118),(1320,960,205,66)]:
        leaf(*a, c=R.choice(['#55623f','#626b45','#46543a']))
    ranunculus(760,330,120,'white',10)
    ranunculus(1225,345,112,'rose',40)
    if LAYER == 'all': dahlia(985,360,235,'berry',9,.92,12)
    ranunculus(590,650,112,'rose',0)
    ranunculus(1330,690,96,'white',15)
    if LAYER == 'all': dahlia(1220,1060,235,'rose',9,.9,-20)
    ranunculus(665,960,132,'white',70)
    ranunculus(855,1130,112,'rose',20)
    dahlia(1030,1235,140,'berry',8,.88,30)
    ranunculus(880,1290,70,'white',55)
    if LAYER == 'all': dahlia(960,720,385,'blush',11,.95,-8)
if LAYER in ('berry','rose','blush'):  # one flower, centred and square
    pal, rings, tilt = {'berry':('berry',9,.94), 'rose':('rose',11,.97), 'blush':('blush',11,.96)}[LAYER]
    BOX = '0 0 900 900'; dahlia(450,450,418,pal,rings,tilt,14)
cs=''.join(f'<radialGradient id="c-{k}"><stop offset="0" stop-color="{v[0]}" stop-opacity=".62"/><stop offset=".45" stop-color="{v[0]}" stop-opacity=".22"/><stop offset="1" stop-color="{v[0]}" stop-opacity="0"/></radialGradient>' for k,v in PAL.items())
f='<filter id="sh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="3" dy="5" stdDeviation="5" flood-color="#2a0a12" flood-opacity=".38"/></filter><filter id="big" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="10" dy="22" stdDeviation="26" flood-color="#160806" flood-opacity=".7"/></filter>'
sys.stdout.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{BOX}" width="{BOX.split()[2]}" height="{BOX.split()[3]}"><defs>{cs}{f}{"".join(defs)}</defs>{"".join(body)}</svg>')
