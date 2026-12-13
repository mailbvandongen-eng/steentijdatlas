import sys, math, random
# Gebruik: python3 -I scripts/icoon/vuistbijl.py  (schrijft favicon.svg; daarna node scripts/iconen.mjs)
# Eigen tekening (geen foto) van een vuurstenen vuistbijl uit Doggerland, naar de vorm van de vuistbijl
# op de omslag van "Doggerland. Verdwenen wereld in de Noordzee" (Rijksmuseum van Oudheden, 2021;
# foto Robbert Jan Looman/RMO). Achtergrond: zandkleur.
# Omtrek naar de vuistbijl op de omslag van 'Doggerland' (RMO 2021), vereenvoudigd
O=[(16,3.4),(18.3,4.6),(19.6,6.4),(21,9.6),(22.3,12),(23.2,14.3),(24.1,16.4),(24.7,18.8),(24.6,21.4),(23.8,24.2),(22,26.7),(19.2,28.1),(16,28.6),(12.9,28.1),(10.3,26.4),(8,24.5),(7.3,21.4),(7.6,18.7),(8.2,16.4),(8.8,14.2),(10,12.1),(11,9.5),(12.5,6.4),(14,4.3)]
# randretouche: kleine inkepingen tussen de hoekpunten
random.seed(7)
cx,cy=16,17
def rand():
  pts=[]
  for i,p in enumerate(O):
    q=O[(i+1)%len(O)]
    pts.append(p)
    for f in (.35,.7):
      x=p[0]+(q[0]-p[0])*f; y=p[1]+(q[1]-p[1])*f
      dx,dy=x-cx,y-cy; d=math.hypot(dx,dy)
      k=-.28 if f==.35 else .05
      pts.append((x+dx/d*k, y+dy/d*k))
  return pts
R=rand()
omtrek='M'+' L'.join('%.2f %.2f'%p for p in R)+'Z'
I={'A':(15.4,10.2),'B':(18.2,16.2),'C':(12.6,18.6),'D':(20.2,22.2),'E':(14.6,23.8),'F':(11.2,13.4),'G':(21.4,13.2)}
def pt(k): return O[k] if isinstance(k,int) else I[k]
def poly(*k): return 'M'+' L'.join('%.2f %.2f'%pt(x) for x in k)+'Z'
# vlak, verloop (licht -> donker richting), basis
V=[
 (('0','1','2','3','A','22','23'),'d2'),
 (('3','4','G','B','A'),'d1'),
 (('4','5','6','G'),'l2'),
 (('6','7','8','D','B','G'),'d2'),
 (('22','A','F','20','21'),'l1'),
 (('A','B','C','F'),'l3'),
 (('20','F','C','17','18','19'),'d3'),
 (('B','D','E','C'),'d4'),
 (('17','C','E','14','15','16'),'l2'),
 (('8','9','10','11','E','D'),'l4'),
 (('E','11','12','13','14'),'d1'),
]
ribbels=[('A','B'),('B','C'),('C','F'),('F','A'),('A','3'),('A','22'),('B','G'),('G','4'),('G','6'),('B','D'),('D','8'),('D','E'),('E','C'),('C','17'),('F','20'),('E','11'),('E','14')]
def k(s): return int(s) if s.isdigit() else s
GR='''
<radialGradient id="gl"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<radialGradient id="ro"><stop offset="0" stop-color="#c0702e" stop-opacity=".85"/><stop offset=".6" stop-color="#8f5a2c" stop-opacity=".45"/><stop offset="1" stop-color="#5a3a20" stop-opacity="0"/></radialGradient>
<linearGradient id="l1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a3adb8"/><stop offset=".3" stop-color="#5b6470"/><stop offset="1" stop-color="#1b1e23"/></linearGradient>
<linearGradient id="l2" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7c8794"/><stop offset=".4" stop-color="#3a414b"/><stop offset="1" stop-color="#16181c"/></linearGradient>
<linearGradient id="l3" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#6d7783"/><stop offset=".55" stop-color="#2c3139"/><stop offset="1" stop-color="#1a1c21"/></linearGradient>
<linearGradient id="l4" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8d98a5"/><stop offset=".35" stop-color="#3f4651"/><stop offset="1" stop-color="#121417"/></linearGradient>
<linearGradient id="d1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3c434d"/><stop offset="1" stop-color="#121418"/></linearGradient>
<linearGradient id="d2" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#454d58"/><stop offset=".6" stop-color="#1f2227"/><stop offset="1" stop-color="#14161a"/></linearGradient>
<linearGradient id="d3" x1="0" y1="0" x2="1" y2=".8"><stop offset="0" stop-color="#363c45"/><stop offset="1" stop-color="#111316"/></linearGradient>
<linearGradient id="d4" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f343c"/><stop offset="1" stop-color="#15171b"/></linearGradient>
<linearGradient id="r1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3e3a36"/><stop offset=".45" stop-color="#8a5a34"/><stop offset="1" stop-color="#2a221d"/></linearGradient>
'''
def motief():
  s=[f'<path d="{omtrek}" fill="#000" opacity=".28" transform="translate(.3 .55)"/>',f'<path d="{omtrek}" fill="#16181c"/>','<g clip-path="url(#kl)">']
  for ks,g in V: s.append(f'<path d="{poly(*map(k,ks))}" fill="url(#{g})"/>')
  for a,b in ribbels:
    pa,pb=pt(k(a)),pt(k(b))
    s.append(f'<path d="M{pa[0]:.2f} {pa[1]:.2f}L{pb[0]:.2f} {pb[1]:.2f}" stroke="#0b0c0f" stroke-width=".5" opacity=".55"/>')
    s.append(f'<path d="M{pa[0]-.18:.2f} {pa[1]-.18:.2f}L{pb[0]-.18:.2f} {pb[1]-.18:.2f}" stroke="#d3dae2" stroke-width=".26" opacity=".38"/>')
  s.append('<ellipse cx="19.3" cy="7.6" rx="2.1" ry="1.5" fill="url(#ro)" transform="rotate(-35 19.3 7.6)"/>')
  for x,y,rx,ry,rot,o in [(14.6,13.0,2.3,.9,-40,.55),(20.6,24.2,1.9,.7,-55,.45),(11.0,21.5,1.4,.55,-70,.35),(17.0,7.4,1.1,.45,-50,.4)]:
    s.append(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" transform="rotate({rot} {x} {y})" fill="url(#gl)" opacity="{o}"/>')
  s.append('</g>')
  s.append(f'<path d="{omtrek}" fill="none" stroke="#08090b" stroke-width=".4" stroke-linejoin="round"/>')
  return ''.join(s)
def defs(): return f'<defs>{GR}<clipPath id="kl"><path d="{omtrek}"/></clipPath></defs>'
def svg(bg,rx=7,schaal=None):
  m=motief()
  if schaal: m=f'<g transform="translate(16 16) scale({schaal}) translate(-16 -16)">{m}</g>'
  r=f'<rect width="32" height="32" rx="{rx}" fill="{bg}"/>' if bg else ''
  return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">{defs()}{r}{m}</svg>'

ACHTERGROND='#d6a64a'
if __name__=='__main__':
  import os
  doel=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','favicon.svg')
  open(doel,'w').write(svg(ACHTERGROND)+'\n')
  print('favicon.svg geschreven')
