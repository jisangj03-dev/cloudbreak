// Everything under and in the clouds, drawn by one fragment shader.
// Enemies are painted below the cloud layer, so a closed sky truly hides them.

const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform vec3 uField;      // centre x, centre y, size, all in pixels
uniform float uTime, uOpen, uGlow;
uniform vec2 uSeed, uBeacon;
uniform vec2 uFoes[5], uAllies[5];
uniform vec3 uPins[5];    // x, y, age in seconds
uniform float uFoeN, uAllyN, uPinN;
uniform sampler2D uNoise, uPuffs;

float n(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return texture2D(uNoise, (i+f+.5)/256.).r;
}
float land(vec2 p){
  return n(p)*.55 + n(p*2.1+4.)*.27 + n(p*4.3+9.)*.12 + n(p*9.+2.)*.06;
}
// Two sheets of the same baked cloud, the upper one sparser. Both keep the baked sun direction.
// red: sunlight, green: light from the sky, blue: height.
vec3 lower(vec2 p){ return texture2D(uPuffs, p*.52 + vec2(.006,-.003)*uTime).rgb; }
vec3 upper(vec2 p){ return texture2D(uPuffs, p*.40 + .37 + vec2(.010,-.004)*uTime).rgb; }
// How much cloud is left at this height, from open (0) to shut (1). Thin parts go first.
float cover(float high, float shut){ return smoothstep(0., .13, high - 1.05 + 1.25*pow(shut, 1.6)); }

float diamond(vec2 p, float r){ return (abs(p.x)+abs(p.y)-r)*.7071; }

void main(){
  vec2 px = vec2(gl_FragCoord.x, uRes.y-gl_FragCoord.y);
  vec2 f = (px-uField.xy)/uField.z;    // field coordinates, centred: -.5 to .5
  float soft = 1.5/uField.z;

  // How open the sky is here. Beyond the field it never opens.
  vec2 q = abs(f);
  float edge = pow(q.x*q.x*q.x*q.x + q.y*q.y*q.y*q.y, .25);
  float shut = max(1.-uOpen, smoothstep(.43, .60, edge));
  float part = 1.-.30*uOpen*exp(-dot(f,f)*2.2);
  vec2 cp = f*part;

  // Land: hill shading and contour lines. Not a map of anywhere.
  vec2 lp = f*3.1 + uSeed;
  float h = land(lp);
  vec2 g = vec2(land(lp+vec2(.03,0.))-h, land(lp+vec2(0.,.03))-h)/.03;
  float lit = clamp(.55 + dot(g, vec2(-.75,-.55)), 0., 1.2);
  vec3 col = mix(vec3(.035,.105,.165), vec3(.115,.275,.315), smoothstep(.25,.75,h));
  col *= .45 + .85*lit;
  float c = h*16.;
  float line = abs(fract(c)-.5);
  float w = 16.*length(g)*3.1*soft;
  col = mix(col, vec3(.42,.66,.68), .30*(1.-smoothstep(.0, w*1.6+.01, .5-line)));

  // Friendlies: pale open rings. Enemies: solid red diamonds. Shape and colour both differ.
  for(int i=0;i<5;i++){
    if(float(i) < uAllyN){
      float d = abs(length(f+.5-uAllies[i])-.0135)-.0032;
      col = mix(col, vec3(.02,.07,.11), .7*(1.-smoothstep(0., .008, d)));
      col = mix(col, vec3(.72,.93,1.), 1.-smoothstep(0., soft, d));
    }
    if(float(i) < uFoeN){
      vec2 p = f+.5-uFoes[i];
      float d = diamond(p, .023);
      col += vec3(1.,.22,.08)*.32*exp(-dot(p,p)*900.);
      col = mix(col, vec3(.10,.02,.02), 1.-smoothstep(0., soft*1.5, d-.004));
      col = mix(col, vec3(1.,.27,.13), 1.-smoothstep(0., soft, d));
      col = mix(col, vec3(1.,.86,.72), 1.-smoothstep(0., soft, diamond(p,.007)));
    }
  }

  // Clouds. The lower sheet closes completely; the upper one rides on it and shades it.
  vec2 wp = cp + .02*vec2(n(cp*4.+uTime*.05), n(cp*4.+31.-uTime*.05));
  vec2 sunward = vec2(.76,.65);
  vec3 lo = lower(wp), hi = upper(wp);
  float alpha = cover(lo.b, shut);
  float top = smoothstep(.50, .66, hi.b) * cover(hi.b, shut);
  float shade = smoothstep(.46, .72, upper(wp-sunward*.03).b) * shut;
  float shadow = cover(lower(wp-sunward*.05).b, shut);
  col *= 1.-.6*shadow*(1.-alpha);
  vec3 light = vec3(lo.r*(1.-.62*shade), lo.g*(1.-.22*shade), 0.);
  light = mix(light, hi, top);
  vec3 cl = vec3(.33,.49,.67)*light.g + vec3(1.02,.78,.47)*light.r;
  alpha = max(alpha, top);
  // Pins press a dent in the cloud and send out one ripple.
  for(int i=0;i<5;i++) if(float(i) < uPinN){
    float d = length(f+.5-uPins[i].xy), a = uPins[i].z;
    cl = mix(cl, vec3(.17,.30,.46), .6*exp(-d*d*1300.));
    float r = a*.22;
    cl *= 1.-.16*exp(-pow((d-r)*42.,2.))*max(0.,1.-a*1.5);
  }
  // A thin rim where the cloud breaks.
  cl = mix(cl, vec3(1.,.93,.80), .5*(1.-smoothstep(.3,1.,alpha)));
  // Haze outside the field keeps the words there readable.
  cl = mix(cl, vec3(.93,.94,.94), .42*smoothstep(.54, .72, edge));
  col = mix(col, cl, alpha);

  // The beacon shines through any weather, so there is always one fixed point.
  float b = length(f+.5-uBeacon);
  float ring = 1.-smoothstep(0., .0022+soft, abs(b-.020-.004*sin(uTime*2.4))-.0014);
  col = mix(col, vec3(.98,.68,.12), uGlow*(.55*exp(-b*b*1500.)+ring));
  col = mix(col, vec3(.35,.17,.0), uGlow*(1.-smoothstep(0.,soft,b-.0055)));

  gl_FragColor = vec4(col, 1.);
}`;

// Baked once by scripts/bake-clouds.html.
const clouds = new Image();
clouds.src = new URL('../clouds.webp', import.meta.url).href;

export function createSky(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const loc = {};
  let budget = 1920 * 1080;

  function setup() {
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, FRAG],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        throw new Error(gl.getShaderInfoLog(shader));
      }
      gl.attachShader(program, shader);
    }
    gl.bindAttribLocation(program, 0, 'a');
    gl.linkProgram(program);
    gl.useProgram(program);
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) ?? 0;
    for (let i = 0; i < count; i++) {
      const name = gl.getActiveUniform(program, i).name.replace('[0]', '');
      loc[name] = gl.getUniformLocation(program, name);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const noise = new Uint8Array(256 * 256);
    let s = 9;
    for (let i = 0; i < noise.length; i++) {
      s = (Math.imul(s, 1103515245) + 12345) >>> 0;
      noise[i] = s >>> 24;
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([150, 220, 200]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.uniform1i(loc.uPuffs, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 256, 256, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, noise);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    if (clouds.complete) showClouds();
  }
  function showClouds() {
    if (!clouds.naturalWidth) return; // no picture: plain grey cloud, still playable
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, clouds);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.activeTexture(gl.TEXTURE0);
  }
  setup();
  clouds.addEventListener('load', showClouds);
  // A booth screen may sleep or swap GPUs overnight; come back by ourselves.
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', setup);

  const flat = (list, size) => {
    const out = new Float32Array(5 * size);
    list.slice(0, 5).forEach((p, i) => out.set(size === 3 ? [p.x, p.y, p.age] : [p.x, p.y], i * size));
    return out;
  };

  return {
    /** Fewer pixels when the machine cannot keep up. Clouds are soft; it hardly shows. */
    slower() {
      budget = Math.max(480 * 270, budget * 0.75);
      return budget;
    },
    draw(view, scene) {
      const scale = Math.min(1, Math.sqrt(budget / (view.w * view.h)));
      const w = Math.round(view.w * scale);
      const h = Math.round(view.h * scale);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(loc.uRes, w, h);
      gl.uniform3f(loc.uField, view.x * scale, view.y * scale, view.size * scale);
      gl.uniform1f(loc.uTime, scene.time);
      gl.uniform1f(loc.uOpen, scene.open);
      gl.uniform1f(loc.uGlow, scene.glow);
      gl.uniform2f(loc.uSeed, scene.seed[0], scene.seed[1]);
      gl.uniform2f(loc.uBeacon, scene.beacon.x, scene.beacon.y);
      gl.uniform2fv(loc.uFoes, flat(scene.foes, 2));
      gl.uniform2fv(loc.uAllies, flat(scene.allies, 2));
      gl.uniform3fv(loc.uPins, flat(scene.pins, 3));
      gl.uniform1f(loc.uFoeN, scene.foes.length);
      gl.uniform1f(loc.uAllyN, scene.allies.length);
      gl.uniform1f(loc.uPinN, scene.pins.length);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
