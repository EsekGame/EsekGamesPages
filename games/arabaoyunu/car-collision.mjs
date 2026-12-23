export function orientedCarContact(a, b, halfWidth = 1.18, halfLength = 2.42) {
  if (![a?.x, a?.z, a?.yaw, b?.x, b?.z, b?.yaw, halfWidth, halfLength].every(Number.isFinite)) return null;

  const forward = (yaw) => ({ x: Math.sin(yaw), z: Math.cos(yaw) });
  const right = (yaw) => ({ x: Math.cos(yaw), z: -Math.sin(yaw) });
  const deltaX = a.x - b.x;
  const deltaZ = a.z - b.z;
  const axes = [forward(a.yaw), right(a.yaw), forward(b.yaw), right(b.yaw)];
  let smallestOverlap = Infinity;
  let normalX = 0;
  let normalZ = 0;

  for (const axis of axes) {
    const aForward = forward(a.yaw);
    const aRight = right(a.yaw);
    const bForward = forward(b.yaw);
    const bRight = right(b.yaw);
    const radiusA = halfLength * Math.abs(axis.x * aForward.x + axis.z * aForward.z)
      + halfWidth * Math.abs(axis.x * aRight.x + axis.z * aRight.z);
    const radiusB = halfLength * Math.abs(axis.x * bForward.x + axis.z * bForward.z)
      + halfWidth * Math.abs(axis.x * bRight.x + axis.z * bRight.z);
    const signedDistance = deltaX * axis.x + deltaZ * axis.z;
    const overlap = radiusA + radiusB - Math.abs(signedDistance);
    if (overlap <= 0) return null;
    if (overlap < smallestOverlap) {
      smallestOverlap = overlap;
      const sign = signedDistance < 0 ? -1 : 1;
      normalX = axis.x * sign;
      normalZ = axis.z * sign;
    }
  }

  return { nx: normalX, nz: normalZ, depth: smallestOverlap };
}
