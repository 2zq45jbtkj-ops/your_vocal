/* g2.js — G2 (continuous / "squircle") corners like Apple, app-wide.
 *
 * Any element with a uniform px border-radius ≥ 6 that is not a pill/circle gets
 * the G2 silhouette (Figma "iOS" smoothing 60%, same radius as in CSS):
 *
 *  • "clip" mode — element without an outer box-shadow: clip-path that keeps
 *    everything outside the element's rounded rect untouched and, inside it,
 *    only the squircle (big CW rect + rrect CCW + squircle CW, nonzero rule).
 *
 *  • "layer" mode — element WITH an outer box-shadow: a clip would leave a thin
 *    gap between the new silhouette and the old (round) shadow, so instead the
 *    element's background + outer shadows are redrawn by a <g2-sh> layer behind
 *    its content: a squircle-clipped fill wrapped in filter: drop-shadow(), so the
 *    shadow follows the G2 shape too. Inset shadows stay on the element itself.
 *
 * Opt out on any element (and its subtree) with data-no-g2.
 */
(function () {
  "use strict";
  if (!window.CSS || !CSS.supports || !CSS.supports("clip-path", 'path("M0 0L1 0L1 1Z")')) return;

  var EO = CSS.supports("clip-path", 'path(evenodd, "M0 0L1 0L1 1Z")');
  var SMOOTH = 0.6, MIN_R = 6, PAD = 2000;
  var HTML = "http://www.w3.org/1999/xhtml";
  var NO_KIDS = /^(IMG|INPUT|TEXTAREA|SELECT|VIDEO|CANVAS|IFRAME|AUDIO|OBJECT|EMBED|HR|BR|PROGRESS|METER|G2-SH)$/;
  var st = new WeakMap(); // el -> { mode, key, layer }
  var mo = null;

  var css = document.createElement("style");
  css.textContent =
    "g2-sh{display:block!important;position:absolute!important;z-index:-1!important;pointer-events:none!important;margin:0!important;padding:0!important;border:0!important;transform:none!important;flex:none!important;box-shadow:none!important;opacity:1!important}" +
    "g2-sh>g2-f,g2-sh>g2-f>g2-f{display:block!important;position:absolute!important;margin:0!important;padding:0!important;border:0!important;transform:none!important;box-shadow:none!important;border-radius:0!important}" +
    ".g2L{background:transparent!important;border-color:transparent!important;box-shadow:var(--g2in,none)!important}" +
    ".g2L.g2P{position:relative}.g2L{isolation:isolate}" +
    "g2-sh:first-child+.gd-visit{margin-top:0}" +
    ".g2hb::before{box-shadow:var(--g2inb,none)!important}.g2ha::after{box-shadow:var(--g2ina,none)!important}" +
    ".g2cb::before,.g2ca::after{-webkit-clip-path:var(--g2p)!important;clip-path:var(--g2p)!important}" +
    (EO ? ".g2rb::before,.g2ra::after{-webkit-mask:none!important;mask:none!important;-webkit-clip-path:var(--g2rp)!important;clip-path:var(--g2rp)!important}"
        : ".g2rb::before,.g2ra::after{-webkit-mask:var(--g2rp) 0 0/100% 100% no-repeat!important;mask:var(--g2rp) 0 0/100% 100% no-repeat!important}");
  (document.head || document.documentElement).appendChild(css);

  function f(n) { return Math.round(n * 100) / 100; }

  // G2 squircle path (clockwise). mir=true → same shape traced counter-clockwise.
  function squircle(w, h, r, s, ox, oy, mir) {
    ox = ox || 0; oy = oy || 0;
    var maxP = Math.min(w, h) / 2;
    r = Math.min(r, maxP);
    var p = (1 + s) * r;
    if (p > maxP) { s = Math.max(0, maxP / r - 1); p = maxP; }
    var rad = Math.PI / 180, arcM = 90 * (1 - s);
    var arc = Math.sin(arcM / 2 * rad) * r * Math.SQRT2;
    var alpha = (90 - arcM) / 2, p34 = r * Math.tan(alpha / 2 * rad);
    var beta = 45 * s, c = p34 * Math.cos(beta * rad), d = c * Math.tan(beta * rad);
    var b = (p - arc - c - d) / 3, a = 2 * b;
    var k = mir ? -1 : 1, sw = mir ? 0 : 1;
    function X(x) { return f(ox + (mir ? w - x : x)); }
    function x(v) { return f(k * v); }
    function y(v) { return f(v); }
    function cc(x1, y1, x2, y2, x3, y3) { return "c" + x(x1) + " " + y(y1) + " " + x(x2) + " " + y(y2) + " " + x(x3) + " " + y(y3); }
    function ar(dx, dy) { return "a" + f(r) + " " + f(r) + " 0 0 " + sw + " " + x(dx) + " " + y(dy); }
    return "M" + X(w - p) + " " + f(oy) +
      cc(a, 0, a + b, 0, a + b + c, d) + ar(arc, arc) + cc(d, c, d, b + c, d, a + b + c) +
      "L" + X(w) + " " + f(oy + h - p) +
      cc(0, a, 0, a + b, -d, a + b + c) + ar(-arc, arc) + cc(-c, d, -(b + c), d, -(a + b + c), d) +
      "L" + X(p) + " " + f(oy + h) +
      cc(-a, 0, -(a + b), 0, -(a + b + c), -d) + ar(-arc, -arc) + cc(-d, -c, -d, -(b + c), -d, -(a + b + c)) +
      "L" + X(0) + " " + f(oy + p) +
      cc(0, -a, 0, -(a + b), d, -(a + b + c)) + ar(arc, -arc) + cc(c, -d, b + c, -d, a + b + c, -d) + "Z";
  }

  function svgMask(w, h, d, eo) {
    var dpr = Math.ceil(window.devicePixelRatio || 1) + 1;
    var k = Math.max(1, Math.min(dpr, Math.floor(8000 / Math.max(w, h)))); // raster ≥ screen density → crisp, unshifted edges
    var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='" + f(w * k) + "' height='" + f(h * k) + "' viewBox='0 0 " + w + " " + h + "'><path" + (eo ? " fill-rule='evenodd'" : "") + " d='" + d + "'/></svg>";
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
  }
  function setShape(node, w, h, d) {
    var m = svgMask(w, h, d);
    node.style.webkitMaskImage = m; node.style.maskImage = m;
    node.style.webkitMaskSize = node.style.maskSize = "100% 100%";
    node.style.webkitMaskRepeat = node.style.maskRepeat = "no-repeat";
  }

  // The 4 thin areas between the round corner (border-radius) and the G2 corner, as closed paths.
  function slivers(w, h, r, s, ox, oy) {
    var maxP = Math.min(w, h) / 2;
    r = Math.min(r, maxP);
    var p = (1 + s) * r;
    if (p > maxP) { s = Math.max(0, maxP / r - 1); p = maxP; }
    var rad = Math.PI / 180, arcM = 90 * (1 - s);
    var arc = Math.sin(arcM / 2 * rad) * r * Math.SQRT2;
    var alpha = (90 - arcM) / 2, p34 = r * Math.tan(alpha / 2 * rad);
    var beta = 45 * s, c = p34 * Math.cos(beta * rad), d = c * Math.tan(beta * rad);
    var b = (p - arc - c - d) / 3, a = 2 * b;
    // G2's middle arc lies exactly on the border-radius circle, so only the two
    // transition zones per corner differ. Each zone is closed 1px OUTSIDE the box edge
    // (only this element's own paint is clipped there) so no anti-aliased hairline survives.
    var E1 = [d, p - a - b - c], E2 = [d + arc, p - a - b - c - arc], o = 1, ro = f(r + o);
    function out1(pt) { var dx = pt[0] - r, dy = pt[1] - r, l = Math.sqrt(dx * dx + dy * dy) || 1; return [r + dx / l * (r + o), r + dy / l * (r + o)]; }
    var F1 = out1(E1), F2 = out1(E2);
    var out = "";
    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(function (m) {
      var sw = m[0] !== m[1] ? 1 : 0;
      function P(pt) { return f(ox + (m[0] ? w - pt[0] : pt[0])) + " " + f(oy + (m[1] ? h - pt[1] : pt[1])); }
      out += "M" + P([0, p]) + "C" + P([0, p - a]) + " " + P([0, p - a - b]) + " " + P(E1) +
        "L" + P(F1) + "A" + ro + " " + ro + " 0 0 " + sw + " " + P([-o, r]) + "L" + P([-o, p]) + "Z";
      out += "M" + P(E2) + "C" + P([E2[0] + c, E2[1] - d]) + " " + P([E2[0] + b + c, E2[1] - d]) + " " + P([p, 0]) +
        "L" + P([p, -o]) + "L" + P([r, -o]) + "A" + ro + " " + ro + " 0 0 " + sw + " " + P(F2) + "Z";
    });
    return out;
  }

  function rrectAt(w, h, r, ox, oy) {
    var X = function (v) { return f(ox + v); }, Y = function (v) { return f(oy + v); };
    return "M" + X(r) + " " + Y(0) + "H" + X(w - r) + "A" + r + " " + r + " 0 0 1 " + X(w) + " " + Y(r) + "V" + Y(h - r) +
      "A" + r + " " + r + " 0 0 1 " + X(w - r) + " " + Y(h) + "H" + X(r) + "A" + r + " " + r + " 0 0 1 " + X(0) + " " + Y(h - r) +
      "V" + Y(r) + "A" + r + " " + r + " 0 0 1 " + X(r) + " " + Y(0) + "Z";
  }
  function rrectCCW(w, h, r) {
    return "M" + r + " 0A" + r + " " + r + " 0 0 0 0 " + r + "L0 " + f(h - r) + "A" + r + " " + r + " 0 0 0 " + r + " " + h +
      "L" + f(w - r) + " " + h + "A" + r + " " + r + " 0 0 0 " + w + " " + f(h - r) + "L" + w + " " + r +
      "A" + r + " " + r + " 0 0 0 " + f(w - r) + " 0Z";
  }

  function radiusOf(cs) {
    var a = cs.borderTopLeftRadius;
    if (a !== cs.borderTopRightRadius || a !== cs.borderBottomRightRadius || a !== cs.borderBottomLeftRadius) return 0;
    if (a.indexOf("%") > -1 || a.indexOf(" ") > -1) return 0;
    return parseFloat(a) || 0;
  }

  // split "a, b(c, d), e" on top-level commas
  function splitTop(s) {
    var out = [], depth = 0, cur = "";
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
      if (ch === "," && !depth) { out.push(cur.trim()); cur = ""; } else cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  function parseShadows(v) {
    var res = { outer: [], inset: [] };
    if (!v || v === "none") return res;
    splitTop(v).forEach(function (sh) {
      var inset = /\binset\b/.test(sh);
      var s2 = sh.replace(/\binset\b/, "").trim();
      var color = "", rest = s2;
      var m = /^([a-z-]+\([^)]*(?:\([^)]*\)[^)]*)*\)|#[0-9a-f]+|[a-z]+)\s+(.*)$/i.exec(s2);
      var m2 = /^(.*?)\s+([a-z-]+\([^)]*(?:\([^)]*\)[^)]*)*\)|#[0-9a-f]+|[a-z]+)$/i.exec(s2);
      if (m && !/^-?[\d.]/.test(m[1])) { color = m[1]; rest = m[2]; }
      else if (m2) { color = m2[2]; rest = m2[1]; }
      var n = rest.trim().split(/\s+/).map(parseFloat);
      if (inset) { res.inset.push(sh); return; }
      var x = n[0] || 0, y = n[1] || 0, blur = n[2] || 0, spread = n[3] || 0;
      if (/rgba\([^)]*,\s*0\)$|transparent/.test(color)) return;
      res.outer.push({ x: x, y: y, blur: blur, spread: spread, color: color || "rgba(0,0,0,.3)" });
    });
    return res;
  }

  function insetOf(child, par) {
    var a1 = child.getBoundingClientRect(), b1 = par.getBoundingClientRect();
    var t1 = a1.left - b1.left, t2 = b1.right - a1.right, t3 = a1.top - b1.top, t4 = b1.bottom - a1.bottom;
    return (t1 > 0 && t1 <= 4 && Math.abs(t1 - t2) < 0.3 && Math.abs(t1 - t3) < 0.3 && Math.abs(t1 - t4) < 0.3) ? t1 : 0;
  }
  function isWrapper(el, r) {
    for (var c = el.firstElementChild; c; c = c.nextElementSibling) {
      if (c.tagName === "G2-SH") continue;
      var t = insetOf(c, el);
      if (t && Math.abs(radiusOf(getComputedStyle(c)) - (r - t)) < 0.8) return true;
    }
    return false;
  }
  function isWrapped(el, r) {
    var par = el.parentElement;
    if (!par || par === document.body) return false;
    var t = insetOf(el, par);
    return !!t && Math.abs(radiusOf(getComputedStyle(par)) - (r + t)) < 0.8;
  }

  function alphaOf(c) {
    if (!c || c === "transparent") return 0;
    var m = /\/\s*([\d.]+)(%?)\s*\)$/.exec(c);
    if (m) return m[2] ? parseFloat(m[1]) / 100 : parseFloat(m[1]);
    m = /^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)$/.exec(c);
    return m ? parseFloat(m[1]) : 1;
  }

  function clearEl(el) {
    var s = st.get(el);
    if (!s) return;
    if (s.mode === "clip") { el.style.clipPath = ""; el.style.webkitClipPath = ""; }
    if (s.mode === "clip") ["MaskImage", "MaskPosition", "MaskSize", "MaskRepeat", "MaskOrigin", "MaskClip"].forEach(function (p) {
      el.style["webkit" + p] = ""; el.style[p.charAt(0).toLowerCase() + p.slice(1)] = "";
    });
    if (s.mode === "layer") {
      if (s.layer && s.layer.parentNode === el) el.removeChild(s.layer);
      el.classList.remove("g2L", "g2P");
      el.style.removeProperty("--g2in");
    }
    el.classList.remove("g2hb", "g2ha", "g2cb", "g2ca", "g2rb", "g2ra");
    ["--g2p", "--g2rp", "--g2inb", "--g2ina"].forEach(function (p) { el.style.removeProperty(p); });
    st.delete(el);
  }

  // Read the element's own paint (background / border / shadow) as the app's CSS defines it.
  function readOwn(el) {
    var had = ["g2L", "g2hb", "g2ha", "g2rb", "g2ra", "g2cb", "g2ca"].filter(function (c) { return el.classList.contains(c); });
    var layered = had.length > 0;
    var tr = el.style.transition, trp = el.style.getPropertyPriority("transition");
    if (layered) { el.style.setProperty("transition", "none", "important"); el.classList.remove.apply(el.classList, had); }
    var cs = getComputedStyle(el);
    var o = {
      bgc: cs.backgroundColor, bgi: cs.backgroundImage, bgs: cs.backgroundSize, bgp: cs.backgroundPosition, bgr: cs.backgroundRepeat,
      bw: parseFloat(cs.borderTopWidth) || 0, bc: cs.borderTopColor, bs: cs.borderTopStyle,
      bwOk: cs.borderTopWidth === cs.borderRightWidth && cs.borderTopWidth === cs.borderBottomWidth && cs.borderTopWidth === cs.borderLeftWidth,
      bl: parseFloat(cs.borderLeftWidth) || 0, bt: parseFloat(cs.borderTopWidth) || 0,
      bsz: cs.boxSizing, cw: cs.width, chh: cs.height,
      pl: parseFloat(cs.paddingLeft) || 0, pr: parseFloat(cs.paddingRight) || 0, ptp: parseFloat(cs.paddingTop) || 0, pb: parseFloat(cs.paddingBottom) || 0,
      br: parseFloat(cs.borderRightWidth) || 0, bb: parseFloat(cs.borderBottomWidth) || 0,
      shadow: cs.boxShadow, mask: cs.webkitMaskImage || cs.maskImage, pos: cs.position, ovx: cs.overflowX, ovy: cs.overflowY, clip: cs.clipPath, r: radiusOf(cs),
      ps: {}
    };
    // pseudo-element overlays that copy the element's rounded rect (shadows / rings drawn on ::before/::after)
    if (o.r >= MIN_R) ["before", "after"].forEach(function (k) {
      var p = getComputedStyle(el, "::" + k);
      if (!p.content || p.content === "none" || p.content === "normal" || p.display === "none" || p.position !== "absolute") return;
      if (Math.abs(radiusOf(p) - Math.max(0, o.r - o.bt)) > 0.6 && Math.abs(radiusOf(p) - o.r) > 0.6) return;
      var pw = parseFloat(p.width) + (parseFloat(p.paddingLeft) || 0) + (parseFloat(p.paddingRight) || 0);
      var pwOk = Math.abs(pw - (el.clientWidth)) < 1.5 || Math.abs(parseFloat(p.width) - el.clientWidth) < 1.5;
      if (!pwOk) return; // glow/halo bigger than the box — leave it
      var pad = parseFloat(p.paddingTop) || 0;
      var masked = (p.webkitMaskImage && p.webkitMaskImage !== "none") || (p.maskImage && p.maskImage !== "none");
      o.ps[k] = { shadow: p.boxShadow, ring: masked && pad > 0 && pad === (parseFloat(p.paddingLeft) || 0) ? pad : 0 };
    });
    if (layered) {
      el.classList.add.apply(el.classList, had);
      void getComputedStyle(el).backgroundColor; // settle without starting transitions
      if (tr) el.style.setProperty("transition", tr, trp); else el.style.removeProperty("transition");
    }
    return o;
  }

  function apply(el) {
    if (!el.isConnected || el.namespaceURI !== HTML || el.tagName === "G2-SH") return;
    if (el.closest("[data-no-g2]") || el.closest("g2-sh")) { clearEl(el); return; }
    var s = st.get(el);
    var o = readOwn(el);
    if (o.r < MIN_R) { clearEl(el); return; }
    if (!s && ((o.clip && o.clip !== "none") || (o.mask && o.mask !== "none"))) return; // someone else's clip/mask
    if (ro && !el.__g2o) { el.__g2o = 1; ro.observe(el); }
    var w = el.offsetWidth, h = el.offsetHeight;
    // exact (fractional) border-box size — offsetWidth is rounded
    var cw = parseFloat(o.cw), chh = parseFloat(o.chh);
    if (w && h && !isNaN(cw) && !isNaN(chh) && o.cw.indexOf("px") > -1) {
      if (o.bsz !== "border-box") { cw += o.pl + o.pr + o.bl + o.br; chh += o.ptp + o.pb + o.bt + o.bb; }
      if (Math.abs(cw - w) < 1 && Math.abs(chh - h) < 1) { w = f(cw); h = f(chh); }
    }
    if (!w || !h || o.r >= Math.min(w, h) / 2 - 0.5) { clearEl(el); return; } // hidden, pill or circle
    var r = o.r;
    // Border built from two layers (gradient wrapper + inset child, or a masked ring on
    // ::before) — two separate G2 curves can't stay exactly parallel, which shows as a
    // hairline. Those keep the classic corner (the difference there is < 0.4px anyway).
    if (isWrapper(el, r) || isWrapped(el, r) || (o.ps.before && o.ps.before.ring) || (o.ps.after && o.ps.after.ring)) { clearEl(el); return; }
    // Nested inside a G2 parent with an even inset (gradient-border wrappers): keep the
    // corner transition parallel to the parent's, so the border band has constant width.
    var S = SMOOTH, par = el.parentElement, ps0 = par && st.get(par);
    if (ps0 && ps0.R) {
      var a1 = el.getBoundingClientRect(), b1 = par.getBoundingClientRect();
      var t1 = a1.left - b1.left, t2 = b1.right - a1.right, t3 = a1.top - b1.top, t4 = b1.bottom - a1.bottom;
      if (t1 > 0 && Math.abs(t1 - t2) < 0.3 && Math.abs(t1 - t3) < 0.3 && Math.abs(t1 - t4) < 0.3 && Math.abs(r - (ps0.R - t1)) < 0.6 && r > 0)
        S = Math.min(1, Math.max(0, ((1 + ps0.S) * ps0.R - t1) / r - 1));
    }
    var sh = parseShadows(o.shadow), psh = {};
    ["before", "after"].forEach(function (k) {
      if (!o.ps[k]) return;
      psh[k] = parseShadows(o.ps[k].shadow);
      if (k === "before") sh.outer = psh[k].outer.concat(sh.outer); else sh.outer = sh.outer.concat(psh[k].outer);
    });
    var wantLayer = sh.outer.length > 0;
    if (wantLayer && (NO_KIDS.test(el.tagName) || o.ovx !== "visible" || o.ovy !== "visible" || !o.bwOk ||
        (!el.firstChild && !el.classList.contains("g2L")))) wantLayer = null; // can't host a layer
    // box-shadow is never painted under the box; a drop-shadow would show through a
    // see-through background, so such elements keep their classic corners
    if (wantLayer && o.bgi === "none" && alphaOf(o.bgc) < 0.98) wantLayer = null;
    if (wantLayer === null) { clearEl(el); return; } // leave untouched rather than draw a gap

    var pw = f(w - o.bl - o.br), ph = f(h - o.bt - o.bb), pr = Math.max(0, r - o.bt);
    function pseudo() {
      var anyClip = false;
      [["before", "b"], ["after", "a"]].forEach(function (kk) {
        var k = kk[0], c = kk[1], info = psh[k];
        el.classList.remove("g2h" + c, "g2c" + c, "g2r" + c);
        if (!info) return;
        if (o.ps[k].ring && pw && ph && pr > 0) {
          var t = o.ps[k].ring;
          el.classList.add("g2r" + c);
          var rd = squircle(pw, ph, pr, S) + squircle(pw - 2 * t, ph - 2 * t, Math.max(0, pr - t), Math.min(1, ((1 + S) * pr - t) / Math.max(1, pr - t) - 1), t, t);
          el.style.setProperty("--g2rp", EO ? "path(evenodd, '" + rd + "')" : svgMask(pw, ph, rd, true));
          return;
        }
        if (info.outer.length && wantLayer) {
          el.classList.add("g2h" + c);
          if (info.inset.length) el.style.setProperty("--g2in" + c, info.inset.join(", ")); else el.style.removeProperty("--g2in" + c);
        } else { el.classList.add("g2c" + c); anyClip = true; }
      });
      if (anyClip && pw && ph && pr > 0) el.style.setProperty("--g2p", "path('" + squircle(pw, ph, pr, S) + "')");
      else el.style.removeProperty("--g2p");
    }

    if (!wantLayer) {
      var keyC = "c" + w + "x" + h + "r" + r + "s" + S + JSON.stringify(o.ps);
      if (s && s.mode === "layer") clearEl(el), s = null;
      if (s && s.key === keyC) return;
      var ms = el.style;
      if (EO) { // vector clip: exact, no raster snapping
        var dd = "M" + (-PAD) + " " + (-PAD) + "H" + f(w + PAD) + "V" + f(h + PAD) + "H" + (-PAD) + "Z" + slivers(w, h, r, S, 0, 0);
        ms.webkitClipPath = ms.clipPath = "path(evenodd, '" + dd + "')";
      } else {
        var W = f(w + 2 * PAD), H = f(h + 2 * PAD);
        var m = svgMask(W, H, "M0 0H" + W + "V" + H + "H0Z" + slivers(w, h, r, S, PAD, PAD), true);
        ms.webkitMaskImage = ms.maskImage = m;
        ms.webkitMaskPosition = ms.maskPosition = (-PAD) + "px " + (-PAD) + "px";
        ms.webkitMaskSize = ms.maskSize = W + "px " + H + "px";
        ms.webkitMaskRepeat = ms.maskRepeat = "no-repeat";
        ms.webkitMaskOrigin = ms.maskOrigin = "border-box";
        ms.webkitMaskClip = ms.maskClip = "no-clip";
      }
      pseudo();
      st.set(el, { mode: "clip", key: keyC, R: r, S: S });
      return;
    }

    // layer mode
    var hasBorder = o.bw > 0 && o.bs !== "none" && o.bs !== "hidden";
    var keyL = ["l", w, h, r, S, o.bgc, o.bgi, o.bgs, o.bgp, o.bgr, hasBorder ? o.bw + o.bc : "", o.shadow, JSON.stringify(o.ps)].join("|");
    if (s && s.mode === "clip") clearEl(el), s = null;
    var L = s && s.layer;
    if (s && s.key === keyL && L && L.parentNode === el && el.firstChild === L) return;
    if (!L) { L = document.createElement("g2-sh"); L.setAttribute("aria-hidden", "true"); L.appendChild(document.createElement("g2-f")); }
    if (L.parentNode !== el || el.firstChild !== L) el.insertBefore(L, el.firstChild);

    L.style.left = -o.bl + "px"; L.style.top = -o.bt + "px";
    L.style.width = w + "px"; L.style.height = h + "px";
    L.style.filter = sh.outer.map(function (q) {
      return "drop-shadow(" + q.x + "px " + q.y + "px " + q.blur + "px " + q.color + ")";
    }).join(" ");
    var F = L.firstChild;
    F.style.left = "0"; F.style.top = "0"; F.style.width = w + "px"; F.style.height = h + "px";
    setShape(F, w, h, squircle(w, h, r, S));
    var inner = F.firstChild;
    function paintBg(node) {
      node.style.backgroundColor = o.bgc; node.style.backgroundImage = o.bgi; node.style.backgroundSize = o.bgs;
      node.style.backgroundPosition = o.bgp; node.style.backgroundRepeat = o.bgr;
    }
    if (hasBorder) {
      F.style.background = o.bc;
      if (!inner) { inner = document.createElement("g2-f"); F.appendChild(inner); }
      var iw = w - 2 * o.bw, ih = h - 2 * o.bw, ir = Math.max(0, r - o.bw), iS = ir ? Math.min(1, ((1 + S) * r - o.bw) / ir - 1) : S;
      inner.style.left = o.bw + "px"; inner.style.top = o.bw + "px"; inner.style.width = iw + "px"; inner.style.height = ih + "px";
      if (ir > 0) setShape(inner, iw, ih, squircle(iw, ih, ir, iS));
      paintBg(inner);
    } else {
      if (inner) F.removeChild(inner);
      F.style.background = ""; paintBg(F);
    }
    if (sh.inset.length) el.style.setProperty("--g2in", sh.inset.join(", ")); else el.style.removeProperty("--g2in");
    if (o.pos === "static") el.classList.add("g2P");
    pseudo();
    el.classList.add("g2L");
    st.set(el, { mode: "layer", key: keyL, layer: L, R: r, S: S });
  }

  var ro = typeof ResizeObserver === "function" ? new ResizeObserver(function (ents) {
    for (var i = 0; i < ents.length; i++) enqueue(ents[i].target, true);
  }) : null;

  function scan(root) {
    if (root.nodeType !== 1) return;
    apply(root);
    var all = root.getElementsByTagName("*"), list = [];
    for (var i = 0; i < all.length; i++) list.push(all[i]);
    for (var j = 0; j < list.length; j++) apply(list[j]);
  }

  var queue = new Map(), scheduled = false;
  function flush() {
    scheduled = false;
    var q = Array.from(queue); queue.clear();
    for (var i = 0; i < q.length; i++) {
      var n = q[i][0];
      if (!n.isConnected) continue;
      if (q[i][1]) apply(n); else scan(n);
    }
    if (mo) mo.takeRecords(); // drop records caused by our own changes
  }
  function enqueue(n, selfOnly) {
    if (!n || n.nodeType !== 1) return;
    var prev = queue.get(n);
    queue.set(n, prev === false ? false : !!selfOnly);
    if (!scheduled) { scheduled = true; requestAnimationFrame(flush); }
  }

  function resyncUp(t) {
    while (t && t.nodeType === 1) { if (st.has(t)) enqueue(t, true); t = t.parentElement; }
  }

  function start() {
    scan(document.body);
    mo = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === "childList") {
          if (m.target.nodeType === 1 && st.has(m.target)) enqueue(m.target, true);
          for (var j = 0; j < m.addedNodes.length; j++) if (m.addedNodes[j].nodeType === 1 && m.addedNodes[j].tagName !== "G2-SH") enqueue(m.addedNodes[j]);
        } else if (m.target === document.documentElement || m.target === document.body) {
          enqueue(document.body); // theme switch
        } else if (m.target.nodeType === 1) {
          enqueue(m.target, true);
        }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
    // pressed states (:active) change shadows — resync on press and release
    ["pointerdown", "pointerup", "pointercancel"].forEach(function (ev) {
      document.addEventListener(ev, function (e) {
        var t = e.target;
        requestAnimationFrame(function () { resyncUp(t); });
        if (ev !== "pointerdown") setTimeout(function () { resyncUp(t); }, 220);
      }, true);
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { enqueue(document.body); });
    window.addEventListener("load", function () { enqueue(document.body); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();

  window.__g2 = { squircle: squircle, slivers: slivers, refresh: function () { enqueue(document.body); } };
})();
