import common from "./shaders/common.glsl?raw";

type Value = number | readonly number[] | Float32Array | WebGLTexture;

export function program(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const p = gl.createProgram();
  const parts = [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const;
  const shaders = parts.map(([type, source]) => {
    const s = gl.createShader(type);
    if (!s) throw new Error("shader lost");
    gl.shaderSource(
      s,
      `#version 300 es\nprecision highp float;\nprecision highp int;\n${common}${source}`,
    );
    gl.compileShader(s);
    gl.attachShader(p, s);
    return s;
  });
  gl.linkProgram(p);
  let uniforms: Map<string, { at: WebGLUniformLocation; type: number }> | null = null;
  const read = () => {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw new Error(shaders.map((s) => gl.getShaderInfoLog(s)).join("\n"));
    const found = new Map<string, { at: WebGLUniformLocation; type: number }>();
    const count = Number(gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS));
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(p, i);
      const at = info && gl.getUniformLocation(p, info.name);
      if (at) found.set(info.name.replace("[0]", ""), { at, type: info.type });
    }
    return found;
  };
  return {
    ready: () => !parallel || Boolean(gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR)),
    use: (values: Record<string, Value>) => {
      uniforms ??= read();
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

/** A picture to paint on and to read from. */
export function target(
  gl: WebGL2RenderingContext,
  w: number,
  h: number,
  format: number,
  wrap: number = gl.CLAMP_TO_EDGE,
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
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  return {
    texture: content,
    bind,
    free: () => {
      gl.deleteTexture(content);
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
