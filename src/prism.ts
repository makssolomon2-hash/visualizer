import type { Geometry } from './geometry.ts'

const turn = Math.PI * 2

// Each instance is a moving triangular panel of a regular icosahedron.
// Four pairs of vertices close a band. The last inner vertex coincides
// with the next band's first outer vertex, joining strips without a seam.
export function composePrism(mesh: Geometry, width: number, height: number, motion: number,
                             spin: number, throb: number, bass: number, mids: number, kick: number) {
  mesh.profile = 4
  mesh.count = 20
  mesh.sides = 11
  const scale = Math.min(width, height) * (0.416 + 0.005 * throb)
  const pitch = 0.21 + turn * (motion % 112) / 112 + 0.28 * Math.sin(turn * motion / 32)
  const yaw = (0.32 + turn * (motion % 48) / 48 + spin * 0.7) % turn
  const roll = (turn * (motion % 80) / 80 + spin * 0.3) % turn
  const phase = turn * (motion % 16) / 16
  const twist = 0.26 * Math.sin(2 * phase) + 0.31 * mids + 0.07 * kick
  for (let face = 0; face < mesh.count; face++) {
    const i = face * 4
    const wave = 0.5 + 0.5 * Math.sin(phase - turn * face / 5 + Math.floor(face / 5) * 1.4)
    mesh.shape[i] = scale
    mesh.shape[i + 1] = 0.022 + 0.114 * wave + 0.048 * bass + 0.009 * throb + 0.008 * kick
    mesh.shape[i + 2] = pitch
    mesh.shape[i + 3] = yaw
    mesh.placement[i] = width / 2
    mesh.placement[i + 1] = height / 2
    mesh.placement[i + 2] = roll
    mesh.placement[i + 3] = twist + 0.5 * (wave - 0.55)
  }
}

export const prismGLSL = `
vec3 prismRotate(vec3 v, vec3 angles) {
  v.yz = rotation(angles.x) * v.yz;
  v.xz = rotation(angles.y) * v.xz;
  v.xy = rotation(angles.z) * v.xy;
  return v;
}

// Two pentagonal belts at +/-1/sqrt(5), offset by half a sector.
vec3 prismBelt(int index, float pole) {
  float a = (float(index % 5) + 0.25 * (1.0 - pole)) * 1.25663706 - 1.57079633;
  return vec3(2.0 * cos(a), 2.0 * sin(a), pole) * 0.4472135955;
}

vec3 prismPoint(vec4 s, vec4 p, float t, float edge, out float colorMix) {
  int row = gl_InstanceID / 5;
  int sector = gl_InstanceID % 5;
  float pole = row < 2 ? 1.0 : -1.0;
  vec3 a = prismBelt(sector, pole);
  vec3 b = prismBelt(sector + 1, pole);
  vec3 c = (row == 0 || row == 3) ? vec3(0, 0, pole)
    : prismBelt(sector + (row == 2 ? 1 : 0), -pole);
  vec3 center = (a + b + c) / 3.0;
  vec3 normal = normalize(center);
  vec3 angles = vec3(s.zw, p.z);
  vec3 axis = prismRotate(normal, angles);
  float height = length(center) + s.y;
  float facing = axis.z - height / 4.8;
  // Hide the back of the shell to keep the spaces between panels clear.
  if (facing <= 0.0) {
    colorMix = -1.0;
    return vec3(p.xy, 0.0);
  }
  int pair = gl_VertexID / 2;
  int corner = pair % 4;
  vec3 v = (corner == 1 ? b : corner == 2 ? c : a) - center;
  int band = pair / 4;
  int rim = band + (edge > 0.0 ? 1 : 0);
  float radius = rim == 0 ? 0.93 : rim == 1 ? 0.68 : 0.0;
  // Keep the spinning triangle inside its surround. Its extent along
  // the closest side normal is proportional to cos(a) + sqrt(3)|sin(a)|.
  if (rim == 2) {
    float angle = p.w * pole;
    float sn = sin(angle), cs = cos(angle);
    float extent = cs + 1.7320508 * sqrt(sn * sn + 0.0064);
    radius = 0.53 / extent;
    v = v * cs + cross(normal, v) * sn;
  }
  float lift = rim >= 2 ? (0.016 + 0.072 * s.y) * smoothstep(0.0, 0.81, facing) : 0.0;
  // Retract grazing panels to avoid a long flickering line at the silhouette.
  float reveal = smoothstep(0.0, 0.095, facing);
  vec3 q = axis * (height + lift) + prismRotate(v, angles) * (radius * reveal);
  float base = float(row % 2);
  colorMix = band == 1 ? -1.0 : band == 0 ? base : 1.0 - base;
  // Use reciprocal depth for both projection and the z buffer.
  float inv = 1.0 / (4.8 - q.z);
  return vec3(p.xy + q.xy * (4.8 * s.x * inv), -2.0 * q.z * inv);
}
`
