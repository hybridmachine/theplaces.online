import type {DeckFrame} from './model.ts';
// Local receiver lighting in ship metres. No shadow map, extra pass, scene
// lights or dependency on the cottage lamp array. The window pattern moves
// across timber in local space so it cannot slide as the eye turns.
import {LONGBOAT} from '../../../shared/ship-plan.ts';
const declarations=`
varying vec3 shipP;
uniform float sunlight, lantern, weatherTime, yardAngle, treatment, mirrorLamp;
uniform float panes[5];
float foot(vec2 delta,vec2 bounds){
  vec2 d=max(abs(delta)-bounds,0.);
  return 1.-smoothstep(0.,.25,dot(d,d)*3.);
}
float bars(float x,float halfWidth,float spread){
  float edge=abs(fract(x)-.5);
  float aa=min(.22,.012+spread);
  return 1.-smoothstep(halfWidth-aa,halfWidth+aa,edge);
}
`;
const shade=`
vec3 P=shipP;
float s=P.x,p=P.y,h=P.z;
// Compute derivatives across the entire fragment quad. Inside a room or
// grating mask, neighbouring fragments may take different branches.
float pane=(p+.34*s)/.96+2.5;
float up=(h+1.67+.39*s)/1.28;
// Back-project each receiver along the same ray to the grating plane.
// The sail shadow on the table is exactly the one above the open squares.
vec2 deck=P.xy+vec2(.18,.09)*h;
vec2 g=(deck-vec2(20.8,1.2))/.16;
float projection=dot(deck-vec2(19.98,-.8),vec2(cos(yardAngle),-sin(yardAngle)));
float sail=(1.-smoothstep(.38,.72,abs(projection)))*(1.-smoothstep(5.,6.,abs(deck.y)));
vec4 spread=fwidth(vec4(pane,up,g));
if(treatment<.5){
  diffuseColor.rgb=vec3(dot(vColor.rgb,vec3(.32,.51,.17))*.47+.18);
}else{
  // Warm skylight and soft contact beneath braces and fittings.
  float ao=1.;
  vec3 bounce=vec3(0.);
  if(h>-.01 && h<.4){
    float ground=1.-smoothstep(.001,.38,h);
    vec2 st=P.xy;
    ao-=.44*ground*max(max(foot(st-vec2(3.28,0.),vec2(.34,.65)),foot(st-vec2(${LONGBOAT.s},${LONGBOAT.p}),vec2(1.83,.77))),
           max(foot(st-vec2(18.6,0.),vec2(.59)),foot(st-vec2(7.8,0.),vec2(.48))));
    ao*=1.-.54*sail*sunlight;
    float trail=1.-smoothstep(.25,1.2,abs(p-1.43));
    bounce+=.044*vec3(1.,.87,.63)*trail*sunlight;
  }
  if(h<-.02 && h> -2.49){
    float ground=1.-smoothstep(-2.45,-2.21,h);
    if(s<6.08){
      ao-=.51*ground*max(max(foot(P.xy-vec2(3.32,2.655),vec2(.84,.39)),foot(P.xy-vec2(3.54,-2.54),vec2(1.18,.45))),
             foot(P.xy-vec2(.515,0.),vec2(.35,1.83)));
      float mask=bars(pane,.425,spread.x)*bars(up,.48,spread.y)*step(.0,pane)*step(pane,4.999)*step(0.,up)*step(up,1.);
      float amount=panes[int(clamp(floor(pane),0.,4.))];
      float spill=max(0.,1.-s*.145);
      bounce+=vec3(1.28,1.18,.85)*mask*spill*sunlight*amount;
      bounce+=vec3(.09,.16,.23)*spill*sunlight*amount;
      vec3 d=P-vec3(.45,1.87,-1.26);
      vec3 e=P-vec3(2.68,2.806,-1.2);
      bounce+=vec3(1.,.41,.092)*(lantern*2.1/(1.+7.*dot(d,d))+1.4/(1.+8.*dot(e,e)));
    } else if (max(abs(g.x-5.),abs(g.y-5.))<5.){
      float coverage=bars(g.x,.36,spread.z)*bars(g.y,.36,spread.w);
      bounce+=vec3(1.22,.98,.61)*coverage*sunlight*(1.-.94*sail);
    }
    if(s>11.6 && s<26.2) {
      // Foot shadows stay local to the planking. The round ports throw
      // cool ellipses inboard across the darker lower parts of the rooms.
      vec2 floorPoint=P.xy;
      float contact=max(foot(floorPoint-vec2(12.57,3.085),vec2(.49,.69)),
                        foot(floorPoint-vec2(16.,-3.29),vec2(.59,.61)));
      contact=max(contact,max(foot(floorPoint-vec2(21.3,1.675),vec2(.93,.39)),
                              foot(floorPoint-vec2(21.2,2.78),vec2(.72,.19))));
      contact=max(contact,max(foot(floorPoint-vec2(23.8,3.55),vec2(.43,.41)),
                              foot(floorPoint-vec2(24.6,-3.51),vec2(1.12,.28))));
      ao-=ground*.54*contact;
      if(abs(p)>1.95 && (s<17. || s>23.)) {
        float aft=s<17.?1.:0.;
        float port=mix(24.6,14.4,aft);
        float reach=4.3-abs(p);
        vec2 oval=vec2(s-port+sign(p)*reach*.58,h+1.02+reach*.62);
        float spill=1.-smoothstep(.14,.54,dot(oval,oval));
        bounce+=vec3(.58,.88,1.1)*sunlight*(.11+spill*mix(.47,1.,aft));
        vec3 source=p>0.?mix(vec3(23.83,3.6,-1.63),vec3(12.26,2.49,-.56),aft):
          mix(vec3(24.62,-3.51,-.53),vec3(15.78,-3.76,-.59),aft);
        vec3 toLamp=P-source;
        bounce+=vec3(1.,.48,.13)*mix(.62,1.74,aft)/(1.+5.*dot(toLamp,toLamp));
        vec3 mirror=P-vec3(15.83,-3.29,-1.09);
        bounce+=mirrorLamp*vec3(.95,.4,.11)/(1.+18.*dot(mirror,mirror));
        ao*=.67+.33*smoothstep(.07,.44,-h);
      }
    }
  }
  if(h< -2.48 && h>=-4.91){
    float footfall=1.-smoothstep(-4.9,-4.59,h);
    vec2 xy=P.xy;
    ao-=footfall*.48*max(max(foot(xy-vec2(6.17,-2.55),vec2(.92,.55)),foot(xy-vec2(15.55,2.7),vec2(1.04,.69))),
      max(foot(xy-vec2(21.85,-2.8),vec2(1.25,.65)),foot(xy-vec2(33.775,1.56),vec2(.38,.3))));
    vec3 lightPoint=P-vec3(14.75,2.33,-3.1);
    bounce+=vec3(1.,.52,.13)*1.47/(1.+2.42*dot(lightPoint,lightPoint));
    vec3 bench=P-vec3(6.03,-2.65,-3.3);
    bounce+=vec3(1.,.66,.24)*1.03/(1.+1.82*dot(bench,bench));
    vec3 lens=P-vec3(35.,0.,-4.9);
    float radius=length(lens);
    float ring=smoothstep(.56,.71,radius)*(1.-smoothstep(.71,1.66,radius));
    float ripple=.83+.17*sin(11.*radius+3.*p+weatherTime);
    bounce+=vec3(.045,.78,1.59)*ring*ripple;
    diffuseColor.rgb+=vec3(.001,.065,.115)*ring*ripple;
    vec2 hatch=P.xy+vec2(.15,.06)*(h+2.45);
    float well=foot(hatch-vec2(18.8,-2.825),vec2(.78,.61));
    bounce+=vec3(.88,.76,.58)*well*sunlight;
  }
  if(treatment>2.5){
    // Slight unevenness on handled surfaces. The caustic band ends at the
    // lower hull, well below the compartment lining.
    if(h< -3.97 && h> -4.83 && abs(p)>3.4)
      bounce+=vec3(.04,.21,.2)*pow(.5+.5*cos(s*6.+sin(p*6.+weatherTime)+weatherTime),6.);
    diffuseColor.rgb*=ao;
  }
  diffuseColor.rgb+=min(vColor.rgb,1.45*diffuseColor.rgb)*bounce;
  // Uneven brush grain breaks up uninterrupted expanses of pigment.
  vec2 uvPaint=vec2(s+p*.72,h*8.+p*1.5);
  float brush=sin(dot(uvPaint,vec2(9.,22.))+1.9*sin(uvPaint.x*4.))*.03
      +sin(dot(uvPaint,vec2(22.,12.)))*.024;
  diffuseColor.rgb*=.98+brush;
  // Damp the inside face where the deckhead joins the frames.
  if(h<-.02 && h> -2.48 && s<6.2){
    diffuseColor.rgb*=.69+.31*smoothstep(-.04,.26,-h);
    float falloff=1.-smoothstep(.45,4.5,length(vec2(s-2.15,p)));
    diffuseColor.rgb+=falloff*vec3(.088,.036,.014)*diffuseColor.rgb;
  }
}
`;

/** How much daylight there is, 0 to 1. */
export const daylight=({calendar,weather}: Pick<DeckFrame,'calendar' | 'weather'>)=>(calendar?.light??1)*(1-.35*(weather?.cloud??0));
/** What the painted light aboard is set to for that much of it. */
export const cabinDials=(day: number)=>({day:[day,day*.94,day*.86],fill:[.075+.088*day,.092+.11*day,.19+.14*day],lamps:[1-.55*day],fire:1});

export function shipLighting() {
  const dials={sunlight:{value:1},lantern:{value:0},weatherTime:{value:0},yardAngle:{value:.62},
    treatment:{value:3},mirrorLamp:{value:0},panes:{value:new Float32Array(5).fill(1)}};
  return {
    shade(material: import('three').Material){
      const patch=material.onBeforeCompile,key=material.customProgramCacheKey();
      material.onBeforeCompile=(shader,renderer)=>{
        patch.call(material,shader,renderer);
        Object.assign(shader.uniforms,dials);
        shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 shipP;')
          .replace('#include <project_vertex>',`#include <project_vertex>
          vec3 shipPoint=(modelMatrix*vec4(transformed,1.)).xyz;
          shipP=vec3(shipPoint.x,-shipPoint.z,shipPoint.y);`);
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+declarations)
          .replace('#include <alphamap_fragment>',shade+'\n#include <alphamap_fragment>');
      };
      material.customProgramCacheKey=()=>key+'-ship-receivers';
      return material;
    },
    set(sun: number,{motionSeconds=0,variant='final',actions={}}: DeckFrame){
      dials.sunlight.value=sun;
      dials.weatherTime.value=motionSeconds%6283.185307;
      dials.lantern.value=actions.lamp??0;
      dials.mirrorLamp.value=Number(!!actions.specimenLamp);
      dials.yardAngle.value=actions.trim??.62;
      dials.treatment.value=variant==='bare'?0:variant==='lit'?1:variant==='furnished'?2:3;
      for(let i=0;i<5;i++) dials.panes.value[i]=actions.shutters?.[i]??1;
    }
  };
}
