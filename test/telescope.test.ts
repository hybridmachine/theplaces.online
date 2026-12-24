import {required} from '../shared/guards.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CELESTIAL_DAY, DEG, dot, horizontalDirection, sampleCelestial, starCatalog} from '../shared/celestial.ts';
import {LAKESIDE_INTERIOR as I} from '../shared/lakeside-interior.ts';
import {LAKESIDE_SPACE as S} from '../shared/lakeside-space.ts';
import {LAKESIDE_DRESSING as D} from '../shared/lakeside-dressing.ts';
import {viewOpenings} from '../shared/window-views.ts';
import {PLANETS, FIELD, telescopeMount, aimWithin, planetsAt} from '../shared/telescope.ts';
import * as THREE from '../public/assets/vendor/three-0.170.0.module.js';
import {Telescope} from '../public/space/telescope.ts';
import {SkyDome} from '../public/space/sky-dome.ts';
import {skyBodies} from '../shared/sky.ts';
import {SCENES, calendar, realTime} from '../shared/world.ts';
import {SpaceView} from '../public/space/space-view.ts';
import {sceneText} from '../public/scene-description.ts';
import {PlaceMemory, PLACE_KEY} from '../public/space/place-memory.ts';

const opening = required(viewOpenings(I, S, D).find(o => o.id === 'sky-room'), 'opening');
const mount = telescopeMount(I, opening);
const aim = (az: number, el: number) => horizontalDirection(az * DEG, el * DEG);
const sample = (t: number) => planetsAt(t, sampleCelestial(t).siderealAngle);

test('six planets agree with the sightline study, including off-centre Venus', () => {
  const fixtures = [
    ['Venus',1403,420,131.70,27.61], ['Mars',806,1210,137.14,52.50],
    ['Jupiter',311,180,133.67,55.31], ['Saturn',1703,180,138.40,51.61],
    ['Uranus',332,1290,134.90,53.89], ['Neptune',1680,120,153.60,40.81],
  ] as const;
  assert.deepEqual(PLANETS, fixtures.map(row=>row[0]));
  for (const [name, day, minutes, az, el] of fixtures) {
    const t = (day + minutes/1440) * CELESTIAL_DAY;
    const planet = required(sample(t).find(p=>p.name===name), 'planet');
    assert.ok(dot(planet.direction, aim(az,el)) > Math.cos(.02*DEG), name);
    const pointing = name === 'Venus' ? aim(132.5,32.5) : planet.direction;
    assert.ok(mount.clears(pointing) && dot(pointing, planet.direction) > Math.cos(FIELD/2), name);
    assert.ok(planet.distance > 0 && planet.illumination > 0 && planet.illumination <= 1);
  }
});

test('orbits are deterministic and continuous over midnight, New Year and the end of the JPL fit', () => {
  for (const day of [1,365,3650,25*365+.5*365/365.25,365000]) {
    const t = day * CELESTIAL_DAY;
    const before = sample(t-1), after = sample(t+1);
    assert.deepEqual(before, sample(t-1));
    after.forEach((p,i) => {
      assert.ok(Math.abs(Math.hypot(...p.direction) - 1) < 1e-10);
      assert.ok(dot(before[i].direction, p.direction) > .999999999);
    });
  }
  assert.ok(dot(sample(0)[5].direction,sample(365*CELESTIAL_DAY)[5].direction)<.99999);
});

test('the wider catalog preserves normal stars and the resting tube and bounded drags clear both reveal faces', () => {
  assert.deepEqual(starCatalog(617,4096).slice(0,320), starCatalog(617,320));
  assert.ok(dot(mount.axis, aim(140.565,38.434)) > .9999999);
  assert.equal(mount.clears(aim(131.70,27.61)),false);
  for (const yaw of [-1,0,1]) for (const pitch of [-1,0,1]) {
    let dir: readonly number[] = mount.axis;
    for (let i=0; i<100; i++) {
      dir = aimWithin(mount, dir, yaw*.04, pitch*.04);
      assert.ok(mount.clears(dir));
    }
  }
});

test('only a nearby built telescope can open, and cancel wins over a pending import', async () => {
  const view = Object.assign(Object.create(SpaceView.prototype), {
    shown:true, interior:I, state:{place:'cabin',floor:1,position:I.upperSpots.skyWindow},
    inside:{furnished:true, furnishedRooms:['sky-room'],skipped:[]},
    keys:{release(){}}, meter:{frame(){}}, budget:{frame(){}},
  });
  assert.ok(view.canObserve);
  const pending = view.observe();
  view.stepBack();
  await pending;
  assert.ok(!view.observing && !view.scope);
  view.inside.skipped=['telescope'];
  assert.equal(view.canObserve,false);
  view.inside.skipped=[];
  view.state.position=[6.4,9.5];
  assert.equal(view.canObserve,false);
  view.state.place='yard';
  assert.equal(view.canObserve,false);
});

test('a remembered pose inside the moved telescope is rejected', () => {
  const pose = {version:2,place:'cabin',floor:1,position:[2.1,9],yaw:0,pitch:0};
  const storage = {setItem(){}, removeItem(){}, getItem:(key: string) => key===PLACE_KEY ? JSON.stringify(pose) : null};
  const memory = new PlaceMemory({storage,space:S,interior:I});
  assert.equal(memory.load(),null);
  pose.position=I.upperSpots.skyWindow;
  assert.deepEqual(required(memory.load(), 'load result').position,pose.position);
});

test('the eyepiece description gives controls without promising a visible planet', () => {
  const {description} = sceneText({world:{epoch:0}},0,{scope:'shaded',study:'night',paused:true});
  assert.match(description,/Private light study.*shaded.*paused.*Escape/);
  assert.doesNotMatch(description,/Saturn|stars|nest|daybed/);
});

test('the four Goddard exports match the reviewed files and fit within 32 KiB', () => {
  const hashes = {
    jupiter:'9ae11f60184a9132a2d90872a5131f4f35d04705eef271b4c0a7d0ac09f7e80c',
    saturn:'43571de59e71dc5d7fcf10cbaba546b4865cd0bbec0a146fc1e903808416d90a',
    uranus:'b0ea176d5e863a256d1bd357ec327d41fe53d51e40104853c13f1e0fd35baa9f',
    neptune:'4f27eeb7305cb089600683e5b1d0313908dc5ef3859a60bb72ba0dce0f1208ca',
  };
  let bytes = 0;
  for (const [name, hash] of Object.entries(hashes)) {
    const data = readFileSync(new URL('../public/assets/lakeside-telescope-v1/' + name + '.webp',import.meta.url));
    assert.equal(createHash('sha256').update(data).digest('hex'),hash);
    bytes += data.length;
  }
  assert.ok(bytes < 32768);
});

test('the magnified star frame follows the shared sky and a failed draw restores the ordinary dome', () => {
  const sky = new SkyDome(THREE,SCENES[0].sky);
  const scope = new Telescope(I,opening,sky);
  const c = calendar(0,realTime(0,311.125*CELESTIAL_DAY)), bodies = skyBodies(c);
  const initial = [...sky.object3d.children];
  const renderer = {
    getSize: () => new THREE.Vector2(800,600), getPixelRatio: () => 1,
    render() { assert.equal(sky.stars.visible,false); throw new Error('failed render'); },
  };
  scope.loadPhoto = () => {};
  assert.throws(() => scope.draw(renderer,sky,bodies,c,c.total),/failed render/);
  assert.equal(sky.stars.visible,true);
  assert.deepEqual(sky.object3d.children,initial);
  const stars = scope.stars, matrix = stars.material.uniforms.horizon.value;
  assert.equal(stars.geometry.attributes.position.count,4096);
  for (const {id,direction:[east,north,up]} of bodies.stars) {
    const v = new THREE.Vector3().fromBufferAttribute(stars.geometry.attributes.position,id).applyMatrix3(matrix);
    assert.ok(v.distanceTo(new THREE.Vector3(east,up,-north)) < .000001);
  }
  scope.dispose(); sky.dispose();
});

test('a solar crossing shades the field and aiming away resumes the same view', () => {
  const sky = new SkyDome(THREE,SCENES[0].sky), scope = new Telescope(I,opening,sky);
  const c = calendar(0,realTime(0,80.4*CELESTIAL_DAY)), bodies = skyBodies(c);
  let cleared = 0, drawn = 0;
  const renderer = {
    getSize:()=>new THREE.Vector2(390,844), getPixelRatio:()=>1, info:{},
    clear(){cleared++;}, render(){drawn++;},
  };
  bodies.sun.direction = [...scope.aim];
  scope.draw(renderer,sky,bodies,c,c.total);
  assert.ok(scope.shaded && cleared === 1 && drawn === 0);
  scope.move(0,.15);
  scope.draw(renderer,sky,bodies,c,c.total);
  assert.ok(!scope.shaded); assert.equal(drawn, 1);
  scope.dispose(); sky.dispose();
});

test('a reduced-motion morning sun cannot shade the telescope after night falls', () => {
  const sky = new SkyDome(THREE, SCENES[0].sky), scope = new Telescope(I, opening, sky);
  const frozen = (120 + 10/24) * CELESTIAL_DAY;
  const night = calendar(0, realTime(0, 121 * CELESTIAL_DAY));
  const bodies = skyBodies(night, {worldMs:frozen});
  scope.aim = bodies.sun.direction;
  assert.ok(scope.mount.clears(scope.aim));
  assert.equal(bodies.sun.opacity, 0);
  scope.shaded = true;
  scope.loadPhoto = () => {};
  let drawn = false;
  scope.draw({
    getSize:()=>new THREE.Vector2(800,600), getPixelRatio:()=>1, info:{},
    clear(){assert.fail('invisible sun cleared the night sky');}, render(){drawn=true;},
  }, sky, bodies, night, frozen);
  assert.ok(drawn && !scope.shaded);
  scope.dispose(); sky.dispose();
});
