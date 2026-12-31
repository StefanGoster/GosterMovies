// GHT1. Three indexed meshes with normalized coordinates, tint and branch class.
// Verify every range before constructing a WebGL buffer.
export function unpack(bytes){
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength<64||bytes.byteLength>12000000)throw Error('Invalid woodland');
  const b=new DataView(bytes);
  if(b.getUint32(0)!==0x47485431)throw Error('Unknown woodland version');
  let offset=4;
  const models=[];
  for(let i=0;i<3;i++){
    if(offset+8>bytes.byteLength)throw Error('Missing tree');
    const size=b.getUint32(offset,true),length=b.getUint32(offset+4,true);offset+=8;
    if(size<3||size>160000||length>460000||length%3||length<3||offset+size*8+length*4>bytes.byteLength)
      throw Error('Invalid tree');
    const v=new Float32Array(3*size),colors=new Float32Array(2*size);
    for(let j=0;j<size;j++){
      for(let a=0;a<3;a++)v[3*j+a]=b.getInt16(offset+2*a,true)/30100;
      colors[j*2]=b.getUint8(offset+6)/225;colors[j*2+1]=b.getUint8(offset+7)/120-1;
      offset+=8;
    }
    const indices=new Uint32Array(bytes,offset,length);offset+=length*4;
    for(let j=0;j<length;j++)if(indices[j]>=size)throw Error('Invalid branch');
    models.push({v,colors,indices});
  }
  if(offset!==bytes.byteLength)throw Error('Extra tree data');
  return models;
}
