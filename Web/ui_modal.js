/*
  Đường dẫn: Du_An_Hoc_May_Nang_Cao\Web\ui_modal.js
  Mục đích : Thư viện modal + toast DÙNG CHUNG cho toàn dự án (Web học máy,
             ứng dụng Blockchain MVC, Quản trị sàn, Sàn giả lập).
             Thay thế hoàn toàn alert()/confirm()/prompt() và việc mở tab mới
             không báo trước bằng modal hiện đại mang màu sắc của từng trang.
  Cách nạp : script thường (không phải module) để chạy được cả file:// lẫn
             trang dùng ES module:
               - Web/*.html                  : <script src="ui_modal.js">
               - Blockchain / Sàn (qua server): <script src="/ui_modal.js">
  API      : window.UiModal
    .alert({ title, message, html, variant, okText })            -> Promise<void>
    .confirm({ title, message, html, variant, confirmText,
               cancelText, typeToConfirm })                      -> Promise<boolean>
    .prompt({ title, message, label, placeholder, value,
              multiline, required, maxLength, confirmText })     -> Promise<string|null>
    .confirmNavigate(url, { title, message })                    -> Promise<'new'|'same'|null>
    .open({ title, subtitle, message, html, content, size,
            variant, actions, dismissible, onOpen })             -> { el, body, close, result }
    .show(dialogEl) / .hide(dialogEl, value)   : nâng cấp <dialog class="ui-modal"> có sẵn
    .layer.open(el, { key, dismiss }) / .layer.close(el)
                                              : lõi chung cho Drawer & overlay tự vẽ
                                                (khoá cuộn, Esc, bẫy focus, trả focus)
    .toast(message, { variant, title, duration, actions })      -> { close }
*/

(function () {
  "use strict";

  if (window.UiModal && window.UiModal.__version) {
    return; // Đã nạp ở trang này (ví dụ vừa có thẻ tĩnh vừa có loader động).
  }

  var VARIANT_ICON = {
    info: "i",
    success: "\u2713",
    warning: "!",
    danger: "!",
    question: "?",
    link: "\u2197"
  };

  var FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), ' +
    'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function prefersReducedMotion() {
    return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  /* ============================================================
     1. Khoá cuộn trang khi có bất kỳ lớp phủ nào đang mở
     ============================================================ */
  var layerStack = []; // { el, key, dismiss, returnFocus }

  function pruneLayers() {
    layerStack = layerStack.filter(function (entry) {
      return entry.el.isConnected;
    });
  }

  function openDialogs() {
    return Array.prototype.slice.call(document.querySelectorAll("dialog.ui-modal[open]"));
  }

  function syncScrollLock() {
    pruneLayers();
    var locked = layerStack.length > 0 || openDialogs().length > 0;
    document.documentElement.classList.toggle("ui-scroll-locked", locked);
  }

  /* ============================================================
     2. Lõi lớp phủ cho Drawer / overlay tự vẽ (không phải <dialog>)
     ============================================================ */
  function defaultDismiss(el) {
    var target = el.querySelector(
      "[data-ui-dismiss], .drawer-backdrop[data-hanh-dong], .modal-backdrop[data-hanh-dong], " +
      "[data-modal-close], .ui-overlay__backdrop[data-hanh-dong]"
    );
    if (target && !target.disabled) {
      target.click();
    }
  }

  var layer = {
    open: function (el, options) {
      if (!el) return;
      var opts = options || {};
      pruneLayers();
      var existing = null;
      for (var i = 0; i < layerStack.length; i++) {
        if (layerStack[i].el === el || (opts.key && layerStack[i].key === opts.key)) {
          existing = layerStack[i];
          break;
        }
      }
      if (existing) {
        // Overlay được vẽ lại (innerHTML mới): giữ focus gốc, cập nhật phần tử.
        existing.el = el;
        existing.dismiss = opts.dismiss || existing.dismiss;
      } else {
        var active = document.activeElement;
        layerStack.push({
          el: el,
          key: opts.key || "",
          dismiss: opts.dismiss || null,
          returnFocus: active && active !== document.body ? active : null
        });
        if (opts.autoFocus !== false) {
          window.requestAnimationFrame(function () {
            if (el.contains(document.activeElement)) return;
            var first = el.querySelector("[autofocus]") || el.querySelector(FOCUSABLE);
            if (first && typeof first.focus === "function") {
              first.focus({ preventScroll: true });
            }
          });
        }
      }
      syncScrollLock();
    },

    close: function (el, options) {
      var opts = options || {};
      var entry = null;
      layerStack = layerStack.filter(function (item) {
        var match = item.el === el || (opts.key && item.key === opts.key);
        if (match) entry = item;
        return !match;
      });
      syncScrollLock();
      if (entry && entry.returnFocus && entry.returnFocus.isConnected && opts.restoreFocus !== false) {
        try {
          entry.returnFocus.focus({ preventScroll: true });
        } catch (_e) {
          /* phần tử không nhận focus */
        }
      }
    },

    top: function () {
      pruneLayers();
      return layerStack.length ? layerStack[layerStack.length - 1] : null;
    }
  };

  // Esc + bẫy Tab cho lớp phủ tự vẽ đang nằm trên cùng. <dialog> tự xử lý.
  document.addEventListener("keydown", function (event) {
    var top = layer.top();
    if (!top) return;
    // Nếu đang có <dialog> mở nằm trên drawer thì để dialog tự xử lý.
    var dialogs = openDialogs();
    if (dialogs.length && !top.el.contains(dialogs[dialogs.length - 1])) return;

    if (event.key === "Escape") {
      event.preventDefault();
      if (top.dismiss) {
        top.dismiss(top.el);
      } else {
        defaultDismiss(top.el);
      }
      return;
    }
    if (event.key === "Tab") {
      var nodes = Array.prototype.filter.call(top.el.querySelectorAll(FOCUSABLE), function (node) {
        return node.offsetParent !== null || node === document.activeElement;
      });
      if (!nodes.length) return;
      var first = nodes[0];
      var last = nodes[nodes.length - 1];
      if (!top.el.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  /* ============================================================
     3. Nâng cấp <dialog class="ui-modal"> có sẵn (show/hide có hiệu ứng)
     ============================================================ */
  function isStatic(dialog) {
    return dialog.getAttribute("data-ui-dismiss") === "static" || dialog.classList.contains("is-busy");
  }

  function show(dialog) {
    if (!dialog) return;
    dialog.classList.add("ui-modal");
    dialog.classList.remove("is-closing");
    if (!dialog.open) {
      if (typeof dialog.showModal === "function") {
        dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
      }
    }
    syncScrollLock();
  }

  function hide(dialog, value) {
    if (!dialog || !dialog.open || dialog.classList.contains("is-closing")) return;
    var finish = function () {
      dialog.classList.remove("is-closing");
      if (dialog.open) {
        if (typeof dialog.close === "function") {
          dialog.close(value == null ? "" : String(value));
        } else {
          dialog.removeAttribute("open");
        }
      }
      syncScrollLock();
    };
    if (prefersReducedMotion()) {
      finish();
      return;
    }
    dialog.classList.add("is-closing");
    window.setTimeout(finish, 170);
  }

  function dismissDialog(dialog) {
    var evt;
    try {
      evt = new CustomEvent("ui-modal-dismiss", { cancelable: true });
    } catch (_e) {
      evt = document.createEvent("CustomEvent");
      evt.initCustomEvent("ui-modal-dismiss", false, true, null);
    }
    if (dialog.dispatchEvent(evt)) {
      hide(dialog, "dismiss");
    }
  }

  // Esc trên <dialog>: thay đóng tức thì bằng đóng có hiệu ứng; dialog tĩnh thì chặn.
  document.addEventListener("cancel", function (event) {
    var dialog = event.target;
    if (!dialog || dialog.tagName !== "DIALOG" || !dialog.classList.contains("ui-modal")) return;
    event.preventDefault();
    if (!isStatic(dialog)) {
      dismissDialog(dialog);
    } else {
      dialog.classList.remove("is-shaking");
      void dialog.offsetWidth;
      dialog.classList.add("is-shaking");
    }
  }, true);

  // Click ra vùng nền mờ quanh <dialog>: so toạ độ với khung, vì click vào
  // padding của dialog cũng có target là chính dialog.
  document.addEventListener("click", function (event) {
    var dialog = event.target;
    if (!dialog || dialog.tagName !== "DIALOG" || !dialog.classList.contains("ui-modal") || !dialog.open) return;
    if (event.detail === 0) return; // Enter/Space từ bàn phím
    var rect = dialog.getBoundingClientRect();
    var inside = event.clientX >= rect.left && event.clientX <= rect.right &&
      event.clientY >= rect.top && event.clientY <= rect.bottom;
    if (inside) return;
    if (isStatic(dialog)) {
      dialog.classList.remove("is-shaking");
      void dialog.offsetWidth;
      dialog.classList.add("is-shaking");
      return;
    }
    dismissDialog(dialog);
  });

  // Nút đóng chuẩn trong mọi <dialog class="ui-modal">.
  document.addEventListener("click", function (event) {
    var btn = event.target.closest && event.target.closest("[data-ui-close]");
    if (!btn) return;
    var dialog = btn.closest("dialog.ui-modal");
    if (dialog) {
      event.preventDefault();
      hide(dialog, btn.getAttribute("data-ui-close") || "close");
    }
  });

  // Mọi đường đóng (form method=dialog, .close() trực tiếp) đều cập nhật khoá cuộn.
  document.addEventListener("close", function (event) {
    if (event.target && event.target.tagName === "DIALOG") {
      syncScrollLock();
    }
  }, true);

  /* ============================================================
     4. Modal dựng sẵn: open / alert / confirm / prompt
     ============================================================ */
  function buttonHtml(action, index) {
    var cls = "ui-btn";
    if (action.variant === "primary") cls += " ui-btn--primary";
    if (action.variant === "danger") cls += " ui-btn--danger";
    if (action.variant === "ghost") cls += " ui-btn--ghost";
    return '<button type="button" class="' + cls + '" data-ui-action="' + index + '"' +
      (action.autofocus ? " autofocus" : "") +
      (action.disabled ? " disabled" : "") + ">" + esc(action.label) + "</button>";
  }

  function open(options) {
    var opts = options || {};
    var variant = opts.variant || "info";
    var size = opts.size || "sm";
    var actions = Array.isArray(opts.actions) && opts.actions.length
      ? opts.actions
      : [{ label: "Đóng", value: true, variant: "primary", autofocus: true }];
    var dismissible = opts.dismissible !== false;
    var dismissValue = Object.prototype.hasOwnProperty.call(opts, "dismissValue") ? opts.dismissValue : null;

    var dialog = document.createElement("dialog");
    dialog.className = "ui-modal ui-modal--built ui-modal--" + size + " ui-modal--" + variant +
      (opts.className ? " " + opts.className : "");
    dialog.setAttribute("aria-labelledby", "ui-modal-title-" + Date.now());
    if (!dismissible) dialog.setAttribute("data-ui-dismiss", "static");
    var titleId = dialog.getAttribute("aria-labelledby");

    var showIcon = opts.icon !== false;
    var iconText = typeof opts.icon === "string" ? opts.icon : (VARIANT_ICON[variant] || "i");

    dialog.innerHTML =
      '<header class="ui-modal__head">' +
        (showIcon ? '<span class="ui-modal__icon" aria-hidden="true">' + esc(iconText) + "</span>" : "") +
        '<div class="ui-modal__titles">' +
          (opts.eyebrow ? '<p class="ui-modal__eyebrow">' + esc(opts.eyebrow) + "</p>" : "") +
          '<h2 class="ui-modal__title" id="' + titleId + '">' + esc(opts.title || "Thông báo") + "</h2>" +
          (opts.subtitle ? '<p class="ui-modal__sub">' + esc(opts.subtitle) + "</p>" : "") +
        "</div>" +
        (dismissible ? '<button type="button" class="ui-modal__close" data-ui-close="dismiss" aria-label="Đóng">&times;</button>' : "") +
      "</header>" +
      '<div class="ui-modal__body"></div>' +
      '<footer class="ui-modal__foot">' + actions.map(buttonHtml).join("") + "</footer>";

    var body = dialog.querySelector(".ui-modal__body");
    if (opts.message) {
      String(opts.message).split(/\n+/).forEach(function (line) {
        var p = document.createElement("p");
        p.className = "ui-modal__text";
        p.textContent = line;
        body.appendChild(p);
      });
    }
    if (opts.html) {
      var htmlWrap = document.createElement("div");
      htmlWrap.className = "ui-modal__html";
      htmlWrap.innerHTML = opts.html;
      body.appendChild(htmlWrap);
    }
    if (opts.content instanceof Node) {
      body.appendChild(opts.content);
    }
    if (!body.childNodes.length) {
      body.hidden = true;
    }

    var settled = false;
    var resolveFn;
    var result = new Promise(function (resolve) {
      resolveFn = resolve;
    });

    function close(value) {
      if (settled) return;
      settled = true;
      resolveFn(value);
      hide(dialog, "done");
      window.setTimeout(function () {
        if (dialog.isConnected) dialog.remove();
      }, 260);
    }

    dialog.addEventListener("ui-modal-dismiss", function (event) {
      event.preventDefault();
      close(dismissValue);
    });
    dialog.addEventListener("close", function () {
      if (!settled) {
        settled = true;
        resolveFn(dismissValue);
      }
      window.setTimeout(function () {
        if (dialog.isConnected) dialog.remove();
      }, 60);
    });
    dialog.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-ui-action]");
      if (!btn || btn.disabled) return;
      var action = actions[Number(btn.getAttribute("data-ui-action"))];
      if (!action) return;
      var value = Object.prototype.hasOwnProperty.call(action, "value") ? action.value : action.label;
      if (typeof action.onClick === "function") {
        var keep = action.onClick({ el: dialog, body: body, close: close, value: value });
        if (keep === false) return;
      }
      if (typeof opts.beforeClose === "function" && opts.beforeClose(value, { el: dialog, body: body }) === false) {
        return;
      }
      close(value);
    });

    document.body.appendChild(dialog);
    show(dialog);
    var handle = { el: dialog, body: body, close: close, result: result };
    if (typeof opts.onOpen === "function") {
      opts.onOpen(handle);
    }
    // Focus nút autofocus (showModal chỉ tự focus phần tử đầu tiên).
    var auto = dialog.querySelector("[autofocus]");
    if (auto) {
      window.requestAnimationFrame(function () {
        auto.focus({ preventScroll: true });
      });
    }
    return handle;
  }

  function alertModal(options) {
    var opts = typeof options === "string" ? { message: options } : (options || {});
    var handle = open({
      title: opts.title || (opts.variant === "danger" ? "Không thực hiện được" : "Thông báo"),
      subtitle: opts.subtitle,
      message: opts.message,
      html: opts.html,
      variant: opts.variant || "info",
      size: opts.size || "sm",
      dismissValue: undefined,
      actions: [{ label: opts.okText || "Đã hiểu", value: undefined, variant: "primary", autofocus: true }]
    });
    return handle.result.then(function () {
      return undefined;
    });
  }

  function confirmModal(options) {
    var opts = typeof options === "string" ? { message: options } : (options || {});
    var danger = opts.variant === "danger";
    var typeText = opts.typeToConfirm ? String(opts.typeToConfirm) : "";
    var content = null;

    if (typeText) {
      content = document.createElement("label");
      content.className = "ui-field ui-field--confirm";
      content.innerHTML =
        '<span class="ui-field__label">Gõ <code>' + esc(typeText) + "</code> để mở khoá nút xác nhận</span>" +
        '<input class="ui-input" type="text" autocomplete="off" spellcheck="false" data-ui-type-confirm>';
    }

    var handle = open({
      title: opts.title || "Xác nhận thao tác",
      subtitle: opts.subtitle,
      message: opts.message,
      html: opts.html,
      content: content,
      variant: opts.variant || "question",
      size: opts.size || "sm",
      // Thao tác phá huỷ: không đóng khi click nền, focus mặc định vào Huỷ.
      dismissible: danger ? false : opts.dismissible !== false,
      dismissValue: false,
      actions: [
        { label: opts.cancelText || "Hủy", value: false, variant: "ghost", autofocus: danger || Boolean(typeText) },
        {
          label: opts.confirmText || "Xác nhận",
          value: true,
          variant: danger ? "danger" : "primary",
          autofocus: !danger && !typeText,
          disabled: Boolean(typeText)
        }
      ],
      onOpen: function (h) {
        if (danger) {
          // Dialog tĩnh vẫn cho thoát bằng nút Hủy hoặc Esc có chủ đích.
          h.el.addEventListener("keydown", function (event) {
            if (event.key === "Escape") {
              event.preventDefault();
              h.close(false);
            }
          });
        }
        if (!typeText) return;
        var input = h.el.querySelector("[data-ui-type-confirm]");
        var okBtn = h.el.querySelector('[data-ui-action="1"]');
        input.addEventListener("input", function () {
          okBtn.disabled = input.value.trim() !== typeText;
        });
        input.addEventListener("keydown", function (event) {
          if (event.key === "Enter" && !okBtn.disabled) {
            event.preventDefault();
            okBtn.click();
          }
        });
        window.requestAnimationFrame(function () {
          input.focus();
        });
      }
    });
    return handle.result.then(function (value) {
      return value === true;
    });
  }

  function promptModal(options) {
    var opts = typeof options === "string" ? { message: options } : (options || {});
    var field = document.createElement("label");
    field.className = "ui-field";
    var control = opts.multiline
      ? '<textarea class="ui-input ui-input--area" rows="' + (opts.rows || 4) + '" data-ui-prompt></textarea>'
      : '<input class="ui-input" type="' + esc(opts.inputType || "text") + '" data-ui-prompt>';
    field.innerHTML =
      (opts.label ? '<span class="ui-field__label">' + esc(opts.label) + "</span>" : "") +
      control +
      '<span class="ui-field__error" data-ui-prompt-error hidden></span>';
    var input = field.querySelector("[data-ui-prompt]");
    input.value = opts.value == null ? "" : String(opts.value);
    if (opts.placeholder) input.placeholder = opts.placeholder;
    if (opts.maxLength) input.maxLength = Number(opts.maxLength);

    var errorEl = field.querySelector("[data-ui-prompt-error]");
    function validate() {
      var value = input.value.trim();
      var message = "";
      if (opts.required && !value) {
        message = opts.requiredMessage || "Vui lòng nhập nội dung trước khi xác nhận.";
      } else if (typeof opts.validate === "function") {
        message = opts.validate(value) || "";
      }
      errorEl.textContent = message;
      errorEl.hidden = !message;
      input.classList.toggle("is-invalid", Boolean(message));
      return !message;
    }

    var handle = open({
      title: opts.title || "Nhập ghi chú",
      subtitle: opts.subtitle,
      message: opts.message,
      content: field,
      variant: opts.variant || "question",
      icon: opts.icon == null ? "\u270E" : opts.icon,
      size: opts.size || "sm",
      dismissValue: null,
      actions: [
        { label: opts.cancelText || "Hủy", value: null, variant: "ghost" },
        { label: opts.confirmText || "Lưu", value: "__ok__", variant: opts.variant === "danger" ? "danger" : "primary" }
      ],
      beforeClose: function (value) {
        return value === "__ok__" ? validate() : true;
      },
      onOpen: function (h) {
        input.addEventListener("input", function () {
          if (!errorEl.hidden) validate();
        });
        input.addEventListener("keydown", function (event) {
          if (event.key === "Enter" && (!opts.multiline || event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            h.el.querySelector('[data-ui-action="1"]').click();
          }
        });
        window.requestAnimationFrame(function () {
          input.focus();
          if (typeof input.select === "function") input.select();
        });
      }
    });
    return handle.result.then(function (value) {
      return value === "__ok__" ? input.value.trim() : null;
    });
  }

  /* ============================================================
     5. Xác nhận trước khi mở trang ở tab/cửa sổ mới
     ============================================================ */
  function describeUrl(url) {
    try {
      var parsed = new URL(url, window.location.href);
      return parsed.origin === window.location.origin ? parsed.pathname + parsed.search : parsed.href;
    } catch (_e) {
      return String(url);
    }
  }

  function confirmNavigate(url, options) {
    var opts = options || {};
    var handle = open({
      title: opts.title || "Mở trang liên kết",
      subtitle: opts.subtitle,
      message: opts.message || "Bạn muốn mở trang này theo cách nào?",
      html: '<p class="ui-modal__url"><code>' + esc(describeUrl(url)) + "</code></p>",
      variant: "link",
      size: "sm",
      dismissValue: null,
      actions: [
        { label: "Hủy", value: null, variant: "ghost" },
        { label: "Đi tới ở tab này", value: "same" },
        { label: "Mở trong tab mới", value: "new", variant: "primary", autofocus: true }
      ]
    });
    return handle.result.then(function (choice) {
      if (choice === "new") {
        // Không truyền "noopener" vào features vì theo chuẩn HTML, window.open(..., "noopener")
        // luôn trả về null kể cả khi tab mới mở thành công, khiến fallback dưới chạy nhầm trên tab cũ.
        var win = window.open(url, "_blank");
        if (win) {
          try { win.opener = null; } catch (_) {}
        } else {
          window.location.href = url; // Trình duyệt chặn popup: đi tới ngay tại tab này.
        }
      } else if (choice === "same") {
        window.location.href = url;
      }
      return choice;
    });
  }

  // Mọi link target="_blank" (trừ khi có data-ui-direct) đều hỏi trước.
  // Ctrl/Cmd/Shift/chuột giữa là ý định rõ ràng của người dùng nên để nguyên.
  document.addEventListener("click", function (event) {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    var link = event.target.closest && event.target.closest('a[target="_blank"], a[data-ui-open-confirm]');
    if (!link || link.hasAttribute("data-ui-direct") || link.hasAttribute("download")) return;
    var href = link.getAttribute("href");
    if (!href || href.charAt(0) === "#" || /^javascript:/i.test(href)) return;
    event.preventDefault();
    confirmNavigate(link.href, {
      title: link.getAttribute("data-ui-open-title") || undefined,
      message: link.getAttribute("data-ui-open-message") || undefined
    });
  });

  /* ============================================================
     6. Toast dùng chung (một vùng duy nhất cho mọi trang)
     ============================================================ */
  function toastRegion() {
    var region = document.querySelector("[data-ui-toast-region]");
    if (!region) {
      region = document.createElement("div");
      region.className = "ui-toast-region";
      region.setAttribute("data-ui-toast-region", "");
      region.setAttribute("aria-live", "polite");
      region.setAttribute("role", "status");
      document.body.appendChild(region);
    }
    return region;
  }

  function toast(message, options) {
    var opts = options || {};
    var variant = opts.variant || "info";
    var region = toastRegion();
    var node = document.createElement("div");
    node.className = "ui-toast ui-toast--" + variant;
    node.innerHTML =
      '<span class="ui-toast__icon" aria-hidden="true">' + esc(VARIANT_ICON[variant] || "i") + "</span>" +
      '<div class="ui-toast__content">' +
        (opts.title ? '<strong class="ui-toast__title"></strong>' : "") +
        '<p class="ui-toast__message"></p>' +
        '<div class="ui-toast__actions" hidden></div>' +
      "</div>" +
      '<button type="button" class="ui-toast__close" aria-label="Đóng thông báo">&times;</button>' +
      '<span class="ui-toast__timer" aria-hidden="true"></span>';
    if (opts.title) node.querySelector(".ui-toast__title").textContent = opts.title;
    node.querySelector(".ui-toast__message").textContent = String(message == null ? "" : message);

    var actionsWrap = node.querySelector(".ui-toast__actions");
    (opts.actions || []).forEach(function (action) {
      var el;
      if (action.href) {
        el = document.createElement("a");
        el.href = action.href;
        el.setAttribute("data-ui-direct", "");
      } else {
        el = document.createElement("button");
        el.type = "button";
      }
      el.className = "ui-toast__action";
      el.textContent = action.label;
      el.addEventListener("click", function (event) {
        if (typeof action.onClick === "function") {
          action.onClick(event);
        }
        if (action.closeOnClick !== false) dismiss();
      });
      actionsWrap.appendChild(el);
      actionsWrap.hidden = false;
    });

    var duration = opts.duration == null ? (variant === "danger" ? 7000 : 4200) : Number(opts.duration);
    var timer = 0;
    var closed = false;
    function dismiss() {
      if (closed) return;
      closed = true;
      window.clearTimeout(timer);
      node.classList.add("is-leaving");
      window.setTimeout(function () {
        node.remove();
      }, 220);
    }
    function arm() {
      if (duration > 0) {
        node.style.setProperty("--ui-toast-duration", duration + "ms");
        timer = window.setTimeout(dismiss, duration);
      }
    }
    node.querySelector(".ui-toast__close").addEventListener("click", dismiss);
    node.addEventListener("mouseenter", function () {
      window.clearTimeout(timer);
      node.classList.add("is-paused");
    });
    node.addEventListener("mouseleave", function () {
      node.classList.remove("is-paused");
      if (!closed) arm();
    });

    region.appendChild(node);
    // Giữ tối đa 4 toast, bỏ cái cũ nhất.
    var all = region.querySelectorAll(".ui-toast:not(.is-leaving)");
    if (all.length > 4) {
      all[0].classList.add("is-leaving");
      window.setTimeout(function () {
        all[0].remove();
      }, 220);
    }
    arm();
    return { el: node, close: dismiss };
  }

  /* ============================================================
     7. Hộp thoại Loading quay tròn hiện đại (GPU transform, không giật lag)
     ============================================================ */
  function loadingModal(options) {
    var opts = typeof options === "string" ? { title: options } : (options || {});
    var dialog = document.createElement("dialog");
    dialog.className = "ui-modal ui-modal--built ui-modal--loading";
    dialog.setAttribute("data-ui-dismiss", "static");
    dialog.setAttribute("aria-busy", "true");
    dialog.setAttribute("aria-live", "polite");

    dialog.innerHTML =
      '<div class="ui-loading">' +
        '<div class="ui-spinner" aria-hidden="true">' +
          '<span class="ui-spinner__track"></span>' +
          '<span class="ui-spinner__ring"></span>' +
          '<span class="ui-spinner__ring ui-spinner__ring--inner"></span>' +
          '<span class="ui-spinner__dot"></span>' +
        "</div>" +
        '<div class="ui-loading__copy">' +
          (opts.eyebrow ? '<p class="ui-loading__eyebrow" data-ui-loading-eyebrow></p>' : "") +
          '<h3 class="ui-loading__title" data-ui-loading-title></h3>' +
          '<p class="ui-loading__sub" data-ui-loading-sub></p>' +
        "</div>" +
        '<div class="ui-loading__bar" aria-hidden="true"><span></span></div>' +
      "</div>";

    var eyebrowEl = dialog.querySelector("[data-ui-loading-eyebrow]");
    var titleEl = dialog.querySelector("[data-ui-loading-title]");
    var subEl = dialog.querySelector("[data-ui-loading-sub]");

    function setCopy(next) {
      if (eyebrowEl && next.eyebrow != null) eyebrowEl.textContent = String(next.eyebrow);
      if (titleEl && next.title != null) titleEl.textContent = String(next.title);
      if (subEl) {
        if (next.message != null) {
          subEl.textContent = String(next.message);
          subEl.hidden = !next.message;
        } else if (next.subtitle != null) {
          subEl.textContent = String(next.subtitle);
          subEl.hidden = !next.subtitle;
        }
      }
    }

    setCopy({
      eyebrow: opts.eyebrow || "",
      title: opts.title || "Đang xử lý yêu cầu…",
      message: opts.message || opts.subtitle || "Vui lòng giữ trang trong giây lát."
    });

    document.body.appendChild(dialog);
    show(dialog);

    var closed = false;
    function close() {
      if (closed) return;
      closed = true;
      dialog.setAttribute("aria-busy", "false");
      hide(dialog, "done");
      window.setTimeout(function () {
        if (dialog.isConnected) dialog.remove();
      }, 240);
    }

    return {
      el: dialog,
      update: setCopy,
      close: close
    };
  }

  /* ============================================================
     8. Quản lý nền Sáng/Tối đồng bộ + Cụm tiện ích nổi góc dưới phải
     ============================================================ */
  var THEME_KEY = "fake-review-theme";

  function readTheme() {
    try {
      return window.localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
    } catch (_e) {
      return "light";
    }
  }

  function applyThemeState(theme, persist) {
    var next = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    if (persist) {
      try { window.localStorage.setItem(THEME_KEY, next); } catch (_e) {}
    }
    var themeBtn = document.querySelector("[data-ui-dock-theme]");
    var themeTip = document.querySelector("[data-ui-dock-theme-tip]");
    if (themeBtn) {
      var isDark = next === "dark";
      themeBtn.setAttribute("aria-pressed", isDark ? "true" : "false");
      themeBtn.setAttribute("aria-label", isDark ? "Chuyển sang nền sáng" : "Chuyển sang nền tối");
      themeBtn.innerHTML = isDark
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>';
      if (themeTip) {
        themeTip.textContent = isDark ? "Chuyển sang nền sáng" : "Chuyển sang nền tối";
      }
    }
    try {
      window.dispatchEvent(new CustomEvent("ui-theme-change", { detail: { theme: next } }));
    } catch (_e) {}
    return next;
  }

  function scrollToTopSmooth() {
    var behavior = prefersReducedMotion() ? "auto" : "smooth";
    try {
      window.scrollTo({ top: 0, behavior: behavior });
    } catch (_e) {
      window.scrollTo(0, 0);
    }
    var mainEl = document.querySelector(".main, main");
    if (mainEl && mainEl.scrollTop > 0 && typeof mainEl.scrollTo === "function") {
      mainEl.scrollTo({ top: 0, behavior: behavior });
    }
  }

  function mountQuickDock() {
    if (!document.body || document.querySelector("[data-ui-quick-dock]")) return;
    var dock = document.createElement("div");
    dock.className = "ui-quick-dock";
    dock.setAttribute("data-ui-quick-dock", "");
    dock.innerHTML =
      '<div class="ui-quick-dock__menu" data-ui-dock-menu>' +
        '<div class="ui-quick-dock__item">' +
          '<button type="button" class="ui-quick-dock__btn" data-ui-dock-top aria-label="Quay lại đầu trang">' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"></path></svg>' +
          '</button>' +
          '<span class="ui-quick-dock__tip" role="tooltip">Quay lại đầu trang</span>' +
        '</div>' +
        '<div class="ui-quick-dock__item">' +
          '<button type="button" class="ui-quick-dock__btn" data-ui-dock-theme aria-pressed="false" aria-label="Chuyển sang nền tối"></button>' +
          '<span class="ui-quick-dock__tip" data-ui-dock-theme-tip role="tooltip">Chuyển sang nền tối</span>' +
        '</div>' +
      '</div>' +
      '<div class="ui-quick-dock__item">' +
        '<button type="button" class="ui-quick-dock__btn ui-quick-dock__btn--toggle" data-ui-dock-toggle aria-expanded="false" aria-label="Mở tiện ích nhanh">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg>' +
        '</button>' +
        '<span class="ui-quick-dock__tip" data-ui-dock-toggle-tip role="tooltip">Tiện ích nhanh (Sáng/Tối · Đầu trang)</span>' +
      '</div>';

    document.body.appendChild(dock);

    var toggleBtn = dock.querySelector("[data-ui-dock-toggle]");
    var toggleTip = dock.querySelector("[data-ui-dock-toggle-tip]");
    var themeBtn = dock.querySelector("[data-ui-dock-theme]");
    var topBtn = dock.querySelector("[data-ui-dock-top]");

    function setOpen(open) {
      dock.classList.toggle("is-open", open);
      if (toggleBtn) {
        toggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
        toggleBtn.setAttribute("aria-label", open ? "Thu gọn tiện ích nhanh" : "Mở tiện ích nhanh");
      }
      if (toggleTip) {
        toggleTip.textContent = open ? "Thu gọn tiện ích" : "Tiện ích nhanh (Sáng/Tối · Đầu trang)";
      }
    }

    if (toggleBtn) {
      toggleBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        setOpen(!dock.classList.contains("is-open"));
      });
    }
    if (themeBtn) {
      themeBtn.addEventListener("click", function () {
        var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
        applyThemeState(next, true);
      });
    }
    if (topBtn) {
      topBtn.addEventListener("click", function () {
        scrollToTopSmooth();
      });
    }
    document.addEventListener("click", function (ev) {
      if (dock.classList.contains("is-open") && !dock.contains(ev.target)) {
        setOpen(false);
      }
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && dock.classList.contains("is-open")) {
        setOpen(false);
      }
    });

    applyThemeState(readTheme(), false);
  }

  applyThemeState(readTheme(), false);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountQuickDock, { once: true });
  } else {
    mountQuickDock();
  }
  window.addEventListener("storage", function (ev) {
    if (ev.key === THEME_KEY) {
      applyThemeState(ev.newValue === "dark" ? "dark" : "light", false);
    }
  });

  window.UiModal = {
    __version: "1.2.0",
    open: open,
    alert: alertModal,
    confirm: confirmModal,
    prompt: promptModal,
    confirmNavigate: confirmNavigate,
    loading: loadingModal,
    show: show,
    hide: hide,
    layer: layer,
    toast: toast,
    escape: esc,
    theme: {
      get: function () { return readTheme(); },
      set: function (t) { return applyThemeState(t, true); },
      toggle: function () { return applyThemeState(readTheme() === "dark" ? "light" : "dark", true); }
    }
  };
})();
