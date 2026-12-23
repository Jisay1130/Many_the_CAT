// 1장의 첫 장면: 우주에서 본 모래별과 분홍 가문의 배
import * as THREE from 'three';
import { sharedNoise } from '../world';
import { box, lamp, mesh, metal } from './props';
import { V, type Rig } from './stage';

const R = 60, SUN = V(-0.82, 0.3, 0.42).normalize();
const NOISE = 'uniform sampler2D uNoise; float f(vec2 p){ return texture2D(uNoise,p/64.).g; }';
export class Space {
  readonly scene = new THREE.Scene(); private planet: THREE.Mesh; private ships = new THREE.Group();
  constructor(env: THREE.Texture) {
    const sc = this.scene, u = { uNoise: sharedNoise(), uS: { value: SUN } };
    sc.environment = env; sc.environmentIntensity = 0.05;
    const stars = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: u,
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; ${NOISE} float h(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
        void main(){ vec3 n=normalize(d), q=n*150., c=floor(q); float r=h(c), e=length(fract(q)-.5), s=step(.985,r)*smoothstep(.34,.02,e)*(.25+pow(fract(r*917.),4.)*2.6);
          float g=pow(f(n.xy*9.+n.z*5.),2.)*smoothstep(.5,.0,abs(n.y*.8+n.x*.5)); gl_FragColor=vec4(vec3(.004,.005,.010)+s*mix(vec3(1.,.8,.6),vec3(.7,.85,1.),fract(r*77.))+g*vec3(.05,.035,.05),1.); }` }));
    this.planet = new THREE.Mesh(new THREE.SphereGeometry(R, 128, 96), new THREE.ShaderMaterial({ uniforms: u,
      vertexShader: 'varying vec3 p,n,v; void main(){ p=normalize(position); n=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); v=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `varying vec3 p,n,v; uniform vec3 uS; ${NOISE}
        float land(vec3 q){ float w=f(q.xz*5.+q.y*3.)*5.; float a=f(vec2(atan(q.x,q.z)*7.+w*.6,q.y*30.+w)); return a*.6+f(q.xy*22.+q.z*13.)*.4; }
        void main(){ float a=land(p), e=.012, b=land(normalize(p+vec3(e,0.,0.))), c0=land(normalize(p+vec3(0.,e,0.)));
          vec3 m=normalize(n+vec3(a-b,a-c0,0.)*1.1); float l=smoothstep(-.06,.75,dot(m,uS)), rim=1.-max(dot(n,v),0.);
          vec3 c=mix(vec3(.42,.17,.07),vec3(.95,.60,.31),smoothstep(.25,.75,a)); c=mix(c,vec3(.27,.12,.08),smoothstep(.62,.8,f(p.zy*8.+4.))*.6); c=mix(c,vec3(1.,.86,.7),smoothstep(.8,.97,abs(p.y))*.5);
          c=c*l*1.25+vec3(1.,.5,.2)*pow(rim,3.2)*smoothstep(-.25,.6,dot(n,uS))*1.4+c*.006; gl_FragColor=vec4(c,1.); }` }));
    const halo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.05, 96, 64), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u,
      vertexShader: 'varying vec3 n,v; void main(){ n=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); v=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'varying vec3 n,v; uniform vec3 uS; void main(){ float k=pow(max(-dot(n,v),0.)*3.1,3.); gl_FragColor=vec4(vec3(1.,.52,.24)*min(k,1.)*smoothstep(-.3,.7,dot(n,uS))*.6,1.); }' }));
    const rock = new THREE.MeshStandardMaterial({ color: 0xb9a898, roughness: 1 });
    for (const [x, y, z, r] of [[96, 34, -40, 9], [70, 52, -90, 4]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 28), rock); m.position.set(x, y, z); sc.add(m); }
    const sun = new THREE.DirectionalLight(0xffe2c0, 3.4); sun.position.copy(SUN).multiplyScalar(100); sc.add(stars, this.planet, halo, sun, this.ships);
    // 창 없는 긴 배 세 척. 분홍 띠가 둘러 있다
    const hull = metal(0x77706c, 0.7, 0.3), pink = metal(0xd9608f, 0.6, 0.1);
    for (const [x, y, z, s] of [[0, 0, 0, 1], [-9, 2.4, -8, 0.62], [8, -2.8, -12, 0.7]]) {
      const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s);
      g.add(mesh([new THREE.CapsuleGeometry(1.5, 12, 10, 28).rotateX(Math.PI / 2).scale(1, 0.72, 1), box(1.1, 0.7, 8, 0, 1.1, -1, 0.2), ...Array.from({ length: 9 }, (_, i) => box(3.12, 0.4, 0.34, 0, 0, -5.6 + i * 1.4, 0.05))], hull, false), mesh([-1, 1].map((k) => new THREE.TorusGeometry(1.52, 0.13, 8, 40).scale(1, 0.72, 1).translate(0, 0, k * 4.4)), pink, false),
        mesh([-0.7, 0, 0.7].map((k) => new THREE.SphereGeometry(0.3, 12, 8).translate(k, 0, 7.35)), lamp(0x9fd0ff, 9), false)); this.ships.add(g);
    }
  }
  update(t: number, dt: number, shot: string, st: number, r: Rig) {
    this.planet.rotation.y = 0.6 + t * 0.006; this.ships.visible = shot === 'ships';
    if (shot === 'ships') { this.ships.position.set(-10 + st * 0.7, 10, 104 - st * 2.6); r.aim(V(-17, 14.6, 125), V(3, 4, 70), 40, dt, 99, t); }
    else r.aim(V(-34 + st * 0.55, 20 + st * 0.2, 168 - st * 1.5), V(19 - st * 0.2, 3, 0), 38, dt, 99, t);
  }
}
