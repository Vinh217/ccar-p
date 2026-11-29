/* Offline runtime for the saved "Anthropic Exam Pro" practice page.
 * Re-implements the interactions on top of the original markup + CSS.
 * Data comes from data.js (window.AEP_DATA), progress is kept in localStorage. */
(function () {
  "use strict";
  var D = window.AEP_DATA || { questions: [], total: 0, ui: {} };
  var TOTAL = D.total || D.questions.length;
  var Q = {};
  D.questions.forEach(function (q) { Q[q.n] = q; });
  var AVAIL = D.questions.map(function (q) { return q.n; });

  var KEY = "aep-offline-v1";
  var S = load();

  // ------------------------------------------------------------------ icons
  var A11 = 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  var IC = {
    x: function (n) { return '<svg width="' + n + '" height="' + n + '" viewBox="0 0 24 24" ' + A11 + '><path d="M6 6l12 12M18 6 6 18"></path></svg>'; },
    ok: function (n) { return '<svg width="' + n + '" height="' + n + '" viewBox="0 0 24 24" ' + A11 + '><path d="M5 12.5 10 17.5 19 7"></path></svg>'; },
    eye: '<svg width="14" height="14" viewBox="0 0 24 24" ' + A11 + '><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z"></path><circle cx="12" cy="12" r="2.6"></circle></svg>',
    hint: '<svg width="20" height="20" viewBox="0 0 24 24" ' + A11 + ' class="ohint"><path d="M4 5h16v11H9l-5 4V5Z"></path></svg>',
  };

  // ------------------------------------------------------------------ state
  function load() {
    var s = {};
    try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { s = {}; }
    s.ans = s.ans || {};          // n -> {picked:[keys], status:'good'|'bad'|'rtry'|undefined}
    s.saved = s.saved || {};      // n -> true
    s.filter = s.filter || "all"; // all | todo | bad | good | saved
    s.inline = !!s.inline;        // show "why" notes under each option
    return s;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function st(n) { return (S.ans[n] && S.ans[n].status) || null; }

  // ------------------------------------------------------------------ helpers
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function correctKeys(q) { return q.options.filter(function (o) { return o.correct; }).map(function (o) { return o.key; }); }
  function required(q) {
    var m = /(\d+)\s*đáp án/.exec(q.kind || "");
    return Math.max(1, correctKeys(q).length || (m ? +m[1] : 1));
  }
  function qtype(q) { return q.type || "mc"; }
  function isRows(q) { return qtype(q) === "matrix" || qtype(q) === "dropdown"; }
  // a question "has a pick" when the user has chosen something but it is not graded (no answer key yet)
  function hasPick(n) {
    var a = S.ans[n];
    if (!a || a.status || !a.picked) return false;
    return a.picked.some(function (x) { return x != null; });
  }

  function order() {
    var all = [];
    for (var i = 1; i <= TOTAL; i++) all.push(i);
    if (S.order && S.order.length === TOTAL) return S.order;
    return all;
  }
  function matches(n) {
    var s = st(n);
    switch (S.filter) {
      case "todo": if (s || hasPick(n)) return false; break;
      case "bad": if (s !== "bad") return false; break;
      case "good": if (s !== "good") return false; break;
      case "saved": if (!S.saved[n]) return false; break;
    }
    if (S.domain && (!Q[n] || Q[n].domain !== S.domain)) return false;
    if (S.kind && (!Q[n] || Q[n].kind !== S.kind)) return false;
    return true;
  }
  function navList() { return order().filter(function (n) { return Q[n] && matches(n); }); }

  // ------------------------------------------------------------------ toast
  var toastTimer;
  function toast(msg) {
    var t = $(".ts.offline-ts");
    if (!t) {
      t = document.createElement("div");
      t.className = "ts offline-ts";
      t.setAttribute("role", "status");
      t.style.cssText = "background:var(--surface-raised);color:var(--text-primary);border:1px solid var(--border);" +
        "border-radius:var(--radius-lg);box-shadow:var(--shadow-dropdown);padding:12px 16px;font:400 14px/22px var(--font-body);" +
        "position:fixed;right:20px;bottom:20px;z-index:60;max-width:380px;white-space:pre-line";
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.display = "block";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.style.display = "none"; }, 3800);
  }

  // ------------------------------------------------------------------ sidebar
  function renderSide() {
    var c = { good: 0, bad: 0, rtry: 0, ans: 0, saved: 0 };
    Object.keys(S.ans).forEach(function (n) { var s = st(n); if (s) c[s]++; else if (hasPick(n)) c.ans++; });
    Object.keys(S.saved).forEach(function (n) { if (S.saved[n]) c.saved++; });
    var answered = c.good + c.bad + c.rtry + c.ans;
    var pct = function (x) { return (TOTAL ? (100 * x) / TOTAL : 0) + "%"; };

    var pl = $(".plabel");
    if (pl) {
      pl.querySelector("b").textContent = c.good + " / " + TOTAL + " đúng";
      pl.querySelector("span").textContent = Math.round((100 * c.good) / (TOTAL || 1)) + "%";
    }
    var tr = $(".track");
    if (tr) {
      tr.setAttribute("aria-valuenow", c.good);
      tr.setAttribute("aria-label", c.good + " / " + TOTAL + " đúng");
      $(".f-ok", tr).style.width = pct(c.good);
      $(".f-no", tr).style.width = pct(c.bad);
      $(".f-rt", tr).style.width = pct(c.rtry);
    }
    var counts = [TOTAL, TOTAL - answered, c.bad, c.good, c.saved];
    var keys = ["all", "todo", "bad", "good", "saved"];
    $$(".stabs .stab").forEach(function (b, i) {
      b.dataset.f = keys[i];
      $(".stn", b).textContent = counts[i];
      var on = S.filter === keys[i];
      b.classList.toggle("on", on);
      b.setAttribute("aria-checked", on ? "true" : "false");
    });

    var grid = $(".qgrid");
    var shown = order().filter(matches);
    $(".gcount").textContent = shown.length;
    var html = shown.map(function (n) {
      var s = st(n);
      var p = !s && hasPick(n);
      var cls = "c " + (s || (p ? "ans" : "todo")) + (n === S.cur ? " now" : "");
      var mark = s === "bad" ? '<span class="m">' + IC.x(12) + "</span>" : s === "good" ? '<span class="m">' + IC.ok(12) + "</span>" :
        p ? '<span class="m dotm"></span>' : "";
      var na = Q[n] ? "" : ' data-na="1" title="Câu ' + n + ' chưa có trong bản lưu" style="opacity:.35"';
      return '<button type="button" class="' + cls + '" aria-label="Câu ' + n + '" data-n="' + n + '"' +
        (n === S.cur ? ' aria-current="true"' : "") + na + ">" + n + (S.saved[n] ? '<span class="m" style="left:4px;right:auto;top:3px;bottom:auto;width:6px;height:6px;border-radius:50%;background:currentColor"></span>' : "") + mark + "</button>";
    }).join("");
    grid.innerHTML = html || '<p style="grid-column:1/-1;color:var(--text-muted);font:400 14px/22px var(--font-body)">Không có câu nào khớp bộ lọc.</p>';

    var g = $(".gbtn");
    if (g) g.setAttribute("aria-pressed", S.order ? "true" : "false"), g.classList.toggle("on", !!S.order);
    setPill(0, "Domain", S.domain);
    setPill(1, "Dạng câu", S.kind);
  }
  function setPill(i, label, val) {
    var p = $$(".stools .fpill")[i];
    if (!p) return;
    $(".fpl", p).textContent = val ? val : label;
    p.classList.toggle("on", !!val);
    p.style.borderColor = val ? "var(--accent-strong)" : "";
    p.style.color = val ? "var(--accent-strong)" : "";
  }

  // ------------------------------------------------------------------ question
  function renderQuestion() {
    var stack = $(".qstack");
    var n = S.cur, q = Q[n];
    if (!q) {
      stack.innerHTML = '<article class="q"><div class="qhead"><div class="qmeta"><span class="qnum">Câu ' + n +
        '</span></div></div><p class="stem">Câu này chưa có trong bản lưu offline.</p></article>';
      renderActbar();
      return;
    }
    var a = S.ans[n] || { picked: [] };
    var done = !!a.status;
    var picked = a.picked || [];
    var multi = q.multi;

    var opts = q.options.map(function (o) {
      var isPicked = picked.indexOf(o.key) >= 0;
      var cls = "o", inner = "<span lang=\"en\">" + hl(stripLang(o.html), done) + "</span>";
      if (done) {
        cls += o.correct ? " good" : isPicked ? " bad" : " dim";
        cls += " locked";
        var tags = "";
        if (o.correct) tags += '<span class="tag t-good">' + IC.ok(14) + "Đáp án đúng</span>";
        if (isPicked) tags += '<span class="tag ' + (o.correct ? "t-good" : "t-bad") + '">Bạn chọn</span>';
        if (tags) inner += '<span class="tagrow">' + tags + "</span>";
        if (o.note) inner += '<span class="onote' + (o.correct ? " ok" : "") + (S.inline ? " inline" : "") + '">' + o.note + "</span>";
      } else if (isPicked) {
        cls += " sel";
      }
      return '<button type="button" role="' + (multi ? "checkbox" : "radio") + '" aria-checked="' + (isPicked ? "true" : "false") +
        '" class="' + cls + '" data-k="' + esc(o.key) + '"' + (done ? ' aria-disabled="true"' : "") +
        '><span class="k' + (multi ? " kb" : "") + '">' + esc(o.key) + '</span><span class="t">' + inner + "</span>" +
        (done && o.note && !S.inline ? IC.hint : "") + "</button>";
    }).join("");

    var body = qtype(q) === "matrix" ? renderMatrix(q, a, done) : qtype(q) === "dropdown" ? renderDropdown(q, a, done) :
      '<div class="opts" role="group" aria-label="' + esc(q.kind) + '">' + opts + "</div>";
    var tools = D.ui.qtools || "";
    if (isRows(q)) tools = tools.replace(/<button[^>]*class="chip hoveronly"[\s\S]*?<\/button>/, "");
    var html = '<article class="q"><div class="qhead"><div class="qmeta"><span class="qnum">Câu ' + n + "</span>" +
      '<span class="kind">' + esc(q.kind) + '</span><span class="dom" lang="en">' + esc(q.domain) + "</span></div>" +
      tools + "</div>" + hl(q.stem, done) + body +
      '<span class="sr" role="status">' + (a.status === "good" ? "Đúng" : a.status === "bad" ? "Chưa đúng" : "") + "</span>" +
      (D.ui.qfoot || "") + "</article>";

    if (done) {
      var ck = isRows(q) ? [q.rows.map(function (r) { return r.correct || "?"; }).join(" · ")] : correctKeys(q);
      var sum = a.status === "good" ? '<span class="bdg bdg-ok">' + IC.ok(14) + "Bạn trả lời đúng</span>"
        : a.status === "bad" ? '<span class="bdg bdg-no">' + IC.x(14) + "Bạn trả lời chưa đúng</span>"
        : '<span class="bdg bdg-wait">' + IC.eye + "Đã xem đáp án</span>";
      html += '<section class="ex" aria-label="Giải thích"><header class="exhd"><h4>Giải thích</h4><div class="exsum">' + sum +
        '<span class="bdg bdg-idle">Đáp án đúng: ' + ck.join(", ") + "</span></div></header>" +
        '<div class="exbody">' + (q.explain || "<p>Bản lưu không có phần giải thích cho câu này.</p>") + "</div></section>";
    }
    stack.innerHTML = html;

    // tool chips
    var chips = $$(".qtools .chip", stack);
    chips.forEach(function (c) {
      var label = c.textContent.trim();
      if (label === "Lưu") {
        c.dataset.act = "save";
        c.classList.toggle("on", !!S.saved[n]);
        c.setAttribute("aria-pressed", S.saved[n] ? "true" : "false");
      } else if (label === "Dịch") {
        c.dataset.act = "translate";
        c.disabled = true;
        c.title = "Bản dịch không có trong bản lưu offline";
      } else if (/Lý do/.test(label)) {
        c.dataset.act = "inline";
        c.classList.toggle("on", S.inline);
        c.setAttribute("aria-pressed", S.inline ? "true" : "false");
      }
    });
    var rep = $(".qfoot .lnk", stack);
    if (rep) rep.dataset.act = "report";
    $$(".exlearn", stack).forEach(function (b) { b.dataset.act = "learn"; });

    renderActbar();
    var scroll = $(".appscroll");
    if (scroll) scroll.scrollTop = 0;
  }
  function rowExtra(r, i, a, done) {
    if (!done) return "";
    var pk = (a.picked || [])[i];
    var out = "";
    if (pk !== r.correct) out += '<span class="rowans">Đáp án đúng: ' + esc(r.correct || "?") + "</span>";
    if (r.note) out += '<span class="rownote">' + r.note + "</span>";
    return out;
  }
  function renderMatrix(q, a, done) {
    var picked = a.picked || [];
    var head = "<thead><tr><th scope=\"col\">Nhận định</th>" + q.cols.map(function (c) {
      return '<th scope="col" lang="en">' + esc(c) + "</th>";
    }).join("") + "</tr></thead>";
    var rows = q.rows.map(function (r, i) {
      var cells = q.cols.map(function (c) {
        var on = picked[i] === c, cls = "yn";
        if (done) cls += (r.correct === c ? " good" : on ? " bad" : "") + " locked";
        else if (on) cls += " on";
        return '<td class="pick"><button type="button" role="radio" aria-checked="' + on + '" lang="en" class="' + cls +
          '" data-row="' + i + '" data-val="' + esc(c) + '"' + (done ? ' aria-disabled="true"' : "") + ">" + esc(c) + "</button></td>";
      }).join("");
      return "<tr><td>" + hl(r.html, done) + rowExtra(r, i, a, done) + "</td>" + cells + "</tr>";
    }).join("");
    return '<div class="tw"><table>' + head + "<tbody>" + rows + "</tbody></table></div>";
  }
  var CHEV = '<svg width="16" height="16" viewBox="0 0 24 24" ' + A11 + '><path d="m6 9 6 6 6-6"></path></svg>';
  function renderDropdown(q, a, done) {
    var picked = a.picked || [];
    return '<div class="rows">' + q.rows.map(function (r, i) {
      var v = picked[i], cls = "selbtn" + (v == null ? " ph" : "");
      if (done) cls += (v === r.correct ? " good" : v == null ? "" : " bad") + " locked";
      else if (v != null) cls += " on";
      return '<div class="r"><span class="lead">' + hl(r.html, done) + '</span><button type="button" role="combobox" aria-expanded="false" class="' + cls +
        '" data-row="' + i + '" lang="en"' + (done ? ' aria-disabled="true"' : "") + "><span>" + esc(v == null ? "Chọn một đáp án" : v) + "</span>" + CHEV + "</button>" +
        rowExtra(r, i, a, done) + "</div>";
    }).join("") + "</div>";
  }
  // keyword highlights (.cue in the stem, .kw in options/rows) are part of the answer → hide until done
  function hl(h, done) { return done ? h : String(h).replace(/<span class="(?:cue|kw)">/g, "<span>"); }
  function stripLang(h) { return h.replace(/^<span lang="en">/, "").replace(/<\/span>$/, ""); }

  function renderActbar() {
    var btns = $$(".actbar .actin .btn");
    var list = navList(), i = list.indexOf(S.cur);
    var prev = btns[0], next = btns[1], redo = btns[2], show = btns[3];
    prev.dataset.act = "prev"; next.dataset.act = "next"; redo.dataset.act = "redo"; show.dataset.act = "show";
    prev.disabled = i <= 0;
    next.disabled = i < 0 ? list.length === 0 : i >= list.length - 1;
    var q = Q[S.cur], a = S.ans[S.cur];
    redo.disabled = !(a && (a.status || (a.picked && a.picked.length)));
    show.disabled = !q || !q.hasAnswer || !!(a && a.status);
    show.title = q && !q.hasAnswer ? "Câu này chưa có đáp án trong bản offline (xem tools/capture.js)" : "";
  }

  function render() { renderSide(); renderQuestion(); hideCard(); }

  // ------------------------------------------------------------------ actions
  function go(n) {
    if (!Q[n]) { toast("Câu " + n + " chưa có trong bản lưu offline.\nBổ sung trang Ctrl+S của câu này rồi build lại."); return; }
    S.cur = n; save();
    if (location.hash !== "#q=" + n) history.replaceState(null, "", "#q=" + n);
    render();
    closeDrawer();
  }
  function step(d) {
    var list = navList(), i = list.indexOf(S.cur);
    var j = i < 0 ? 0 : i + d;
    if (j >= 0 && j < list.length) go(list[j]);
  }
  function pick(key) {
    var q = Q[S.cur];
    if (!q) return;
    var a = S.ans[S.cur] || (S.ans[S.cur] = { picked: [] });
    if (a.status) return;
    if (q.options.every(function (o) { return o.key !== key; })) return;
    if (q.multi) {
      var i = a.picked.indexOf(key);
      if (i >= 0) a.picked.splice(i, 1);
      else {
        if (a.picked.length >= required(q)) a.picked.shift();
        a.picked.push(key);
      }
    } else {
      a.picked = [key];
    }
    save(); render();
  }
  function pickRow(i, val) {
    var q = Q[S.cur];
    if (!q || !isRows(q) || !q.rows[i]) return;
    var a = S.ans[S.cur] || (S.ans[S.cur] = { picked: [] });
    if (a.status) return;
    while (a.picked.length < q.rows.length) a.picked.push(null);
    a.picked[i] = val;
    save(); render();
  }

  function grade(q, a) {
    if (isRows(q)) {
      a.status = q.rows.every(function (r, i) { return a.picked[i] === r.correct; }) ? "good" : "bad";
      return;
    }
    var ck = correctKeys(q).slice().sort().join(",");
    a.status = a.picked.slice().sort().join(",") === ck ? "good" : "bad";
  }
  function reveal() {
    var q = Q[S.cur];
    if (!q || !q.hasAnswer) return;
    var a = S.ans[S.cur] || (S.ans[S.cur] = { picked: [] });
    if (a.status) return;
    var need = isRows(q) ? q.rows.length : required(q);
    var got = (a.picked || []).filter(function (x) { return x != null; }).length;
    if (got === 0) a.status = "rtry";          // chưa chọn gì → chỉ xem đáp án
    else if (got < need) {
      var left = need - got;
      return toast(isRows(q) ? "Còn " + left + " dòng chưa chọn." : "Câu này cần chọn " + need + " đáp án (còn thiếu " + left + ").");
    } else grade(q, a);
    save(); render();
  }
  function redo() {
    delete S.ans[S.cur];
    save(); render();
  }

  // ------------------------------------------------------------------ filters popover
  var menu;
  function closeMenu() { if (menu) { menu.remove(); menu = null; } }
  function openMenu(btn, field, title) {
    var vals = [];
    D.questions.forEach(function (q) { if (vals.indexOf(q[field]) < 0) vals.push(q[field]); });
    var cur = S[field];
    var items = [{ label: "Tất cả " + title.toLowerCase(), val: null }].concat(vals.map(function (v) { return { label: v, val: v }; }));
    popover(btn, items, cur, function (val) { S[field] = val; save(); render(); });
  }
  function popover(btn, items, cur, onPick) {
    closeMenu();
    menu = document.createElement("div");
    menu.setAttribute("role", "dialog");
    menu.style.cssText = "position:fixed;z-index:50;min-width:220px;max-width:320px;background:var(--surface-raised);" +
      "border:1px solid var(--border);border-radius:var(--radius-lg);box-shadow:var(--shadow-dropdown);padding:6px;display:flex;flex-direction:column;gap:2px";
    var r = btn.getBoundingClientRect();
    menu.style.left = r.left + "px";
    menu.style.top = r.bottom + 6 + "px";
    if (btn.classList.contains("selbtn")) menu.style.minWidth = r.width + "px";
    var item = function (label, val) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.style.cssText = "text-align:left;padding:8px 10px;border-radius:var(--radius-md);border:0;cursor:pointer;font:500 14px/20px var(--font-body);" +
        "background:" + (cur === val ? "var(--accent-subtle)" : "transparent") + ";color:" + (cur === val ? "var(--accent-strong)" : "var(--text-primary)");
      b.onclick = function () { closeMenu(); onPick(val); };
      menu.appendChild(b);
    };
    items.forEach(function (it) { item(it.label, it.val); });
    document.body.appendChild(menu);
    var mr = menu.getBoundingClientRect();
    if (mr.bottom > window.innerHeight - 8) menu.style.top = Math.max(8, r.top - mr.height - 6) + "px";
    if (mr.right > window.innerWidth - 8) menu.style.left = Math.max(8, window.innerWidth - mr.width - 8) + "px";
  }

  // ------------------------------------------------------------------ hover note card
  var card;
  var canHover = window.matchMedia && window.matchMedia("(hover:hover) and (pointer:fine)").matches;
  function hideCard() {
    if (card) { card.remove(); card = null; }
    $$(".o.noting").forEach(function (o) { o.classList.remove("noting"); });
  }
  function showCard(btn) {
    var q = Q[S.cur];
    if (!q) return;
    var o = q.options.filter(function (x) { return x.key === btn.dataset.k; })[0];
    if (!o || !o.note) return;
    hideCard();
    btn.classList.add("noting");
    var body = o.note.replace(/^\s*<b>[^<]*<\/b>\s*/, "");
    card = document.createElement("div");
    card.className = "onotecard" + (o.correct ? " ok" : "");
    card.setAttribute("role", "tooltip");
    card.innerHTML = '<p class="exlbl"><b class="exk ' + (o.correct ? "exk-ok" : "exk-no") + '">' + esc(o.key) + "</b>" +
      (o.correct ? "Vì sao đúng" : "Vì sao sai") + "</p><p>" + body + "</p>";
    card.style.position = "fixed";
    card.style.width = "360px";
    document.body.appendChild(card);
    var art = $(".qstack .q").getBoundingClientRect(), r = btn.getBoundingClientRect();
    var left = art.right + 16, top = r.top;
    if (left + 370 > window.innerWidth) { left = Math.max(8, r.right - 360); top = r.bottom + 8; }
    top = Math.min(top, window.innerHeight - card.offsetHeight - 8);
    card.style.left = left + "px";
    card.style.top = Math.max(8, top) + "px";
  }

  // ------------------------------------------------------------------ drawer (narrow screens)
  var drawer, sideHome;
  function openDrawer() {
    var side = $(".appside");
    if (!side || drawer) return;
    sideHome = side.parentNode;
    drawer = document.createElement("div");
    drawer.className = "drawer";
    var panel = document.createElement("div");
    panel.className = "drawerpanel";
    panel.style.cssText = "width:min(360px,88vw);height:100%;overflow:auto;padding:16px;flex-direction:column";
    drawer.appendChild(panel);
    panel.appendChild(side);
    side.style.display = "block";
    drawer.addEventListener("click", function (e) { if (e.target === drawer) closeDrawer(); });
    document.body.appendChild(drawer);
  }
  function closeDrawer() {
    if (!drawer) return;
    var side = $(".appside", drawer);
    side.style.display = "";
    sideHome.insertBefore(side, sideHome.firstChild);
    drawer.remove();
    drawer = null;
  }

  // ------------------------------------------------------------------ events
  document.addEventListener("click", function (e) {
    var t = e.target.closest("button, a");
    if (menu && !(e.target.closest && menu.contains(e.target)) && !(t && (t.classList.contains("fpill") || t.classList.contains("selbtn")))) closeMenu();
    if (!t) return;
    if (t.tagName === "A" && t.getAttribute("href") === "#") { e.preventDefault(); toast("Trang này không có trong bản lưu offline."); return; }

    if (t.classList.contains("o") && t.dataset.k) return pick(t.dataset.k);
    if (t.classList.contains("yn") && t.dataset.row) return pickRow(+t.dataset.row, t.dataset.val);
    if (t.classList.contains("selbtn") && t.dataset.row) {
      if (t.classList.contains("locked")) return;
      if (menu && menu._for === t.dataset.row) return closeMenu();
      var row = +t.dataset.row, qq = Q[S.cur], curv = ((S.ans[S.cur] || {}).picked || [])[row];
      popover(t, qq.choices.map(function (c) { return { label: c, val: c }; }), curv, function (v) { pickRow(row, v); });
      menu._for = t.dataset.row;
      return;
    }
    if (t.classList.contains("c") && t.dataset.n) return go(+t.dataset.n);
    if (t.classList.contains("stab")) { S.filter = t.dataset.f; save(); return render(); }
    if (t.classList.contains("themebtn") && !t.classList.contains("mmenu")) {
      var nt = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = nt;
      try { localStorage.setItem("aep-theme", nt); } catch (err) {}
      $$(".themebtn:not(.mmenu)").forEach(function (b) {
        var l = nt === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối";
        b.setAttribute("aria-label", l); b.title = l;
      });
      return;
    }
    if (t.classList.contains("appdrawerbtn")) return drawer ? closeDrawer() : openDrawer();
    if (t.classList.contains("sidereset")) {
      if (confirm("Xoá toàn bộ tiến độ làm bài?")) { S.ans = {}; save(); render(); }
      return;
    }
    if (t.classList.contains("gbtn")) {
      if (S.order) delete S.order;
      else {
        var arr = []; for (var i = 1; i <= TOTAL; i++) arr.push(i);
        for (var j = arr.length - 1; j > 0; j--) { var k = Math.floor(Math.random() * (j + 1)); var tmp = arr[j]; arr[j] = arr[k]; arr[k] = tmp; }
        S.order = arr;
      }
      save(); return render();
    }
    if (t.classList.contains("gico")) {
      var v = prompt("Nhập số câu (1–" + TOTAL + ") hoặc từ khoá trong đề:");
      if (!v) return;
      v = v.trim();
      if (/^\d+$/.test(v)) return go(+v);
      var low = v.toLowerCase();
      var hit = D.questions.filter(function (q) {
        return (q.stem + " " + q.domain + " " + q.options.map(function (o) { return o.html; }).join(" ") + " " + (q.rows || []).map(function (r) { return r.html; }).join(" ")).replace(/<[^>]+>/g, " ").toLowerCase().indexOf(low) >= 0;
      });
      if (hit.length) { go(hit[0].n); if (hit.length > 1) toast("Có " + hit.length + " câu khớp: " + hit.map(function (q) { return q.n; }).join(", ")); }
      else toast("Không tìm thấy câu nào khớp “" + v + "”.");
      return;
    }
    if (t.classList.contains("fpill")) {
      var idx = $$(".stools .fpill").indexOf(t);
      if (menu) return closeMenu();
      return openMenu(t, idx === 0 ? "domain" : "kind", idx === 0 ? "Domain" : "Dạng câu");
    }
    if (t.classList.contains("xbarx")) { var xb = $(".xbar"); if (xb) xb.style.display = "none"; return; }
    if (t.getAttribute("aria-label") === "Phím tắt") {
      return toast("Phím tắt:\nA–E hoặc 1–5: chọn đáp án\n← / →: câu trước / câu sau\nEnter: xem đáp án\nR: làm lại câu\nS: lưu câu");
    }

    switch (t.dataset.act) {
      case "prev": return step(-1);
      case "next": return step(1);
      case "redo": return redo();
      case "show": return reveal();
      case "save":
        if (S.saved[S.cur]) delete S.saved[S.cur]; else S.saved[S.cur] = true;
        save(); return render();
      case "inline": S.inline = !S.inline; save(); return render();
      case "report": return toast("Bản offline không gửi báo lỗi được.\nAnh/chị ghi lại số câu và báo trực tiếp cho người quản lý tài liệu.");
      case "learn": return toast("Nội dung bài học không có trong bản lưu offline.");
    }
  });

  document.addEventListener("mouseover", function (e) {
    if (!canHover || S.inline) return;
    var o = e.target.closest && e.target.closest(".o.locked");
    if (o && !o.classList.contains("noting")) showCard(o);
    else if (!o && card) hideCard();
  });
  window.addEventListener("scroll", hideCard, true);

  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    var k = e.key;
    if (k === "Escape") { closeMenu(); closeDrawer(); hideCard(); return; }
    if (k === "ArrowLeft") { e.preventDefault(); return step(-1); }
    if (k === "ArrowRight") { e.preventDefault(); return step(1); }
    if (k === "Enter" && e.target.tagName !== "BUTTON") return reveal();
    if (Q[S.cur] && isRows(Q[S.cur])) { /* A–E chỉ dùng cho câu trắc nghiệm */ }
    else if (/^[a-eA-E]$/.test(k)) return pick(k.toUpperCase());
    else if (/^[1-5]$/.test(k)) return pick("ABCDE"[+k - 1]);
    if (k === "r" || k === "R") return redo();
    if (k === "s" || k === "S") { if (S.saved[S.cur]) delete S.saved[S.cur]; else S.saved[S.cur] = true; save(); return render(); }
  });

  window.addEventListener("hashchange", function () {
    var m = /q=(\d+)/.exec(location.hash);
    if (m && +m[1] !== S.cur) go(+m[1]);
  });

  // ------------------------------------------------------------------ boot
  var m = /q=(\d+)/.exec(location.hash);
  if (m && Q[+m[1]]) S.cur = +m[1];
  if (!Q[S.cur]) S.cur = AVAIL[0] || 1;
  render();
})();
