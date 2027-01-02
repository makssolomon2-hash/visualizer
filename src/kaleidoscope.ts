import type { Geometry } from './geometry.ts'

const tau = Math.PI * 2

// A sector has two mirror axes. Each cell has two folded outlines, a
// lozenge between them and an inlay that opens as the lozenge widens.
export function composeKaleidoscope(mesh: Geometry, width: number, height: number, motion: number,
                                   spin: number, throb: number, bass: number, mids: number, kick: number) {
  mesh.profile = 6
  mesh.count = 24
  mesh.sides = 64
  const turn = tau * (motion % 64) / 64 + (spin * 0.46) % tau
  const phase = tau * (motion % 16) / 16
  const unit = Math.min(width, height)
  const size = unit * (1 + 0.013 * throb + 0.039 * bass + 0.009 * kick)
  const weight = 1 + 0.12 * throb + 0.19 * kick + 0.12 * bass
  for (let layer = 0; layer < 6; layer++) {
    const wave = phase - layer * 0.84
    const radius = size * 0.074 * Math.pow(1.746, layer)
    const fold = (0.208 + 0.042 * mids) * Math.sin(wave)
    const pinch = 0.14 * Math.cos(wave)
    const bend = 0.024 * Math.cos(wave) + 0.012 * mids
    const half = radius * 0.042 * weight
    const core = 1 + 0.093 * Math.sin(wave + 0.62)
    const a = radius * (core + fold)
    const b = radius * (core - 0.10 - pinch)
    const c = radius * (core - fold)
    for (let band = 0; band < 4; band++) {
      const j = (layer * 4 + band) * 4
      const inset = band === 1
      const jewel = band >= 2
      const scale = inset ? 0.802 : 1
      mesh.shape[j] = a * scale
      mesh.shape[j + 1] = b * scale
      mesh.shape[j + 2] = c * scale
      mesh.shape[j + 3] = half * (inset ? 0.56 : 1)
      if (jewel) {
        // Fit each jewel inside the moving gap to the previous shell.
        const inner = 16 * (layer - 1)
        const prevA = layer ? mesh.shape[inner] : a * 0.46
        const prevC = layer ? mesh.shape[inner + 2] : c * 0.46
        mesh.shape[j] = 0.5 * (a * 0.802 + prevA)
        mesh.shape[j + 1] = Math.max(0, 0.33 * (a * 0.802 - prevA))
        mesh.shape[j + 2] = 0.5 * (c * 0.802 + prevC)
        mesh.shape[j + 3] = Math.max(0, 0.33 * (c * 0.802 - prevC))
      }
      mesh.placement[j] = width / 2
      mesh.placement[j + 1] = height / 2
      mesh.placement[j + 2] = band === 3 ? -1 : (layer + band) & 1
      mesh.placement[j + 3] = turn + bend + (jewel ? Math.PI / 8 : 0)
    }
  }
}

export const kaleidoscopeGLSL = `
vec2 kaleidoscopePoint(vec4 s, vec4 p, float t, float edge) {
  int index = gl_VertexID / 2;
  int lane = gl_InstanceID % 4;
  float angle = t * 6.28318530718 + p.w;
  float mirror = abs(float(index % 8) - 4.0) * 0.25;
  float radius;
  if (lane < 2) {
    // Fold every four segments so adjacent wedges share their exact seams.
    float valley = mix(s.z, s.x, mirror);
    float ridge = mix(valley, s.y, 1.0 - abs(2.0 * mirror - 1.0));
    radius = ridge + edge * s.w;
  } else {
    // Collapse the connecting vertices to zero width between adjacent gems.
    float span = lane == 2 ? 1.0 : 0.43;
    float halfWidth = span * mix(s.y, s.w, mirror);
    float position = min(mirror, 1.0 - mirror);
    float distanceToAxis = 4.0 * position;
    angle += sign(float(index % 4) - 2.0) * (1.0 - 0.83*span) * 0.09817477
             * (distanceToAxis == 1.0 ? 1.0 : 0.0);
    radius = mix(s.x, s.z, mirror) + edge * halfWidth * max(0.0, 1.0 - distanceToAxis);
  }
  return p.xy + radius * vec2(cos(angle), sin(angle));
}
`
