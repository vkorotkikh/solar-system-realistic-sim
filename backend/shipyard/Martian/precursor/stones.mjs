// Static dressing for the survey plain. Distances in metres.
import * as T from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { sunDirection } from './daylight.mjs';

const { smoothstep, lerp } = T.MathUtils;
const turn = 2*Math.PI;

// One tile of mineral grain, pocks and intermittent thin beds.
function basalt(random) {
  const size=512, pixels=new Uint8ClampedArray(size*size*4);
  const field=Float32Array.from({length:size*size},()=>random()-.5);
  function noise(x,y,period,across=period) {
    const i=Math.floor(x), j=Math.floor(y), u=x-i, v=y-j;
    const a=i&(across-1), b=(i+1)&(across-1);
    const c=(j&(period-1))*size, d=((j+1)&(period-1))*size;
    return lerp(lerp(field[a+c],field[b+c],u),lerp(field[a+d],field[b+d],u),v);
  }
  for (let y=0,k=0;y<size;y++) for (let x=0;x<size;x++) {
    const chip=noise(x/4,y/4,128), stain=noise(x/32,y/32,16);
    const bed=(y+15*stain+2*chip)/4;
    const seam=noise(x/32,bed,128,16)+.62*noise(x/128,bed/4,32,4);
    const voids=smoothstep(chip+noise(x/2,y/2,256)*.5,.24,.48);
    const value=178+94*stain+102*seam+69*chip+106*field[y*size+x]-132*voids;
    pixels[k++]=value+12*stain;
    pixels[k++]=value;
    pixels[k++]=value-24*stain;
    pixels[k++]=255;
  }
  const texture=new T.DataTexture(new Uint8Array(pixels.buffer),size,size);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.generateMipmaps=true;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  const material=new T.MeshStandardMaterial({map:texture,bumpMap:texture,bumpScale:.0038,roughness:.97,vertexColors:true});
  // Blend three face projections in stone space. This keeps vertical cuts and
  // flat caps equally sharp while beds continue around the fractured sides.
  material.onBeforeCompile=shader=>{
    const varyings='varying vec3 stonePoint, stoneNormal;\n';
    shader.vertexShader=varyings+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      stonePoint=.84*position+instanceMatrix[3].xyz*.31;
      stoneNormal=normal;
    `);
    shader.fragmentShader=varyings+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 w=pow(abs(stoneNormal),vec3(4.));
      w/=max(.0001,w.x+w.y+w.z);
      diffuseColor.rgb*=w.x*texture2D(map,stonePoint.zy).rgb
        +w.y*texture2D(map,stonePoint.xz).rgb+w.z*texture2D(map,stonePoint.xy).rgb;
    `);
  };
  return material;
}

function fragment(detail,random) {
  const shell=new T.IcosahedronGeometry(1,detail);
  const coords=[];
  // Weld before computing normals to soften worn edges without a UV seam.
  shell.deleteAttribute('uv');
  shell.deleteAttribute('normal');
  const shape=mergeVertices(shell);
  const p=shape.attributes.position, colors=[];
  const phase=random()*turn, cap=.57+.44*random(), tilt=.52*random()-.26;
  const shear=.6*random()-.3, cut=.67+.53*random();
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    const chip=Math.sin(13*x+8*z+phase)*Math.cos(9*y+4*x);
    const fold=Math.sin(4*x+phase-2*y)*Math.cos(4*z+y+phase);
    // Intersect a lopsided, wind-worn mass with two inclined fracture planes.
    const fracture=Math.max(.85,x,-z,(y-tilt*x+.18*z)/cap,(y-.94*x-.42*z)/cut);
    const scale=(1+.17*fold+.068*chip)/fracture;
    const top=y*scale;
    // Unwrap from above to keep the crown free of spherical pinching.
    const spread=.87/(1+.65*y);
    coords.push(x*spread,z*spread+tilt*x);
    p.setXYZ(i,x*scale+shear*y,top,z*scale+.17*x);
    const dust=smoothstep(top,.05,.79);
    const v=.49+.38*smoothstep(top,-.14,.39)+.15*dust+.11*chip+.13*fold;
    colors.push(v+.12*dust,v,v-.076*dust);
  }
  shape.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  shape.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
  shape.computeVertexNormals();
  return shape;
}

// Interpolate the two triangles of each rotated PlaneGeometry cell. The same
// sampler anchors the projected shadow on undulating terrain beyond the site.
function elevation(floor) {
  const {width,widthSegments:n}=floor.geometry.parameters;
  const p=floor.geometry.attributes.position;
  return (x,z)=>{
    const a=(x/width+.5)*n, b=(z/width+.5)*n;
    const i=Math.floor(a), j=Math.floor(b), u=a-i, v=b-j, k=j*(n+1)+i;
    const s=p.getY(k+1), t=p.getY(k+n+1);
    return u+v<=1 ? (1-u-v)*p.getY(k)+u*s+v*t
      : (u+v-1)*p.getY(k+n+2)+(1-v)*s+(1-u)*t;
  };
}

// Project each silhouette onto the sand once, including rocks beyond the
// hardware's shadow camera. Small chips use a single feathered fan.
function shadows(ground) {
  const [sx,sy,sz]=sunDirection;
  const points=[], rgba=[], indices=[], v=new T.Vector3();
  const directions=Array.from({length:12},(_,i)=>[Math.cos(i*turn/12),Math.sin(i*turn/12)]);
  const outline=directions.map(()=>new T.Vector2());
  const support=new Float64Array(directions.length);
  function vertex(x,z,alpha) {
    points.push(x,ground(x,z)+.001,z);
    rgba.push(.035,.021,.018,alpha);
  }
  function add(shape,obj,base,small) {
    const {x,z}=obj.position, p=shape.attributes.position;
    const count=small?6:12, start=points.length/3;
    support.fill(-Infinity);
    for (let i=0;i<p.count;i++) {
      v.fromBufferAttribute(p,i).applyMatrix4(obj.matrix);
      const h=Math.max(0,v.y-base);
      const exposed=smoothstep(v.y-base,-obj.scale.y*.58,0);
      const dx=(v.x-x)*exposed-sx*h/sy, dz=(v.z-z)*exposed-sz*h/sy;
      for (let j=0;j<count;j++) {
        const [ux,uz]=directions[j*(12/count)];
        const d=dx*ux+dz*uz;
        if(d>support[j]) {
          support[j]=d;
          outline[j].set(dx,dz);
        }
      }
    }
    vertex(x,z,.91);
    const spread=small?1.62:1.17, stride=small?1:2;
    for(let j=0;j<count;j++) {
      // Adjacent directions can select the same corner.
      if (outline[j].equals(outline[(j+1)%count])) continue;
      const {x:dx,y:dz}=outline[j];
      if (!small) vertex(x+dx*.92,z+dz*.92,.5);
      vertex(x+dx*spread,z+dz*spread,0);
    }
    const end=points.length/3;
    for(let a=start+1;a<end;a+=stride) {
      const b=a+stride===end?start+1:a+stride;
      indices.push(start,b,a);
      if (!small) indices.push(a,b,b+1,a,b+1,a+1);
    }
  }
  function mesh() {
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(rgba,4));
    geo.setIndex(indices);
    return new T.Mesh(geo,new T.MeshBasicMaterial({transparent:true,depthWrite:false,
      vertexColors:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  }
  return {add,mesh};
}

export function stones(floor) {
  let seed=92;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const root=new T.Group(), obj=new T.Object3D(), color=new T.Color();
  const ground=elevation(floor), shade=shadows(ground);
  const material=basalt(random);
  const palette=[0x695e58,0x867369,0x826255,0x6c6764,0xb38c71,0x534b48];
  // Broken outcrops shed clusters of smaller fragments. Separate the size
  // classes to keep silhouette detail on the blocks that show it.
  const clusters=[];
  for(const [detail,variants,count,near,far,radius] of [
    [3,4,28,17,102,.85], [1,4,128,8,53,.31], [0,3,810,1,31,.088],
  ]) {
    for(let m=0;m<variants;m++) {
      const shape=fragment(detail,random);
      const mesh=new T.InstancedMesh(shape,material,count);
      let placed=0;
      for(let i=0;i<count;i++) {
        const a=random()*turn;
        const patch=random()<.5 && clusters[Math.floor(random()*clusters.length)];
        const d=patch ? patch.radius*(2+random()**2*11) : lerp(near,far,random());
        const x=(patch?patch.x:0)+Math.sin(a)*d, z=(patch?patch.z:0)+Math.cos(a)*d;
        const distance=Math.hypot(x,z);
        if(distance>far || distance<near) continue;
        const clear=Math.abs(x)<13 && z<9 && z>-23;
        // Keep the two field arrays and the central deployment shot clear.
        const betweenArrays=Math.abs(x)>2.35 && Math.abs(x)<6.65 && z<-8.8;
        if (clear && (detail>1 || (detail && !betweenArrays))) continue;
        if (clear && !betweenArrays && (random()<.48 || (Math.abs(x)<4 && Math.abs(z)<4.5))) continue;
        const size=(.19+.81*random()**2)*radius*(clear ? (betweenArrays ? .65 : .29) : 1);
        if(detail && !patch) clusters.push({x,z,radius:size});
        const base=ground(x,z), height=size*(.52+.75*random());
        obj.position.set(x,base-height*(.09+.24*random()),z);
        obj.scale.set(size*(.96+random()*.53),height,size*(.63+random()*.48));
        obj.rotation.set(.42*random()-.21,random()*turn,.46*random()-.23,'YXZ');
        obj.updateMatrix();
        mesh.setMatrixAt(placed,obj.matrix);
        mesh.setColorAt(placed,color.setHex(palette[Math.floor(random()*palette.length)]).multiplyScalar(.75+.54*random()));
        shade.add(shape,obj,base,detail===0);
        placed++;
      }
      mesh.count=placed;
      mesh.receiveShadow=true;
      root.add(mesh);
    }
  }
  root.add(shade.mesh());
  return root;
}
