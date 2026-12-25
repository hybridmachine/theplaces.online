import {hasKey, required} from '../shared/guards.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { integratedWind, sampleWind } from '../shared/wind.ts';
import { celestialPose, skyBodies, cloudAlpha, cloudDensity, sampleCloudLayers } from '../shared/sky.ts';
import { calendar, SCENES, viewConditions, weather } from '../shared/world.ts';

const config=SCENES[0].sky;
const sample=(realSeconds: number,more: object={})=>sampleCloudLayers({realSeconds,weather:weather(0,realSeconds*1000),config,...more});
test('cloud state is deterministic and has no dependence on intervening frames',()=>{
  const future=sample(910000);
  for(const t of [0,34,999999,2,48000,-10])sample(t);
  assert.deepEqual(sample(910000),future);
  assert.deepEqual(sample(617),sample(617));
});
test('light-study calendar cannot change real-time displacement',()=>{
  const now=12345000,live=viewConditions(0,now),night=viewConditions(0,now,'night');
  assert.notEqual(live.calendar.hour,night.calendar.hour);
  const geometry=(w: object)=>sample(now/1000,{weather:w}).map(({phase,deformation})=>({phase,deformation}));
  assert.deepEqual(geometry(live.weather),geometry(night.weather));
});
test('wind integral derivative matches the weather sampler',()=>{
  for(const t of [0,.1,83,221,1000,1000000,31536000*7]){
    const derivative=(integratedWind(t+.1)-integratedWind(t-.1))/.2;
    assert.ok(Math.abs(derivative-sampleWind(t))<1e-6,`${t}: ${derivative}`);
  }
  assert.equal(integratedWind(0),0);
});
test('extracted wind preserves the existing weather schedule',()=>{
  for(const t of [-100,0,1,221,900,1000000]){
    const expected=.28+.13*Math.sin(t/83)+.12*Math.sin(t/221);
    assert.equal(weather(2000,2000+t*1000).wind,expected);
  }
});
test('phases are finite and bounded across wraps and multi-year time jumps',()=>{
  for(const t of [-1,0,1,3600,31536000,31536000*100])for(const [i,layer]of sample(t).entries()){
    assert.ok(Number.isFinite(layer.phase)&&layer.phase>=0&&layer.phase<config.layers[i].period);
    assert.ok(layer.deformation>=0&&layer.deformation<Math.PI*2);
  }
  // Seek an actual phase boundary, then compare modular travel to integrated wind.
  const layer=config.layers[1];let lo=0,hi=1;
  while(sample(hi)[1].phase>=sample(0)[1].phase)hi*=2;
  for(let i=0;i<60;i++){const mid=(lo+hi)/2;if(sample(mid)[1].phase>sample(0)[1].phase)lo=mid;else hi=mid;}
  const delta=(sample(hi+.01)[1].phase-sample(lo-.01)[1].phase+layer.period)%layer.period;
  assert.ok(Math.abs(delta-layer.speed*(integratedWind(hi+.01)-integratedWind(lo-.01)))<1e-10);
});
test('held motion retains geometry while current weather changes appearance',()=>{
  const a=sample(100,{motionSeconds:42,weather:{cloud:0,rain:0}}),b=sample(900,{motionSeconds:42,weather:{cloud:.9,rain:.8}});
  for(let i=0;i<a.length;i++){assert.equal(a[i].phase,b[i].phase);assert.equal(a[i].deformation,b[i].deformation);assert.notDeepEqual(a[i].density,b[i].density);}
});
test('zero cover is clear; coverage is monotone at every fixed texel',()=>{
  for(const layer of config.layers)for(const rain of [0,.5,1])for(const base of [0,.1,.25,.5,.75,1]){
    let previous=0;
    assert.equal(cloudAlpha(base,cloudDensity(0,rain,layer.density)),0);
    for(let step=0;step<=100;step++){
      const alpha=cloudAlpha(base,cloudDensity(step/100,rain,layer.density));
      assert.ok(alpha>=previous&&alpha<=1);previous=alpha;
    }
    assert.ok(previous>=.97,'overcast closes gaps');
  }
});
test('celestial pose stays finite across calendar boundaries; fixtures are injectable',()=>{
  for(const t of [-31536000000,0,86400000,315360000000]){
    const pose=celestialPose(calendar(0,t));
    for(const key of ['x','y','phase','radius'] as const)assert.ok(Number.isFinite(pose.moon[key]));
    assert.ok(pose.moon.phase>=0&&pose.moon.phase<1);
    assert.equal(pose.stars.length,config.celestial.starCount);
  }
  const moon={x:.7,y:.2,phase:.5,visible:true};
  const projected=celestialPose(calendar(0,0),moon).moon;
  for(const [key,value] of Object.entries(moon)) { assert.ok(hasKey(projected,key)); assert.equal(projected[key],value); }
});
test('moon contrast survives daylight and fixture phase shading follows illumination',()=>{
  const fixture={x:.7,y:.2,phase:.25,visible:true};
  const noon={total:0,hour:12,light:1,elevation:1};
  const {moon}=celestialPose(noon,fixture);
  assert.ok(moon.opacity>0);
  assert.ok(Math.abs(moon.illumination-.5)<1e-12);
  assert.ok(required(moon.light, 'moon.light')[0]>.99);
});

test('camera-free sky bodies agree with the projected pose', () => {
  for (const now of [0, 4e6, 9.1e7, 3.3e8, 1.2e9]) {
    const c = calendar(0, now), pose = celestialPose(c), sky = skyBodies(c);
    assert.equal(sky.night, pose.night);
    assert.equal(sky.sun.opacity, pose.sun.opacity); assert.equal(sky.sun.warmth, pose.sun.warmth);
    assert.equal(sky.moon.opacity, pose.moon.opacity); assert.equal(sky.moon.phase, pose.moon.phase);
    assert.deepEqual(sky.sun.direction, pose.sun.apparentDirection);
    assert.equal(sky.stars.length, pose.stars.length);
    sky.stars.forEach((s, i) => assert.equal(s.opacity, pose.stars[i].opacity));
    assert.ok(Math.abs(Math.hypot(...sky.moon.direction) - 1) < 1e-9);
  }
});

import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import { SkyDome } from '../public/space/sky-dome.ts';
test('centring the dome moves it and changes no uniform', () => {
  const sky = new SkyDome(THREE, config), now = 4e7, c = calendar(0, now), w = weather(0, now);
  sky.update({calendar: c, weather: w, bodies: skyBodies(c), clouds: sample(now / 1000), cameraPosition: new THREE.Vector3(1, 2, 3)});
  const materials = [sky.domeMaterial, sky.starMaterial, sky.sun.material, sky.moon.material, sky.cloudMaterial];
  const state = () => JSON.stringify([materials.map(m => Object.fromEntries(Object.entries<THREE.IUniform>(m.uniforms).map(([k, u]) => [k, u.value?.toArray?.() ?? u.value]))),
    [sky.sun, sky.moon].map(o => [o.position.toArray(), o.quaternion.toArray(), o.visible])]);
  const before = state(), to = new THREE.Vector3(-40, 1.7, 12);
  sky.centreOn(to);
  assert.deepEqual(sky.object3d.position.toArray(), to.toArray());
  assert.equal(state(), before);
  sky.dispose();
});
