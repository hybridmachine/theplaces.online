import type * as THREE from 'three';
// Keep each large batch in one draw. Consecutive faces of our procedural
// meshes are usually neighbours, so a small box can reject a whole run of
// timbers or coils. Preserve winding and relative order, including for glass.
const run=64*3;

function batch(THREE: typeof import('three'),mesh: THREE.Mesh) {
  const g=mesh.geometry, position=g.attributes.position, index=g.index;
  if(!index || !(position instanceof THREE.BufferAttribute)) throw new Error('Expected indexed ship geometry');
  const source=index.array;
  index.array=source.slice();
  index.setUsage(THREE.DynamicDrawUsage);
  const boxes=Array.from({length:Math.ceil(source.length/run)},()=>new THREE.Box3());
  const shown=new Uint8Array(boxes.length).fill(1);
  // All ship positions are packed xyz floats. Scan them directly, avoiding
  // three method calls and a Vector3 copy for every indexed corner.
  let version=-1;
  return (frustum: THREE.Frustum,all: boolean)=>{
    const moved=position.version!==version, xyz=position.array;
    let changed=false;
    for(let i=0;i<boxes.length;i++) {
      const box=boxes[i];
      if(moved) {
        const end=Math.min((i+1)*run,source.length);
        let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
        for(let j=i*run;j<end;j++) {
          const k=source[j]*3,x=xyz[k],y=xyz[k+1],z=xyz[k+2];
          x0=Math.min(x0,x); y0=Math.min(y0,y); z0=Math.min(z0,z);
          x1=Math.max(x1,x); y1=Math.max(y1,y); z1=Math.max(z1,z);
        }
        box.min.set(x0,y0,z0);
        box.max.set(x1,y1,z1);
      }
      const visible=Number(all || frustum.intersectsBox(box));
      if(shown[i]!==visible) { shown[i]=visible; changed=true; }
    }
    version=position.version;
    if(!changed) return;
    let count=0;
    for(let i=0;i<shown.length;i++) if(shown[i]) {
      const from=i*run;
      let end=from+run;
      while(shown[i+1]) { end+=run; i++; }
      index.array.set(source.subarray(from,end),count);
      count+=Math.min(end,source.length)-from;
    }
    g.setDrawRange(0,count);
    if(count) {
      index.clearUpdateRanges();
      index.addUpdateRange(0,count);
      index.needsUpdate=true;
    }
  };
}

export function shipDrawRanges(THREE: typeof import('three'),scene: THREE.Object3D) {
  const batches: [THREE.Mesh,ReturnType<typeof batch>][]=[];
  scene.traverse(mesh=>{
    // The sails need their full index for normals after each gust, and
    // working hardware like the chain owns its own payout range.
    const part=mesh.userData.shipPart;
    if(!(mesh instanceof THREE.Mesh) || (part && part!=='detail') || mesh.name==='ship-linen') return;
    if(mesh.geometry.index?.count>=3000) batches.push([mesh,batch(THREE,mesh)]);
  });
  const vp=new THREE.Matrix4(),clip=new THREE.Matrix4(),frustum=new THREE.Frustum();
  return (camera: THREE.Camera,all: boolean)=>{
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    for(const [mesh,update] of batches) {
      if(!all && (!mesh.visible || !mesh.parent?.visible)) continue;
      mesh.updateWorldMatrix(true,false);
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(vp,mesh.matrixWorld));
      update(frustum,all);
    }
  };
}
