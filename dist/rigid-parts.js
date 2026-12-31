// Bake only opaque parts of one rigid assembly, never the joints, glass,
// or instanced leaves. Keep material instances intact so asynchronous wood
// and wall maps and room lighting can still change without another bake.
import * as T from './vendor/three.module.js';

export function joinSolids(root){
  const groups=new Map();
  root.updateWorldMatrix(true,true);
  const inverse=new T.Matrix4().copy(root.matrixWorld).invert();
  function visit(m){
    if(m.userData.joint||!m.visible)return;
    const g=m.geometry,mat=m.material;
    if(m.isMesh&&!m.isInstancedMesh&&!m.isSkinnedMesh&&!m.children.length&&
        m.castShadow&&m.receiveShadow&&mat&&!mat.transparent&&!Array.isArray(mat)&&
        !mat.isShaderMaterial&&g.attributes.position&&g.attributes.normal&&g.attributes.uv&&
        !g.attributes.color){
      if(!groups.has(mat))groups.set(mat,[]);
      groups.get(mat).push(m);
    }
    for(const child of m.children)visit(child);
  }
  for(const child of root.children)visit(child);
  const transform=new T.Matrix4(),normalMatrix=new T.Matrix3(),v=new T.Vector3();
  for(const [material,parts] of groups){
    if(parts.length<2)continue;
    const geom=new T.BufferGeometry();
    let vertices=0,indices=0;
    for(const {geometry:g} of parts){
      vertices+=g.attributes.position.count;
      indices+=g.index?.count??g.attributes.position.count;
    }
    const p=new Float32Array(vertices*3),n=new Float32Array(p.length),uv=new Float32Array(vertices*2);
    const index=vertices>65534?new Uint32Array(indices):new Uint16Array(indices);
    let base=0,offset=0;
    for(const m of parts){
      const {attributes:a,index:ix}=m.geometry;
      transform.multiplyMatrices(inverse,m.matrixWorld);normalMatrix.getNormalMatrix(transform);
      const count=a.position.count;
      for(let i=0;i<count;i++){
        v.fromBufferAttribute(a.position,i).applyMatrix4(transform).toArray(p,(base+i)*3);
        v.fromBufferAttribute(a.normal,i).applyNormalMatrix(normalMatrix).toArray(n,(base+i)*3);
        uv[(base+i)*2]=a.uv.getX(i);uv[(base+i)*2+1]=a.uv.getY(i);
      }
      for(let i=0;i<(ix?ix.count:count);i++)index[offset++]=base+(ix?ix.getX(i):i);
      base+=count;
      m.removeFromParent();
    }
    geom.setAttribute('position',new T.BufferAttribute(p,3));
    geom.setAttribute('normal',new T.BufferAttribute(n,3));
    geom.setAttribute('uv',new T.BufferAttribute(uv,2));
    geom.setIndex(new T.BufferAttribute(index,1));
    const rigid=new T.Mesh(geom,material);
    rigid.castShadow=rigid.receiveShadow=true;
    root.add(rigid);
  }
}
