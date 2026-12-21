// Keep each large batch in one draw. Consecutive faces of our procedural
// meshes are usually neighbours, so a small box can reject a whole run of
// timbers or coils. Preserve winding and relative order, including for glass.
const run=64*3;

function batch(THREE,mesh) {
  const g=mesh.geometry, position=g.attributes.position, index=g.index;
  const source=index.array;
  index.array=source.slice();
  index.setUsage(THREE.DynamicDrawUsage);
  const boxes=Array.from({length:Math.ceil(source.length/run)},()=>new THREE.Box3());
  const shown=new Uint8Array(boxes.length).fill(1);
  const point=new THREE.Vector3();
  let version=-1;
  return (frustum,all)=>{
    const moved=position.version!==version;
    let changed=false;
    for(let i=0;i<boxes.length;i++) {
      const box=boxes[i];
      if(moved) {
        box.makeEmpty();
        const end=Math.min((i+1)*run,source.length);
        for(let j=i*run;j<end;j++) box.expandByPoint(point.fromBufferAttribute(position,source[j]));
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

export function shipDrawRanges(THREE,scene) {
  const batches=[];
  scene.traverse(mesh=>{
    // The sails need their full index for normals after each gust, and
    // working hardware like the chain owns its own payout range.
    const part=mesh.userData.shipPart;
    if(!mesh.isMesh || (part && part!=='detail') || mesh.name==='ship-linen') return;
    if(mesh.geometry.index?.count>=3000) batches.push([mesh,batch(THREE,mesh)]);
  });
  const vp=new THREE.Matrix4(),clip=new THREE.Matrix4(),frustum=new THREE.Frustum();
  return (camera,all)=>{
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    for(const [mesh,update] of batches) {
      if(!all && (!mesh.visible || !mesh.parent.visible)) continue;
      mesh.updateWorldMatrix(true,false);
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(vp,mesh.matrixWorld));
      update(frustum,all);
    }
  };
}
