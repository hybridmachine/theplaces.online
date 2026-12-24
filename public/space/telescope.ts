import {isRecord} from '../../shared/guards.ts';

import type {InteriorPlan} from '../../shared/interior-plan.ts';
import type {SkyConfig} from './sky-dome.ts';

import * as THREE from '../assets/vendor/three-0.170.0.module.js';
import {DEG, dot, starCatalog} from '../../shared/celestial.ts';
import {starLightOf} from '../../shared/sky.ts';
import {FIELD, PLANETS, aimWithin, planetsAt, telescopeMount} from '../../shared/telescope.ts';
import {toThree} from './geometry.ts';

// Same premultiplied display colours and opaque draw queue as SkyDome. Stars first, planets
// behind the moon, and the live cloud layers last. Nothing is added to a normal room draw.
const layer = {depthTest: false, depthWrite: false, blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor};
const starVertex = `
attribute float strength, size;
uniform mat3 horizon;
uniform float light, pixelRatio;
uniform vec4 moon;
varying float alpha;
void main() {
  vec3 d=horizon*position;
  alpha=light*strength*(1.-step(moon.w,dot(d,moon.xyz)));
  gl_PointSize=size*pixelRatio;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(d*900.,1.);
}`;
const starFragment = `
varying float alpha;
void main(){
  float r=length(gl_PointCoord-.5)*2.;
  float a=alpha*(1.-smoothstep(.13,.89,r));
  gl_FragColor=vec4(vec3(.97,.96,.87)*a,a);
}`;

function field(config: SkyConfig, moon: THREE.IUniform) {
  const positions = [], strength = [], size = [];
  for (const star of starCatalog(config.seed, 4096)) {
    const {rightAscension: a, declination: d, id, radius, opacity} = star;
    positions.push(Math.cos(d)*Math.cos(a), Math.cos(d)*Math.sin(a), Math.sin(d));
    const bright = id < config.celestial.starCount;
    strength.push(opacity * (bright ? 1.42 : 1.1));
    size.push((bright ? 4.6 : 2.4) + radius * 2);
  }
  const geo = new THREE.BufferGeometry();
  for (const [name, data, n] of [['position', positions, 3], ['strength', strength, 1], ['size', size, 1]] as const)
    geo.setAttribute(name, new THREE.Float32BufferAttribute(data, n));
  const stars = new THREE.Points(geo, new THREE.ShaderMaterial({...layer, name: 'telescope-stars',
    vertexShader: starVertex, fragmentShader: starFragment, uniforms: {moon, light: {value: 0},
      horizon: {value: new THREE.Matrix3()}, pixelRatio: {value: 1}}}));
  stars.renderOrder = -3;
  stars.frustumCulled = false;
  return stars;
}

// Width in illustrative degrees (including the rings), fallback tint, twilight cutoff in degrees.
// The shader uses these named kinds even if the order of the orbital elements changes.
const kind: Record<string,number> = {Venus: 0, Mars: 1, Jupiter: 2, Saturn: 3, Uranus: 4, Neptune: 5};
const appearance: Record<string,[number,number[],number]> = {
  Venus: [.78, [1, .95, .78], 2],
  Mars: [.72, [.96, .52, .32], -4],
  Jupiter: [1.24, [.99, .83, .64], -2],
  Saturn: [1.85, [.96, .82, .59], -5],
  Uranus: [.58, [.63, .87, .87], -10],
  Neptune: [.51, [.42, .63, .94], -12],
};
const planetVertex = `
varying vec2 p;
varying vec3 ray;
void main(){
  p=uv*2.-1.;
  ray=mat3(modelMatrix)*position + modelMatrix[3].xyz-cameraPosition;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const planetFragment = `
varying vec2 p;
varying vec3 ray;
uniform vec3 tint, lightDir;
uniform vec4 moon;
uniform float opacity;
uniform int kind;
uniform bool hasPhoto;
uniform sampler2D photo;
void main(){
  if(dot(normalize(ray),moon.xyz)>=moon.w) discard;
  vec3 rgb;
  float alpha;
  if(hasPhoto){
    rgb=texture2D(photo,p*.5+.5).rgb;
    // The black matte already premultiplies the limb. Estimate its coverage
    // separately, suppressing only compression noise in the sky and ring gaps.
    float peak=max(rgb.r,max(rgb.g,rgb.b));
    alpha=min(1.,peak/.5);
    gl_FragColor=vec4(rgb,alpha)*(opacity*smoothstep(.024,.06,peak));
    return;
  }else{
    vec2 q=p*1.05;
    if(kind==3) q*=vec2(2.48,1.24);
    float r=length(q), edge=max(.001,fwidth(r));
    float z=sqrt(max(0.,1.-r*r));
    alpha=1.-smoothstep(1.-edge,1.+edge,r);
    float sun=dot(vec3(q,z),lightDir);
    float tone=.36+.64*sqrt(max(0.,sun));
    if(kind==0) alpha*=smoothstep(-.055,.055,sun);
    if(kind==1){
      float land=sin(q.x*7.+sin(q.y*8.))+sin(10.*q.y+3.*q.x)+.5*sin(23.*q.x-17.*q.y);
      tone*=1.-.35*smoothstep(.3,1.2,land);
    }
    if(kind==2) tone*=.91+.11*sin(q.y*19.+.25*sin(q.x*7.))+.065*sin(q.y*49.);
    rgb=tint*tone;
    if(kind==3){
      vec2 ring=mat2(.99,-.14,.14,.99)*q;
      float d=length(ring*vec2(1.,3.6));
      if(d>1.24 && d<2.27 && (r>1. || ring.y<0.)){
        rgb=tint*(.7+.16*sin(d*29.));
        alpha=1.-.85*(1.-smoothstep(.02,.07,abs(d-1.91)));
      }
    }
  }
  alpha*=opacity;
  gl_FragColor=vec4(rgb*alpha,alpha);
}`;

function disc(name: string, geometry: THREE.PlaneGeometry, moon: THREE.IUniform) {
  const [width, colour] = appearance[name];
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({...layer, name: 'telescope-planet',
    vertexShader: planetVertex, fragmentShader: planetFragment, uniforms: {moon, kind: {value: kind[name]},
      lightDir: {value: new THREE.Vector3()}, tint: {value: new THREE.Vector3(...colour)},
      opacity: {value: 0}, hasPhoto: {value: false}, photo: {value: null}}}));
  mesh.name = name;
  mesh.renderOrder = -2.5;
  const size = 2 * 850 * Math.tan(width * DEG / 2);
  mesh.scale.set(size, size * (name === 'Saturn' ? .5 : name === 'Jupiter' ? .96 : 1), 1);
  return mesh;
}

export interface TelescopeRenderer extends Pick<THREE.WebGLRenderer,'getSize'|'getPixelRatio'|'render'> {
  info?: Partial<Pick<THREE.WebGLRenderer['info'],'programs'>>;
  clear?(): void;
}

export class Telescope {
  mount;
  aim: number[];
  diameter: number;
  size: THREE.Vector2;
  camera: THREE.PerspectiveCamera;
  stars;
  geometry: THREE.PlaneGeometry;
  discs;
  loader: THREE.TextureLoader;
  shaded: boolean;
  declare disposed: boolean;
  declare planets: ReturnType<typeof planetsAt>;

  constructor(interior: InteriorPlan, opening: import('../../shared/window-views.ts').Pane, sky: import('./sky-dome.ts').SkyDome) {
    this.mount = telescopeMount(interior, opening);
    this.aim = this.mount.axis;
    this.diameter = 500;
    this.size = new THREE.Vector2();
    this.camera = new THREE.PerspectiveCamera(12, 1, .1, 4000);
    const moon = sky.starMaterial.uniforms.moonDisc;
    this.stars = field(sky.config, moon);
    this.geometry = new THREE.PlaneGeometry(1, 1);
    this.discs = PLANETS.map(name => disc(name, this.geometry, moon));
    this.loader = new THREE.TextureLoader();
    this.shaded = false;
  }

  get dragScale() { return FIELD / this.diameter; }

  move(dx: number, dy: number) {
    if (!dx && !dy) return;
    this.aim = [...aimWithin(this.mount, this.aim, dx / Math.max(.15, Math.hypot(this.aim[0], this.aim[1])), dy)];
  }

  loadPhoto(mesh: ReturnType<typeof disc>) {
    if (mesh.userData.requested || mesh.name === 'Venus' || mesh.name === 'Mars') return;
    mesh.userData.requested = true;
    this.loader.load('/assets/lakeside-telescope-v1/' + mesh.name.toLowerCase() + '.webp', texture => {
      const height = mesh.name === 'Saturn' ? 128 : mesh.name === 'Jupiter' ? 246 : 256;
      if (this.disposed || texture.image.width !== 256 || texture.image.height !== height) { texture.dispose(); return; }
      const u = mesh.material.uniforms;
      u.photo.value = texture;
      u.hasPhoto.value = true;
    }, undefined, () => { /* Keep the analytic disc. */ });
  }

  draw(renderer: TelescopeRenderer, sky: import('./sky-dome.ts').SkyDome, bodies: ReturnType<typeof import('../../shared/sky.ts').skyBodies>, calendar: import('../../shared/world.ts').Calendar, time: number) {
    const {camera, aim, stars} = this, model = sky.config.celestial;
    this.shaded = bodies.sun.opacity > 0 &&
      dot(aim, bodies.sun.direction) >= Math.cos(FIELD / 2 + bodies.sun.angularDiameter / 2);
    const {x: width, y: height} = renderer.getSize(this.size);
    const diameter = Math.min(.88 * width, .88 * height, height - 144);
    this.diameter = Math.max(1, diameter);
    if (this.shaded) { renderer.clear?.(); return; }
    camera.aspect = width / height;
    camera.fov = 2 * Math.atan(Math.tan(FIELD / 2) * height / this.diameter) / DEG;
    camera.updateProjectionMatrix();
    camera.position.copy(sky.object3d.position);
    camera.rotation.set(Math.asin(aim[2]), -Math.atan2(aim[0], aim[1]), 0, 'YXZ');

    const s = Math.sin(bodies.siderealAngle), c = Math.cos(bodies.siderealAngle);
    const a = Math.sin(model.latitude), b = Math.cos(model.latitude), u = stars.material.uniforms;
    // Equatorial coordinates to east, up, south, shared by all 4096 points.
    u.horizon.value.set(-s,c,0, b*c,b*s,a, a*c,a*s,-b);
    u.light.value = starLightOf(calendar, bodies);
    u.pixelRatio.value = renderer.getPixelRatio();
    stars.visible = u.light.value > .001;
    this.planets = planetsAt(time, bodies.siderealAngle, model);
    this.planets.forEach(({name, direction, illumination}, i) => {
      const mesh = this.discs[i], uniforms = mesh.material.uniforms;
      const [width, , cutoff] = appearance[name];
      const opacity = THREE.MathUtils.smoothstep(cutoff - calendar.elevation / DEG, 0, 5);
      mesh.visible = opacity > 0 && dot(direction, aim) > Math.cos((FIELD + width * DEG) / 2);
      if (!mesh.visible) return;
      this.loadPhoto(mesh);
      mesh.position.set(...toThree(direction)).multiplyScalar(850);
      mesh.quaternion.copy(camera.quaternion);
      uniforms.opacity.value = opacity;
      const light = uniforms.lightDir.value.set(...toThree(bodies.sunDirection)).applyQuaternion(camera.quaternion.clone().invert());
      const z = 2 * illumination - 1;
      light.set(light.x, light.y, 0).setLength(Math.sqrt(Math.max(0, 1 - z*z))).z = z;
    });

    const ordinary = sky.stars.visible;
    sky.stars.visible = false;
    sky.object3d.add(stars, ...this.discs);
    try {
      renderer.render(sky.object3d, camera);
      if (renderer.info?.programs?.some(p => p.name?.startsWith('telescope-') && 'diagnostics' in p && isRecord(p.diagnostics) && p.diagnostics.runnable === false))
        throw new Error('Telescope shader unavailable');
    } finally {
      sky.object3d.remove(stars, ...this.discs);
      sky.stars.visible = ordinary;
    }
  }

  dispose() {
    this.disposed = true;
    this.stars.geometry.dispose();
    this.stars.material.dispose();
    this.geometry.dispose();
    for (const {material} of this.discs) { material.uniforms.photo.value?.dispose(); material.dispose(); }
  }
}
