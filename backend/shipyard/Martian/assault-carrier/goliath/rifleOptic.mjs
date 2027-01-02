import {
  DoubleSide, ExtrudeGeometry, Mesh, Path, ShaderMaterial, Shape, ShapeGeometry, Vector2,
} from 'three';
import { box, material, rod } from './kit.mjs';

const y = -145, z = 220;
export const reticleCenter = [0,y/1000,z/1000];

const path = points => points.map(([x,h]) => new Vector2(x,h));

// The lens, gasket and rolled edges of the hood share a chamfered opening.
function outline(offset) {
  // Broader corners at the brow also keep the shot ray off a triangle seam.
  const w = 30+offset, h = 24+offset, c = 4+.5*offset, brow = c+2;
  return path([
    [c-w,-h],[w-c,-h],[w,c-h],[w,h-brow],
    [w-brow,h],[brow-w,h],[-w,h-brow],[-w,c-h],
  ]);
}

function extrusion(g,finish,shape,depth,bevel) {
  const part = new ExtrudeGeometry(shape,{
    depth, bevelThickness:bevel, bevelSize:bevel, bevelSegments:1,
  });
  g.add(new Mesh(part,material(finish)));
  return part.translate(0,0,-depth/2).rotateX(Math.PI/2);
}

export function buildOptic(g) {
  // Continuous rail and a lightened clamp. Leave a dark web in each
  // through-slot, just shy of the bevel, to catch the overhead lights.
  box(g,'shadow',0,-222,168.5,56,296,7,.9);
  const mount = new Shape(path([[-240,172],[-91,172],[-91,183],[-237,183],[-240,180]]));
  for (const at of [-180,-145,-110]) {
    mount.holes.push(new Path(path([
      [at-10,174],[at+10,174],[at+12,176],[at+12,179],[at+10,181],
      [at-10,181],[at-12,179],[at-12,176],
    ])));
  }
  extrusion(g,'plate',mount,55,.7).rotateZ(Math.PI/2);
  box(g,'rubber',0,-145,177.5,48,106,8);
  box(g,'orange',0,-175,187,62,131,9,1.2);
  box(g,'shadow',0,-112,182.5,65,40,4.8,1.2);

  // The front sunshade steps down from the raised centre hood. Size
  // its opening for the cone of rays from the eye at full extension.
  function panel(finish,x,width,points) {
    extrusion(g,finish,new Shape(path(points)),width,.6)
      .rotateZ(Math.PI/2).translate(x,0,0);
  }
  panel('orange',0,67,[[-242,245],[-206,245],[-206,246],[-230,249],[-242,249]]);
  box(g,'shadow',0,-204,244,64,77,2);
  box(g,'shadow',0,-202,192,64,80,3);
  for (let i=0;i<4;i++) box(g,'plate',0,-201+10*i,246,64,5,3);
  function bezel(finish,outer,inner,depth,bevel,offset) {
    const shape = new Shape(outline(outer));
    shape.holes.push(new Path(outline(inner)));
    extrusion(g,finish,shape,depth,bevel).translate(0,y+offset,z);
  }
  bezel('orange',5.8,2.7,36,.8,-3);
  bezel('rubber',2.6,.55,37,.45,-2);
  bezel('edge',3.7,1.8,1.4,.25,16.5);

  for (const s of [-1,1]) {
    panel('orange',33*s,3,[
      [-242,184],[-206,184],[-206,203],[-165,203],[-165,244],[-242,244],
    ]);
    box(g,'shadow',31*s,-204,217.5,2.3,76,52);
    box(g,'shadow',32*s,-185,194,3,44,20);
    // Stop the side returns short of the reload sight line.
    panel('orange',33*s,4.2,[
      [-166,184],[-94,184],[-94,186],[-114,191],[-134,238],[-166,238],
    ]);
    panel('shadow',35.4*s,.6,[[-130,197],[-118,197],[-130,225]]);
    panel('orange',36*s,.6,[[-130,199],[-121,199],[-130,222]]);
    for (const at of [-351,-253,-92]) {
      rod(g,'edge',[s*27,at,168.5],[s*29,at,168.5],2.8,10);
      rod(g,'rubber',[s*29,at,168.5],[s*29.5,at,168.5],1.4,6);
    }
    for (const at of [-158,-138]) {
      rod(g,'shadow',[s*36,at,232],[s*37,at,232],3,10);
      rod(g,'rubber',[s*37,at,232],[s*37.5,at,232],1.5,6);
    }
  }

  // Brightness switches beneath the eye shield.
  box(g,'rubber',0,-90,179,52,4,11,1);
  box(g,'orange',0,-87.8,179,8,1,1.6);
  for (const s of [-1,1]) {
    box(g,'plate',s*13,-88,179,10,2,9,1);
    box(g,'steel',s*13,-86.8,179,5,.7,.95);
    if (s<0) box(g,'steel',s*13,-86.8,179,.95,.7,5);
    rod(g,'edge',[s*22,-89,179],[s*22,-87.5,179],2.1,10);
    rod(g,'shadow',[s*22,-87.5,179],[s*22,-87.3,179],1.1,6);
  }
}

// The glass and projected marks share a single transparent pass. Work in
// local millimetres so the reticle tracks the pane through every pose.
export function addHologram(g) {
  const pane = new ShapeGeometry(new Shape(outline(1.5)));
  pane.rotateX(Math.PI/2).scale(.001,.001,.001);
  const projection = new ShaderMaterial({
    name:'Holographic glass', transparent:true, depthWrite:false, toneMapped:false,
    uniforms:{power:{value:1}},
    side:DoubleSide, forceSinglePass:true,
    vertexShader:`
      varying vec2 p;
      varying vec3 eye;
      void main() {
        p = position.xz*1000.;
        eye = normalize(-modelViewMatrix[3].xyz * mat3(modelViewMatrix));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      varying vec3 eye;
      uniform float power;
      void main() {
        vec2 a = abs(p);
        float radius = length(p);
        // Keep a bright core in each stroke as the stock swings out.
        // Fade the fine inner ring before the two lines can alias.
        float pixel = clamp(max(length(dFdx(p)),length(dFdy(p))),.1,2.7);
        float detail = 1.-smoothstep(.95,1.65,pixel);
        float tick = length(vec2(max(0.,abs(max(a.x,a.y)-12.)-4.6),min(a.x,a.y)));
        float outer = min(abs(radius-7.5),tick)-max(.4,.58*pixel);
        float inner = abs(radius-4.6)-max(.27,.44*pixel);
        float dist = min(outer,radius-max(.96,.95*pixel));
        float line = 1.-smoothstep(-.55*pixel,.55*pixel,dist);
        line = max(line,detail*(1.-smoothstep(-.55*pixel,.55*pixel,inner)));
        // The emitter is on the operator side. Keep it powered through
        // carry, aim and reload, even well away from the optical axis.
        float lit = power*smoothstep(.08,.36,eye.y);
        float glow = .44*exp(-max(dist,0.)/max(1.25,pixel));
        float mark = lit*max(line,glow);
        vec3 phosphor = mix(vec3(.002,1.,.06),vec3(.045,1.,.17),line);
        phosphor += vec3(.32,0.,.22)*(1.-smoothstep(.15,.95,radius));

        // A pair of overhead reflections glides along the coated glass.
        // Keep the centre clear and put a fine dark backing under the
        // luminous strokes so they also read against bright doorways.
        float corner = max(a.x+p.y-48.,a.x-p.y-50.);
        float lip = max(max(a.x-30.,a.y-24.),corner*.707);
        float edge = smoothstep(-8.,.5,lip);
        float band = p.y+.34*p.x+eye.z*61.-eye.x*20.-22.;
        float glint = 1.-smoothstep(.4,4.6,abs(band));
        glint += .4*(1.-smoothstep(.1,1.5,abs(band+5.)));
        glint *= smoothstep(7.,25.,radius);
        float grazing = 1.-abs(eye.y);
        float film = .046+.2*edge+.28*grazing*grazing+.12*glint;
        float shade = .56*lit*(1.-smoothstep(.2*pixel,1.55*pixel,dist));
        float alpha = max(film,shade)*(1.-mark)+mark;
        vec3 tint = mix(vec3(.018,.067,.093),vec3(.02,.27,.31),edge);
        vec3 coating = mix(tint+.38*glint,vec3(.001,.012,.015),smoothstep(0.,.4,shade));
        gl_FragColor = vec4(mix(coating,phosphor,mark/alpha),alpha);
        #include <colorspace_fragment>
      }`,
  });
  const reticle = new Mesh(pane,projection);
  reticle.name = 'Rifle reticle';
  reticle.position.fromArray(reticleCenter);
  reticle.renderOrder = 1;
  g.add(reticle);
}
