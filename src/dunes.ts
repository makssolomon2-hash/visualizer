import type { Geometry } from './geometry.ts'

const tau = Math.PI * 2
const horizon = 9
const lines = 14

export function composeDunes(mesh: Geometry, width: number, height: number, motion: number,
                             spin: number, throb: number, bass: number, mids: number, kick: number) {
  mesh.profile = 5
  mesh.count = horizon + 1 + lines
  mesh.sides = 256
  const phase = tau * (motion % 160) / 16
  const drift = phase * 0.3 + spin % tau
  const radius = Math.min(height * 0.23, width * 0.31) * (1 + 0.024 * throb + 0.047 * bass + 0.02 * kick)
  const cx = width * (0.5 + 0.075 * Math.sin(drift))
  const cy = height * (0.347 + 0.014 * Math.sin(phase * 0.5))
  const tilt = 0.24 * Math.sin(phase * 0.5) + 0.18 * mids
  // A single orbit, its satellite, and seven slices of the same circular sun.
  for (let i = 0; i < horizon; i++) {
    const j = 4 * i
    const orbit = i === 0
    const moon = i === 1
    const angle = drift * 2 - 0.83
    mesh.placement[j] = moon ? cx + radius * 1.24 * Math.cos(angle) : cx
    mesh.placement[j + 1] = moon ? cy + radius * 1.24 * Math.sin(angle) : cy
    mesh.placement[j + 2] = i < 2 ? 1 : 0
    mesh.placement[j + 3] = i < 2 ? 0 : tilt
    mesh.shape[j] = orbit ? radius * 1.25 : moon ? radius * (0.066 + 0.015 * throb) : radius
    mesh.shape[j + 1] = orbit ? radius * 1.23 : 0
    mesh.shape[j + 2] = i < 3 ? -1 : (i - 3) / 6 + 0.01 + (i - 2) * 0.013
    mesh.shape[j + 3] = i < 2 ? 1 : (i - 2) / 6
  }
  // Project evenly spaced rows through a depth curve. A row is born with
  // zero width at the skyline and only wraps after leaving the bottom edge.
  const travel = (motion / 3) % lines
  for (let i = -1; i < lines; i++) {
    const j = (horizon + 1 + i) * 4
    const z = i < 0 ? 0 : ((i + travel) % lines) / lines
    mesh.placement[j] = Math.min(3.2, Math.max(0.85, width / height * 0.87))
    mesh.placement[j + 1] = height * 0.5
    mesh.placement[j + 2] = i < 0 ? -1 : i & 1
    mesh.placement[j + 3] = z
    mesh.shape[j] = height
    mesh.shape[j + 1] = 0.054 + 0.012 * mids + 0.008 * bass
    mesh.shape[j + 2] = phase + spin % tau
    mesh.shape[j + 3] = (0.009 + 0.047 * z) * (1 + 0.2 * throb + 0.23 * kick)
  }
}

export const dunesGLSL = `
vec2 dunesPoint(vec4 s, vec4 p, float t, float edge) {
  if (gl_InstanceID == 0) {
    float a = t * 6.28318530718;
    return p.xy + (edge < 0.0 ? s.x : s.y) * vec2(cos(a), sin(a));
  }
  if (gl_InstanceID < ${horizon}) {
    float a = mix(asin(s.z), asin(s.w), t);
    return p.xy + rotation(p.w) * (s.x * vec2(edge * cos(a), sin(a)));
  }
  float z = p.w;
  float u = (t - 0.5) * 6.28318530718 * p.x;
  float drift = z * (0.25 + 0.75*z);
  float swell = sin(u + s.z + 2.2*drift) + 0.62*sin(1.71*u - s.z + 3.6*drift)
              + 0.32*cos(3.4*u + s.z - 1.5*drift);
  float depth = 0.23*z + 0.64*z*z;
  float row = 0.018 + depth + s.y * swell;
  if (p.z < 0.0) {
    if (edge > 0.0) row = 0.24;
  } else {
    row += 0.5 * edge * s.w * smoothstep(0.0, 0.07, z);
  }
  return vec2(t * viewport.x, p.y + s.x * row);
}
`
