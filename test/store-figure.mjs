// A generated stand-in for the private store figure: three plain blocks on
// joints, with a jaw and a blink shape, in the format that dist/clerk.js reads.
const jpeg = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCAACAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAP/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAwX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwCwN//9k=', 'base64');

export function storeFigure() {
  const joints = [['hips', -1, 0, 0.95], ['spine', 0, 0, 1.05], ['spine2', 1, 0, 1.15], ['spine3', 2, 0, 1.25], ['chest', 3, 0, 1.35], ['neck', 4, 0, 1.5], ['head', 5, 0, 1.58]];
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const at = joints.length;
    joints.push(['clavicle' + side, 4, s * 0.05, 1.45], ['arm' + side, at, s * 0.2, 1.45], ['fore' + side, at + 1, s * 0.2, 1.18], ['hand' + side, at + 2, s * 0.2, 0.92], ['index1' + side, at + 3, s * 0.2, 0.84]);
  }
  const chunks = [], bufferViews = [], accessors = [];
  let size = 0;
  const put = (data) => {
    const raw = Buffer.isBuffer(data) ? data : Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    bufferViews.push({ buffer: 0, byteOffset: size, byteLength: raw.length });
    const padded = Buffer.concat([raw, Buffer.alloc((4 - (raw.length % 4)) % 4)]);
    chunks.push(padded); size += padded.length;
    return bufferViews.length - 1;
  };
  const add = (data, width, componentType) => accessors.push({ bufferView: put(data), componentType, count: data.length / width, type: width === 1 ? 'SCALAR' : 'VEC' + width }) - 1;
  function block(name, [w, h, d], y, joint, { uv = true, shapes = [], extras = {} } = {}) {
    const position = [], normal = [], index = [], map = [];
    for (const [axis, side] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
      const base = position.length / 3;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = [0, 0, 0];
        p[axis] = side; p[(axis + 1) % 3] = u * side; p[(axis + 2) % 3] = v;
        position.push(p[0] * w / 2, y + p[1] * h / 2, p[2] * d / 2);
        normal.push(...[0, 1, 2].map((i) => (i === axis ? side * 32767 : 0)));
        map.push((u + 1) / 2, (v + 1) / 2);
      }
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    const count = position.length / 3, fill = (...values) => Array.from({ length: count }, () => values).flat();
    const attributes = {
      POSITION: add(new Float32Array(position), 3, 5126), NORMAL: add(new Int16Array(normal), 3, 5122),
      JOINTS_0: add(new Uint8Array(fill(joint, 0, 0, 0)), 4, 5121), WEIGHTS_0: add(new Uint8Array(fill(255, 0, 0, 0)), 4, 5121),
    };
    if (uv) attributes.TEXCOORD_0 = add(new Float32Array(map), 2, 5126);
    for (const [key, value] of Object.entries(extras)) attributes[key] = add(new Float32Array(fill(...value)), 3, 5126);
    const primitive = { attributes, indices: add(new Uint16Array(index), 1, 5123) };
    if (shapes.length) {
      primitive.targets = shapes.map(() => ({ POSITION: add(new Int16Array(fill(0, -32767, 0)), 3, 5122) }));
      primitive.extras = { targetNames: shapes, scale: shapes.map(() => 0.012) };
    }
    return { name, primitives: [primitive] };
  }
  const meshes = [
    block('body', [0.42, 1.42, 0.24], 0.72, 0),
    block('head', [0.17, 0.25, 0.2], 1.64, 6, { shapes: ['jaw', 'blink'], extras: { _EYE: [0, 0, 1], _LIDS: [4, -4, 0] } }),
    block('mouth', [0.05, 0.02, 0.02], 1.58, 6, { uv: false, shapes: ['jaw'], extras: { COLOR_0: [0.6, 0.55, 0.5] } }),
  ];
  const images = Array.from({ length: 5 }, () => ({ bufferView: put(jpeg), mimeType: 'image/jpeg' }));
  const doc = { asset: { version: '2.0' }, buffers: [{ byteLength: size }], bufferViews, accessors, meshes, images, extras: { joints: joints.map(([name, parent, x, y]) => ({ name, parent, at: [x, y, 0] })) } };
  let json = Buffer.from(JSON.stringify(doc));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
  const head = Buffer.alloc(20), tail = Buffer.alloc(8);
  [0x46546c67, 2, 28 + json.length + size, json.length, 0x4e4f534a].forEach((v, i) => head.writeUInt32LE(v, i * 4));
  tail.writeUInt32LE(size, 0); tail.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, json, tail, ...chunks]);
}
