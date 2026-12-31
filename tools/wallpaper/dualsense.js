// PS5 Controller by Taohid Animation via SafaElmali, CC BY 4.0.
// The build authenticates the self-contained GLB before serving it.
// See tools/coach/README.md for the original, credit and changes.
import * as T from './vendor/three.module.js';
import {coachData} from './coach-data.js';
import {GLTFLoader} from './loader.js';
import {mergeGeometries} from './geometry.js';

export async function dualSense(){
  const loader=new GLTFLoader();
  // These textures are embedded in the verified binary. Decode each
  // referenced buffer once. A temporary blob URL could otherwise expire
  // while WebView is decoding the duplicate decal materials.
  loader.register(parser=>({
    name:'LocalControllerImages',
    async loadTexture(index){
      const input=parser.json.images[parser.json.textures[index].source];
      const pixels=await parser.getDependency('bufferView',input.bufferView);
      const image=await createImageBitmap(new Blob([pixels],{type:'image/png'}),
        {colorSpaceConversion:'none',premultiplyAlpha:'none'});
      const texture=new T.Texture(image);
      texture.addEventListener('dispose',()=>image.close());
      texture.flipY=false;
      texture.wrapS=texture.wrapT=T.RepeatWrapping;
      texture.needsUpdate=true;
      return texture;
    },
  }));
  const {scene:source}=await loader.parseAsync(await coachData('dualsense.glb'),'');
  const root=new T.Group(),batch=new Map(),keys=[],sticks=[];
  root.name='DualSense';
  let bar;
  source.updateMatrixWorld();
  source.traverse(o=>{
    if(!o.isMesh)return;
    const material=o.material,g=o.geometry;
    // The asset also includes two coincident export-only decals on the
    // left arrow. Drawing them together visibly darkens just that key.
    if(o.name.startsWith('left__symbol-decal')){g.dispose();return;}
    material.envMapIntensity=.57;
    if(material.map)material.map.anisotropy=8;
    if(material.transparent){
      material.depthWrite=false;
      material.polygonOffset=true;
      material.polygonOffsetFactor=-.7;
      material.polygonOffsetUnits=-1;
    }
    if(material.name==='front_body'){material.color.set('#c1bfc1');material.roughness=.43;}
    if(material.name==='material_0')material.color.set('#aba8a5');
    if(material.name==='Material.009')material.color.set('#a29e9c');
    if(material.name==='Material.002'){
      material.color.set('#c1bdb8');material.roughness=.239;
      material.transparent=true;material.opacity=.19;material.side=T.FrontSide;material.depthWrite=false;
    }
    if(material.name==='1001'||material.name==='1001.002'){
      material.color.set('#b9b8b8');material.opacity=1;material.side=T.FrontSide;
    }
    if(material.name==='Material.008'){
      bar=material;
      bar.color.set('#372617');bar.emissive.set('#ff9441');
    }
    const name=o.name.split('__')[0];
    const part=['left-stick','right-stick','cross'].includes(name)?name:'body';
    const id=[part,material.uuid,...Object.keys(g.attributes).sort()].join('/');
    if(!batch.has(id))batch.set(id,{part,material,geometries:[]});
    g.applyMatrix4(o.matrixWorld);
    batch.get(id).geometries.push(g);
  });
  // Keep only three movable controls separate. Static nubs, shell seams
  // and button labels are grouped by material to reduce GPU submissions.
  for(const {part,material,geometries:gs} of batch.values()){
    const merged=gs.length===1?null:mergeGeometries(gs);
    if(merged)for(const g of gs)g.dispose();
    for(const g of merged?[merged]:gs){
      const mesh=new T.Mesh(g,material);
      mesh.castShadow=mesh.receiveShadow=!material.transparent;
      if(material.transparent)mesh.renderOrder=material.name==='Material.002'?5:4;
      mesh.name=part;root.add(mesh);
      if(part==='cross')keys.push(mesh);
      if(part.endsWith('-stick')){
        const x=part==='left-stick'?-.833:.836;
        g.translate(-x,.003,-.751);mesh.position.set(x,-.003,.751);
        sticks.push(mesh);
      }
    }
  }
  root.userData.animate=(time,amount)=>{
    if(bar)bar.emissiveIntensity=.32+1.13*amount;
    for(const stick of sticks){
      const a=time*4.7+(stick.position.x<0?0:2.54);
      stick.rotation.set(.206*Math.sin(a)*amount,.242*Math.cos(a)*amount,0);
    }
    for(const key of keys)key.position.z=-.043*amount*Math.pow(Math.max(0,Math.sin(time*6.1)),3);
  };
  root.userData.animate(0,0);
  return root;
}
