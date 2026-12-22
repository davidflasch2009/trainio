import type { Mesh } from "./sculpt.ts";
import common from "./shaders/common.glsl?raw";

type Value = number | readonly number[] | Float32Array | WebGLTexture;

/** Compiling takes the driver a while: `make` sets it going, and once that is `ready`, `read` asks
 *  for the inputs. Asked any earlier, the whole page would stand still. */
export function program(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const p = gl.createProgram();
  const shaders: WebGLShader[] = [];
  const uniforms = new Map<string, { at: WebGLUniformLocation; type: number }>();
  return {
    make: () => {
      for (const [type, source] of [
        [gl.VERTEX_SHADER, vertex],
        [gl.FRAGMENT_SHADER, fragment],
      ] as const) {
        const s = gl.createShader(type);
        if (!s) throw new Error("shader lost");
        gl.shaderSource(
          s,
          `#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n${common}${source}`,
        );
        gl.compileShader(s);
        gl.attachShader(p, s);
        shaders.push(s);
      }
      gl.linkProgram(p);
    },
    ready: () => !parallel || Boolean(gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR)),
    read: () => {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS))
        throw new Error(shaders.map((s) => gl.getShaderInfoLog(s)).join("\n"));
      const count = Number(gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS));
      for (let i = 0; i < count; i++) {
        const info = gl.getActiveUniform(p, i);
        const at = info && gl.getUniformLocation(p, info.name);
        if (at) uniforms.set(info.name.replace("[0]", ""), { at, type: info.type });
      }
    },
    use: (values: Record<string, Value>) => {
      gl.useProgram(p);
      let unit = 0;
      for (const [name, value] of Object.entries(values)) {
        const u = uniforms.get(name);
        if (!u) continue;
        if (typeof value === "number") gl.uniform1f(u.at, value);
        else if (value instanceof WebGLTexture) {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, value);
          gl.uniform1i(u.at, unit++);
        } else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.at, value);
        else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.at, value);
        else if (u.type === gl.FLOAT_VEC4) gl.uniform4fv(u.at, value);
        else if (u.type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(u.at, false, value);
        else if (u.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(u.at, false, value);
        else gl.uniform1fv(u.at, value);
      }
    },
  };
}

function texture(gl: WebGL2RenderingContext, small: number, wrap: number) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  for (const [key, value] of [
    [gl.TEXTURE_MIN_FILTER, small],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, wrap],
    [gl.TEXTURE_WRAP_T, wrap],
  ] as const)
    gl.texParameteri(gl.TEXTURE_2D, key, value);
  return t;
}

/** A picture to paint on and to read from, `deep` with a second one of how far everything is. */
export function target(
  gl: WebGL2RenderingContext,
  w: number,
  h: number,
  format: number,
  wrap: number = gl.CLAMP_TO_EDGE,
  deep = false,
) {
  const content = texture(gl, gl.LINEAR, wrap);
  gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
  const frame = gl.createFramebuffer();
  const bind = () => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.viewport(0, 0, w, h);
  };
  bind();
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, content, 0);
  const depth = deep ? texture(gl, gl.NEAREST, wrap) : null;
  if (depth) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  }
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  return {
    texture: content,
    depth: depth ?? content,
    bind,
    free: () => {
      gl.deleteTexture(content);
      gl.deleteTexture(depth);
      gl.deleteFramebuffer(frame);
    },
  };
}

export function picture(gl: WebGL2RenderingContext, from: HTMLCanvasElement) {
  const content = texture(gl, gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from);
  gl.generateMipmap(gl.TEXTURE_2D);
  return content;
}

/** Corners and faces on the card. `renew` brings new corners for the same faces. */
export function shape(gl: WebGL2RenderingContext, { corners, faces }: Mesh, usage: number) {
  const vertices = gl.createVertexArray();
  gl.bindVertexArray(vertices);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, corners, usage);
  for (const [i, [count, type, even, offset]] of (
    [
      [3, gl.FLOAT, false, 0],
      [4, gl.BYTE, true, 12],
      [4, gl.UNSIGNED_BYTE, false, 16],
      [4, gl.UNSIGNED_BYTE, true, 20],
    ] as const
  ).entries()) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, count, type, even, 24, offset);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return {
    renew: (next: ArrayBuffer) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, next, usage);
    },
    draw: () => {
      gl.bindVertexArray(vertices);
      gl.drawElements(gl.TRIANGLES, faces.length, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
    },
  };
}
export type Shape = ReturnType<typeof shape>;
