/*
  Đường dẫn: Du_An_Hoc_May_Nang_Cao\Web\ui_enhance.js
  Mục đích : Bộ tiện ích giao diện dùng chung cho Web/index.html và Web/truc_quan.html
             (script thường, tương thích cả http://127.0.0.1:8000 lẫn file://):
             1. Vạch trượt highlight thanh menu + tự gỡ focus sau click chuột.
             2. Khối thu gọn có ghi nhớ localStorage (giữ tiêu đề + tóm tắt 1 dòng).
             3. Droplist chuyển chế độ cân đối.
             4. Bộ phân trang 3 cụm MVC (viên thuốc trượt mượt cả vị trí & độ rộng + trượt Tiến/Lùi).
*/

(function () {
  "use strict";

  var COLLAPSE_KEY = "fake-review-web-collapse-v1";
  var pillPositions = new Map();

  function esc(val) {
    return String(val == null ? "" : val).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function readCollapseMap() {
    try {
      var parsed = JSON.parse(window.localStorage.getItem(COLLAPSE_KEY) || "{}");
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_e) {
      return {};
    }
  }

  function saveCollapseMap(map) {
    try {
      window.localStorage.setItem(COLLAPSE_KEY, JSON.stringify(map));
    } catch (_e) {
      /* ignore */
    }
  }

  /* ---------- 1. Thanh menu: vạch trượt mượt + gỡ focus sau click chuột ---------- */
  function syncMenuIndicator() {
    var nav = document.getElementById("main-menu");
    if (!nav) return;
    var active = nav.querySelector(".menu-item.is-active");
    var bar = nav.querySelector(".menu-indicator");
    if (!active) {
      if (bar) bar.style.opacity = "0";
      return;
    }
    if (!bar) {
      bar = document.createElement("span");
      bar.className = "menu-indicator";
      bar.setAttribute("aria-hidden", "true");
      nav.appendChild(bar);
    }
    bar.style.opacity = "1";
    bar.style.height = Math.max(active.offsetHeight - 14, 14) + "px";
    bar.style.transform = "translateY(" + (active.offsetTop + 7) + "px)";
  }

  function initMenuEnhancements() {
    var nav = document.getElementById("main-menu");
    if (nav) {
      syncMenuIndicator();
      window.addEventListener("resize", syncMenuIndicator);
      new MutationObserver(function () {
        window.setTimeout(syncMenuIndicator, 40);
        window.setTimeout(syncMenuIndicator, 250);
      }).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-sidebar", "data-theme"]
      });
    }

    document.addEventListener("click", function (ev) {
      if (ev.detail === 0) return; // Giữ focus khi nhấn Enter/Space từ bàn phím
      var menuBtn = ev.target.closest(".menu-item, .menu-toggle, .pg-number, .pg-step, .pg-go");
      if (menuBtn && typeof menuBtn.blur === "function") {
        window.requestAnimationFrame(function () {
          menuBtn.blur();
        });
      }
    });
  }

  /* ---------- 2. Khối thu gọn lưu localStorage ---------- */
  function refreshCollapsibleCards(root) {
    var scope = root || document;
    var map = readCollapseMap();
    var cards = scope.querySelectorAll("[data-web-collapse]");

    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var key = card.getAttribute("data-web-collapse");
      var head = card.querySelector(":scope > .section-heading");
      if (!key || !head) continue;

      if (card.getAttribute("data-collapse-ready") !== "1") {
        card.setAttribute("data-collapse-ready", "1");
        card.classList.add("web-collapsible-card");

        var bodyWrap = document.createElement("div");
        bodyWrap.className = "web-collapsible-body";
        var inner = document.createElement("div");
        inner.className = "web-collapsible-inner";

        var children = Array.prototype.slice.call(card.children);
        for (var c = 0; c < children.length; c++) {
          if (children[c] !== head) {
            inner.appendChild(children[c]);
          }
        }
        bodyWrap.appendChild(inner);
        card.appendChild(bodyWrap);

        var tools = document.createElement("div");
        tools.className = "web-collapse-tools";
        var headChildren = Array.prototype.slice.call(head.children);
        if (headChildren.length > 1) {
          for (var hc = 1; hc < headChildren.length; hc++) {
            tools.appendChild(headChildren[hc]);
          }
        }
        var summaryEl = document.createElement("span");
        summaryEl.className = "web-collapse-summary";
        summaryEl.setAttribute("data-web-collapse-summary", "1");
        tools.insertBefore(summaryEl, tools.firstChild);

        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "web-collapse-btn";
        btn.setAttribute("data-web-collapse-toggle", key);
        tools.appendChild(btn);

        head.appendChild(tools);
      }

      var collapsed = Boolean(map[key]);
      card.classList.toggle("is-collapsed", collapsed);
      var bWrap = card.querySelector(":scope > .web-collapsible-body");
      if (bWrap) bWrap.setAttribute("aria-hidden", collapsed ? "true" : "false");

      var sumEl = head.querySelector("[data-web-collapse-summary]");
      if (sumEl) {
        var sumText = card.getAttribute("data-collapse-summary") || "";
        sumEl.textContent = sumText;
        sumEl.hidden = !collapsed || !sumText;
      }

      var tBtn = head.querySelector("[data-web-collapse-toggle]");
      if (tBtn) {
        tBtn.classList.toggle("is-collapsed", collapsed);
        tBtn.setAttribute("aria-expanded", collapsed ? "false" : "true");
        tBtn.innerHTML =
          "<span>" + (collapsed ? "Mở rộng" : "Thu gọn") + "</span>" +
          '<i class="web-collapse-chevron" aria-hidden="true">&#9662;</i>';
      }
    }
  }

  function initCollapsibleAndDroplist() {
    refreshCollapsibleCards(document);

    document.addEventListener("click", function (ev) {
      var toggleBtn = ev.target.closest("[data-web-collapse-toggle]");
      if (toggleBtn) {
        if (ev.detail > 0) toggleBtn.blur();
        var key = toggleBtn.getAttribute("data-web-collapse-toggle");
        var map = readCollapseMap();
        map[key] = !map[key];
        saveCollapseMap(map);
        refreshCollapsibleCards(document);
        return;
      }

      var dropBtn = ev.target.closest("[data-web-droplist-toggle]");
      if (dropBtn) {
        if (ev.detail > 0) dropBtn.blur();
        var wrap = dropBtn.closest("[data-web-droplist]");
        if (!wrap) return;
        var nextOpen = !wrap.classList.contains("is-open");
        wrap.classList.toggle("is-open", nextOpen);
        dropBtn.setAttribute("aria-expanded", nextOpen ? "true" : "false");
        return;
      }

      if (!ev.target.closest("[data-web-droplist]")) {
        var opens = document.querySelectorAll("[data-web-droplist].is-open");
        for (var i = 0; i < opens.length; i++) {
          opens[i].classList.remove("is-open");
          var tb = opens[i].querySelector("[data-web-droplist-toggle]");
          if (tb) tb.setAttribute("aria-expanded", "false");
        }
      }
    });

    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") {
        var opens = document.querySelectorAll("[data-web-droplist].is-open");
        for (var i = 0; i < opens.length; i++) {
          opens[i].classList.remove("is-open");
        }
      }
    });
  }

  /* ---------- 3. Bộ phân trang 3 cụm MVC dùng chung cho Web/ ---------- */
  function renderPagerHtml(opts) {
    var totalPages = Math.max(1, Number(opts.totalPages) || 1);
    var page = Math.min(totalPages, Math.max(1, Number(opts.page) || 1));
    var totalItems = Math.max(0, Number(opts.totalItems) || 0);
    var pageSize = Math.max(1, Number(opts.pageSize) || 25);
    var start = Number(opts.start) || 0;
    var unit = opts.unit || "dòng";
    var key = opts.key || "default";
    var sizes = opts.sizes || [15, 25, 50, 100];
    var extraHtml = opts.extraHtml || "";

    var set = {};
    var candidates = [1, totalPages, page - 1, page, page + 1];
    if (page <= 2 && totalPages >= 4) candidates.push(3);
    if (page >= totalPages - 1 && totalPages >= 4) candidates.push(totalPages - 2);
    for (var i = 0; i < candidates.length; i++) {
      var p = candidates[i];
      if (p >= 1 && p <= totalPages) set[p] = true;
    }
    var pages = Object.keys(set).map(Number).sort(function (a, b) { return a - b; });
    var btns = [];
    var prev = 0;
    for (var j = 0; j < pages.length; j++) {
      var num = pages[j];
      if (num - prev > 1) {
        btns.push('<span class="pg-ellipsis" aria-hidden="true">•••</span>');
      }
      var isAct = num === page;
      btns.push(
        '<button type="button" class="pg-number' + (isAct ? " is-active" : "") + '" ' +
        'data-web-page="' + num + '" data-pg-owner="' + esc(key) + '" ' +
        'aria-label="Trang ' + num + '" aria-current="' + (isAct ? "page" : "false") + '">' + num + "</button>"
      );
      prev = num;
    }

    var fromNum = totalItems > 0 ? Math.min(start + 1, totalItems) : 0;
    var toNum = totalItems > 0 ? Math.min(start + pageSize, totalItems) : 0;

    var allSizes = sizes.slice();
    if (allSizes.indexOf(pageSize) === -1) allSizes.push(pageSize);
    allSizes.sort(function (a, b) { return a - b; });

    var sizeSelect =
      '<label class="pg-size-box" title="Số mục trên mỗi trang">' +
      "<span>Hiển thị</span>" +
      '<select class="pg-size-select" data-web-pg-size data-pg-owner="' + esc(key) + '">' +
      allSizes.map(function (sz) {
        return '<option value="' + sz + '"' + (sz === pageSize ? " selected" : "") + ">" + sz + " / trang</option>";
      }).join("") +
      "</select></label>";

    var showEdges = totalPages > 3;
    var jumpHtml = totalPages > 1
      ? '<form class="pg-jump-form" data-web-jump-form data-pg-owner="' + esc(key) + '">' +
        '<label for="web-jump-' + esc(key) + '">Đến trang</label>' +
        '<input id="web-jump-' + esc(key) + '" type="text" inputmode="numeric" pattern="[0-9]*" ' +
        'data-max="' + totalPages + '" value="' + page + '" data-web-jump-input>' +
        '<span class="pg-jump-total">/ ' + totalPages + "</span>" +
        '<button class="pg-go" type="submit">Đi</button></form>'
      : '<span class="pg-single-tag">Trang 1 / 1</span>';

    return (
      '<nav class="pagination-unified" data-pg-key="' + esc(key) + '" aria-label="Phân trang ' + esc(unit) + '">' +
        '<div class="pg-cluster pg-cluster--meta">' +
          '<span class="pg-summary">Đang xem <b>' + fromNum.toLocaleString("vi-VN") + "–" + toNum.toLocaleString("vi-VN") +
          "</b> trên <b>" + totalItems.toLocaleString("vi-VN") + "</b> " + esc(unit) + "</span>" +
          sizeSelect +
          extraHtml +
        "</div>" +
        '<div class="pg-cluster pg-cluster--nav">' +
          (showEdges ? '<button type="button" class="pg-step pg-step--edge" data-web-page="1" data-pg-owner="' + esc(key) + '"' + (page <= 1 ? " disabled" : "") + ' title="Trang đầu">&laquo;</button>' : "") +
          '<button type="button" class="pg-step" data-web-page="' + (page - 1) + '" data-pg-owner="' + esc(key) + '"' + (page <= 1 ? " disabled" : "") + ' title="Trang trước">&lsaquo;</button>' +
          '<div class="pg-window"><span class="pg-active-pill" aria-hidden="true"></span>' + btns.join("") + "</div>" +
          '<button type="button" class="pg-step" data-web-page="' + (page + 1) + '" data-pg-owner="' + esc(key) + '"' + (page >= totalPages ? " disabled" : "") + ' title="Trang sau">&rsaquo;</button>' +
          (showEdges ? '<button type="button" class="pg-step pg-step--edge" data-web-page="' + totalPages + '" data-pg-owner="' + esc(key) + '"' + (page >= totalPages ? " disabled" : "") + ' title="Trang cuối">&raquo;</button>' : "") +
        "</div>" +
        '<div class="pg-cluster pg-cluster--jump">' + jumpHtml + "</div>" +
        '<span class="pg-processing" aria-hidden="true"></span>' +
      "</nav>"
    );
  }

  function syncPagerPill(host) {
    if (!host) return;
    var navs = host.classList && host.classList.contains("pagination-unified")
      ? [host]
      : host.querySelectorAll(".pagination-unified");
    for (var i = 0; i < navs.length; i++) {
      var nav = navs[i];
      var win = nav.querySelector(".pg-window");
      var pill = nav.querySelector(".pg-active-pill");
      var active = nav.querySelector(".pg-number.is-active");
      if (!win || !pill || !active) continue;

      var key = nav.getAttribute("data-pg-key") || "default";
      var x = active.offsetLeft;
      var w = active.offsetWidth;
      var old = pillPositions.get(key);
      win.style.position = "relative";
      pill.classList.remove("is-glow");

      if (old && (old.x !== x || old.w !== w) && w > 0) {
        pill.classList.remove("is-ready");
        pill.style.width = old.w + "px";
        pill.style.transform = "translateX(" + old.x + "px)";
        pill.getBoundingClientRect();
        (function (p, targetW, targetX) {
          window.requestAnimationFrame(function () {
            p.classList.add("is-ready");
            p.style.width = targetW + "px";
            p.style.transform = "translateX(" + targetX + "px)";
          });
          p.addEventListener("transitionend", function onEnd(ev) {
            if (ev.propertyName === "transform") {
              p.classList.add("is-glow");
              p.removeEventListener("transitionend", onEnd);
            }
          });
        })(pill, w, x);
      } else if (w > 0) {
        pill.style.width = w + "px";
        pill.style.transform = "translateX(" + x + "px)";
        (function (p) {
          window.requestAnimationFrame(function () { p.classList.add("is-ready"); });
        })(pill);
      }
      if (w > 0) {
        pillPositions.set(key, { x: x, w: w });
      }
    }
  }

  function triggerTableSlide(tableEl, direction, scrollTopTarget) {
    if (!tableEl) return;
    tableEl.removeAttribute("data-page-transition");
    void tableEl.offsetWidth;
    tableEl.setAttribute("data-direction", direction === "prev" ? "prev" : "next");
    tableEl.setAttribute("data-page-transition", "true");
    var rows = tableEl.querySelectorAll("tbody > tr");
    for (var i = 0; i < rows.length; i++) {
      rows[i].style.setProperty("--row-delay", Math.min(i, 11) * 24 + "ms");
    }
    if (scrollTopTarget) {
      var rect = scrollTopTarget.getBoundingClientRect();
      if (rect.top < 20) {
        scrollTopTarget.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }

  window.WebUiEnhance = {
    refreshCollapsibleCards: refreshCollapsibleCards,
    syncMenuIndicator: syncMenuIndicator,
    renderPagerHtml: renderPagerHtml,
    syncPagerPill: syncPagerPill,
    triggerTableSlide: triggerTableSlide
  };

  document.addEventListener("DOMContentLoaded", function () {
    initMenuEnhancements();
    initCollapsibleAndDroplist();
  });
})();


/* ============================================================================
   HỘP THOẠI THIẾT LẬP HIỂN THỊ CHO TẦNG HỌC MÁY (SÁNG/TỐI, MÁY CHIẾU, ĐỌC GỌN)
   ============================================================================ */
(function initMlDisplaySettings() {
  var KEY_THEME = "fake-review-theme";
  var KEY_PROJECTOR = "fake-review-projector";
  var KEY_COMPACT = "fake-review-compact-notes";

  function readFlag(key) {
    try { return window.localStorage.getItem(key) === "on"; } catch (_e) { return false; }
  }
  function writeFlag(key, on) {
    try { window.localStorage.setItem(key, on ? "on" : "off"); } catch (_e) {}
  }

  function applyDisplayPrefs() {
    var root = document.documentElement;
    root.setAttribute("data-projector", readFlag(KEY_PROJECTOR) ? "on" : "off");
    root.setAttribute("data-compact-notes", readFlag(KEY_COMPACT) ? "on" : "off");
  }

  function setTheme(theme) {
    var cur = document.documentElement.getAttribute("data-theme") || "light";
    if (cur === theme) return;
    if (typeof window.__mlSwitchTheme === "function") {
      window.__mlSwitchTheme();
      return;
    }
    document.documentElement.setAttribute("data-theme", theme);
    try { window.localStorage.setItem(KEY_THEME, theme); } catch (_e) {}
  }

  function openSettingsModal() {
    var existing = document.getElementById("ml-display-settings-overlay");
    if (existing) existing.remove();

    var isDark = (document.documentElement.getAttribute("data-theme") || "light") === "dark";
    var isProjector = readFlag(KEY_PROJECTOR);
    var isCompact = readFlag(KEY_COMPACT);

    var overlay = document.createElement("div");
    overlay.id = "ml-display-settings-overlay";
    overlay.className = "ml-settings-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Thiết lập hiển thị ML Studio");

    overlay.innerHTML =
      '<div class="ml-settings-card">' +
        '<div class="ml-settings-head">' +
          '<div>' +
            '<p class="ml-settings-eyebrow">TRUSTREVIEW · ML STUDIO</p>' +
            '<h2 class="ml-settings-title">Thiết lập hiển thị</h2>' +
          '</div>' +
          '<button type="button" class="ml-settings-close" data-ml-set-close aria-label="Đóng">&times;</button>' +
        '</div>' +
        '<div class="ml-settings-body">' +
          '<label class="ml-settings-row">' +
            '<span class="ml-settings-row__text">' +
              '<strong>Giao diện tối (Dark mode)</strong>' +
              '<small>Giảm chói mắt trong phòng tối; tự đồng bộ màu biểu đồ.</small>' +
            '</span>' +
            '<input type="checkbox" class="ml-switch" data-ml-pref="dark"' + (isDark ? " checked" : "") + '>' +
          '</label>' +
          '<label class="ml-settings-row">' +
            '<span class="ml-settings-row__text">' +
              '<strong>Chế độ Máy chiếu (+12% cỡ chữ)</strong>' +
              '<small>Tăng kích thước chữ, bảng số liệu và độ tương phản để đọc rõ từ xa.</small>' +
            '</span>' +
            '<input type="checkbox" class="ml-switch" data-ml-pref="projector"' + (isProjector ? " checked" : "") + '>' +
          '</label>' +
          '<label class="ml-settings-row">' +
            '<span class="ml-settings-row__text">' +
              '<strong>Chế độ Đọc gọn (Ẩn chú thích dài)</strong>' +
              '<small>Ẩn các đoạn hướng dẫn phụ, chỉ giữ số liệu KPI, bảng và nút thao tác.</small>' +
            '</span>' +
            '<input type="checkbox" class="ml-switch" data-ml-pref="compact"' + (isCompact ? " checked" : "") + '>' +
          '</label>' +
        '</div>' +
        '<div class="ml-settings-foot">' +
          '<button type="button" class="secondary-button" data-ml-set-reset>Đặt lại mặc định</button>' +
          '<button type="button" class="primary-button" data-ml-set-close>Xong</button>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);

    overlay.addEventListener("click", function (ev) {
      if (ev.target === overlay || ev.target.closest("[data-ml-set-close]")) {
        overlay.remove();
        return;
      }
      if (ev.target.closest("[data-ml-set-reset]")) {
        setTheme("light");
        writeFlag(KEY_PROJECTOR, false);
        writeFlag(KEY_COMPACT, false);
        applyDisplayPrefs();
        overlay.querySelectorAll("[data-ml-pref]").forEach(function (inp) { inp.checked = false; });
      }
    });

    overlay.addEventListener("change", function (ev) {
      var pref = ev.target && ev.target.getAttribute("data-ml-pref");
      if (!pref) return;
      if (pref === "dark") {
        setTheme(ev.target.checked ? "dark" : "light");
      } else if (pref === "projector") {
        writeFlag(KEY_PROJECTOR, ev.target.checked);
        applyDisplayPrefs();
      } else if (pref === "compact") {
        writeFlag(KEY_COMPACT, ev.target.checked);
        applyDisplayPrefs();
      }
    });
  }

  applyDisplayPrefs();
  document.addEventListener("DOMContentLoaded", function () {
    var btn = document.getElementById("menu-settings");
    if (btn) {
      btn.addEventListener("click", openSettingsModal);
    }
  });
})();
