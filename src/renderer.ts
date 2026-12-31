import { FRAME_LIMIT, type Geometry } from './geometry.ts'

const vertex = `#version 300 es
precision highp float;
uniform vec2 viewport;
uniform float sides;
uniform vec4 shape[${FRAME_LIMIT}];
uniform vec4 placement[${FRAME_LIMIT}];
uniform vec3 orange;
uniform vec3 ivory;
flat out vec3 ink;

void main() {
  vec4 s = shape[gl_InstanceID];
  vec4 p = placement[gl_InstanceID];
  // Each pair of vertices is one corner of a hollow polygon. Partial
  // revolutions of a finely subdivided polygon give open, flat-ended arcs.
  float t = float(gl_VertexID / 2) / sides;
  float angle = s.z + s.w * t;
  float radius = (gl_VertexID & 1) == 0 ? s.x : s.y;
  vec2 point = p.xy + radius * vec2(cos(angle), sin(angle));
  gl_Position = vec4((point / viewport * 2.0 - 1.0) * vec2(1.0, -1.0), 0.0, 1.0);
  ink = mix(orange, ivory, p.z);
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
    placement: loc('placement[0]'), orange: loc('orange'), ivory: loc('ivory')
  }
}

export function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', {
    antialias: true, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: false
  })
  if (!gl) throw new Error('WebGL2 is unavailable. Enable graphics acceleration or try another browser.')
  const uniforms = program(gl)
  gl.disable(gl.DITHER)
  gl.clearColor(9 / 255, 9 / 255, 8 / 255, 1)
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
    draw(mesh: Geometry, highs: number, flash: number) {
      gl.clear(gl.COLOR_BUFFER_BIT)
      const glow = Math.min(1, 0.4 * highs + 0.78 * flash)
      const light = 1 + 0.042 * highs + 0.045 * flash
      gl.uniform3f(uniforms.orange,
        (254 - 7 * glow) * light / 255, (164 + 76 * glow) * light / 255, (108 + 124 * glow) * light / 255)
      gl.uniform3f(uniforms.ivory, 247 * light / 255, 240 * light / 255, 232 * light / 255)
      gl.uniform1f(uniforms.sides, mesh.sides)
      gl.uniform4fv(uniforms.shape, mesh.shape, 0, mesh.count * 4)
      gl.uniform4fv(uniforms.placement, mesh.placement, 0, mesh.count * 4)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (mesh.sides + 1) * 2, mesh.count)
    }
  }
}
