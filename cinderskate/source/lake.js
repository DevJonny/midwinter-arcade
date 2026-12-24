// The ice, water, snow and light: one WebGL shader over the grid the simulation keeps.
function Lake(cv) {
  const gl = cv.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.KEEP });
  if (!gl) return null;
  const VS = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0,1);}';
  const NOISE = `precision highp float;varying vec2 v;
  vec2 h2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
  float h1(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
  float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+17.;a*=.5;}return s;}
  float vor(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),r=g+h2(i+g)-f;float d=length(r);if(d<a){b=a;a=d;}else if(d<b)b=d;}return b-a;}
  `;
  const BAKE = NOISE + `void main(){vec2 p=v*vec2(1120.,700.);
    float big=fbm(p/170.)*.7+fbm(p/38.)*.3;
    vec2 w=p+18.*vec2(fbm(p/50.),fbm(p/50.+9.));
    float crack=smoothstep(.016,.0,vor(w/150.))*.42+smoothstep(.02,.0,vor(w/61.+7.))*.35*step(.5,fbm(p/120.+3.));
    float ang=fbm(p/300.)*3.;vec2 q=mat2(cos(ang),sin(ang),-sin(ang),cos(ang))*p;
    float scr=smoothstep(.80,.92,ns(vec2(q.x/90.,q.y/1.6)))*.5+smoothstep(.83,.95,ns(vec2(q.y/70.+5.,q.x/1.8)))*.35;
    float bub=0.;for(int i=0;i<2;i++){float s=i==0?9.:15.;vec2 c=floor(p/s),o=h2(c+float(i)*31.);float r=h1(c+3.);if(r>.86)bub=max(bub,smoothstep(1.,.6,length(fract(p/s)-.25-.5*o)*s/(1.+2.*h1(c+8.))));}
    float jag=fbm(p/7.)*.75+ns(p/2.6)*.25;
    float shat=smoothstep(.07,.0,vor(p/34.+vec2(fbm(p/14.),fbm(p/14.+4.))*.5));
    gl_FragColor=vec4(big,clamp(crack+scr*.55+bub*.7,0.,1.),jag,shat);}`;
  const DRAW = NOISE + `uniform sampler2D S,B;uniform vec2 res,cam;uniform vec4 em;uniform float zoom,time,dawn,flash,heat,lift;
  uniform vec4 hits[4];
  vec4 st(vec2 p){return texture2D(S,p/vec2(1120.,700.));}
  void main(){
    vec2 p=(vec2(v.x,1.-v.y)-.5)*res/zoom+cam;
    vec2 uv=p/vec2(1120.,700.);vec4 b=texture2D(B,uv*.98+.01);
    vec2 j=vec2(b.b-.45,texture2D(B,uv*.98+.031).b-.45);
    bool inside=uv.x>.004&&uv.x<.996&&uv.y>.005&&uv.y<.995;
    vec4 s=inside?st(p+j*7.):vec4(1.,0.,0.,1.);
    vec4 up=inside?st(p+j*7.-vec2(0.,4.5)):s;
    float de=length(p-em.xy),R=mix(120.,265.,heat);
    float lit=exp(-de*de/(R*R*.32))*1.15+.30*exp(-de/(R*.9));
    vec3 warm=mix(vec3(1.,.42,.13),vec3(1.,.64,.30),exp(-de/60.))*lit*mix(.75,1.25,heat);
    vec3 moon=mix(vec3(.40,.54,.72)*mix(.62,1.,heat),vec3(1.02,.80,.74),dawn);
    // water: stars, a slow aurora, the ember's own reflection
    vec2 rp=p+vec2(sin(p.y*.09+time*1.3),cos(p.x*.08+time*1.1))*1.6;
    float au=fbm(vec2(rp.x*.006+time*.03,rp.y*.012-time*.02));
    vec3 wat=mix(vec3(.010,.026,.052),vec3(.02,.13,.14),smoothstep(.42,.75,au)*.75);
    vec2 c=floor(rp/13.);float r=h1(c);vec2 o=h2(c+4.);if(r>.80)wat+=vec3(.65,.8,1.)*smoothstep(1.3,.2,length(fract(rp/13.)*13.-2.-9.*o))*(.35+.5*fract(r*97.))*(.7+.3*sin(time*2.+r*90.));
    wat=mix(wat,vec3(.30,.16,.20)+.1*au,dawn*.8);
    float rip=.55+.45*sin(de*.35-time*7.+b.r*9.);
    wat+=warm*(.10+.22*rip*exp(-de/75.));
    for(int i=0;i<4;i++){float t=hits[i].z;if(t>0.){float d=length(p-hits[i].xy),q=t*95.;wat+=vec3(.35,.5,.6)*smoothstep(5.,0.,abs(d-q))*(1.-t/1.4)*hits[i].w;}}
    // drowned slab, going down
    float sk=clamp(s.b*2.,0.,1.);if(s.r<.5)wat=mix(wat,vec3(.17,.34,.42)*(.5+b.r)+b.a*.12,sk*.75);
    // new skin of ice
    float skin=clamp(s.r*2.,0.,1.);wat=mix(wat,(vec3(.10,.17,.23)+.16*b.g)*(moon+warm*1.2),smoothstep(b.b*.9,b.b*.9+.35,skin)*.62);
    // sound ice
    float th=smoothstep(.5,1.,s.r);
    vec3 alb=mix(vec3(.20,.37,.47),vec3(.52,.69,.76),smoothstep(.25,.72,b.r));
    alb=mix(alb*.55,alb,th)+b.g*vec3(.30,.33,.34)*(.4+.6*th);
    vec3 ice=alb*(moon*.92+warm*1.05)+vec3(1.,.5,.18)*exp(-de*de/900.)*.45*heat*(1.-lift);
    float slab=s.r>.5?smoothstep(.55,.95,s.b):0.;
    ice=mix(ice,ice*1.12+vec3(.03,.06,.08),slab);ice=mix(ice,vec3(.015,.05,.08),slab*b.a*.85);ice+=slab*flash*vec3(.55,.75,.9);
    // the cut edge: a bright lip, and the thickness of the ice below it
    float lip=smoothstep(.5,.6,s.r)*(1.-smoothstep(.66,.95,s.r));ice+=lip*vec3(.30,.36,.38)*(moon+warm)*.8;
    float face=(up.r>=.55&&s.r<.42&&s.a<.4)?1.:0.;wat=mix(wat,vec3(.13,.36,.44)*(moon+warm*1.3),face*.8);
    vec3 col=s.r>=.5?ice:wat;
    float g=s.g*s.g;col+=vec3(1.,.36,.07)*g*(s.r<.5?.75:.35);
    // snow bank
    float sn=smoothstep(.35,.62,s.a+(b.b-.5)*.5);vec3 snow=vec3(.60,.68,.80)*(.72+.42*b.r)*(moon*.86+warm*.95);
    float edge=inside?smoothstep(.9,.4,s.a):0.;snow*=1.-.25*edge;
    col=mix(col,snow,sn);
    vec2 q=(p-vec2(560.,350.))/vec2(900.,620.);col*=1.-.38*smoothstep(.35,1.1,length(q))*(1.-dawn*.7);
    col+=(h1(gl_FragCoord.xy+fract(time)*10.)-.5)*.012;
    gl_FragColor=vec4(pow(clamp(col,0.,1.),vec3(.92)),1.);}`;
  const prog = fs => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); return p; };
  let pd, U, bake, state; const GW = 280, GH = 175, px = new Uint8Array(GW * GH * 4);
  function setup() {
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const tex = (w, h) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
    const pb = prog(BAKE); pd = prog(DRAW);
    bake = tex(2240, 1400); const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, bake, 0);
    gl.viewport(0, 0, 2240, 1400); gl.useProgram(pb); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    state = tex(GW, GH); gl.useProgram(pd); U = {}; for (const n of ['S', 'B', 'res', 'cam', 'em', 'zoom', 'time', 'dawn', 'flash', 'heat', 'lift', 'hits']) U[n] = gl.getUniformLocation(pd, n);
    gl.uniform1i(U.S, 0); gl.uniform1i(U.B, 1);
  }
  setup();
  cv.addEventListener('webglcontextlost', e => e.preventDefault()); cv.addEventListener('webglcontextrestored', setup);
  const hits = new Float32Array(16);
  return {
    draw(S, o) {                                               // o: w,h (css px), cam, zoom, time, dawn, flash, rings
      const n = GW * GH; for (let i = 0, k = 0; i < n; i++, k += 4) { px[k] = S.land[i] ? 255 : S.ice[i] * 255; px[k + 1] = S.glow[i] * 255; px[k + 2] = S.slabOf[i] ? 255 : S.sunk[i] * 127; px[k + 3] = S.land[i] ? 255 : 0; }
      gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(pd);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, bake); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, state);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GW, GH, gl.RGBA, gl.UNSIGNED_BYTE, px);
      gl.uniform2f(U.res, o.w, o.h); gl.uniform2f(U.cam, o.cx, o.cy); gl.uniform1f(U.zoom, o.zoom); gl.uniform1f(U.time, o.time % 600);
      gl.uniform4f(U.em, S.e.x, S.e.y, 0, 0); gl.uniform1f(U.heat, o.heat); gl.uniform1f(U.lift, S.e.air > 0 ? 1 : 0); gl.uniform1f(U.dawn, o.dawn); gl.uniform1f(U.flash, o.flash);
      hits.fill(0); o.rings.slice(-4).forEach((r, i) => { hits[i * 4] = r.x; hits[i * 4 + 1] = r.y; hits[i * 4 + 2] = r.t; hits[i * 4 + 3] = r.p; }); gl.uniform4fv(U.hits, hits);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }, gl
  };
}
