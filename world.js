// The field: light, sky, trees and a snow surface that can be carved.
// Speed comes from baking: relief, shade and soft shadows are worked out once into a texture and only redone where the snow changes.
import * as THREE from './vendor/three.module.min.js?v=10';
export { THREE };
export const REGION = 14; // metres of snow that can be carved
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const U = { uSun: { value: V3(1, .3, .4) }, uSunCol: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uGnd: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uFogD: { value: .034 }, uH: { value: null }, uB: { value: null }, uD: { value: null }, uS: { value: null }, uShadow: { value: null }, uSM: { value: new THREE.Matrix4() }, uLamp: { value: [0, 1, 2].map(() => new THREE.Vector4(0, -50, 0, 0)) }, uSpark: { value: 1 }, uJ: { value: 0 }, uBalls: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -50, 0, 0)) } };
const NOISE = /* glsl */`
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
const mat3 RM=mat3(.0,.8,.6,-.8,.36,-.48,-.6,-.48,.64);
float fb(vec3 p){float a=vn(p);p=RM*p*2.03+1.7;a+=vn(p)*.5;p=RM*p*2.01+3.1;a+=vn(p)*.25;return a/1.75;}
float dunes(vec2 p){float d=length(p),k=smoothstep(4.5,17.,d);
 return k*(vn(vec3(p*.13,1.))*1.5+vn(vec3(p*.31,4.))*.42-.75)+smoothstep(20.,60.,d)*vn(vec3(p*.045,9.))*6.;}
`;

const RG = REGION.toFixed(1);
const LIT = /* glsl */`
uniform vec3 uSun,uSunCol,uSky,uGnd,uFog;uniform float uFogD,uSpark,uJ;uniform sampler2D uD;uniform vec4 uBalls[4],uLamp[3];
float hh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float ballAO(vec3 p,vec3 n,float skip){float o=1.;for(int i=0;i<4;i++){if(abs(float(i)-skip)<.5)continue;vec4 b=uBalls[i];vec3 d=b.xyz-p;float l2=dot(d,d)+.0001;o*=1.-clamp(max(0.,dot(n,d)/sqrt(l2)*.75+.25)*b.w*b.w/l2,0.,1.)*.8;}return o;}
float glint(vec3 q,vec3 v,float dist){float s=dist<6.?140.:70.;vec3 c=floor(q*s);float r=h3(c);if(r<.967)return 0.;vec3 f=fract(q*s)-.5;float a=h3(c+7.7)*6.283;return pow(max(0.,sin(dot(v,vec3(cos(a),sin(a*1.7),sin(a)))*9.+r*90.)),22.)*smoothstep(.45,.05,length(f));}
vec3 light(vec3 alb,vec3 P,vec3 N,vec3 Vw,float sh,float ao,float gl){
 float nl=dot(N,uSun);vec3 dir=uSunCol*max(nl,0.)*sh*.3183;vec3 am=mix(uGnd,uSky,N.y*.5+.5)*.3183*vec3(pow(ao,1.3),pow(ao,1.12),pow(ao,.86));
 float wrap=max(0.,(nl+.45)/1.45)-max(0.,nl),back=pow(max(0.,dot(-Vw,uSun)),3.)*pow(1.-max(0.,dot(N,Vw)),2.2);
 am+=uSunCol*(wrap*.085*vec3(1.,.72,.62)+back*.35)*ao*mix(.45,1.,sh);
 for(int i=0;i<3;i++){if(uLamp[i].w<.001)continue;vec3 ld=uLamp[i].xyz-P;float l2=dot(ld,ld);am+=vec3(1.,.5,.19)*uLamp[i].w*max(0.,dot(N,ld)/sqrt(l2+.001)*.8+.2)/(.12+l2)*max(0.,1.-l2/42.)*.3183;}
 return alb*(dir+am)+uSunCol*gl*uSpark*(.2+dir*2.);}
`, END = `gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 gl_FragColor.rgb=mix(uFog,gl_FragColor.rgb,exp(-uFogD*uFogD*dist*dist));`;
/* ground: one look-up for everything baked, two for grain */
function groundMaterial() {
  return new THREE.ShaderMaterial({ uniforms: U, vertexShader: `uniform sampler2D uH;varying vec3 vW,vN;void main(){vec3 p=position;vN=normal;vec2 q=p.xz/${RG}+.5;if(q.x>.01&&q.y>.01&&q.x<.99&&q.y<.99){float e=.0035;vec4 h=texture2D(uH,q);float c=(h.r*2.+texture2D(uH,q+vec2(e,e)).r+texture2D(uH,q-vec2(e,e)).r)*.25;p.y+=c+h.a*(1.-smoothstep(0.,.035,-h.r))*.6;}vW=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: LIT + `uniform sampler2D uB;varying vec3 vW,vN;void main(){vec2 g=vW.xz;vec3 Vw=cameraPosition-vW;float dist=length(Vw);Vw/=dist;vec3 N=normalize(vN);float sh=1.,ao=1.;vec2 sl=vec2(0.);
 float edge=smoothstep(7.,6.1,max(abs(g.x),abs(g.y)));if(edge>0.){vec4 b=texture2D(uB,g/${RG}+.5);sl=(b.rg*2.-1.)*1.7*edge;sh=mix(1.,b.b,edge);ao=mix(1.,b.a,edge);}
 vec4 d1=texture2D(uD,g*.42),d2=texture2D(uD,g.yx*vec2(1.9,1.7)+.31);float f=1.-smoothstep(7.,22.,dist);sl+=((d1.rg-.5)*.13+(d2.gr-.5)*(.13+(1.-ao)*.55))*f;
 N=normalize(vec3(N.x-sl.x,N.y,N.z-sl.y));
 vec4 lb=uBalls[3];vec3 oc=vW-lb.xyz;float bb=dot(oc,uSun);if(bb<0.&&lb.w>.01){float k=.012-bb*.05;sh*=smoothstep(lb.w-k,lb.w+k,sqrt(max(0.,dot(oc,oc)-bb*bb)));}
 ao*=ballAO(vW,N,-9.);float gl=dist<11.?glint(vW,Vw,dist):0.;vec3 col=light(vec3(.885,.915,.95)*(.965+d1.b*.07),vW,N,Vw,sh,ao,gl);${END}}` });
}
/* a ball: grain is laid on from three sides so it turns with the ball */
export function ballMaterial(index) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, uI: { value: index } }, vertexShader: `varying vec3 vW,vL,vN,vNL;void main(){vL=position;vNL=normal;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: '#include <packing>\n' + LIT + `uniform sampler2D uShadow,uS;uniform mat4 uSM;uniform float uI;uniform mat4 modelMatrix;varying vec3 vW,vL,vN,vNL;
 float shade(vec3 P,vec3 N){if(uI>2.5)return 1.;vec4 s=uSM*vec4(P+N*.022,1.);if(s.x<0.||s.y<0.||s.x>1.||s.y>1.)return 1.;float a=hh(gl_FragCoord.xy+uJ)*6.283,o=0.;for(int i=0;i<7;i++){float r=sqrt((float(i)+.5)/7.)*.0052;a+=2.39996;o+=step(s.z-.0006,unpackRGBAToDepth(texture2D(uShadow,s.xy+vec2(cos(a),sin(a))*r)));}return o/7.;}
 void main(){vec3 Vw=cameraPosition-vW;float dist=length(Vw);Vw/=dist;vec3 nl=normalize(vNL),w=pow(abs(nl),vec3(5.));w/=w.x+w.y+w.z;vec3 q=vL;
 vec4 ax=texture2D(uS,q.zy*.8),ay=texture2D(uS,q.xz*.8+.37),az=texture2D(uS,q.xy*.8+.71),bx=texture2D(uS,q.yz*2.3+.2),by=texture2D(uS,q.zx*2.3+.5),bz=texture2D(uS,q.yx*2.3+.9);
 vec2 sx=(ax.rg-.5)*.82+(bx.gr-.5)*.34,sy=(ay.rg-.5)*.82+(by.gr-.5)*.34,sz=(az.rg-.5)*.82+(bz.gr-.5)*.34;float cav=ax.a*w.x+ay.a*w.y+az.a*w.z,fine=bx.a*w.x+by.a*w.y+bz.a*w.z;
 vec3 n=normalize(nl-vec3(0.,sx.y,sx.x)*w.x-vec3(sy.x,0.,sy.y)*w.y-vec3(sz.x,sz.y,0.)*w.z);vec3 N=normalize(mat3(modelMatrix)*n),G=normalize(vN);
 float ao=(.80+.28*cav)*(.93+.1*fine)*mix(1.,smoothstep(-.1,.34,vW.y),.34)*mix(1.,ballAO(vW,G,uI),.8);
 float sh=dot(G,uSun)>-.1?shade(vW,G):0.;float gl=dist<11.?glint(q,Vw,dist):0.;vec3 col=light(vec3(.93,.955,.992),vW,N,Vw,sh,ao,gl);float rim=pow(1.-max(0.,dot(G,Vw)),3.);col+=(uSky*.05+uSunCol*.05*sh*max(0.,dot(G,uSun)+.3))*rim*ao;${END}}` });
}
function detailTexture() { // slopes in R and G, height in B. Tiles.
  const N = 256, h = new Float32Array(N * N); let amp = 1, tot = 0; for (const P of [6, 13, 29, 61, 117]) { const R = mulberry(P), g = Float32Array.from({ length: P * P }, R), s = N / P, q = t => t * t * (3 - 2 * t); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = x / s, Y = y / s, i = X | 0, j = Y | 0, a = q(X - i), b = q(Y - j), i1 = (i + 1) % P, j1 = (j + 1) % P; h[y * N + x] += amp * ((g[j * P + i] * (1 - a) + g[j * P + i1] * a) * (1 - b) + (g[j1 * P + i] * (1 - a) + g[j1 * P + i1] * a) * b); } tot += amp; amp *= .62; }
  const d = new Uint8Array(N * N * 4), H = (x, y) => h[((y + N) % N) * N + (x + N) % N] / tot; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; d[i] = clamp8((H(x + 1, y) - H(x - 1, y)) * 9 + .5); d[i + 1] = clamp8((H(x, y + 1) - H(x, y - 1)) * 9 + .5); d[i + 2] = clamp8(H(x, y)); d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
/* packed snow: soft hand-pats, crumbs that stuck while it rolled, and a fine powder. Slopes in R and G, hollows dark in A. Tiles. */
function snowData(N) {
  const clamp8 = v => Math.max(0, Math.min(255, v * 255)), h = new Float32Array(N * N), add = (P, amp, h_ = h) => { const R = mulberry(P + 3), g = Float32Array.from({ length: P * P }, R), s = N / P, q = t => t * t * t * (t * (t * 6 - 15) + 10); for (let y = 0; y < N; y++) { const Y = y / s, j = Y | 0, b = q(Y - j), j0 = j * P, j1 = (j + 1) % P * P; for (let x = 0; x < N; x++) { const X = x / s, i = X | 0, a = q(X - i), i1 = (i + 1) % P; h_[y * N + x] += amp * ((g[j0 + i] * (1 - a) + g[j0 + i1] * a) * (1 - b) + (g[j1 + i] * (1 - a) + g[j1 + i1] * a) * b); } } };
  add(4, .034); add(9, .018); add(23, .0065); add(61, .003); add(150, .0026); add(256, .0016); const nz = new Float32Array(N * N); add(37, .62, nz); add(83, .38, nz); const R = mulberry(77), blob = (r, k, soft) => { const cx = R() * N, cy = R() * N, a = R() * 6.28, e = .7 + R() * .3, ca = Math.cos(a), sa = Math.sin(a), m = Math.ceil(r * 1.25 / e); for (let y = -m; y <= m; y++) for (let x = -m; x <= m; x++) { const o = ((cy + y + N) % N | 0) * N + ((cx + x + N) % N | 0), u = (x * ca + y * sa) / r * e, v = (y * ca - x * sa) / r, d = u * u + v * v + (nz[o] - .5) * 1.5; if (d >= 1 || u * u + v * v > 1.4) continue; h[o] += k * (1 - Math.max(0, d)) ** soft; } };
  for (let i = 0; i < 46; i++) blob(34 + R() * 46, (R() < .5 ? -1 : 1) * (.006 + R() * .008), 2); for (let i = 0; i < 230; i++) blob(5 + R() * R() * 24, .0016 + R() * .0034, 1.1); for (let i = 0; i < 130; i++) blob(6 + R() * 14, -.0015 - R() * .0028, 1.3);
  // hollows: how far a point lies below its neighbourhood
  let b = Float32Array.from(h); const box = (s, st, n) => { const o = new Float32Array(N * N), r = 9; for (let l = 0; l < N; l++) { let t = 0; for (let i = -r; i <= r; i++) t += s[l * n + ((i + N) % N) * st]; for (let i = 0; i < N; i++) { o[l * n + i * st] = t / (r * 2 + 1); t += s[l * n + ((i + r + 1) % N) * st] - s[l * n + ((i - r + N) % N) * st]; } } return o; }; b = box(box(b, 1, N), N, 1);
  const d = new Uint8Array(N * N * 4), H = (x, y) => h[((y + N) % N) * N + (x + N) % N], k = N * .8 / 2; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = y * N + x, i = o * 4; d[i] = clamp8((H(x + 1, y) - H(x - 1, y)) * k * .52 + .5); d[i + 1] = clamp8((H(x, y + 1) - H(x, y - 1)) * k * .52 + .5); d[i + 2] = 255; d[i + 3] = clamp8(.72 + (h[o] - b[o]) * 70); }
  return d;
}
/* worked out on a second thread, so the page never stops for it; plain white snow stands in for a moment */
let snowIn = () => {}; const snowJob = new Promise(done => { try { const u = URL.createObjectURL(new Blob([`const mulberry=${mulberry};${snowData};const d=snowData(512);postMessage(d,[d.buffer])`], { type: 'text/javascript' })), w = new Worker(u); w.onmessage = e => { done(e.data); w.terminate(); URL.revokeObjectURL(u); }; w.onerror = e => { e.preventDefault?.(); done(snowData(512)); }; } catch { done(snowData(512)); } });
function snowTexture() {
  const N = 512, b = new Uint8Array(N * N * 4); for (let i = 0; i < b.length; i += 4) { b[i] = b[i + 1] = 128; b[i + 2] = 255; b[i + 3] = 184; } const t = new THREE.DataTexture(b, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; snowJob.then(d => { t.image.data.set(d); t.needsUpdate = true; snowIn(); }); return t;
}
export const onSnow = f => { snowIn = f; };
const clamp8 = v => Math.max(0, Math.min(255, v * 255));

/* ---- carving and baking ---- */
export class Carver {
  constructor(renderer, size) {
    this.r = renderer; this.size = size; const rt = (type) => new THREE.WebGLRenderTarget(size, size, { type, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
    this.rt = rt(THREE.HalfFloatType); this.out = rt(THREE.UnsignedByteType); U.uH.value = this.rt.texture; U.uB.value = this.out.texture; const R = REGION / 2; this.cam = new THREE.OrthographicCamera(-R, R, R, -R, 0, 10); this.scene = new THREE.Scene(); this.dirty = null;
    const blend = { blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendEquationAlpha: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide }, vs = 'varying vec2 vU;varying vec2 vP;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vP=w.xy;gl_Position=projectionMatrix*viewMatrix*w;}', nz = 'uniform sampler2D uD;';
    this.dot = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...blend, uniforms: { uD: U.uD, d: { value: .1 }, r: { value: 1 } }, vertexShader: vs, fragmentShader: nz + `varying vec2 vU,vP;uniform float d,r;void main(){float k=.6,l=length(vU*2.-1.);float n=(texture2D(uD,vP*1.1).b-.5)*.42+(texture2D(uD,vP*3.7).b-.5)*.12;l+=n*mix(1.3,.55,smoothstep(.1,.5,r));float c=1.-smoothstep(k-.22,k,l),rim=smoothstep(k-.12,k+.06,l)*(1.-smoothstep(k+.06,.98,l));gl_FragColor=vec4(-d*c,0.,0.,rim*d*(.12+texture2D(uD,vP*1.9+.4).b*.32));}` }));
    this.tex = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ ...blend, uniforms: { uD: U.uD, d: { value: .1 }, t: { value: null } }, vertexShader: vs, fragmentShader: nz + `varying vec2 vU,vP;uniform float d;uniform sampler2D t;void main(){vec2 o=(texture2D(uD,vP*2.7).rg-.5)*.008;vec4 m=texture2D(t,vU+o);gl_FragColor=vec4(-d*smoothstep(.25,.7,m.r),0.,0.,d*.42*smoothstep(.12,.5,m.g)*(1.-smoothstep(.25,.6,m.r))*(.6+.8*texture2D(uD,vP*3.1).b));}` }));
    // levelling: fades relief back to flat, the way a blade does, and leaves a low soft edge
    this.lev = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendEquationAlpha: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor, uniforms: { uD: U.uD }, vertexShader: vs, fragmentShader: nz + `varying vec2 vU,vP;void main(){float l=length(vU*2.-1.)+(texture2D(uD,vP*.9).b-.5)*.1;float k=smoothstep(.72,.97,l);gl_FragColor=vec4(k);}` }));
    this.bakeU = { ...U, uTap: { value: 20 }, uE: { value: 1 / size } };
    this.bk = new THREE.Mesh(new THREE.PlaneGeometry(REGION, REGION), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.bakeU, vertexShader: vs, fragmentShader: '#include <packing>\n' + `varying vec2 vU,vP;uniform sampler2D uH,uShadow;uniform mat4 uSM;uniform vec3 uSun;uniform float uE;uniform int uTap;
 float hgt(vec2 q){vec4 h=texture2D(uH,q);return h.r+h.a*(1.-smoothstep(0.,.035,-h.r));}float hh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 float dep(vec2 u){return unpackRGBAToDepth(texture2D(uShadow,u));}
 void main(){vec2 q=vP/${RG}+.5;float h=hgt(q),e=uE*1.25;vec2 s=vec2(hgt(q+vec2(e,0.))-hgt(q-vec2(e,0.)),hgt(q+vec2(0.,e))-hgt(q-vec2(0.,e)))/(2.*e*${RG});
 vec2 L=uSun.xz;float tl=uSun.y/max(length(L),.05);L=normalize(L);float j=hh(gl_FragCoord.xy),sh=1.;for(int i=0;i<12;i++){float t=(float(i)+.3+j*.8)*.035;float d=hgt(q+L*t/${RG})-h-tl*t;sh*=1.-smoothstep(-.003,.02,d)*.9;}
 float ao=1.-.5*smoothstep(0.,.17,-h);for(int k=0;k<2;k++){float w=(k==0?.05:.13)/${RG};float a=(hgt(q+vec2(w,0.))+hgt(q-vec2(w,0.))+hgt(q+vec2(0.,w))+hgt(q-vec2(0.,w)))*.25-h;ao*=1.-clamp(a*(k==0?7.:3.5),0.,.42);}
 vec4 c=uSM*vec4(vP.x,h,vP.y,1.);if(c.x>.0&&c.y>.0&&c.x<1.&&c.y<1.&&c.z<1.){float a=j*6.283,zb=0.,n=0.;for(int i=0;i<10;i++){float r=sqrt((float(i)+.5)/10.)*.045;a+=2.39996;float d=dep(c.xy+vec2(cos(a),sin(a))*r);if(d<c.z-.0012){zb+=d;n+=1.;}}
  if(n>0.){float pen=clamp((c.z-zb/n)*25.*.035/6.8,.0016,.03),o=0.,m=0.;a=j*6.283;for(int i=0;i<28;i++){if(i>=uTap)break;float r=sqrt((float(i)+.5)/float(uTap))*pen;a+=2.39996;o+=step(c.z-.0012,dep(c.xy+vec2(cos(a),sin(a))*r));m+=1.;}sh*=o/m;}}
 gl_FragColor=vec4(s/1.7*.5+.5,sh,ao);}` }));
    for (const m of [this.dot, this.tex, this.bk, this.lev]) m.frustumCulled = false; this.wipe();
  }
  pass(mesh, rt, rect) { const r = this.r, old = r.getRenderTarget(), ac = r.autoClear, au = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false; this.scene.clear(); this.scene.add(mesh); r.autoClear = false; if (rect) { rt.scissorTest = true; rt.scissor.set(...rect); } r.setRenderTarget(rt); r.render(this.scene, this.cam); rt.scissorTest = false; r.setRenderTarget(old); r.autoClear = ac; r.shadowMap.needsUpdate = au; }
  wipe() { const r = this.r, old = r.getRenderTarget(), c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); r.setClearColor(0, 0); r.setRenderTarget(this.rt); r.clear(); r.setRenderTarget(old); r.setClearColor(c, a); this.mark(-7, -7, 7, 7); }
  mark(a, b, c, d) { const m = this.dirty; this.dirty = m ? [Math.min(m[0], a), Math.min(m[1], b), Math.max(m[2], c), Math.max(m[3], d)] : [a, b, c, d]; }
  stamp(x, z, r, depth) { if (depth < 0) { const l = this.lev; l.position.set(x, z, -1); l.scale.setScalar(r); this.pass(l, this.rt); this.mark(x - r - .4, z - r - .4, x + r + .4, z + r + .4); return; } const m = this.dot, k = r / .62; m.position.set(x, z, -1); m.scale.setScalar(k); m.material.uniforms.d.value = depth; m.material.uniforms.r.value = r; this.pass(m, this.rt); this.mark(x - k - .45, z - k - .45, x + k + .45, z + k + .45); }
  bake(taps = 20) { const d = this.dirty; if (!d) return false; this.dirty = null; const s = this.size, f = v => Math.max(0, Math.min(s, Math.round((v / REGION + .5) * s))), x = f(d[0]), y = f(d[1]), w = f(d[2]) - x, h = f(d[3]) - y; if (w < 1 || h < 1) return false; this.bakeU.uTap.value = taps; this.pass(this.bk, this.out, [x, y, w, h]); return true; }
  text(str, x, z, w, font, tall = 2.1, depth = .055) { // carve words as if with a fingertip
    const c = document.createElement('canvas'), H = 256; c.height = H; let g = c.getContext('2d'); g.font = font; const sp = 'letterSpacing' in g; if (sp) g.letterSpacing = '14px'; const tw = Math.max(60, g.measureText(str).width); c.width = Math.min(2048, Math.ceil(tw + 120)); g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, H); g.font = font; if (sp) g.letterSpacing = '14px'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = g.lineCap = 'round'; const X = c.width / 2, Y = H * .52, k = Math.min(1, (c.width - 60) / tw), off = 6000; // shadows give the blur in every browser
    g.setTransform(k, 0, 0, k, X, Y); g.globalCompositeOperation = 'lighter'; g.shadowOffsetX = off; g.shadowBlur = 12; g.shadowColor = '#0f0'; g.strokeStyle = '#fff'; g.lineWidth = 22; g.strokeText(str, -off / k, 0); g.shadowBlur = 5; g.shadowColor = '#f00'; g.fillStyle = '#fff'; g.fillText(str, -off / k, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; const m = this.tex; m.material.uniforms.t.value = t; m.material.uniforms.d.value = depth; const h = w * H / c.width * tall; m.position.set(x, z, -1); m.scale.set(w, -h, 1); this.pass(m, this.rt); t.dispose(); this.mark(x - w / 2 - .4, z - h / 2 - .4, x + w / 2 + .4, z + h / 2 + .4); return h;
  }
}
/* ---- time of day ---- */
const K = [ // hour, sun dir, sun colour, power, sky top, horizon, fog, sky fill, ground fill, fill power, exposure, ink(0 dark..1 light)
  [7.2, [-.93, .13, .42], '#ffb596', 3.0, '#8fabd0', '#f7d5cb', '#e3d3d8', '#a9bbdc', '#d9c2c0', 1.2, .98, 0],
  [9.5, [-.72, .36, .6], '#ffe9cf', 3.3, '#7fa9d2', '#e6eef2', '#dde6ed', '#b4c8e2', '#dbdfe5', 1.25, .93, 0],
  [13, [.12, .62, .74], '#fff6e8', 3.1, '#72a5d6', '#e4edf2', '#dfe8ee', '#b9cce4', '#dfe3e8', 1.3, .92, 0],
  [15.6, [.86, .29, .48], '#ffcf9a', 3.5, '#7c9ec6', '#f8e2c8', '#ebe0d8', '#bccadf', '#e2d5cb', 1.1, 1.04, 0],
  [16.6, [.95, .08, .34], '#ff9d6e', 2.7, '#5f7bab', '#f5b99a', '#c9aeb4', '#8e9dca', '#b59da8', 1.05, 1.02, 0],
  [17.5, [.8, .24, .34], '#93a6d8', .7, '#2b4068', '#a099b8', '#74819f', '#6b80b0', '#5c6a8c', 1.15, 1.05, 1],
  [19, [-.66, .46, .6], '#b9c9ee', 1.9, '#101c33', '#3b4b6b', '#2c3a55', '#40557f', '#26324a', 1.0, 1.1, 1],
  [22, [-.42, .6, .66], '#c6d3f2', 2.1, '#080f1e', '#1f2c45', '#1a2538', '#30425f', '#1a2434', 1.0, 1.12, 1]
];
const col = k => K.map(r => new THREE.Color(r[k])), CS = { 2: col(2), 4: col(4), 5: col(5), 6: col(6), 7: col(7), 8: col(8) };
const SKY_FS = NOISE + `varying vec3 vD;uniform vec3 top,hor,fog,sunC,sun;uniform float night,aur;void main(){vec3 d=normalize(vD);float y=max(d.y,0.);vec3 c=mix(hor,top,pow(smoothstep(0.,.75,y),.55));c=mix(fog,c,smoothstep(-.01,.11,y));float s=max(0.,dot(d,normalize(vec3(sun.x,max(sun.y*.6,.02),sun.z))));c+=sunC*(pow(s,6.)*.12+pow(s,40.)*.18+pow(s,900.)*1.4)*(1.-night*.55);
 float n=vn(vec3(d.xz/(d.y+.16)*1.3,3.))*.6+vn(vec3(d.xz/(d.y+.16)*3.1,5.))*.4;c=mix(c,mix(hor,vec3(1.),.3*(1.-night)),smoothstep(.46,.86,n)*smoothstep(.03,.3,y)*.45);
 if(aur>0.&&d.y>0.){vec2 n=normalize(d.xz);for(int i=0;i<3;i++){float f=float(i);float y0=.012+f*.03+.075*vn(vec3(n*2.1+f*5.,f))+.02*vn(vec3(n*6.,f+3.));float h=d.y-y0;float ray=.35+.65*vn(vec3(n*30.+f*9.,h*2.5));float s=smoothstep(-.012,.02,h)*exp(-max(h,0.)*(8.-f*1.4))*ray*smoothstep(.22,.62,vn(vec3(n*1.6+f*3.7,8.)));c+=aur*s*mix(vec3(.05,.5,.3),vec3(.26,.1,.46),smoothstep(.01,.17,h))*.8;}}
 vec3 q=d*190.;float r=h13(floor(q));c+=night*step(.9966,r)*smoothstep(.45,.0,length(fract(q)-.5))*vec3(.85,.92,1.)*smoothstep(.06,.4,y)*(.3+r*.9);gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`;
export function makeWorld(canvas, low, trees, alpha = false) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, powerPreference: 'high-performance' }); renderer.toneMapping = THREE.NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .1, 200); scene.fog = new THREE.FogExp2(0xffffff, .034);
  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.setScalar(1024); Object.assign(sun.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 1, far: 26 }); sun.shadow.bias = -.0008; sun.shadow.normalBias = .02; const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(sun, sun.target, hemi);
  U.uD.value = detailTexture(); U.uS.value = snowTexture(); const carver = new Carver(renderer, low ? 1024 : 2048);
  // ground: dunes are fixed into the mesh, dense in the middle, sparse at the horizon
  const N = low ? 124 : 230, P = N + 1, pos = new Float32Array(P * P * 3), nor = new Float32Array(P * P * 3), idx = [], f = u => Math.sign(u) * (Math.abs(u) * 5.6 + Math.abs(u) ** 6 * 70); for (let j = 0, k = 0; j <= N; j++) for (let i = 0; i <= N; i++, k += 3) { const x = f(i / N * 2 - 1), z = f(j / N * 2 - 1), e = .15; pos[k] = x; pos[k + 1] = duneJS(x, z); pos[k + 2] = z; const a = Math.hypot(x, z) < 4.3 ? 0 : duneJS(x + e, z) - duneJS(x - e, z), b = Math.hypot(x, z) < 4.3 ? 0 : duneJS(x, z + e) - duneJS(x, z - e), l = Math.hypot(a, 2 * e, b); nor[k] = -a / l; nor[k + 1] = 2 * e / l; nor[k + 2] = -b / l; } for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * P + i; idx.push(a, a + P, a + 1, a + 1, a + P, a + P + 1); }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); gg.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); gg.setIndex(idx); const ground = new THREE.Mesh(gg, groundMaterial()); ground.frustumCulled = false; ground.renderOrder = 2; scene.add(ground);
  // sky, drawn once into a cube and then just looked up
  const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, fog: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sun: U.uSun, night: { value: 0 }, aur: { value: 0 } }, vs = 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', dome = new THREE.SphereGeometry(90, 32, 20);
  const cube = new THREE.WebGLCubeRenderTarget(low ? 768 : 1024), cc = new THREE.CubeCamera(1, 200, cube), cs = new THREE.Scene(); cs.add(new THREE.Mesh(dome, new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: skyU, vertexShader: vs, fragmentShader: SKY_FS.replace(/#include <colorspace_fragment>/, 'gl_FragColor.rgb=pow(gl_FragColor.rgb,vec3(1./2.2));') })));
  const sky = new THREE.Mesh(dome, new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { c: { value: cube.texture } }, vertexShader: vs, fragmentShader: 'varying vec3 vD;uniform samplerCube c;void main(){gl_FragColor=vec4(textureCube(c,vec3(-vD.x,vD.yz)).rgb,1.);}' })); sky.renderOrder = 5; sky.frustumCulled = false; scene.add(sky);
  const envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(dome, new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: skyU, vertexShader: vs, fragmentShader: SKY_FS.replace('gl_FragColor=vec4(c,1.);', 'if(d.y<0.)c=mix(fog,vec3(.75)*fog,.5);gl_FragColor=vec4(c,1.);').replace(/#include <[a-z_]+>/g, '') }))); const pmrem = new THREE.PMREMGenerator(renderer); let env = null;
  // firs: one mesh, far to near, soft edges
  const treeM = new THREE.MeshBasicMaterial({ map: trees, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }); { const rnd = mulberry(5), L = []; for (let i = 0; i < 420; i++) { const a = rnd() * Math.PI * 2, d = 21 + Math.pow(rnd(), .8) * 38; const clump = Math.sin(a * 5 + 1) + Math.sin(a * 11) * .6; if (clump < -.35 && rnd() > .22) continue; L.push([Math.cos(a) * d, Math.sin(a) * d, 2.6 + rnd() * rnd() * 5.4, rnd() > .5, i % 3, d]); } L.sort((a, b) => b[5] - a[5]); const p = [], u = [], x = []; L.forEach(([X, Z, s, fl, k, d], i) => { const y = duneJS(X, Z) - .12, tx = -Z / d * s * .3, tz = X / d * s * .3; p.push(X - tx, y, Z - tz, X + tx, y, Z + tz, X + tx, y + s, Z + tz, X - tx, y + s, Z - tz); let a = k / 3 + .002, b = (k + 1) / 3 - .002; if (fl) [a, b] = [b, a]; u.push(a, 0, b, 0, b, 1, a, 1); x.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(x); const m = new THREE.Mesh(g, treeM); m.frustumCulled = false; m.renderOrder = 6; scene.add(m); }
  const W = { renderer, scene, camera, sun, hemi, ground, sky, carver, night: 0, ink: 0, hour: 0, lampI: 0,
    setHour(h, full = true) {
      h = Math.max(K[0][0], Math.min(22, h)); let i = 0; while (i < K.length - 2 && h > K[i + 1][0]) i++; const t = Math.max(0, Math.min(1, (h - K[i][0]) / (K[i + 1][0] - K[i][0]))), A = K[i], B = K[i + 1], L = (k, o) => o.copy(CS[k][i]).lerp(CS[k][i + 1], t), F = k => A[k] + (B[k] - A[k]) * t; let pw = F(3); if (i === 5) pw *= Math.abs(t - .4) / .6 + .15; const e = i === 5 ? (t < .4 ? 0 : 1) : t; // sun hands over to the moon
      U.uSun.value.fromArray(A[1]).lerp(V3().fromArray(B[1]), e).normalize(); L(2, sun.color); sun.intensity = pw; U.uSunCol.value.copy(sun.color).multiplyScalar(pw); L(4, skyU.top.value); L(5, skyU.hor.value); L(6, skyU.fog.value); L(6, scene.fog.color); L(7, hemi.color); L(8, hemi.groundColor); hemi.intensity = F(9) * 1.55; U.uSky.value.copy(hemi.color).multiplyScalar(hemi.intensity).add(skyU.hor.value.clone().lerp(skyU.top.value, .62).multiplyScalar(2.5)); U.uGnd.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity).add(skyU.fog.value.clone().multiplyScalar(1.5)); renderer.toneMappingExposure = F(10) * .9; skyU.sunC.value.copy(sun.color).multiplyScalar(Math.min(1, pw / 3)); this.night = skyU.night.value = Math.max(0, Math.min(1, (h - 17) / 2)); this.ink = F(11); skyU.aur.value = ss(19.6, 21.2, h); U.uSpark.value = .5 + this.night * .5; const fc = scene.fog.color; U.uFog.value.setRGB(...fc.clone().convertLinearToSRGB().toArray()); treeM.color.set(0xffffff).lerp(hemi.color, .5).lerp(fc, .25).multiplyScalar(.98 - this.night * .72); this.hour = h; cc.update(renderer, cs); carver.mark(-7, -7, 7, 7); if (full) this.bakeEnv();
    },
    bakeEnv() { const e = pmrem.fromScene(envScene, .02); scene.environment = e.texture; scene.environmentIntensity = 1.15; env?.dispose(); env = e; },
    aim(x, y, z) { sun.target.position.set(x, y, z); sun.position.copy(sun.target.position).addScaledVector(U.uSun.value, 13); sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); },
    shadows() { renderer.shadowMap.needsUpdate = true; },
    // shadow map first (needs a render), then the bake, then the picture
    render(taps) { if (renderer.shadowMap.needsUpdate) { const on = scene.children.filter(o => o.visible && (o === ground || o === sky || o.renderOrder === 6)); on.forEach(o => o.visible = false); const t = renderer.getRenderTarget(); renderer.setRenderTarget(this.tiny ||= new THREE.WebGLRenderTarget(1, 1)); scene.overrideMaterial = this.plain ||= new THREE.MeshBasicMaterial(); renderer.render(scene, camera); scene.overrideMaterial = null; renderer.setRenderTarget(t); /* only the shadow is wanted here, so nothing needs its real material */ on.forEach(o => o.visible = true); U.uShadow.value = sun.shadow.map.texture; U.uSM.value.copy(sun.shadow.matrix); } carver.bake(taps); renderer.render(scene, camera); },
    resize(w, h, pr) { renderer.setPixelRatio(pr); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  };
  return W;
}
export function mulberry(a) { return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const fr = x => x - Math.floor(x), h3 = (x, y, z) => { x = fr(x * .1031); y = fr(y * .1031); z = fr(z * .1031); const d = x * (z + 31.32) + y * (y + 31.32) + z * (x + 31.32); x += d; y += d; z += d; return fr((x + y) * z); };
export function vnJS(x, y, z) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), q = t => t * t * t * (t * (t * 6 - 15) + 10), a = q(x - X), b = q(y - Y), c = q(z - Z), m = (p, r, t) => p + (r - p) * t; return m(m(m(h3(X, Y, Z), h3(X + 1, Y, Z), a), m(h3(X, Y + 1, Z), h3(X + 1, Y + 1, Z), a), b), m(m(h3(X, Y, Z + 1), h3(X + 1, Y, Z + 1), a), m(h3(X, Y + 1, Z + 1), h3(X + 1, Y + 1, Z + 1), a), b), c); }
const ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export function duneJS(x, z) { const d = Math.hypot(x, z); return ss(4.5, 17, d) * (vnJS(x * .13, z * .13, 1) * 1.5 + vnJS(x * .31, z * .31, 4) * .42 - .75) + ss(20, 60, d) * vnJS(x * .045, z * .045, 9) * 6; }
/* ---- a ball of snow whose shape comes from how it was rolled ---- */
const ICO = (() => { // control sphere (642 points) and a fine one (10242) that follows it
  const t = (1 + Math.sqrt(5)) / 2, v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(a => { const l = Math.hypot(...a); return a.map(x => x / l); }); let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]; const parents = []; let ctl = 0;
  for (let s = 0; s < 4; s++) { if (s === 3) ctl = v.length; const c = new Map(), nf = [], mid = (a, b) => { const k = a < b ? a * 1e5 + b : b * 1e5 + a; if (c.has(k)) return c.get(k); const m = v[a].map((x, i) => x + v[b][i]), l = Math.hypot(...m); v.push(m.map(x => x / l)); parents[v.length - 1] = [a, b]; c.set(k, v.length - 1); return v.length - 1; }; for (const [a, b, d] of f) { const x = mid(a, b), y = mid(b, d), z = mid(d, a); nf.push([a, x, z], [b, y, x], [d, z, y], [x, y, z]); } f = nf; }
  const nb = v.map(() => []); for (const [a, b, c] of f) { nb[a].push(b); nb[b].push(c); nb[c].push(a); } return { dir: new Float32Array(v.flat()), index: f.flat(), parents, ctl, n: v.length, nbi: Uint16Array.from(nb.flat()), nbo: Uint32Array.from([0, ...nb.map((s => x => s += x.length)(0))]) };
})();
export class SnowBall {
  constructor(i, seed, r = .12) { this.seed = seed; this.R = new Float32Array(ICO.ctl).fill(r); this.full = new Float32Array(ICO.n); this.tmp = new Float32Array(ICO.n); const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ICO.n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(ICO.n * 3), 3)); g.setIndex(ICO.index); g.boundingSphere = new THREE.Sphere(V3(), 1.2); this.near = null; this.lump = new Float32Array(ICO.n); const D = ICO.dir; for (let k = 0; k < ICO.n; k++) { const x = D[k * 3], y = D[k * 3 + 1], z = D[k * 3 + 2], u = x * .8 + z * .6, w = z * .8 - x * .6, v2 = y * .8 + w * .6, w2 = w * .8 - y * .6; this.lump[k] = (vnJS(u * 1.7 + seed, v2 * 1.7 + 9, w2 * 1.7 + 9) - .5) * .05 + (vnJS(w2 * 4.3 + seed, u * 4.3 + 9, v2 * 4.3 + 9) - .5) * .016; } this.mesh = new THREE.Mesh(g, ballMaterial(i)); this.mesh.material.shadowSide = THREE.DoubleSide; this.mesh.castShadow = i < 3; this.update(); }
  get r() { let s = 0; for (const x of this.R) s += x; return s / this.R.length; }
  grow(lx, ly, lz, amt) { const D = ICO.dir, R = this.R; let s = 0; for (let k = 0; k < ICO.ctl; k++) { const c = D[k * 3] * lx + D[k * 3 + 1] * ly + D[k * 3 + 2] * lz; if (c > .3) R[k] += amt * Math.exp((c - 1) * 5.5); s += R[k]; } const m = s / ICO.ctl; for (let k = 0; k < ICO.ctl; k++) R[k] = Math.max(m * .86, Math.min(m * 1.13, R[k] + (m - R[k]) * .012)); }
  update() { const { parents, ctl, n, nbi, nbo, dir: D } = ICO, F = this.full, T = this.tmp, m = this.r; for (let k = 0; k < ctl; k++) F[k] = m + (this.R[k] - m) * .62; for (let k = ctl; k < n; k++) { const p = parents[k]; F[k] = (F[p[0]] + F[p[1]]) / 2; }
    let A = F, B = T; for (let g = 0; g < 4; g++) { for (let k = 0; k < n; k++) { let s = A[k]; const a = nbo[k], b = nbo[k + 1]; for (let j = a; j < b; j++) s += A[nbi[j]]; B[k] = s / (b - a + 1); } [A, B] = [B, A]; } // an even number of passes ends in F
    const P = this.geo.attributes.position.array, near = this.near; for (let k = 0; k < n; k++) { let r = F[k] * (1 + this.lump[k]); if (near) for (const q of near) { const x = D[k * 3] * r, y = D[k * 3 + 1] * r, z = D[k * 3 + 2] * r, d = q.r ? Math.hypot(x - q.x, y - q.y, z - q.z) - q.r : x * q.x + y * q.y + z * q.z + q.h; if (d < q.w * 2.4) { const e = Math.max(0, d) / q.w; r += q.k * Math.exp(-e * e) * (.72 + this.lump[k] * 13); } } F[k] = r; P[k * 3] = D[k * 3] * r; P[k * 3 + 1] = D[k * 3 + 1] * r; P[k * 3 + 2] = D[k * 3 + 2] * r; } this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals(); }
  /* snow packed into the joints: L lists what this ball touches, in its own unrotated frame ({p, r} another ball, {h} the ground that far below) */
  fuse(L) { const q = this.mesh.quaternion.clone().invert(), R = this.r; this.near = L.map(o => { const v = (o.p ? o.p.clone() : V3(0, 1, 0)).applyQuaternion(q), s = o.p ? Math.min(R, o.r) : R; return { x: v.x, y: v.y, z: v.z, r: o.p ? o.r : 0, h: o.h || 0, k: s * (o.p ? .055 : .075), w: s * (o.p ? .1 : .085) }; }); this.update(); }
  /* surface point and normal in a direction given in the unrotated frame */
  surf(x, y, z) { const l = Math.hypot(x, y, z), d = V3(x / l, y / l, z / l), q = d.clone().applyQuaternion(this.mesh.quaternion.clone().invert()), D = ICO.dir, N = this.geo.attributes.normal.array, F = this.full; let w = 0, r = 0, nx = 0, ny = 0, nz = 0; for (let k = 0; k < ICO.n; k++) { const c = D[k * 3] * q.x + D[k * 3 + 1] * q.y + D[k * 3 + 2] * q.z; if (c < .9955) continue; const a = (c - .9955) ** 2; w += a; r += F[k] * a; nx += N[k * 3] * a; ny += N[k * 3 + 1] * a; nz += N[k * 3 + 2] * a; } r /= w; return { r, p: d.clone().multiplyScalar(r), n: V3(nx, ny, nz).normalize().applyQuaternion(this.mesh.quaternion).lerp(d, .55).normalize() }; }
  /* the shape as 42 numbers round its mean, small enough to travel in a link, and back again */
  static coarse(R) { const D = ICO.dir, m = R.reduce((a, b) => a + b, 0) / R.length, c = []; for (let k = 0; k < 42; k++) { let s = 0, w = 0; for (let j = 0; j < ICO.ctl; j++) { const g = Math.exp((D[j * 3] * D[k * 3] + D[j * 3 + 1] * D[k * 3 + 1] + D[j * 3 + 2] * D[k * 3 + 2] - 1) * 30); s += R[j] * g; w += g; } c.push(s / w / m); } return { m, c }; }
  static refine(c, m) { const D = ICO.dir, R = []; for (let j = 0; j < ICO.ctl; j++) { let s = 0, w = 0; for (let k = 0; k < 42; k++) { const g = Math.exp((D[j * 3] * D[k * 3] + D[j * 3 + 1] * D[k * 3 + 1] + D[j * 3 + 2] * D[k * 3 + 2] - 1) * 14); s += c[k] * g; w += g; } R.push(Math.round(s / w * m)); } return R; }
  pack() { return Array.from(this.R, x => Math.round(x * 1000)); } unpack(a) { this.R.set(a.map(x => x / 1000)); this.update(); }
}
