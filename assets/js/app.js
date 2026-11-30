/* Builds the generated sections from window.SUPP (assets/js/data.js). Runs before main.js, whose observer then
   lazy-plays every video[data-lazy] it finds. */
(function () {
  "use strict";
  var S = window.SUPP, M = S.manifest;
  var KIND = { "Motion capture": "cap", "Egocentric video": "ego", "Text prompt": "txt", "Robot data": "rob" };

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function pretty(s) { return s.replace(/_/g, " "); }
  function title(s) { s = pretty(s); return s.charAt(0).toUpperCase() + s.slice(1); }

  function badges(r) {
    if (r.seed == null) return "<span class='pill na'>no rollout</span>";
    return (r.success ? "<span class='pill ok'>Success</span>" : "<span class='pill bad'>Failure</span>") +
      "<span class='metric'>object error <b>" + r.obj_err_cm + " cm</b></span>" +
      "<span class='metric'>rotation <b>" + r.obj_rot_deg + "°</b></span>" +
      (r.chamfer_cm != null ? "<span class='metric'>Chamfer <b>" + r.chamfer_cm + " cm</b></span>" : "");
  }

  function video(r) {
    var v = el("video");
    v.muted = true; v.loop = true; v.setAttribute("playsinline", ""); v.setAttribute("data-lazy", "");
    v.preload = "none"; v.poster = "assets/video/" + r.run + ".jpg";
    v.src = "assets/video/" + r.run + ".mp4";
    return v;
  }

  // one card: video with its reference/rollout labels, a title and the verdict
  function card(r, title, sub) {
    var c = el("div", "clip-card" + (r.success === false ? " is-fail" : ""));
    var m = el("div", "media");
    m.appendChild(el("div", "pair-labels", "<span>Reference</span><span>Rollout</span>"));
    if (r.seed != null) m.appendChild(video(r)); else m.appendChild(el("div", "novideo", "No rollout for this run"));
    c.appendChild(m);
    c.appendChild(el("div", "card-body",
      "<h3>" + title + "</h3>" + (sub ? "<p class='sub'>" + sub + "</p>" : "") + "<div class='badges'>" + badges(r) + "</div>"));
    return c;
  }

  function tabs(bar, body, names, render) {
    names.forEach(function (n, i) {
      var b = el("button", "tab", n);
      b.setAttribute("role", "tab");
      b.onclick = function () {
        Array.prototype.forEach.call(bar.children, function (x) { x.classList.remove("on"); });
        b.classList.add("on");
        body.innerHTML = "";
        body.appendChild(render(i));
        if (window.__observeClips) window.__observeClips(body);
      };
      bar.appendChild(b);
    });
    bar.children[0].click();
  }



  // stage wipe: three synced videos stacked; a diagonal divider shows one stage on each side
  (function () {
    var STAGES = [["gmr", "Raw (GMR)"], ["ours", "Optimized"], ["phys", "Physics"]];
    var cards = [];
    function verdict(ok, err) {
      return ok == null ? "" : (ok ? "<span class='pill ok'>Success</span>" : "<span class='pill bad'>Failure</span>") +
        "<span class='metric'><b>" + err + " cm</b></span>";
    }
    function stageCard(c) {
      var card = el("div", "stage-card");
      var box = el("div", "stage-box");
      var vids = STAGES.map(function (st, i) {
        var v = el("video");
        v.muted = true; v.loop = true; v.setAttribute("playsinline", ""); v.preload = "none";
        v.poster = "assets/stages/" + c.run + "_" + st[0] + ".jpg";
        v.src = "assets/stages/" + c.run + "_" + st[0] + ".mp4";
        box.appendChild(v);
        return v;
      });
      // diagonal wipe: stage `a` is clipped to the region left of a slanted line through (pos, 50%), stage `b` shows
      // through the rest; dragging on the video or the slider moves the line
      var TILT = 0.18;  // the line's horizontal run per half height, as a fraction of the width
      var tagA = el("div", "stage-tag"), tagB = el("div", "stage-tag right");
      var line = el("div", "wipe-line", "<svg viewBox='0 0 100 100' preserveAspectRatio='none'><line vector-effect='non-scaling-stroke'/></svg><span class='wipe-handle'>⟷</span>");
      box.appendChild(line); box.appendChild(tagA); box.appendChild(tagB);
      card.appendChild(box);
      var slider = el("input", "stage-slider");
      slider.type = "range"; slider.min = 0; slider.max = 1000; slider.value = 500;
      slider.setAttribute("aria-label", "Move the divider between the two compared stages");
      card.appendChild(slider);
      // the GMR and ours references are scored by their own physics rollouts; physics shows ours
      var scores = [verdict(c.gmr_success, c.gmr_obj_err_cm), "", verdict(c.success, c.obj_err_cm)];
      var PAIRS = [[0, 1], [1, 2], [0, 2]], pair = PAIRS[0];
      var pairs = el("div", "wipe-pairs");
      PAIRS.forEach(function (pr) {
        var b = el("button", "wipe-pair", STAGES[pr[0]][1] + " ↔ " + STAGES[pr[1]][1]);
        b.onclick = function () { pair = pr; apply(); };
        pairs.appendChild(b);
      });
      card.appendChild(pairs);
      var info = el("div", "wipe-info");
      card.appendChild(info);
      function apply() {
        var p = slider.value / 1000 * (1 + 2 * TILT) - TILT;  // the line's x at mid-height, may leave the frame
        var top = 100 * (p + TILT), bot = 100 * (p - TILT);
        vids.forEach(function (v, i) {
          v.style.visibility = i === pair[0] || i === pair[1] ? "visible" : "hidden";
          v.style.zIndex = i === pair[0] ? 2 : 1;
          v.style.clipPath = i === pair[0] ? "polygon(0 0, " + top + "% 0, " + bot + "% 100%, 0 100%)" : "none";
        });
        var l = line.querySelector("line");
        l.setAttribute("x1", top); l.setAttribute("y1", 0); l.setAttribute("x2", bot); l.setAttribute("y2", 100);
        line.querySelector(".wipe-handle").style.left = 100 * p + "%";
        tagA.textContent = STAGES[pair[0]][1]; tagB.textContent = STAGES[pair[1]][1];
        Array.prototype.forEach.call(pairs.children, function (b, i) { b.classList.toggle("on", PAIRS[i] === pair); });
        info.innerHTML = pair.map(function (k) {
          return "<span><b>" + STAGES[k][1] + "</b>" + (scores[k] ? " <span class='badges'>" + scores[k] + "</span>" : "") + "</span>";
        }).join("");
      }
      // drag on the video: put the line through the pointer
      function drag(e) {
        var r = box.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height;
        var p = u - TILT + 2 * TILT * v;
        slider.value = Math.round(1000 * (p + TILT) / (1 + 2 * TILT));
        apply();
      }
      box.addEventListener("pointerdown", function (e) { box.setPointerCapture(e.pointerId); drag(e); });
      box.addEventListener("pointermove", function (e) { if (box.hasPointerCapture(e.pointerId)) drag(e); });
      slider.oninput = apply;
      card.appendChild(el("div", "card-body", "<h3>" + title(c.object) + " <span class='muted'>(" + c.seq + ")</span></h3>"));
      apply();
      cards.push({ el: card, vids: vids, on: false });
      return card;
    }
    // play the three together while the card is on screen; keep the two followers on the first one's clock
    var obs = "IntersectionObserver" in window ? new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var c = cards.filter(function (x) { return x.el === e.target; })[0];
        if (!c) return;
        c.on = e.isIntersecting;
        c.vids.forEach(function (v) { if (c.on) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause(); });
      });
    }, { threshold: 0.25 }) : null;
    (function sync() {
      cards.forEach(function (c) {
        if (!c.on) return;
        var t = c.vids[0].currentTime;
        for (var i = 1; i < 3; i++) if (Math.abs(c.vids[i].currentTime - t) > 0.1) c.vids[i].currentTime = t;
      });
      requestAnimationFrame(sync);
    })();
    var data = M.stages || [], ds = ["OMOMO", "HUMOTO"];
    tabs(document.getElementById("stage-tabs"), document.getElementById("stage-body"), ds, function (i) {
      var w = el("div", "stage-grid");
      cards.length = 0;
      data.filter(function (c) { return c.dataset === ds[i]; }).forEach(function (c) {
        var card = stageCard(c);
        w.appendChild(card);
        if (obs) obs.observe(card);
      });
      return w;
    });
  })();

  // gallery: one tab per dataset
  tabs(document.getElementById("gallery-tabs"), document.getElementById("gallery-body"),
    M.gallery.map(function (g) { return "<span class='dot " + KIND[g.kind] + "'></span>" + g.source; }),
    function (i) {
      var g = M.gallery[i], w = el("div");
      if (g.note) w.appendChild(el("p", "sub", g.note));
      var grid = el("div", "clip-grid");
      g.clips.forEach(function (c) { grid.appendChild(card(c, title(c.object), pretty(c.run))); });
      w.appendChild(grid);
      return w;
    });

  // baselines: dataset tabs, each clip a row of methods
  var dss = Object.keys(M.baselines);
  tabs(document.getElementById("baseline-tabs"), document.getElementById("baseline-body"), dss, function (i) {
    var w = el("div");
    M.baselines[dss[i]].forEach(function (clip) {
      w.appendChild(el("h3", "clip-title", title(clip.object) + " <span class='muted'>(" + clip.seq + ")</span>"));
      var grid = el("div", "clip-grid cols-3");
      clip.rows.forEach(function (r) {
        var c = card(r, r.method, null);
        if (/ours/.test(r.method)) c.classList.add("ours");
        grid.appendChild(c);
      });
      w.appendChild(grid);
    });
    return w;
  });

  // embodiments: per clip, one card per robot/hand
  (function () {
    var body = document.getElementById("embodiment-body");
    M.embodiment.forEach(function (clip) {
      body.appendChild(el("h3", "clip-title", title(clip.object) + " <span class='muted'>(" + clip.seq + ")</span>"));
      var grid = el("div", "clip-grid cols-3");
      clip.rows.forEach(function (r) { grid.appendChild(card(r, r.embodiment, null)); });
      body.appendChild(grid);
    });
  })();

  // egocentric pairs: per recording, frames left to right, RGB over robot
  (function () {
    var body = document.getElementById("ego-body");
    S.ego.forEach(function (e) {
      body.appendChild(el("h3", "clip-title", title(e.cut.replace(/_whole.*$/, "").replace(/_f\d+_\d+$/, "")) +
        " <span class='muted'>(bottom: " + (e.shows || "physics rollout").toLowerCase() + ")</span>"));
      if (e.video) {
        var vb = el("div", "ego-video");
        vb.appendChild(el("div", "pair-labels", "<span>Aria camera</span><span>Robot, same camera</span>"));
        var v = el("video");
        v.muted = true; v.loop = true; v.setAttribute("playsinline", ""); v.setAttribute("data-lazy", ""); v.preload = "none";
        v.poster = e.video.replace(".mp4", ".jpg"); v.src = e.video;
        vb.appendChild(v);
        body.appendChild(vb);
      }
    });
  })();

  // failures
  (function () {
    var body = document.getElementById("failure-body");
    M.failures.forEach(function (r) {
      var name = r.run.replace(/^(p5[a-z0-9]*|p50|p6a)_(omomo_|humoto_|aria_|adt_|omnic_|hdmi_|grail_)?/, "")
        .replace(/^(omnicontact|hdmi|grail)_/, "");
      body.appendChild(card(r, r.source + ": " + pretty(name), null));
    });
  })();

})();
