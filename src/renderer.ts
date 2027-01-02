import { FRAME_LIMIT, type Geometry } from './geometry.ts'
import { knotGLSL } from './knot.ts'
import { prismGLSL } from './prism.ts'
import { dunesGLSL } from './dunes.ts'
import { kaleidoscopeGLSL } from './kaleidoscope.ts'

const vertex = `#version 300 es
precision highp float;
uniform vec2 viewport;
uniform float sides;
uniform int profile;
uniform vec4 shape[${FRAME_LIMIT}];
uniform vec4 placement[${FRAME_LIMIT}];
uniform vec3 primary;
uniform vec3 secondary;
uniform vec3 background;
flat out vec3 ink;

mat2 rotation(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, s, -s, c);
}

${knotGLSL}
${prismGLSL}
${dunesGLSL}
${kaleidoscopeGLSL}

void main() {
  vec4 s = shape[gl_InstanceID];
  vec4 p = placement[gl_InstanceID];
  // Each pair of vertices is one corner of a hollow polygon. Partial
  // revolutions of a finely subdivided polygon give open, flat-ended arcs.
  float t = float(gl_VertexID / 2) / sides;
  float edge = (gl_VertexID & 1) == 0 ? -1.0 : 1.0;
  vec2 point;
  float depth = 0.0;
  float colorMix = p.z;
  if (profile == 3) {
    vec3 knot = knotPoint(s, p, t, edge);
    point = knot.xy;
    depth = knot.z;
  } else if (profile == 4) {
    vec3 prism = prismPoint(s, p, t, edge, colorMix);
    point = prism.xy;
    depth = prism.z;
  } else if (profile == 5) {
    point = dunesPoint(s, p, t, edge);
  } else if (profile == 6) {
    point = kaleidoscopePoint(s, p, t, edge);
  } else if (profile == 1) {
    // A mirrored pair of traveling waves modulates the shared band spacing.
    float u = (t - 0.5) * s.w;
    float phase = u - s.z;
    float center = p.y + s.x * (sin(phase) + 0.18 * sin(2.0 * u + 0.75 * s.z));
    float span = s.y * (1.0 + 0.36 * cos(u + s.z * 0.5));
    point = vec2(t * viewport.x, center + (p.w + edge * p.x) * span);
  } else {
    float radius = edge < 0.0 ? s.x : s.y;
    float angle = s.z + s.w * t;
    if (profile == 2) {
      // Sample all blades at the same physical radius so the short ones
      // follow the long ones without intersecting as the aperture changes.
      radius = mix(s.y, s.x, t);
      float u = (radius - s.y) / (shape[0].x - s.y);
      angle = s.z + s.w * (1.0 - u) * (1.0 - 0.32 * u)
            + edge * p.w * (0.32 + 0.18 * u);
    }
    point = p.xy + radius * vec2(cos(angle), sin(angle));
  }
  gl_Position = vec4((point / viewport * 2.0 - 1.0) * vec2(1.0, -1.0), depth, 1.0);
  ink = colorMix < 0.0 ? background : mix(primary, secondary, colorMix);
  if (profile == 0) ink = mix(ink, background, p.w);
}`

const fragment = `#version 300 es
precision highp float;
flat in vec3 ink;
out vec4 color;
void main() { color = vec4(ink, 1.0); }
`

function program(gl: WebGL2RenderingContext) {
  const result = gl.createProgram()!
  function attach(kind: number, source: string) {
    const shader = gl.createShader(kind)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(result, shader)
    gl.deleteShader(shader)
    return shader
  }
  const vs = attach(gl.VERTEX_SHADER, vertex)
  const fs = attach(gl.FRAGMENT_SHADER, fragment)
  gl.linkProgram(result)
  if (!gl.getProgramParameter(result, gl.LINK_STATUS)) {
    throw new Error([gl.getProgramInfoLog(result), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].join(' '))
  }
  gl.useProgram(result)
  const loc = (name: string) => gl.getUniformLocation(result, name)
  return {
    viewport: loc('viewport'), sides: loc('sides'), shape: loc('shape[0]'),
    placement: loc('placement[0]'), primary: loc('primary'), secondary: loc('secondary'),
    background: loc('background'), profile: loc('profile')
  }
}

export function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', {
    antialias: true, alpha: false, depth: true, stencil: false, preserveDrawingBuffer: false
  })
  if (!gl) throw new Error('WebGL2 is unavailable. Enable graphics acceleration or try another browser.')
  const uniforms = program(gl)
  gl.disable(gl.DITHER)
  let depth = false
  return {
    resize(w: number, h: number, scale: number) {
      // Cap supersampling on very large displays. All coordinates stay in CSS pixels.
      const ratio = Math.min(canvas.ownerDocument.defaultView?.devicePixelRatio || 1,
        2, Math.sqrt(5_000_000 / (w * h))) * scale
      canvas.width = Math.max(1, Math.round(w * ratio))
      canvas.height = Math.max(1, Math.round(h * ratio))
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(uniforms.viewport, w, h)
    },
    blackout() {
      gl.clearColor(0, 0, 0, 1)
      gl.clear(gl.COLOR_BUFFER_BIT)
    },
    draw(mesh: Geometry, ink: Float32Array, shade: number) {
      const rg = (9 + 246 * shade) / 255
      const blue = (8 + 247 * shade) / 255
      const spatial = mesh.profile === 3 || mesh.profile === 4
      if (spatial !== depth) {
        depth = spatial
        if (depth) gl.enable(gl.DEPTH_TEST)
        else gl.disable(gl.DEPTH_TEST)
      }
      gl.clearColor(rg, rg, blue, 1)
      gl.clear(depth ? gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT : gl.COLOR_BUFFER_BIT)
      gl.uniform3f(uniforms.background, rg, rg, blue)
      gl.uniform3fv(uniforms.primary, ink, 0, 3)
      if (shade > 0.5) gl.uniform3f(uniforms.secondary, 9 / 255, 9 / 255, 8 / 255)
      else gl.uniform3fv(uniforms.secondary, ink, 3, 3)
      gl.uniform1i(uniforms.profile, mesh.profile)
      gl.uniform1f(uniforms.sides, mesh.sides)
      gl.uniform4fv(uniforms.shape, mesh.shape, 0, mesh.count * 4)
      gl.uniform4fv(uniforms.placement, mesh.placement, 0, mesh.count * 4)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (mesh.sides + 1) * 2, mesh.count)
    }
  }
}
