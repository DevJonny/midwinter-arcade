// Draws a cloth. The shader works out, for every pixel, which threads pass there and how high
// each one rides over its neighbours, then lights the one on top as twisted yarn.
// Lengths are in units: an ordinary thread is 2 wide, a thick one 3, a fine one 1.
const Cloth = (() => {
  const TW = 1024;
  const VS = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a,0.,1.); }`;
  const FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uWarp,uWeft,uLutX,uLutY,uThr,uTrd,uTie,uWave;
uniform ivec4 uN;      // warp threads, weft threads, threading length, treadling length
uniform ivec2 uL;      // units in one repeat of the warp colours, and of the weft colours
uniform int uS,uSamples,uCur; uniform float uShed,uTrail,uDir;
uniform vec2 uOrg,uRes,uJit,uFull,uTileAt; uniform float uPer,uDrape,uSoft;
uniform vec2 uLight; uniform vec2 uYarn; uniform vec3 uFloor;
out vec4 o;
const float A=.62;
float h1(float n){ return fract(sin(n*91.345+47.13)*47453.545); }
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
int md(int a,int n){ int r=a%n; return r<0?r+n:r; }
vec4 fetch(sampler2D t,int i){ return texelFetch(t,ivec2(i%${TW},i/${TW}),0); }
struct Th{ int i; float s,w; };             // which thread, where it starts, how wide
Th find(sampler2D lut,float x,int L,int N){
  float b=floor(x/float(L)); int u=int(floor(x-b*float(L))); u=clamp(u,0,L-1);
  vec4 v=floor(fetch(lut,u)*255.+.5); Th t; t.i=int(b)*N+int(v.x)+int(v.y)*256; t.s=b*float(L)+float(u)-v.z; t.w=v.w; return t; }
float wide(sampler2D c,int i,int N){ return floor(fetch(c,md(i,N)).a*255./64.+.001)+0.; }
int shaft(int i){ return int(fetch(uThr,md(i,uN.z)).r*255.+.5); }
int treadle(int j){ return int(fetch(uTrd,md(j,uN.w)).r*255.+.5); }
float up(int s,int t){ return texelFetch(uTie,ivec2(s,t),0).r>.5?1.:0.; }
vec3 toLin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }

struct Hit{ float z; vec3 n,f; vec3 col; float metal,yarn,d,along; bool any; };
void tryThread(inout Hit h,bool warp,int id,float c,float hw,float x,float along,float v,float dv,float top){
  float yarn=warp?uYarn.x:uYarn.y; bool linen=yarn>1.5&&yarn<2.5, silk=yarn>2.5, wool=yarn<.5;
  float sid=float(md(id,8192))+(warp?0.:9001.);
  float R=hw*mix(.93,1.12,top); R*=1.-.17*clamp(abs(dv)*.9,0.,1.)*clamp(abs(dv)*.9,0.,1.);
  if(linen) R*=.86+.3*vn(vec2(along*.16,sid*7.3)); else if(wool) R*=.97+.12*vn(vec2(along*.5,sid*3.1));
  float d=(x-c)/R; if(abs(d)>=1.) return;
  float q=sqrt(1.-d*d), z=(2.*v-1.)*A*(warp?1.:-1.)*(.55+.45*hw)+q*hw*.62;
  if(h.any&&z<=h.z) return;
  h.any=true; h.z=z; h.d=d; h.along=along; h.yarn=yarn;
  float sl=2.*A*dv*(warp?1.:-1.)*.8;
  float flat_=silk?.62:.85; vec3 n=normalize(vec3(d*flat_,-sl,max(q,.18)));
  float tw=silk?.12:linen?.3:.42; vec3 f=normalize(vec3(tw*(.4+.6*q),1.,sl));
  // plies: the ridges of a twisted yarn
  float detail=clamp((1./uPer-3.)/5.,0.,1.);
  float ph=along*(silk?3.2:linen?2.1:2.5)/max(hw,.5)+asin(d)*(silk?1.:1.5), rid=sin(ph*1.6);
  float amt=detail*(silk?.10:linen?.2:.34);
  n=normalize(n+vec3(.75,.6,0.)*cos(ph*1.6)*amt);
  float fib=vn(vec2(along*2.2+asin(d)*1.6,asin(d)*7.+sid*13.))-.5, fib2=vn(vec2(along*7.,asin(d)*16.+sid*5.))-.5;
  vec4 t; if(warp) t=fetch(uWarp,md(id,uN.x)); else t=fetch(uWeft,md(id,uN.y)); float a=floor(t.a*255.+.5); h.metal=mod(a,64.)/63.;
  vec3 col=toLin(t.rgb);
  float tone=1.+(h1(sid)-.5)*(silk?.05:linen?.2:.12)+(vn(vec2(along*.09,sid*2.7))-.5)*(wool?.2:.1);
  tone*=1.+detail*(fib*(wool?.5:.28)+fib2*(silk?.12:.3))+amt*.45*rid;
  if(wool) col=mix(col,vec3(dot(col,vec3(.3,.5,.2)))+.02,.05+.10*detail*smoothstep(.55,1.,abs(d)));
  h.col=col*tone; if(!warp){ n=vec3(-n.y,n.x,n.z); n=vec3(-n.x,n.y,n.z); f=vec3(f.y,f.x,f.z);} h.n=n; h.f=f;
}
// the height of thread between two crossings: level over a float, dipping where it changes side
void ride(float g,float a,float b,float w,out float v,out float dv){ float s=clamp(abs(g)*2.,0.,1.); v=mix(a,b,.5*s*s); dv=(b-a)*s*sign(g)/w*2.; }

vec3 shade(vec2 px){
  vec2 q=px-.5*uFull; float fold=0.; vec3 big=vec3(0.); float ao=1.; vec2 p=q*uPer;
  float u=min(uFull.x,uFull.y*1.4);
  if(uDrape>0.){
    vec2 e=q/u; float k=15.; float wob=.55*sin(e.y*2.1+1.)+.35*sin(e.y*3.7+e.x*5.);
    float a=e.x*k+wob+1.1*sin(e.x*4.3+.6), am=uDrape*(.72+.28*sin(e.x*7.1+e.y*1.3));
    float z=sin(a), zx=cos(a); fold=z; big=vec3(-zx*am*1.15,-zx*am*.12*cos(e.y*2.1+1.),0.);
    p.x+=uPer*u*(am*am*.33)*(e.x+sin(2.*a)/(2.*k)); p.y+=uPer*u*.012*z*am; ao=mix(1.,.30+.70*smoothstep(-1.15,.55,z),uDrape);
  }
  vec4 wv=texture(uWave,px/uFull); p+=wv.zw; big.xy-=wv.xy;
  p+=uOrg;
  if(uSoft>0.){ vec2 e=p*uSoft; float h0=vn(e),e1=.12; big.xy+=.55*vec2(vn(e+vec2(e1,0))-h0,vn(e+vec2(0,e1))-h0)/e1*.22; }
  Th w=find(uLutX,p.x,uL.x,uN.x), f=find(uLutY,p.y,uL.y,uN.y);
  float gx=(p.x-w.s)/w.w-.5, gy=(p.y-f.s)/f.w-.5;
  int sx=gx<0.?-1:1, sy=gy<0.?-1:1;
  bool woven=uCur==2147483647||f.i<uCur||(f.i==uCur&&(p.x-uTrail)*uDir<0.);
  int s0=shaft(w.i), s1=shaft(w.i+sx), t0=treadle(woven?f.i:uCur), t1=treadle(f.i+sy);
  float w1=wide(uWarp,w.i+sx,uN.x), f1=wide(uWeft,f.i+sy,uN.y);
  float cx=w.s+.5*w.w, cx1=sx>0?w.s+w.w+.5*w1:w.s-.5*w1, cy=f.s+.5*f.w, cy1=sy>0?f.s+f.w+.5*f1:f.s-.5*f1;
  float a00=up(s0,t0); Hit h; h.any=false; h.z=-9.; float v,dv; h.n=vec3(0,0,1); h.col=vec3(0); h.metal=0.; h.yarn=0.; h.f=vec3(0,1,0); h.d=0.; h.along=0.;
  float shadow=1.;
  if(woven){
    float a01=up(s0,t1),a10=up(s1,t0),a11=up(s1,t1);
    ride(gy,a00,a01,f.w,v,dv); tryThread(h,true,w.i,cx,.5*w.w,p.x,p.y,v,dv,a00);
    ride(gy,a10,a11,f.w,v,dv); tryThread(h,true,w.i+sx,cx1,.5*w1,p.x,p.y,v,dv,a10);
    ride(gx,a00,a10,w.w,v,dv); tryThread(h,false,f.i,cy,.5*f.w,p.y,p.x,v,dv,1.-a00);
    ride(gx,a01,a11,w.w,v,dv); tryThread(h,false,f.i+sy,cy1,.5*f1,p.y,p.x,v,dv,1.-a01);
  } else {
    float a10=up(s1,t0); tryThread(h,true,w.i,cx,.40*w.w,p.x,p.y,a00,0.,0.); tryThread(h,true,w.i+sx,cx1,.40*w1,p.x,p.y,a10,0.,0.);
    if(h.any) shadow=mix(.30,1.,h.z>0.?1.:1.-uShed); h.n=normalize(h.n+vec3(0,.001,0));
  }
  if(!h.any) return uFloor*(woven?.5:1.);
  bool silk=h.yarn>2.5, linen=h.yarn>1.5&&!silk, wool=h.yarn<.5;
  vec3 n=normalize(h.n+big), F=normalize(h.f-n*dot(h.f,n));
  vec2 lp=(uLight-px/uFull)*uFull/u; vec3 L=normalize(vec3(lp*1.5,.72)), H=normalize(L+vec3(0,0,1));
  float df=dot(n,L), wrap=wool?.42:.26; df=max(0.,(df+wrap)/(1.+wrap));
  float fh=dot(F,H), an=sqrt(max(0.,1.-fh*fh));
  float hi=pow(an,silk?90.:linen?40.:h.yarn>.5?26.:14.)*smoothstep(-.1,.7,dot(n,L))*pow(max(dot(n,H),0.),silk?5.:2.);
  float ks=silk?.62:linen?.16:h.yarn>.5?.10:.055;
  float occ=mix(.40,1.,smoothstep(-.35,.95,h.z))*mix(.62,1.,sqrt(max(0.,1.-h.d*h.d)));
  vec3 c=h.col*(.20+1.02*df)*occ;
  vec3 sc=mix(mix(vec3(1.),h.col/max(.12,max(h.col.r,max(h.col.g,h.col.b))),silk?.68:.3),h.col*2.2,h.metal);
  c+=sc*hi*ks*occ*(.35+.65*max(h.col.g,h.metal)+.2);
  if(h.metal>0.){ float g=pow(max(dot(n,H),0.),42.); float gl=smoothstep(.72,.95,vn(vec2(h.along*2.6+h.d*1.5+uLight.x*9.,h.d*2.2+float(md(w.i,997))*7.3+float(md(f.i,991))*3.1+uLight.y*9.))); c=mix(c,h.col*(.22+.6*df)*occ+h.col*(1.7*g+2.2*pow(an,60.)*df)*occ+vec3(1.,.93,.8)*gl*.5*df*occ,h.metal*.85); }
  if(wool||h.yarn<1.5) c+=h.col*pow(1.-max(n.z,0.),3.)*.10;
  return max(c,0.)*ao*shadow;
}
void main(){
  vec2 px=gl_FragCoord.xy+uTileAt; vec3 c=vec3(0.); int n=uSamples;
  if(n==1) c=shade(px-.5+uJit); else for(int k=0;k<n;k++){ vec2 j=fract(vec2(.5)+float(k)*vec2(.7548776662,.5698402910)); c+=shade(px-.5+j); }
  o=vec4(c/float(n),1.);
}`;
  const PS = `#version 300 es
precision highp float; uniform sampler2D uT; out vec4 o;
void main(){ vec3 c=texelFetch(uT,ivec2(gl_FragCoord.xy),0).rgb; c=c*1.12; c=mix(c,1.-exp(-c*1.25),smoothstep(.55,1.2,max(c.r,max(c.g,c.b))));
 o=vec4(mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c)),1.); }`;

  function create(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) return null;
    const float = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
    const prog = (vs, fs) => {
      const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
      gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); } return { p, u };
    };
    let main, post, tex, fbo = {};
    const NAMES = ['uWarp', 'uWeft', 'uLutX', 'uLutY', 'uThr', 'uTrd', 'uTie', 'uWave'];
    function init() {
      main = prog(VS, FS); post = prog(VS, PS); fbo = {}; tex = NAMES.map(() => gl.createTexture());
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); wave(new Float32Array(4), 1, 1);
    }
    function put(i, w, h, data, fmt = gl.RGBA8, f = gl.RGBA, ty = gl.UNSIGNED_BYTE, filt = gl.NEAREST) {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, f, ty, data);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filt], [gl.TEXTURE_MAG_FILTER, filt], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    }
    const list = (i, n, f) => { const h = Math.ceil(n / TW), d = new Uint8Array(TW * h * 4); for (let k = 0; k < n; k++) d.set(f(k), k * 4); put(i, TW, h, d); };
    let state = null;
    const units = t => Math.max(1, Math.min(3, Math.round((t.w || 1) * 2)));
    function measure(ts) { const at = []; let u = 0; for (const t of ts) { at.push(u); u += units(t); } at.push(u); return at; }
    function load(c) {
      const wx = measure(c.warp), wy = measure(c.weft); state = { c, wx, wy };
      [[c.warp, wx, 0, 2], [c.weft, wy, 1, 3]].forEach(([ts, at, a, b]) => {
        list(a, ts.length, k => [...ts[k].c, units(ts[k]) * 64 + Math.round((ts[k].m || 0) * 63)].map(v => Math.min(255, v)));
        const L = at[ts.length], lut = new Uint8Array(L * 4); ts.forEach((t, k) => { for (let q = 0; q < units(t); q++) lut.set([k & 255, k >> 8, q, units(t)], (at[k] + q) * 4); }); list(b, L, k => lut.subarray(k * 4, k * 4 + 4));
      });
      list(4, c.threading.length, k => [c.threading[k], 0, 0, 0]); list(5, c.treadling.length, k => [c.treadling[k], 0, 0, 0]);
      put(6, c.tie.S, c.tie.T, Uint8Array.from(c.tie.m, v => v * 255), gl.R8, gl.RED);
    }
    function wave(d, w, h) { put(7, w, h, d, gl.RGBA16F, gl.RGBA, gl.FLOAT, gl.LINEAR); }
    function target(key, w, h, hdr) {
      let t = fbo[key]; if (t && t.w === w && t.h === h) return t; if (t) { gl.deleteTexture(t.t); gl.deleteFramebuffer(t.f); }
      t = fbo[key] = { w, h, t: gl.createTexture(), f: gl.createFramebuffer() }; gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, t.t);
      gl.texImage2D(gl.TEXTURE_2D, 0, hdr && float ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, hdr && float ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.t, 0); return t;
    }
    // v: {w,h,full,at,org:[x,y] units at the centre, per: units per pixel, light, drape, soft, samples, pass, weave}
    function pass(v, key, n) {
      const t = target(key, v.w, v.h, true), u = main.u, c = state.c; gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.viewport(0, 0, v.w, v.h); gl.useProgram(main.p);
      NAMES.forEach((k, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.uniform1i(u[k], i); });
      gl.uniform4i(u.uN, c.warp.length, c.weft.length, c.threading.length, c.treadling.length); gl.uniform2i(u.uL, state.wx[c.warp.length], state.wy[c.weft.length]);
      gl.uniform1i(u.uSamples, v.samples || 1); gl.uniform1f(u.uPer, v.per); gl.uniform2f(u.uOrg, ...v.org); gl.uniform2f(u.uFull, ...(v.full || [v.w, v.h])); gl.uniform2f(u.uTileAt, ...(v.at || [0, 0]));
      const j = v.samples > 1 ? [.5, .5] : [(.5 + n * .7548776662) % 1, (.5 + n * .569840291) % 1]; gl.uniform2f(u.uJit, ...j);
      gl.uniform2f(u.uLight, ...(v.light || [.3, .85])); gl.uniform2f(u.uYarn, ...c.yarn); gl.uniform1f(u.uDrape, v.drape || 0); gl.uniform1f(u.uSoft, v.soft || 0); gl.uniform3f(u.uFloor, ...(v.floor || [.012, .011, .013]));
      const w = v.weave; gl.uniform1i(u.uCur, w ? w.cur : 2147483647); gl.uniform1f(u.uShed, w ? w.shed : 0); gl.uniform1f(u.uTrail, w ? w.trail : 0); gl.uniform1f(u.uDir, w ? w.dir : 1);
      if (n) { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, 1 / (n + 1)); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); } else gl.disable(gl.BLEND);
      gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); return t;
    }
    function present(t, to) { gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.viewport(0, 0, t.w, t.h); gl.useProgram(post.p); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, t.t); gl.uniform1i(post.u.uT, 8); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    function draw(v, n) { present(pass(v, 'view', n), null); }
    // Paint into a 2D canvas of any size, a tile at a time, so that a poster needs no more memory on the card than a screen.
    async function paint(c2, v, passes, onStep) {
      const W = c2.width, H = c2.height, S = 1024, g = c2.getContext('2d'), tiles = []; for (let y = 0; y < H; y += S) for (let x = 0; x < W; x += S) tiles.push([x, y]);
      let k = 0; for (const [x, y] of tiles) {
        const w = Math.min(S, W - x), h = Math.min(S, H - y); let t;
        for (let n = 0; n < passes; n++) t = pass({ ...v, w, h, full: [W, H], at: [x, H - y - h], samples: 1 }, 'tile', n);
        const out = target('out', w, h, false); present(t, out.f); const d = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d);
        const im = g.createImageData(w, h); for (let r = 0; r < h; r++) im.data.set(d.subarray((h - 1 - r) * w * 4, (h - r) * w * 4), r * w * 4); g.putImageData(im, x, y);
        if (onStep) await onStep(++k / tiles.length);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    init();
    return { gl, load, draw, paint, wave, measure, get state() { return state; }, restore() { init(); if (state) load(state.c); } };
  }
  return { create };
})();
