# Brings the live stage's camera in close on the characters, the way saved videos already are.
import sys
s=open('main.js').read()
def r(a,b):
    global s; assert s.count(a)==1,(s.count(a),a[:80]); s=s.replace(a,b)
r("_a()&&bi(b,T,M),M}function io(","(_a()||nearOn())&&bi(b,T,M),M}function io(")
r("te=Math.tan(Il*_o/2)*(ae.h/oe[1]);Oo.tw=te*Ce.ratio*Ce.wide,Oo.th=te*(1-Ce.top-Ce.bottom);",
  "te=Math.tan(Il*_o/2)*(ae.h/oe[1]);Oo.tw=te*Ce.ratio*Ce.wide,Oo.th=te*(1-Ce.top-Ce.bottom);let nearFit=_a()?0:nearBox(oe);")
r("M.tx=Rs[0],M.ty=Rs[1],M.tz=Rs[2],M.dist=Rs[3]}return M}let _a=",
  "M.tx=Rs[0],M.ty=Rs[1],M.tz=Rs[2],M.dist=nearFit?Math.min(M.dist,Rs[3]/nearFit):Rs[3]}return M}"
  "let nearOn=()=>!_a()&&(St.mode===\"stage\"||St.mode===\"window\");"
  "function nearBox(b){let T=b[0],M=b[1],L=co(Rt.top,0,M*.45),N=co(Rt.bottom,0,M*.45),V=Math.max(40,M-L-N),G=Math.tan(Il*_o/2);"
  "return Oo.th=G*(V/M)*.84,Oo.tw=G*(T/M)*.88,Math.max(us(T/M,Il),1+.55*(M/V-1))}"
  "let _a=")
r('ft=Math.max(.001,_e-ut)*b.near,ht=_e-G;','ft=Math.max(.001,_e-ut)*b.near*(_a()?1:1.22),ht=_e-G;')
r('M.pitch>gi.high&&(','_a()||(M.pitch=Math.max(M.pitch,4)),M.pitch>gi.high&&(')
open('main.near.js','w').write(s)
