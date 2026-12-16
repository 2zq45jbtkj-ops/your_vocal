/* 17.12: лава-лампа под ребристым стеклом для кнопки «Караоке» в Кабинете —
   1:1 из страницы-ссылки nikolaisept.vercel.app (lava.js), а та взяла шейдеры из karaoke-fx.js.
   Рёбра 20 px, глубина 2.8, 70% фона тёмные — как в караоке. Палитра «duo» (оранжевый + голубой).
   Отличие от страницы: Кабинет перерисовывается целиком, поэтому старые холсты, которых уже нет
   на экране, убираем (и освобождаем их WebGL), а цикл останавливаем, когда кнопки нет или
   приложение свёрнуто — чтобы ничего не копилось и не тормозило. */
(function () {
  "use strict";
  var PAL = {
    terra:   [[.08, .025, .015], [.60, .24, .14], [.98, .56, .20], [.82, .30, .14]],
    duo:     [[.045, .03, .035], [.28, .17, .16], [.95, .46, .17], [.40, .66, .92]],
    duoO:    [[.07, .03, .02], [.45, .20, .10], [.95, .46, .17], [.40, .66, .92]],
    duoB:    [[.02, .035, .07], [.12, .24, .45], [.95, .46, .17], [.40, .66, .92]]
  };
  var DARK_SHARE = 0.70, RIB = 20, DEPTH = 2.8, SCREEN_W = 354, SCREEN_H = 400;
  var NOISE = "float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}" +
    "float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}";
  var VS = "attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0,1);}";
  // лава-лампа из караоке; пилюля смотрит в своё окно WIN (x,y,w,h в px общего поля)
  var FS_LAVA = "precision highp float;varying vec2 v;uniform float T,A,B;uniform vec3 C0,C1,C2,C3;uniform vec4 WIN;uniform float VH;" + NOISE +
    "void main(){vec2 sc=vec2(WIN.x+v.x*WIN.z,WIN.y+v.y*WIN.w)/VH;vec2 p=sc;float vy=.45;float s=0.;" +
    "float sb=0.;for(int i=0;i<7;i++){float fi=float(i);vec2 c=vec2((.15+.7*h(vec2(fi,1.)))*A+.08*sin(T*.3+fi),.5+.48*sin(T*(.10+.05*h(vec2(fi,3.)))+fi*2.1));float r=(.09+.06*h(vec2(fi,7.)))*(1.+B*.14);vec2 d=p-c;float f=r*r/max(dot(d,d),1e-4);s+=f;if(mod(fi,2.)>.5)sb+=f;}" +
    "float m=smoothstep(.85,1.15,s);float gl=smoothstep(.15,.9,s);float k=sb/max(s,1e-4);" +
    "vec3 bg=mix(C1*.55,C0,vy);vec3 tint=mix(C2,C3,k);vec3 c=bg+tint*gl*.28;vec3 bl=mix(tint*.85,tint*1.15,smoothstep(1.2,3.5,s));c=mix(c,bl,m);c*=.85+.35*(1.-vy)+B*.1;gl_FragColor=vec4(c,1.);}";
  // ребристое стекло из караоке (режим «рифлёное»)
  var FS_GLASS = "precision highp float;uniform sampler2D S;uniform vec2 R;uniform float T,RW,DP,K;uniform vec3 D,HL;" + NOISE +
    "vec3 sm(float x,float y){return texture2D(S,vec2(x,y)/R).rgb;}" +
    "vec3 fin(vec3 c,vec2 px){c=clamp(c,0.,1.);vec3 li=pow(c,vec3(2.2));float Lm=dot(li,vec3(.2126,.7152,.0722));if(Lm>.16)c*=pow(.16/Lm,1./2.2);vec2 q=px/R-.5;c*=1.-dot(q,q)*.3;return c;}" +
    "void main(){vec2 px=gl_FragCoord.xy;" +
    "float w=RW;float id=floor(px.x/w);float u=fract(px.x/w);float xc=u*2.-1.;float cx=(id+.5)*w;" +
    "float nz=sqrt(max(1.-xc*xc,0.));vec3 Nn=normalize(vec3(xc*.9,0.,nz+.05));" +
    "float sx=cx+xc*w*.5*DP;float bw=w*.12*DP;" +
    "vec3 c=vec3(0.);for(int i=-3;i<=3;i++){c+=sm(sx+float(i)*bw*.33,px.y);}c/=7.;" +
    "float ca=w*.05*DP*xc;c.r=mix(c.r,sm(sx+ca,px.y).r,.6);c.b=mix(c.b,sm(sx-ca,px.y).b,.6);" +
    "float lu=dot(c,vec3(.3,.59,.11));float g=smoothstep(K,K+.1,lu);c=mix(D+c*.12,c,g);" +
    "vec3 L=normalize(vec3(-.55,.25,.8));float d=dot(Nn,L);float lv=n(vec2(id*.37,px.y/R.y*2.5+T*.03));" +
    "float sp=pow(max(dot(reflect(-L,Nn),vec3(0,0,1)),0.),48.);float fr=pow(1.-nz,2.5);" +
    "c*=.78+.32*d;c=mix(c,HL*.8,fr*.18*(.5+lv));c+=sp*HL*(.14+.4*lv);" +
    "c*=1.-smoothstep(.88,1.,abs(xc))*.38;c+=(smoothstep(.93,.97,xc)-smoothstep(.97,1.,xc))*HL*.1*(.5+lv);" +
    "c=fin(c,px);c+=(h(px+fract(T*7.)*317.)-.5)*.045;gl_FragColor=vec4(c,1.);}";

  var panes = [], t0 = null, raf = 0;
  // общее поле: от верха первой кнопки до низа последней, по ширине колонки
  function field() {
    var t = 1e9, b = -1e9, l = 1e9, rgt = -1e9;
    panes.forEach(function (p) { var r = p.cv.getBoundingClientRect(); t = Math.min(t, r.top); b = Math.max(b, r.top + r.height); l = Math.min(l, r.left); rgt = Math.max(rgt, r.left + r.width); });
    // на странице-ссылке поле — три кнопки подряд (~380 px); в Кабинете кнопка одна,
    // поэтому «окно» ставим в середину такого же поля — капли того же размера, что на странице
    var hh = b - t; if (hh < 380) { b += (380 - hh) / 2; hh = 380; }
    return { left: l, bottom: b, w: Math.max(1, rgt - l), h: Math.max(1, hh) };
  }
  // один порог «70% тёмного» на все кнопки
  function sharedK() { var s = 0, c = 0; panes.forEach(function (p) { if (p.kt != null) { s += p.kt; c++; } }); return c ? s / c : .3; }
  function Pane(cv) {
    var me = this; this.cv = cv;
    var gl = cv.getContext("webgl", { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error("no webgl");
    this.gl = gl;
    function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }
    function pr(fs) {
      var p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p);
      var u = {}; ["T", "A", "B", "C0", "C1", "C2", "C3", "WIN", "VH", "S", "R", "RW", "DP", "K", "D", "HL"].forEach(function (k) { u[k] = gl.getUniformLocation(p, k); });
      return { p: p, u: u };
    }
    var PU = pr(FS_LAVA), PG = pr(FS_GLASS);
    var bf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    var tx = gl.createTexture(), fb = gl.createFramebuffer();
    var W = 0, H = 0, fw = 0, fh = 0, dpr = 1, buf = null, K = 0.3, Kt = 0.3, lastM = 0;
    var C = PAL[cv.getAttribute("data-pal")] || PAL.terra;
    function size() {
      var r = cv.getBoundingClientRect(); if (!r.width || !r.height) return false;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.round(r.width * dpr), hh = Math.round(r.height * dpr);
      if (w === W && hh === H) return true;
      W = cv.width = w; H = cv.height = hh; fw = W >> 1; fh = H >> 1;
      gl.bindTexture(gl.TEXTURE_2D, tx);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fw, fh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (k) { gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); });
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (k) { gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); });
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx, 0);
      buf = new Uint8Array(fw * fh * 4); lastM = 0; return true;
    }
    function measure() {
      gl.readPixels(0, 0, fw, fh, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      var a = []; for (var i = 0; i < buf.length; i += 44) a.push((buf[i] * .3 + buf[i + 1] * .59 + buf[i + 2] * .11) / 255);
      a.sort(function (x, y) { return x - y; }); Kt = a[Math.floor(a.length * DARK_SHARE)] || .3;
    }
    this.draw = function (T, now) {
      if (!size()) return;
      var r = cv.getBoundingClientRect();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, fw, fh); gl.useProgram(PU.p);
      gl.uniform1f(PU.u.T, T); gl.uniform1f(PU.u.A, SCREEN_W / SCREEN_H); gl.uniform1f(PU.u.B, 0);
      gl.uniform3fv(PU.u.C0, C[0]); gl.uniform3fv(PU.u.C1, C[1]); gl.uniform3fv(PU.u.C2, C[2]); gl.uniform3fv(PU.u.C3, C[3]);
      var F = field(); gl.uniform1f(PU.u.A, F.w / F.h);
      gl.uniform4f(PU.u.WIN, r.left - F.left, F.bottom - (r.top + r.height), r.width, r.height); gl.uniform1f(PU.u.VH, F.h);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (now - lastM > 700) { var first = !lastM; measure(); me.kt = Kt; if (first) K = sharedK(); lastM = now; }
      K += (sharedK() - K) * .03;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.useProgram(PG.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx);
      gl.uniform1i(PG.u.S, 0); gl.uniform2f(PG.u.R, W, H); gl.uniform1f(PG.u.T, T);
      gl.uniform1f(PG.u.RW, RIB * dpr); gl.uniform1f(PG.u.DP, DEPTH); gl.uniform1f(PG.u.K, K);
      gl.uniform3fv(PG.u.D, C[0]); gl.uniform3fv(PG.u.HL, [(1 + C[2][0]) / 2, (1 + C[2][1]) / 2, (1 + C[2][2]) / 2]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
  }
  // холсты, которых уже нет на странице (Кабинет перерисовался) — освобождаем
  function prune() {
    panes = panes.filter(function (p) {
      if (p.cv.isConnected) return true;
      try { var ext = p.gl.getExtension("WEBGL_lose_context"); if (ext) ext.loseContext(); } catch (e) {}
      p.cv.__pane = null; return false;
    });
  }
  function loop(ts) {
    raf = 0; prune();
    if (!panes.length || document.hidden) return;              // нет кнопки или приложение свёрнуто — не крутим
    if (t0 == null) t0 = ts;
    var T = (ts - t0) / 1000 + 4;
    panes.forEach(function (p) { p.draw(T, ts); });
    raf = requestAnimationFrame(loop);
  }
  function kick() { if (!raf && panes.length && !document.hidden) raf = requestAnimationFrame(loop); }
  document.addEventListener("visibilitychange", kick);
  window.SEPT_LAVA = {
    start: function (rootEl) {
      prune();
      Array.prototype.forEach.call((rootEl || document).querySelectorAll("canvas[data-lava]"), function (cv) {
        if (cv.__pane) return; try { cv.__pane = new Pane(cv); panes.push(cv.__pane); } catch (e) { cv.style.display = "none"; }
      });
      kick();
    }
  };
})();
