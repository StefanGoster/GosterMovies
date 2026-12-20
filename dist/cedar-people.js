/* Cedar River pedestrians. Share the clerk's source buffers and maps, never
   a live joint, a material uniform, a staff print or a facial performance. */
(() => {
  'use strict';
  // Walking coat, trousers, watch cap, muffler, complexion, shoulder width, jaw width.
  const looks = [
    ['#b77c42','#323940','#352725','#484332','#f4dbc5',1.075,1.06],
    ['#585e3f','#393639','#963a27','#b9864a','#cda27f',.948,.97],
    ['#693c29','#2a374b','#304355','#713130','#ffebde',1.03,.924],
    ['#273640','#464238','#c09361','#4f3830','#ac7451',.91,1.075],
  ];

  function create({ THREE:T, scene, own, group, camera, light }) {
    const { body, head, bones:original } = group.userData;
    if (!original?.thighL || !original.head || !body?.skeleton || !head || body.geometry.index.count < 300) return null;

    // Collapse small triangles by spatial cell. The new index references the
    // existing matching UV, skin weights, normals and position as a unit.
    // Eye detail gets a finer grid. The actor's heavy morph streams stay off.
    function reduce(source, face) {
      const mesh = own(new T.BufferGeometry()), cells = new Map(), ids = [];
      const attrs = source.attributes, p = attrs.position, triangles = source.index.array;
      for (const [name, attr] of Object.entries(attrs)) mesh.setAttribute(name, attr);
      for (const name of ['position','skinIndex','skinWeight']) mesh.setAttribute(name,attrs[name].clone());
      const representative = new Uint32Array(p.count), cell = new Uint32Array(p.count);
      for (let i=0; i<p.count; i++) {
        const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
        const eye = face && z>.071 && y>1.658 && y<1.729;
        const d = (face ? eye ? .003 : .006 : .020) * (light ? 1.35 : 1);
        const key = Math.round(x/d)*1000000 + Math.round(y/d)*1000 + Math.round(z/d) + (eye ? 200000000 : 0);
        if (!cells.has(key)) cells.set(key,i);
        const j=cells.get(key);
        // Keep independent atlas borders. Crossing them smears dark hair
        // and the edge of the ear across the cheek on a reduced face.
        cell[i]=representative[i]=j;
        if (Math.abs(attrs.uv.getX(i)-attrs.uv.getX(j))>.045 || Math.abs(attrs.uv.getY(i)-attrs.uv.getY(j))>.045) {
          // Both UV islands must move to the exact same skinned point.
          for (const name of ['position','skinIndex','skinWeight']) mesh.attributes[name].copyAt(i,attrs[name],j);
          representative[i]=i;
        }
      }
      for (let i=0; i<triangles.length; i+=3) {
        const a=triangles[i], b=triangles[i+1], c=triangles[i+2];
        if (cell[a]!==cell[b] && cell[b]!==cell[c] && cell[c]!==cell[a])
          ids.push(representative[a],representative[b],representative[c]);
      }
      mesh.setIndex(ids);
      // A conservative local bound avoids CPU skinning for visibility tests.
      mesh.boundingSphere = new T.Sphere(new T.Vector3(0,.92,0),1.21);
      return mesh;
    }
    const coatMesh = reduce(body.geometry,false), faceMesh = reduce(head.geometry,true);
    const people = new Map();
    const band = own(new T.TorusGeometry(1,.238,7,26));
    const knit = own(new T.SphereGeometry(1,20,10));
    const basic = color => own(new T.MeshStandardMaterial({ color, roughness:.91 }));
    const joint = (b, shape, material, x,y,z, w,h,d, pitch) => {
      const item = new T.Mesh(shape,material);
      item.position.set(x,y,z);
      item.scale.set(w,h,d);
      item.rotation.x=pitch;
      b.add(item);
      return item;
    };

    function make(id) {
      const [coat,denim,hat,scarf,complexion,width,jaw] = looks[id];
      const outer = new T.Group();
      outer.name = 'Cedar pedestrian ' + id;
      const source = body.skeleton;
      const bones = Object.create(null);
      const joints = source.bones.map(bone=>{
        const b = bones[bone.name] = new T.Bone();
        b.name=bone.name;
        b.position.copy(bone.position);
        (bones[bone.parent?.name] || outer).add(b);
        return b;
      });
      const skeleton = own(new T.Skeleton(joints,source.boneInverses.map(matrix=>matrix.clone())));
      const skinned = (geometry, material) => {
        const part = new T.SkinnedMesh(geometry,material);
        part.bind(skeleton,new T.Matrix4());
        part.boundingSphere = geometry.boundingSphere;
        part.receiveShadow = !light;
        outer.add(part);
      };
      const jacket = basic('#ffffff');
      jacket.map=body.material.map;
      jacket.normalMap=light ? null : body.material.normalMap;
      jacket.onBeforeCompile = shader=>{
        Object.assign(shader.uniforms, {coatColor:{value:new T.Color(coat)},trouserColor:{value:new T.Color(denim)}});
        shader.vertexShader=shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 bindPoint;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nbindPoint = position;');
        shader.fragmentShader=shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 bindPoint; uniform vec3 coatColor, trouserColor;')
          .replace('#include <map_fragment>', `#include <map_fragment>
          {
            vec3 p = bindPoint;
            float weave = clamp(.90 + dot(diffuseColor.rgb,vec3(.39)), .90, .973);
            vec3 dye = trouserColor;
            if (p.y<.135) dye = vec3(.026,.020,.017);
            if (p.y>.892 || abs(p.x)>.30) {
              dye=coatColor;
              // Quilted seams, metal zip and slanted pocket welts follow the cloth.
              float stitch=abs(fract((p.y-.902)*9.3)-.5);
              weave *= .96 + .045*cos(p.y*58.43) - .21*(1.-smoothstep(.01,.054,stitch));
              if (abs(p.x)<.009 && p.z>.075 && p.y<1.483)
                dye = abs(p.x)<.003 ? vec3(.21,.174,.126) : vec3(.019,.014,.011);
              if (p.z>.10 && abs(p.x)>.086 && abs(p.x)<.16 && abs(p.y-.819-1.43*abs(p.x))<.009) dye*=.38;
              if (abs(p.x)>.42 && p.y<1.01) dye = vec3(.033,.026,.022);
              if (p.y>1.68) dye=vec3(.021,.014,.011);
            }
            diffuseColor.rgb=dye*weave;
          }`);
      };
      jacket.customProgramCacheKey = ()=>'Cedar walking coat';
      skinned(coatMesh,jacket);
      const skin=own(head.material.clone());
      skin.color.multiply(new T.Color(complexion));
      if (light) skin.normalMap = null;
      const blink = {value:0}, gaze = {value:[0,0]};
      skin.onBeforeCompile = shader=>{
        head.material.onBeforeCompile(shader);
        shader.uniforms.eyeBlink=blink;
        shader.uniforms.eyeGaze=gaze;
      };
      skin.customProgramCacheKey=()=>'Cedar faces';
      skinned(faceMesh,skin);
      bones.head.scale.set(jaw/width, id===1 ? .957 : id===2 ? 1.04 : 1, .973 + .03*(id%3));
      const cap=basic(hat), wool=basic(scarf);
      const brim = id===0 || id===2;
      joint(bones.head,knit,cap,0,.217,.018,.102,.084,.132,-.078);
      joint(bones.head,band,cap,0,.18,.022,.085,.109,.082,Math.PI/2-.074);
      if (brim) joint(bones.head,knit,cap,0,.189,.147,.103,.012,.084,.094);
      else joint(bones.head,knit,cap,0,.295,.001,.026,.023,.027,0);
      const wrap=joint(bones.neck,band,wool,0,.045,.032,.124,.132,.214,Math.PI/2-.18);
      wrap.rotation.y= id%2 ? -.13 : .10;
      joint(bones.neck,band,wool,0,.092,.036,.099,.108,.155,Math.PI/2+.11);
      joint(bones.neck,knit,wool,0,.054,.042,.126,.065,.135,-.036);
      if (id===1 || id===2) {
        const frames = basic('#211f1b');
        for (const sign of [-1,1]) joint(bones.head,band,frames,.035*sign,.126,.138,.029,.020,.012,0);
        joint(bones.head,knit,frames,0,.13,.14,.014,.003,.003,0);
      }
      for (const [name,b] of Object.entries(bones)) {
        const digit=/^(index|middle|ring|small|thumb)([1-3])([LR])$/.exec(name);
        if(digit) b.rotation.z=(digit[3]==='L'?-1:1)*(digit[1]==='thumb'?.08:.34);
      }
      scene.add(outer);
      return {outer,bones,blink,gaze,width};
    }

    function person(id,x,y,z,heading,dist,speed,rain,scale,seconds) {
      if (!looks[id]) return false;
      if (camera && (x-camera.position.x)**2+(z-camera.position.z)**2 > (light ? 13 : 23)**2) return false;
      if (!people.has(id)) people.set(id,make(id));
      const {outer,bones:b,blink,gaze,width}=people.get(id);
      outer.visible=true;
      outer.position.set(x,y,z);
      outer.rotation.y=heading;
      outer.scale.set(width*scale,scale,scale);
      const stride=dist/(1.34*scale), phi=stride*Math.PI*2;
      const sway=Math.sin(phi)*speed;
      const dip=.067*Math.cos(phi)**2*speed;
      b.hips.position.set(.032*sway,.898-dip,-.014);
      b.hips.rotation.y=-.062*Math.cos(phi)*speed;
      b.spine.rotation.set(.045+.018*Math.sin(seconds*2.13+id),.075*Math.cos(phi)*speed,.037*sway);
      b.chest.rotation.y=.067*Math.cos(phi)*speed;
      b.neck.rotation.x=rain?.121:.043;
      b.head.rotation.set(.043+.015*Math.sin(phi*2)*speed,.16*Math.sin(seconds*.79+id*2),.033*Math.sin(seconds*1.17));
      const blinkPhase=(seconds+id*.736)%(3.7+id*.18);
      blink.value=blinkPhase<.17 ? Math.sin(Math.PI*blinkPhase/.17) : 0;
      gaze.value[0]=Math.sin(seconds*1.8+id)*.19;
      gaze.value[1]=rain?-.12:-.035;
      for(const side of ['L','R']) {
        const sign=side==='L'?1:-1;
        const phase=(stride+(sign<0?.5:0))%1;
        // Plant each foot for the first half-stride and solve the knee to a
        // moving ankle on the return. Its floor speed cancels root travel.
        const t=Math.max(0,phase*2-1);
        const swing=Math.sin(Math.PI*t)*speed;
        const reach=(phase<.5?.335-1.34*phase:-.335+.67*t*t*(3-2*t))*speed;
        const height=.787-dip-.098*swing;
        const knee=2*Math.acos(Math.min(.999,Math.hypot(height,reach)/.795));
        const thigh=-Math.atan2(reach,height)-knee/2;
        b['thigh'+side].rotation.set(thigh+.025,0,-sign*.083);
        b['shin'+side].rotation.x=knee;
        b['foot'+side].rotation.x=-thigh-knee-.025+.23*swing;
        b['toe'+side].rotation.x=-.12*swing;
        const carry=rain && sign===1;
        const armSwing=.31*speed*Math.cos(phi)*sign;
        b['arm'+side].rotation.set(carry?.29:armSwing+.08,0,-sign*.251);
        b['fore'+side].rotation.set(carry?-1.71:-.26-.059*speed,carry?.06:.1*sign,-sign*(carry?.52:.18));
        b['hand'+side].rotation.set(carry?.72:.03,0,-.06*sign);
        if (sign===1) for(const digit of ['index','middle','ring','small']) {
          const joint=b[digit+'2L'];
          if (joint) joint.rotation.z=carry?-.94:-.34;
        }
      }
      return true;
    }
    return {begin(){for(const p of people.values())p.outer.visible=false;},person,end(){}};
  }
  window.GosterPeople={create};
})();
