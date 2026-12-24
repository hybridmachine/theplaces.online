// Deterministic drawn marks in the full tile, then a filtered half export.
// This is a development command. There is no painter in the client.
import {chromium} from 'playwright';
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {SHIP_ART} from '../shared/lakeside-ship-art.ts';

function paint({cells,seed}: {cells: typeof SHIP_ART.cells; seed: number}) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=2048;
  const c=canvas.getContext('2d',{alpha:false}) ?? (() => { throw new Error('A 2D canvas is required'); })();
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const tau=2*Math.PI;
  function line(color: string,width: number,...points: number[][]) {
    c.beginPath();
    for(const [x,y] of points)c.lineTo(x,y);
    c.lineWidth=width;c.strokeStyle=color;c.stroke();
  }
  function dot(x: number,y: number,r: number,color: string,ry=r) {
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,r,ry,0,0,tau);c.fill();
  }
  function rect(x: number,y: number,w: number,h: number,color: string) {c.fillStyle=color;c.fillRect(x,y,w,h);}
  function ring(x: number,y: number,r: number,color: string,w: number) {
    c.beginPath();c.arc(x,y,r,0,tau);c.strokeStyle=color;c.lineWidth=w;c.stroke();
  }
  function rose(x: number,y: number,r: number) {
    c.save();c.translate(x,y);
    for(const s of [.73,.8,.96,1])ring(0,0,r*s,'#9e5d31',4);
    for(let i=0;i<64;i++){
      line('#372d27',3,[0,-r*.8],[0,-r*(i%4?.88:.96)]);
      if(i%8===0){
        for(const side of [-1,1]){
          c.beginPath();c.lineTo(0,0);c.lineTo(side*r*.075,-r*.22);c.lineTo(0,-r*(i%16?.68:.95));
          c.fillStyle=side<0?'#24303d':'#feda75';c.fill();
        }
      }
      c.rotate(tau/64);
    }
    dot(0,0,r*.075,'#764a1c');
    c.restore();
  }
  function page(name: string) {
    rect(0,0,1024,1024,'#e8d6b9');
    const ink='#393127';
    c.save(); c.setLineDash([3,4]);
    for(const x of [57,67,957,967]) {
      line('#9d683e',2,[x,60],[x,964]);line('#9d683e',2,[60,x],[964,x]);
    }
    c.restore();
    if(name==='log') {
      for(let i=0;i<25;i++) {
        const y=173+i*29;
        line('#77654a44',1,[101,y],[916,y]);
        for(let x=110;x<794+rand()*124;x+=24+rand()*23){
          const row=[[x,y]];
          for(let j=0;j<7;j++)row.push([x+j*4+rand()*5,y-(j%2?4:19)*rand()]);
          line(i===17?'#793618':ink,1.8,...row);
        }
      }
      line('#964932',3,[94,100],[94,928]);rose(778,760,161);
      dot(856,132,54,'#a23123');ring(856,132,45,'#f18b47',4);
    } else if(name==='map'){
      for(let i=0;i<16;i++)for(let k=0;k<2;k++){
        const x=240+k*500,y=380+k*330;
        line('#25454d44',1,[x,y],[x+1600*Math.cos(i*tau/16),y+1600*Math.sin(i*tau/16)]);
      }
      for(let i=0;i<5;i++) {
        const x=200+rand()*580,y=230+rand()*580,r=55+rand()*70;
        for(const b of [24,13,0]){
          c.beginPath();
          for(let j=0;j<=64;j++){
            const a=j*tau/64, d=b+r*(1+.19*Math.sin(a*5)+.14*Math.cos(a*3))+rand()*12;
            c.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d*.64);
          }
          c.closePath();c.strokeStyle='#366879';c.lineWidth=b?1:4;c.stroke();
          if(!b) {c.fillStyle='#958349';c.fill();}
        }
      }
      rose(198,192,95);
    } else if(name==='botany'){
      for(let i=0;i<24;i++){
        const a=i*tau/24,x=500+Math.cos(a)*340,y=500+Math.sin(a)*360;
        const m=rand()*140;
        line('#40594d',7,[500,710],[x+m,y-m],[x,y]);
        for(let t=0;t<1;t+=.06)dot(x+(1-t)*m+Math.sin(t*18)*17,y-(1-t)*m,12,'#588266',23);
      }
    } else {
      for(let i=0;i<18;i++)line('#23607b',5,...Array.from({length:300},(_,j)=>[3*j+62,85+48*i+25*Math.sin(j*.07+i*.3)+12*Math.cos(j*.13)]));
      rose(547,482,280);
    }
  }
  function cell(name: string){
    if(name==='teak'){
      for(let i=0;i<8;i++){
        const y=i*256, joint=(i*751+73)%2048;
        rect(0,y,2048,256,'hsl(32 17% '+(66+rand()*16)+'%)');
        for(let j=0;j<215;j++){
          const x=rand()*2048,v=y+3+rand()*246,w=rand()*370;
          for(const off of [0,-2048]){
            line(j%3?'#37241640':'#fff2ce62',rand()*4+.35,[x+off,v],[x+off+w*.63,v-2.6+rand()*5],[x+off+w,v]);
          }
        }
        rect(0,y,2048,8,'#2c1a0f');rect(0,y+6,2048,2,'#f3dfbb');
        rect(joint,y,2,256,'#392627');
        for(const d of [-9,9])for(const v of [33,212]){
          dot(joint+d,y+v,4.5,'#6b4a32',8);dot(joint+d,y+v,3.5,'#a8835a',6);
        }
      }
    } else if(name==='compass'){
      rect(0,0,1024,1024,'#dfce96');rose(512,512,468);
      c.font='bold 70px serif';c.textAlign='center';
      for(const label of 'NESW'){c.fillStyle=label==='N'?'#af2717':'#312016';c.fillText(label,512,158);c.translate(512,512);c.rotate(tau/4);c.translate(-512,-512);}
    } else if(name==='sail'||name==='panel'||name==='cushion'){
      const fabric=name!=='panel';
      rect(0,0,1024,1024,'#e8e1cf');
      for(let i=0;i<1024;i+=fabric?6:24) {
        rect(i,0,2,1024,'#352d2621');
        if(fabric)rect(0,i,1024,2,'#74533322');
      }
      if(name==='sail'){
        for(let j=0;j<=6;j++){
          const x=31+160*j;
          rect(x-3,0,6,1024,'#45372345');
          for(let y=18;y<1024;y+=12)rect(x+3,y,3,6,'#6a5747');
        }
        for(let x=52;x<=974;x+=24) rect(x,960,12,6,'#7d6c46');
      } else {
        if(name==='panel'){
          rect(0,0,1024,1024,'#091b38');
          for(let j=0;j<6800;j++)dot(rand()*1024,rand()*1024,4+rand()*28,'#7296ae18',2);
          for(const [i,color] of [[50,'#bc7a31'],[67,'#d1a556'],[79,'#a06829'],[116,'#dab568']] as const){
            c.lineWidth=i===67?13:4;c.strokeStyle=color;c.strokeRect(i,i,1024-2*i,1024-2*i);
          }
          for(let j=146;j<=900;j+=49)for(const y of [97,927]){
            dot(j,y,8,'#965326');dot(y,j,8,'#965326');
          }
        }
        for(let y=92;y<960;y+=112)for(let x=80;x<=965;x+=96) {
          c.save(); c.translate(x,y);c.rotate(Math.PI/4);
          c.strokeStyle='#ad8b55';c.lineWidth=1.6;c.strokeRect(-35,-35,70,70);c.restore();
          dot(x,y,7,'#866238');dot(x,y,3,'#fff6de');
        }
      }
        if(name==='panel') {
          dot(512,512,266,'#0a1f39');
          rose(512,512,254);
          for(const x of [176,848])for(const y of [176,848]) {
            dot(x,y,71,'#122a47');rose(x,y,64);
          }
          for(let j=0;j<6500;j++)dot(rand()*1024,rand()*1024,3+rand()*12,'#93835624',rand()*2);
        }
    } else page(name);
  }
  const result: Record<string, string> = {};
  for(const [key,names] of Object.entries<string[]>(cells)) {
    names.forEach((name,i)=>{
      c.save();c.translate(1024*(i%2),1024*(i>>1));
      c.beginPath();c.rect(0,0,names.length===1?2048:1024,names.length===1?2048:1024);c.clip();
      cell(name);c.restore();
    });
    for(const scale of [1,.5]){
      const e=document.createElement('canvas');e.width=e.height=2048*scale;
      const scaled = e.getContext('2d');
      if (!scaled) throw new Error('A 2D canvas is required');
      scaled.drawImage(canvas,0,0,e.width,e.height);
      result[key+(scale===1?'':'-small')]=e.toDataURL('image/webp',.83).split(',')[1];
    }
  }
  return result;
}
const base=new URL('../public'+SHIP_ART.root,import.meta.url);
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE});
try {
  const files=await (await browser.newPage()).evaluate(paint,SHIP_ART);
  const filesByName: Record<string, {width: number; height: number; bytes: number; sha256: string}> = {};
  const manifest={...SHIP_ART,author:'A View contributors',license:'MIT',space:'linear RGB',source:'scripts/prepare-ship-assets.ts',padding:32,files:filesByName};
  await mkdir(base,{recursive:true});
  for(const [name,base64] of Object.entries<string>(files)){
    const data=Buffer.from(base64,'base64');
    const width=name.endsWith('-small')?1024:2048;
    manifest.files[name]={width,height:width,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')};
    await writeFile(new URL(name+'.webp',base),data);
  }
  await writeFile(new URL('export.json',base),JSON.stringify(manifest,null,2)+'\n');
} finally { await browser.close(); }
