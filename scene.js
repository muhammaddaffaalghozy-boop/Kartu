// Adegan 3D buket bunga, WebGL2 murni (tanpa pustaka luar)
function buatAdegan(canvas, opsi = {}) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) return null;

  /* ---------- Matematika ---------- */
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mulS = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(...a) || 1; return mulS(a, 1 / l); };
  const mix = (a, b, t) => a + (b - a) * t;
  const mixV = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  let seed = 7;
  const acak = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const I = () => [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
  const M = (...ms) => ms.reduce((a, b) => {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  });
  const T = (x, y, z) => [1,0,0,0, 0,1,0,0, 0,0,1,0, x,y,z,1];
  const S = (s) => [s,0,0,0, 0,s,0,0, 0,0,s,0, 0,0,0,1];
  const RX = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1]; };
  const RY = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]; };
  const RZ = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c,s,0,0, -s,c,0,0, 0,0,1,0, 0,0,0,1]; };
  // Matriks yang mengarahkan sumbu +Y ke arah d
  const arah = (p, d) => {
    const y = norm(d);
    const x = norm(cross(y, Math.abs(y[2]) > 0.95 ? [1, 0, 0] : [0, 0, 1]));
    const z = cross(x, y);
    return [...x, 0, ...y, 0, ...z, 0, ...p, 1];
  };
  const titik = (m, p, w = 1) => [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r] * w);
  const perspektif = (fov, asp, n, f) => {
    const t = 1 / Math.tan(fov / 2);
    return [t / asp,0,0,0, 0,t,0,0, 0,0,(f + n) / (n - f),-1, 0,0,(2 * f * n) / (n - f),0];
  };
  const ortho = (h, n, f) => [1/h,0,0,0, 0,1/h,0,0, 0,0,-2/(f - n),0, 0,0,-(f + n)/(f - n),1];
  const lihat = (mata, sasaran) => {
    const z = norm(sub(mata, sasaran)), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
    return [x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0, -dot(x, mata),-dot(y, mata),-dot(z, mata),1];
  };

  /* ---------- Geometri ---------- */
  // Permukaan parametrik: f(u,v) -> posisi, warna(u,v) -> rgb
  function permukaan(nu, nv, f, warna) {
    const v = [], i = [], e = 0.002;
    for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) {
      const u = a / nu, t = b / nv;
      const tu = clamp(u, e, 1 - e), tv = clamp(t, e * 4, 1 - e * 4);
      const du = sub(f(tu + e, tv), f(tu - e, tv)), dv = sub(f(tu, tv + e), f(tu, tv - e));
      const c = typeof warna === "function" ? warna(u, t) : warna;
      v.push(...f(u, t), ...norm(cross(du, dv)), ...c, u, t);
    }
    for (let b = 0; b < nv; b++) for (let a = 0; a < nu; a++) {
      const p = b * (nu + 1) + a, q = p + nu + 1;
      i.push(p, p + 1, q, p + 1, q + 1, q);
    }
    return { v, i };
  }
  const bezier = (p0, p1, p2, t) => mixV(mixV(p0, p1, t), mixV(p1, p2, t), t);
  const tabung = (p0, p1, p2, r, warna, seg = 22) => permukaan(8, seg, (u, t) => {
    const c = bezier(p0, p1, p2, t);
    const d = norm(sub(bezier(p0, p1, p2, Math.min(1, t + 0.01)), bezier(p0, p1, p2, Math.max(0, t - 0.01))));
    const x = norm(cross(d, [0, 0, 1])), z = cross(x, d), a = u * Math.PI * 2;
    return add(c, add(mulS(x, Math.cos(a) * r), mulS(z, Math.sin(a) * r)));
  }, warna);
  const bola = (r, warna, sx = 1, sy = 1, sz = 1) => permukaan(18, 12, (u, v) => {
    const a = u * Math.PI * 2, b = (v - 0.5) * Math.PI;
    return [Math.cos(a) * Math.cos(b) * r * sx, Math.sin(b) * r * sy, -Math.sin(a) * Math.cos(b) * r * sz];
  }, warna);
  const cincin = (R, r, warna) => permukaan(48, 10, (u, v) => {
    const a = u * Math.PI * 2, b = v * Math.PI * 2;
    return [(R + r * Math.cos(b)) * Math.cos(a), (R + r * Math.cos(b)) * Math.sin(a), r * Math.sin(b)];
  }, warna);
  function gabung(wadah, g, m = I()) {
    const awal = wadah.v.length / 11;
    for (let k = 0; k < g.v.length; k += 11) {
      const p = titik(m, g.v.slice(k, k + 3)), n = norm(titik(m, g.v.slice(k + 3, k + 6), 0));
      wadah.v.push(...p, ...n, ...g.v.slice(k + 6, k + 11));
    }
    for (const n of g.i) wadah.i.push(n + awal);
  }

  /* ---------- Shader ---------- */
  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [jenis, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(jenis);
      gl.shaderSource(s, "#version 300 es\nprecision highp float;\n" + src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    ["aP", "aN", "aC", "aU"].forEach((n, k) => gl.bindAttribLocation(p, k, n));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let k = 0; k < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); k++) {
      const n = gl.getActiveUniform(p, k).name;
      u[n] = gl.getUniformLocation(p, n);
    }
    return { p, u };
  };

  const utama = program(`
    in vec3 aP, aN, aC; in vec2 aU;
    uniform mat4 uM, uVP, uL;
    out vec3 vP, vN, vC; out vec2 vU; out vec4 vL;
    void main(){
      vec4 w = uM * vec4(aP,1.);
      vP = w.xyz; vN = mat3(uM) * aN; vC = aC; vU = aU; vL = uL * w;
      gl_Position = uVP * w;
    }`, `
    in vec3 vP, vN, vC; in vec2 vU; in vec4 vL;
    uniform vec3 uMata, uArah; uniform int uJenis; uniform highp sampler2DShadow uBayang;
    out vec4 o;
    float acak(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
    float derau(vec2 p){
      vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
      return mix(mix(acak(i), acak(i+vec2(1,0)), f.x), mix(acak(i+vec2(0,1)), acak(i+1.), f.x), f.y);
    }
    void main(){
      vec3 N = normalize(vN), V = normalize(uMata - vP);
      if (dot(N,V) < 0.) N = -N;
      vec3 c = vC; float kilap = .08, tajam = 14.;
      float x = vU.x*2.-1.;
      if (uJenis == 1) {            // kelopak: serat halus
        c *= .95 + .09*derau(vec2(vU.x*46., vU.y*5.));
        kilap = .10; tajam = 9.;
      } else if (uJenis == 2) {     // daun: tulang dan urat
        float tengah = smoothstep(.075,.0,abs(x));
        float urat = smoothstep(.16,.0,abs(fract(vU.y*7. - abs(x)*2.2)-.5)-.0) * smoothstep(.95,.2,abs(x));
        c = mix(c, c*1.65 + .05, max(tengah*.8, urat*.35));
        c *= .92 + .16*derau(vU*vec2(18.,34.));
        kilap = .22; tajam = 24.;
      } else if (uJenis == 3) {     // kertas
        c *= .90 + .13*derau(vP.xy*38. + vP.z*17.) + .07*derau(vP.xy*vec2(140.,9.));
        kilap = .03;
      } else if (uJenis == 4) {     // keramik
        float b = step(.86, derau(vP.xy*46. + vP.z*31.));
        c = mix(c, c*.55, b*.5); kilap = .42; tajam = 60.;
      } else if (uJenis == 5) { kilap = .55; tajam = 18.; }   // satin
      else if (uJenis == 6) { kilap = 1.1; tajam = 42.; }     // emas

      vec3 q = vL.xyz / vL.w * .5 + .5;
      float terang = 0.;
      float bias = .0022 + .006*(1.-max(dot(N,uArah),0.));
      if (q.x>0. && q.x<1. && q.y>0. && q.y<1.) {
        for (int i=-1;i<=1;i++) for (int j=-1;j<=1;j++)
          terang += texture(uBayang, vec3(q.xy + vec2(i,j)*1.4/2048., q.z - bias));
        terang /= 9.;
      } else terang = 1.;

      if (uJenis == 7) {            // lantai: hanya bayangan lembut
        float pudar = smoothstep(4.5, .5, length(vP.xz));
        float ao = smoothstep(1.1, .3, length(vP.xz));
        float a = ((1.-terang)*.28 + ao*.22) * pudar;
        o = vec4(vec3(.30,.16,.14)*a, a); return;
      }

      float d = max(dot(N,uArah), 0.);
      vec3 amb = mix(vec3(.46,.37,.34), vec3(.68,.66,.69), N.y*.5+.5);
      float isi = max(dot(N, normalize(vec3(-.8,.1,.5))), 0.);
      vec3 warna = c * (amb*.92 + vec3(1.,.94,.86)*d*(.28+.72*terang)*.58 + vec3(.75,.8,1.)*isi*.16);
      if (uJenis == 1) warna += c * pow(max(dot(-N,uArah),0.),1.) * .18;   // cahaya tembus
      if (uJenis == 1) warna += c * .14 * smoothstep(.72, .95, min(c.r, c.g));
      vec3 H = normalize(uArah + V);
      warna += (uJenis==6 ? c : vec3(1.,.96,.92)) * pow(max(dot(N,H),0.), tajam) * kilap * terang;
      warna += vec3(1.,.9,.85) * pow(1.-max(dot(N,V),0.), 3.) * .07;
      warna = mix(warna, .82 + .18*(1.-exp(-(warna-.82)/.18)), step(vec3(.82), warna));
      o = vec4(warna, 1.);
    }`);

  const bayang = program(`
    in vec3 aP; uniform mat4 uM, uL;
    void main(){ gl_Position = uL * uM * vec4(aP,1.); }`, `void main(){}`);

  const mesh = (g, jenis, m = I(), jatuhkan = true) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(g.v), gl.STATIC_DRAW);
    [[3, 0], [3, 3], [3, 6], [2, 9]].forEach(([n, awal], k) => {
      gl.enableVertexAttribArray(k);
      gl.vertexAttribPointer(k, n, gl.FLOAT, false, 44, awal * 4);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(g.i), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, n: g.i.length, jenis, m, jatuhkan };
  };

  /* ---------- Bentuk bunga dan daun ---------- */
  // Kelopak = irisan permukaan putar, sehingga melengkung alami
  const kelopak = ({ R, H, A, bibir = 0, runcing = false, dasar, ujung }) => permukaan(20, 22, (u, v) => {
    const x = u * 2 - 1;
    let lebar, rho;
    if (runcing) {
      lebar = Math.pow(Math.sin(Math.PI * clamp(0.1 + v * 0.9)), 0.62);
      rho = 0.035 + R * Math.pow(Math.sin(Math.PI * (0.03 + 0.73 * v)), 0.75);
    } else {
      lebar = v < 0.7 ? 0.25 + 0.75 * Math.pow(Math.sin((v / 0.7) * Math.PI / 2), 0.8)
                      : Math.sqrt(1 - 0.8 * Math.pow((v - 0.7) / 0.3, 2));
      rho = 0.035 + R * Math.pow(Math.sin(v * Math.PI / 2), 0.7) + bibir * Math.pow(v, 4) * (1 + 0.3 * x * x);
    }
    const th = x * A * lebar;
    rho *= 1 + 0.025 * Math.sin(x * 9) * v * v;
    const y = H * v * (runcing ? 1 : 1 - 0.13 * x * x * v * v) - bibir * 0.55 * Math.pow(v, 5);
    return [rho * Math.sin(th), y, rho * Math.cos(th)];
  }, (u, v) => {
    const tepi = Math.pow(Math.abs(u * 2 - 1), 6) * 0.25 + Math.pow(v, 8) * 0.35;
    return mixV(mixV(dasar, ujung, smooth(v * 1.3)), [1, 1, 1], tepi * 0.14);
  });

  const daun = (L, W, warna, gerigi = 0, lengkung = 0.3) => permukaan(14, 44, (u, v) => {
    const x = u * 2 - 1;
    const w = W * Math.pow(Math.sin(Math.PI * Math.min(0.999, v * 0.96 + 0.01)), 0.75) * (1 - 0.35 * v * v)
      * (1 - gerigi * (((v * 14) % 1)) * smooth(Math.abs(x) * 2 - 1));
    return [x * w, v * L, Math.abs(x) * w * 0.38 - lengkung * L * v * v];
  }, warna);

  /* ---------- Susun adegan ---------- */
  const diam = { daun: { v: [], i: [] }, kertas: { v: [], i: [] }, keramik: { v: [], i: [] }, satin: { v: [], i: [] }, emas: { v: [], i: [] }, polos: { v: [], i: [] } };
  const hijauTangkai = hex("#41602f");

  const bunga = [
    ["tulip", [-0.80, 2.50, -0.20]], ["mawar", [-0.28, 2.90, -0.30]], ["tulip", [0.34, 2.93, -0.28]], ["mawar", [0.82, 2.48, -0.14]],
    ["mawar", [-0.52, 2.13, 0.34]], ["tulip", [-0.05, 2.43, 0.20]], ["mawar", [0.50, 2.08, 0.38]], ["tulip", [0.00, 1.80, 0.62]]
  ].map(([jenis, p], k) => {
    const d = norm([p[0] * 0.55, 1, p[2] * 0.5 + (jenis === "mawar" ? 0.62 : 0.22)]);
    const m = M(arah(sub(p, mulS(d, 0.14)), d), S(jenis === "mawar" ? 1.04 : 0.98), RY(acak() * 6));
    const pangkal = sub(p, mulS(d, 0.17));
    gabung(diam.polos, tabung([(k % 4 - 1.5) * 0.11, -1.15, (k % 2 - 0.5) * 0.22], [p[0] * 0.08, 0.95, p[2] * 0.1], pangkal, 0.026, hijauTangkai, 30));
    gabung(diam.polos, bola(0.062, hijauTangkai, 1, 1.25, 1), arah(add(pangkal, mulS(d, 0.02)), d));
    for (let s = 0; s < (jenis === "mawar" ? 5 : 0); s++)
      gabung(diam.daun, daun(0.28, 0.05, hex("#4c7236"), 0, -0.1), M(arah(add(pangkal, mulS(d, 0.02)), d), RY(s * 1.257), RX(1.55)));
    return { jenis, p, m, urut: [5, 1, 3, 6, 0, 7, 2, 4].indexOf(k), kelopak: [] };
  });

  const merahGelap = hex("#6e0618"), merah = hex("#c8102e");
  const lapisMawar = [
    { n: 3, R: 0.085, H: 0.33, A: 2.1, miring: -0.04, geser: 0, dasar: hex("#4c0310"), ujung: hex("#a90b26") },
    { n: 4, R: 0.150, H: 0.37, A: 1.25, miring: 0.02, geser: 0.6, dasar: merahGelap, ujung: hex("#b90d29") },
    { n: 5, R: 0.215, H: 0.37, A: 0.92, bibir: 0.05, miring: 0.14, geser: 0.2, dasar: merahGelap, ujung: merah },
    { n: 5, R: 0.260, H: 0.34, A: 0.90, bibir: 0.11, miring: 0.42, geser: 0.85, dasar: merahGelap, ujung: hex("#d11733") }
  ];
  const lapisTulip = [
    { n: 3, R: 0.185, H: 0.55, A: 1.22, miring: 0.0, geser: 0, runcing: true, dasar: hex("#dfe6c4"), ujung: hex("#fbf7ee") },
    { n: 3, R: 0.225, H: 0.54, A: 1.08, miring: 0.1, geser: 1.047, runcing: true, dasar: hex("#d8e2bb"), ujung: hex("#fffdf6") }
  ];
  const bentuk = { mawar: lapisMawar.map((l) => ({ ...l, g: mesh(kelopak(l), 1) })), tulip: lapisTulip.map((l) => ({ ...l, g: mesh(kelopak(l), 1) })) };
  for (const b of bunga)
    bentuk[b.jenis].forEach((l, li) => {
      for (let k = 0; k < l.n; k++)
        b.kelopak.push({ l, sudut: l.geser + (k / l.n) * Math.PI * 2 + (acak() - 0.5) * 0.18, goyah: (acak() - 0.5) * 0.07, li });
    });

  // Daun mawar bergerigi di sekeliling buket
  const hijau = [hex("#2f5a2b"), hex("#3d6b30"), hex("#4a7a3a")];
  [[-0.62,1.72,0.34,-1.1,0.35,0.6],[0.66,1.74,0.32,1.1,0.4,0.6],[-0.86,2.05,0.02,-1,0.55,0.25],[0.9,2.02,0.04,1,0.5,0.25],
   [-0.3,1.62,0.48,-0.75,0.15,0.75],[0.36,1.6,0.5,0.85,0.2,0.7],[-0.5,2.5,-0.34,-0.8,1,0],[0.55,2.55,-0.36,0.7,1,0],
   [0.02,2.7,-0.45,0.05,1,-0.1],[-0.92,1.75,-0.12,-1,0.1,0.2],[0.95,1.72,-0.1,1,0.15,0.2],[-0.18,2.0,0.3,-0.6,0.6,0.5],[0.22,2.02,0.3,0.6,0.55,0.5]]
    .forEach(([x, y, z, dx, dy, dz], k) => {
      const d = norm([dx, dy, dz]), p = [x - d[0] * 0.2, y - d[1] * 0.2, z - d[2] * 0.2];
      gabung(diam.daun, daun(0.62, 0.19, hijau[k % 3], 0.14), M(arah(p, d), RY((acak() - 0.5) * 0.8)));
      gabung(diam.polos, tabung([0, 1.0, 0], [p[0] * 0.3, 1.35, p[2] * 0.3], p, 0.012, hijauTangkai, 12));
    });
  // Daun tulip panjang
  [[-0.5,0.75,-0.05,0.52],[0.52,0.72,-0.05,-0.54],[-0.22,0.9,-0.3,0.2],[0.26,0.9,-0.3,-0.25]].forEach(([x, , z, rz]) => {
    gabung(diam.daun, daun(1.95, 0.17, hex("#47704a"), 0, 0.14), M(T(x * 0.5, 1.05, z), RZ(rz)));
  });
  // Eucalyptus
  [[-1.12,3.02,-0.3],[1.1,3.0,-0.3],[-0.66,3.38,-0.45],[0.68,3.42,-0.45]].forEach((ujung, k) => {
    const p0 = [0, 1.1, -0.2], p1 = [ujung[0] * 0.35, 2.3, -0.35];
    gabung(diam.polos, tabung(p0, p1, ujung, 0.011, hex("#77775a"), 26));
    for (let j = 0; j < 9; j++) {
      const t = 0.5 + j * 0.062, p = bezier(p0, p1, ujung, t), sisi = j % 2 ? 1 : -1;
      const r = 0.125 - j * 0.007;
      gabung(diam.daun, bola(r, k % 2 ? hex("#93b09b") : hex("#86a692"), 1, 1.12, 0.09),
        M(T(p[0] + sisi * r * 0.9, p[1], p[2]), RY(sisi * 0.5 + acak() * 0.4), RZ(sisi * -0.5)));
    }
  });

  // Kertas pembungkus: depan rendah, belakang tinggi
  const bungkus = (skala, naik, gelombang, warna, fase) => permukaan(120, 24, (u, v) => {
    const th = (u - 0.5) * Math.PI * 2;
    const atas = 1.92 - 0.46 * Math.cos(th) + naik + Math.sin(th * 8 + fase) * gelombang + Math.sin(th * 3 + fase) * 0.05;
    const y = mix(0.55, atas, v);
    const r = (0.2 + 0.98 * Math.pow(v, 0.85)) * skala * (1 + 0.035 * Math.sin(th * 11 + fase) * v);
    return [Math.sin(th) * r, y, Math.cos(th) * r * (Math.cos(th) > 0 ? 0.62 : 0.55)];
  }, warna);
  gabung(diam.kertas, bungkus(1, 0, 0.05, (u, v) => (v > 0.965 ? hex("#dcb67f") : hex("#b08255")), 0.4));
  gabung(diam.kertas, bungkus(0.93, 0.1, 0.07, hex("#f6eee6"), 2.1));

  // Pita satin
  const pita = hex("#a61c3c"), zPita = 0.27;
  const lembar = (p0, p1, p2, lebar, warna = pita) => permukaan(6, 30, (u, t) => {
    const c = bezier(p0, p1, p2, t);
    const d = norm(sub(bezier(p0, p1, p2, Math.min(1, t + 0.02)), bezier(p0, p1, p2, Math.max(0, t - 0.02))));
    const s = norm(cross([0, 0, 1], d));
    const w = lebar * (u - 0.5);
    return add(add(c, mulS(s, w)), [0, 0, 0.035 * Math.sin(u * Math.PI)]);
  }, warna);
  gabung(diam.satin, permukaan(60, 4, (u, v) => {
    const a = u * Math.PI * 2, r = 0.29 + 0.012 * Math.sin(v * Math.PI);
    return [Math.sin(a) * r, 0.74 + v * 0.17, Math.cos(a) * r * 0.66 + 0.02];
  }, pita));
  for (const s of [-1, 1]) {
    gabung(diam.satin, lembar([0, 0.84, zPita], [s * 0.55, 1.22, zPita + 0.05], [s * 0.56, 0.9, zPita], 0.15));
    gabung(diam.satin, lembar([s * 0.56, 0.9, zPita], [s * 0.54, 0.66, zPita + 0.02], [0, 0.82, zPita + 0.02], 0.15));
    gabung(diam.satin, lembar([0, 0.8, zPita], [s * 0.28, 0.55, zPita + 0.3], [s * 0.5, 0.2, zPita + 0.3], 0.14));
  }
  gabung(diam.satin, bola(0.1, pita, 1, 1.1, 0.8), T(0, 0.83, zPita + 0.04));

  // Vas keramik
  const krem = hex("#e9e2da");
  const putar = (profil, warna) => permukaan(96, 20, (u, v) => {
    const [r, y] = profil(v), a = u * Math.PI * 2;
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  }, warna);
  gabung(diam.keramik, putar((v) => [0.36 + 0.15 * Math.pow(v, 0.7) + 0.025 * Math.sin(v * Math.PI), mix(-1.45, -0.22, v)], krem));
  gabung(diam.keramik, putar((v) => [mix(0.45, 0.37, v), mix(-0.22, -0.75, v)], hex("#b9b0a8")));
  gabung(diam.keramik, cincin(0.48, 0.034, krem), M(T(0, -0.22, 0), RX(Math.PI / 2)));
  gabung(diam.keramik, putar((v) => [0.36 * v, -1.45], krem));
  gabung(diam.emas, cincin(0.41, 0.014, hex("#d6ab55")), M(T(0, -1.3, 0), RX(Math.PI / 2)));

  // Kartu gantung di depan vas
  const zK = 0.68;
  const kartu3d = permukaan(30, 40, (u, v) => {
    const w = 0.66, h = 0.84, r = 0.07;
    const y = (v - 0.5) * h;
    const dy = Math.max(0, Math.abs(y) - (h / 2 - r));
    const setengah = w / 2 - r + Math.sqrt(Math.max(0, r * r - dy * dy));
    return [(u * 2 - 1) * setengah, y, 0];
  }, hex("#fff8ef"));
  const hati = permukaan(40, 8, (u, v) => {
    const t = u * Math.PI * 2, s = v * 0.0085;
    return [16 * Math.pow(Math.sin(t), 3) * s, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * s, (1 - v * v) * 0.035];
  }, hex("#c0183a"));
  const tengahKartu = [0.02, 0.03, zK];
  const mKartu = M(T(...tengahKartu), RZ(-0.035));
  gabung(diam.polos, kartu3d, mKartu);
  gabung(diam.satin, hati, M(mKartu, T(0, -0.04, 0.012)));
  gabung(diam.emas, cincin(0.05, 0.014, hex("#d6ab55")), M(mKartu, T(0, 0.33, 0.012)));
  gabung(diam.emas, tabung([0, 0.8, zPita + 0.08], [0.08, 0.6, zK + 0.12], titik(mKartu, [0, 0.33, 0.02]), 0.006, hex("#d6ab55")));

  const lantai = permukaan(2, 2, (u, v) => [(u - 0.5) * 10, -1.47, (0.5 - v) * 10], [1, 1, 1]);

  const statis = [
    mesh(diam.daun, 2), mesh(diam.kertas, 3), mesh(diam.keramik, 4), mesh(diam.satin, 5),
    mesh(diam.emas, 6), mesh(diam.polos, 0), mesh(lantai, 7, I(), false)
  ];

  // Kelopak yang berjatuhan
  const serpih = [
    mesh(kelopak({ R: 0.2, H: 0.17, A: 0.55, dasar: merahGelap, ujung: merah }), 1),
    mesh(kelopak({ R: 0.2, H: 0.18, A: 0.5, dasar: hex("#e6e6d0"), ujung: hex("#fffdf6") }), 1)
  ];
  const gugur = Array.from({ length: 26 }, (_, k) => ({
    x: (acak() - 0.5) * 3, z: (acak() - 0.3) * 1.6, fase: acak(), laju: 0.05 + acak() * 0.05, putar: 0.5 + acak() * 1.5, g: serpih[k % 2]
  }));

  /* ---------- Bayangan ---------- */
  const UK = 2048;
  const tekstur = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tekstur);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, UK, UK);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tekstur, 0);
  const arahCahaya = norm([0.45, 0.75, 0.62]);
  const matCahaya = M(ortho(2.9, 0.1, 14), lihat(add([0, 0.9, 0], mulS(arahCahaya, 7)), [0, 0.9, 0]));

  /* ---------- Kamera dan waktu ---------- */
  let mulai = null, fokus = false, zoom = 0, yaw = 0, yawTuju = 0, seret = null;
  let skala = 1, hitung = 0, total = 0, lalu = performance.now();
  canvas.addEventListener("pointerdown", (e) => { seret = { x: e.clientX, y: yawTuju }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => { if (seret) yawTuju = clamp(seret.y - (e.clientX - seret.x) * 0.006, -0.8, 0.8); });
  for (const n of ["pointerup", "pointercancel"]) canvas.addEventListener(n, () => (seret = null));

  function ukuran() {
    // Setajam layar perangkat, dibatasi setara 4K
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, Math.sqrt((3840 * 2160) / Math.max(1, w * h))) * skala;
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
    return w / Math.max(1, h);
  }

  function gambar(prog, daftar) {
    for (const [o, m] of daftar) {
      gl.uniformMatrix4fv(prog.u.uM, false, m);
      if (prog === utama) gl.uniform1i(prog.u.uJenis, o.jenis);
      gl.bindVertexArray(o.vao);
      gl.drawElements(gl.TRIANGLES, o.n, gl.UNSIGNED_INT, 0);
    }
  }

  function bingkai(kini) {
    const dt = Math.min(100, kini - lalu); lalu = kini;
    // Turunkan atau naikkan resolusi mengikuti kemampuan perangkat
    if (!opsi.penuh && !document.hidden) {
      total += dt;
      if (++hitung === 45) {
        const rata = total / hitung;
        if (rata > 22 && skala > 0.45) skala *= 0.85;
        else if (rata < 17.5 && skala < 1) skala = Math.min(1, skala * 1.07);
        hitung = 0; total = 0;
      }
    }
    const asp = ukuran();
    const t = mulai === null ? 0 : (kini - mulai) / 1000;
    const k = 1 - Math.exp(-dt / 260);
    yaw += (yawTuju - yaw) * k;
    zoom += ((fokus ? 1 : 0) - zoom) * (1 - Math.exp(-dt / 600));

    const fov = 0.6, tg = Math.tan(fov / 2);
    const jauh = Math.max(5.6 / (2 * tg), 2.75 / (2 * tg * asp));
    const dekat = Math.max(1.3 / (2 * tg), 0.84 / (2 * tg * asp));
    const buka = smooth(t / 5);
    const jarak = mix(mix(jauh * 1.14, jauh, buka), dekat + zK, zoom);
    const sasaran = mixV([0, 0.95, 0], tengahKartu, zoom);
    const sudut = (yaw + (mulai === null ? Math.sin(kini / 2600) * 0.12 : (1 - buka) * -0.45 + Math.sin(kini / 3400) * 0.07)) * (1 - zoom);
    const mata = add(sasaran, [Math.sin(sudut) * jarak, jarak * 0.13 * (1 - zoom), Math.cos(sudut) * jarak]);
    const vp = M(perspektif(fov, asp, 0.1, 80), lihat(mata, sasaran));

    const daftar = statis.map((o) => [o, o.m]);
    for (const b of bunga) {
      const mekar = mulai === null ? 0 : smooth((t - 0.4 - b.urut * 0.42) / 1.6);
      const goyang = M(T(Math.sin(kini / 1700 + b.urut) * 0.008, 0, 0));
      const dasar = M(goyang, b.m, S(mix(0.86, 1, mekar)));
      for (const p of b.kelopak) {
        const tutup = b.jenis === "mawar" ? [-0.06, -0.17, -0.31, -0.5][p.li] : [-0.1, -0.08][p.li];
        const miring = mix(tutup, p.l.miring + p.goyah, mekar);
        daftar.push([p.l.g, M(dasar, RY(p.sudut), RX(miring))]);
      }
    }
    if (mulai !== null && !opsi.tenang) {
      const muncul = smooth((t - 2) / 2) * (1 - zoom);
      if (muncul > 0.01) for (const g of gugur) {
        const q = (g.fase + t * g.laju) % 1;
        daftar.push([g.g, M(T(g.x + Math.sin(t * 0.9 + g.fase * 9) * 0.2, mix(3.9, -1.4, q), g.z),
          RY(t * g.putar + g.fase * 6), RX(t * g.putar * 0.7), S(0.62 * muncul * smooth(q * 8) * smooth((1 - q) * 8)))]);
      }
    }

    gl.enable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, UK, UK);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(bayang.p);
    gl.uniformMatrix4fv(bayang.u.uL, false, matCahaya);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gambar(bayang, daftar.filter(([o]) => o.jatuhkan));

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(utama.p);
    gl.bindTexture(gl.TEXTURE_2D, tekstur);
    gl.uniform1i(utama.u.uBayang, 0);
    gl.uniformMatrix4fv(utama.u.uVP, false, vp);
    gl.uniformMatrix4fv(utama.u.uL, false, matCahaya);
    gl.uniform3fv(utama.u.uMata, mata);
    gl.uniform3fv(utama.u.uArah, arahCahaya);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gambar(utama, daftar);
    requestAnimationFrame(bingkai);
  }
  requestAnimationFrame(bingkai);

  return {
    mulai() { mulai = performance.now(); fokus = false; yawTuju = 0; },
    selesaikan() { mulai = performance.now() - 20000; },
    fokusKartu(ya) { fokus = ya; },
    jumlah: () => bunga.reduce((h, b) => ((h[b.jenis] = (h[b.jenis] || 0) + 1), h), {})
  };
}
