import type { Geometry } from './geometry.ts'

// Adjacent bands share vertices. The depth test only resolves crossings
// between different parts of the knot, never coplanar layers of the inlay.
const widths = [1.22, 1, 0.63, 0.42, 0.26]
const inks = [-1, 0, -1, 1, -1]

export function composeKnot(mesh: Geometry, width: number, height: number, motion: number,
                            spin: number, throb: number, bass: number, mids: number, kick: number) {
  mesh.profile = 3
  mesh.count = 2 * widths.length - 1
  mesh.sides = 480
  const unit = Math.min(width, height)
  const scale = unit * (0.386 + 0.006 * bass + 0.004 * throb)
  const band = unit * (0.059 + 0.006 * throb + 0.01 * bass + 0.007 * kick)
  const turn = (motion % 64) * Math.PI / 32 + spin % (Math.PI * 2)
  const phase = (motion % 96) * Math.PI / 12
  for (let i = 0; i < mesh.count; i++) {
    const j = 4 * i
    mesh.shape[j] = scale
    mesh.shape[j + 1] = band * (i < widths.length ? widths[i] : -widths[mesh.count - i])
    mesh.shape[j + 2] = turn
    mesh.shape[j + 3] = phase
    mesh.placement[j] = width / 2 + unit * 0.037 * Math.sin(3 * turn)
    mesh.placement[j + 1] = height / 2 + unit * 0.037 * Math.cos(3 * turn)
    mesh.placement[j + 2] = inks[Math.min(i, mesh.count - 1 - i)]
    mesh.placement[j + 3] = mids
  }
}

export const knotGLSL = `
vec3 knotPoint(vec4 s, vec4 p, float t, float edge) {
  float a = t * 6.28318530718;
  float k = 0.30 + 0.034 * sin(s.w) + 0.028 * p.w;
  vec3 center = vec3((1.0-k)*sin(2.0*a) + k*sin(a),
                     k*cos(a) - (1.0-k)*cos(2.0*a), 0.39*sin(3.0*a));
  vec3 tangent = vec3(2.0*(1.0-k)*cos(2.0*a) + k*cos(a),
                      2.0*(1.0-k)*sin(2.0*a) - k*sin(a), 1.17*cos(3.0*a));
  vec3 bend = vec3(-4.0*(1.0-k)*sin(2.0*a) - k*sin(a),
                    4.0*(1.0-k)*cos(2.0*a) - k*cos(a), -3.51*sin(3.0*a));
  float pitch = 0.215 * sin(s.w * 0.75) + 0.04 * p.w;
  float yaw = 0.21 * cos(s.w * 0.5);
  mat2 pitchAxis = rotation(pitch);
  mat2 yawAxis = rotation(yaw);
  center.yz = pitchAxis * center.yz;
  tangent.yz = pitchAxis * tangent.yz;
  bend.yz = pitchAxis * bend.yz;
  center.xz = yawAxis * center.xz;
  tangent.xz = yawAxis * tangent.xz;
  bend.xz = yawAxis * bend.xz;

  // Project the centerline and its derivative together. The normal then
  // produces clean ribbon edges even as the knot tips away from the viewer.
  float zoom = 1.0 / (1.0 + 0.16 * center.z);
  vec2 slope = tangent.xy - 0.16 * zoom * tangent.z * center.xy;
  vec2 normal = normalize(vec2(-slope.y, slope.x));
  // Taper at tight turns so a thick ribbon cannot fold through itself.
  vec2 accel = bend.xy - 0.16 * zoom * bend.z * center.xy;
  float curvature = abs(dot(normal, accel)) / max(0.001, dot(slope, slope));
  float pressure = shape[0].y * curvature / s.x;
  float offset = edge < 0.0 ? s.y : (gl_InstanceID == 8 ? -shape[0].y : shape[gl_InstanceID + 1].y);
  float band = offset * (0.95 + 0.12 * cos(6.0*a - s.w*3.0)) * inversesqrt(1.0 + pressure*pressure);
  vec2 point = zoom * (s.x * center.xy + band * normal);
  return vec3(p.xy + rotation(s.z) * point, center.z);
}
`
