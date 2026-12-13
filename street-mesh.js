// 只处理显示副本。原模型的顶点、骨骼和碰撞网格留在主线程。
function reduceStreetMesh({ indices, xyz, walkerError }) {
  if (walkerError) {
    const [draw] = MeshoptSimplifier.simplify(indices, xyz, 3, Math.floor(indices.length / 30) * 3,
      walkerError, ['LockBorder', 'ErrorAbsolute']);
    return { draw };
  }
  const [reduced] = MeshoptSimplifier.simplify(indices, xyz, 3, Math.floor(indices.length / 60) * 3,
    .025, ['ErrorAbsolute', 'LockBorder', 'Permissive', 'Prune']);
  const draw = reduced.length ? reduced : indices;
  const [remap, size] = MeshoptSimplifier.compactMesh(draw);
  const positions = new Float32Array(size * 3);
  for (let i = 0; i < remap.length; i++) {
    const dst = remap[i];
    if (dst >= size) continue;
    for (let j = 0; j < 3; j++) positions[dst*3+j] = xyz[i*3+j];
  }
  const [distant] = draw.length > 3000 ? MeshoptSimplifier.simplify(draw, positions, 3,
    Math.floor(draw.length / 30) * 3, .08, ['ErrorAbsolute', 'Permissive', 'Prune']) : [];
  return { draw, remap, size, positions, distant };
}

if (typeof importScripts === 'function') {
  importScripts('vendor/meshopt_simplifier.js');
  self.onmessage = async ({ data }) => {
    await MeshoptSimplifier.ready;
    const result = reduceStreetMesh(data);
    self.postMessage(result, Object.values(result).filter(ArrayBuffer.isView).map(a => a.buffer));
  };
}
