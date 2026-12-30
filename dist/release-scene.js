export function releases(scene, items = []) {
  const resources = new Set(items.map(item => item.map));
  for (const item of items) item.cancel();
  scene?.traverse(object => {
    if (object.isInstancedMesh) resources.add(object);
    if (object.geometry) resources.add(object.geometry);
    for (const mat of [object.material].flat()) {
      if (!mat || resources.has(mat)) continue;
      resources.add(mat);
      for (const value of Object.values(mat)) if (value?.isTexture) resources.add(value);
      for (const uniform of Object.values(mat.uniforms || {})) {
        if (uniform.value?.isTexture) resources.add(uniform.value);
      }
    }
  });
  resources.forEach(resource => resource.dispose());
}
