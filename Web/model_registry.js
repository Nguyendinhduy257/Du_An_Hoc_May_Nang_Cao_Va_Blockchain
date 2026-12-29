/* ============================================================================
   Model Registry (V1, V2, V3...) cho Web ML Studio
   - Hiển thị danh sách phiên bản mô hình, so sánh F1 / ROC-AUC / Brier / Ngưỡng / SHA-256.
   - Kiểm tra toàn vẹn 2 lớp (SHA-256 file .pkl + chạy lại test.csv so khớp metrics DB).
   - Huấn luyện phiên bản mới (tự tăng V2, V3, V4...), kích hoạt Active, hoặc xóa bản không dùng.
   ============================================================================ */

(function () {
  const state = {
    models: [],
    activeVersion: "V1",
    algorithms: {},
    verifyResults: {},
    busy: false,
  };

  function el(id) {
    return document.getElementById(id);
  }

  function fmtPct(val) {
    if (val === undefined || val === null || Number.isNaN(Number(val))) return "—";
    return (Number(val) * 100).toFixed(2) + "%";
  }

  function fmtNum(val, digits) {
    if (val === undefined || val === null || Number.isNaN(Number(val))) return "—";
    return Number(val).toFixed(digits === undefined ? 4 : digits);
  }

  function shortHash(h) {
    const s = String(h || "").trim();
    if (!s) return "—";
    if (s.length <= 16) return s;
    return s.slice(0, 8) + "…" + s.slice(-6);
  }

  function escapeHtml(text) {
    return String(text === undefined || text === null ? "" : text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showNotice(message, tone) {
    const box = el("mr-notice");
    if (!box) return;
    if (!message) {
      box.hidden = true;
      box.textContent = "";
      box.className = "mr-notice";
      return;
    }
    box.hidden = false;
    box.className = "mr-notice mr-notice--" + (tone || "info");
    box.textContent = message;
  }

  async function loadModels() {
    if (window.location.protocol === "file:") {
      showNotice(
        "Đang mở bằng file://. Chạy api_server.py (http://127.0.0.1:8000/) để dùng Model Registry đa phiên bản.",
        "warning"
      );
      return;
    }
    try {
      const res = await fetch("/api/models", { cache: "no-store" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "HTTP " + res.status);
      }
      const data = await res.json();
      state.models = Array.isArray(data.models) ? data.models : [];
      state.activeVersion = data.active_version || "V1";
      state.algorithms = data.algorithms || {};
      renderSummary();
      renderTable();
      renderAlgorithmOptions();
    } catch (error) {
      showNotice("Không tải được danh sách phiên bản mô hình: " + error.message, "error");
    }
  }

  function renderSummary() {
    const activePill = el("mr-active-pill");
    const countEl = el("mr-count-pill");
    const activeModel = state.models.find((m) => m.is_active) || state.models[0];
    if (activePill) {
      activePill.textContent = activeModel
        ? activeModel.version_tag + " · " + activeModel.algorithm_label
        : state.activeVersion;
    }
    if (countEl) {
      countEl.textContent = state.models.length + " phiên bản";
    }
  }

  function renderAlgorithmOptions() {
    const select = el("mr-algo-select");
    if (!select || select.dataset.populated === "1") return;
    const keys = Object.keys(state.algorithms);
    if (!keys.length) return;
    select.innerHTML = keys
      .map((key) => {
        const item = state.algorithms[key] || {};
        return '<option value="' + escapeHtml(key) + '">' + escapeHtml(item.label || key) + "</option>";
      })
      .join("");
    select.dataset.populated = "1";
  }

  function renderVerifyBadge(tag) {
    const v = state.verifyResults[tag];
    if (!v) return '<span class="mr-verify-chip is-idle">Chưa kiểm tra</span>';
    if (v.loading) return '<span class="mr-verify-chip is-busy">Đang kiểm tra…</span>';
    if (v.ok) {
      return (
        '<span class="mr-verify-chip is-ok" title="' +
        escapeHtml(v.message || "") +
        '">✓ Toàn vẹn (' +
        escapeHtml(v.elapsed_ms) +
        " ms)</span>"
      );
    }
    return (
      '<span class="mr-verify-chip is-fail" title="' +
      escapeHtml(v.message || "") +
      '">✕ Sai lệch</span>'
    );
  }

  function renderTable() {
    const tbody = el("mr-table-body");
    if (!tbody) return;
    if (!state.models.length) {
      tbody.innerHTML =
        '<tr><td colspan="5" class="mr-empty-cell">Chưa có phiên bản mô hình nào trong PostgreSQL.</td></tr>';
      return;
    }

    tbody.innerHTML = state.models
      .map((m) => {
        const mt = m.metrics || {};
        const rowCls = m.is_active ? "mr-row is-active" : "mr-row";
        const activeTag = m.is_active
          ? '<span class="mr-badge-active">ACTIVE</span>'
          : '<span class="mr-badge-standby">Lưu trữ</span>';

        const activateBtn = m.is_active
          ? '<button type="button" class="mr-btn mr-btn--muted" disabled>Đang dùng</button>'
          : '<button type="button" class="mr-btn mr-btn--primary" data-mr-action="activate" data-version="' +
            escapeHtml(m.version_tag) +
            '">Kích hoạt</button>';

        const canDelete = !m.is_active && m.version_tag !== "V1";
        const deleteTitle = m.is_active
          ? "Không thể xóa phiên bản đang Active"
          : m.version_tag === "V1"
          ? "Không thể xóa phiên bản gốc V1"
          : "Xóa phiên bản " + m.version_tag;
        const deleteBtn =
          '<button type="button" class="mr-btn mr-btn--danger" data-mr-action="delete" data-version="' +
          escapeHtml(m.version_tag) +
          '" title="' +
          escapeHtml(deleteTitle) +
          '"' +
          (canDelete ? "" : " disabled") +
          ">Xóa</button>";

        const metaLine =
          '<code class="mr-hash" title="' +
          escapeHtml(m.artifact_sha256 || "") +
          '">SHA ' +
          escapeHtml(shortHash(m.artifact_sha256)) +
          "</code>" +
          '<span class="mr-meta-sep">·</span>' +
          "<span>Ngưỡng " +
          fmtNum(m.threshold, 2) +
          "</span>" +
          (m.note ? '<span class="mr-meta-sep">·</span><span class="mr-note-inline" title="' + escapeHtml(m.note) + '">' + escapeHtml(m.note) + "</span>" : "");

        return (
          '<tr class="' +
          rowCls +
          '">' +
          '<td><div class="mr-ver-cell"><strong>' +
          escapeHtml(m.version_tag) +
          "</strong>" +
          activeTag +
          "</div></td>" +
          '<td><div class="mr-algo-cell"><strong>' +
          escapeHtml(m.algorithm_label || m.algorithm) +
          '</strong><div class="mr-algo-meta">' +
          metaLine +
          "</div></div></td>" +
          '<td class="mr-num"><div class="mr-metrics-cell"><strong>F1 ' +
          fmtPct(mt.f1) +
          "</strong><span>AUC " +
          fmtPct(mt.roc_auc) +
          " · Brier " +
          fmtNum(mt.brier, 4) +
          "</span></div></td>" +
          "<td>" +
          renderVerifyBadge(m.version_tag) +
          "</td>" +
          '<td><div class="mr-row-actions">' +
          '<button type="button" class="mr-btn mr-btn--ghost" data-mr-action="verify" data-version="' +
          escapeHtml(m.version_tag) +
          '">Kiểm tra</button>' +
          activateBtn +
          deleteBtn +
          "</div></td>" +
          "</tr>"
        );
      })
      .join("");
  }

  async function handleVerify(versionTag) {
    state.verifyResults[versionTag] = { loading: true };
    renderTable();
    showNotice("Đang kiểm tra SHA-256 file .pkl và chạy lại tập test.csv cho " + versionTag + "…", "info");
    try {
      const res = await fetch("/api/models/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version_tag: versionTag }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "HTTP " + res.status);
      state.verifyResults[versionTag] = data;
      renderTable();
      showNotice(data.message || "Đã hoàn tất kiểm tra " + versionTag, data.ok ? "success" : "error");
    } catch (error) {
      state.verifyResults[versionTag] = { ok: false, message: error.message };
      renderTable();
      showNotice("Lỗi kiểm tra toàn vẹn " + versionTag + ": " + error.message, "error");
    }
  }

  async function handleActivate(versionTag) {
    if (state.busy) return;
    state.busy = true;
    showNotice("Đang xác minh SHA-256 và chuyển toàn hệ thống sang " + versionTag + "…", "info");
    try {
      const res = await fetch("/api/models/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version_tag: versionTag }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "HTTP " + res.status);
      await loadModels();
      showNotice(data.message || "Đã chuyển sang " + versionTag, "success");
    } catch (error) {
      showNotice(error.message, "error");
    } finally {
      state.busy = false;
    }
  }

  async function handleDelete(versionTag) {
    if (state.busy) return;
    const model = state.models.find((m) => m.version_tag === versionTag);
    const label = model ? versionTag + " (" + (model.algorithm_label || model.algorithm) + ")" : versionTag;
    const confirmed = window.UiModal && typeof window.UiModal.confirm === "function"
      ? await window.UiModal.confirm({
          title: "Xác nhận xóa phiên bản mô hình",
          message:
            "Bạn sắp xóa phiên bản " +
            label +
            " khỏi Model Registry cùng tệp .pkl tương ứng trên đĩa. Hành động này không thể hoàn tác.",
          variant: "danger",
          confirmText: "Xóa phiên bản",
          cancelText: "Hủy",
        })
      : window.confirm("Xóa phiên bản " + label + "?");
    if (!confirmed) return;

    state.busy = true;
    showNotice("Đang xóa phiên bản " + versionTag + "…", "info");
    try {
      const res = await fetch("/api/models/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version_tag: versionTag }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "HTTP " + res.status);
      delete state.verifyResults[versionTag];
      await loadModels();
      showNotice(data.message || "Đã xóa " + versionTag, "success");
    } catch (error) {
      showNotice(error.message, "error");
    } finally {
      state.busy = false;
    }
  }

  async function handleTrainSubmit(event) {
    event.preventDefault();
    if (state.busy) return;
    const algorithm = el("mr-algo-select")?.value || "sgd_logistic";
    const maxFeatures = Number(el("mr-max-features")?.value || 50000);
    const ngramMax = Number(el("mr-ngram-max")?.value || 2);
    const note = String(el("mr-note-input")?.value || "").trim();
    const activate = Boolean(el("mr-activate-after")?.checked);

    const submitBtn = el("mr-train-submit");
    state.busy = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Đang huấn luyện & hiệu chuẩn Platt…";
    }
    showNotice("Đang huấn luyện phiên bản mới trên train.csv / val.csv / test.csv…", "info");

    try {
      const res = await fetch("/api/models/train", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          algorithm: algorithm,
          max_features: maxFeatures,
          ngram_max: ngramMax,
          note: note,
          activate: activate,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "HTTP " + res.status);
      if (el("mr-note-input")) el("mr-note-input").value = "";
      await loadModels();
      const created = data.model || {};
      showNotice(
        (data.message || "Huấn luyện xong") +
          (created.elapsed_seconds
            ? " (" + created.elapsed_seconds + "s · SHA-256: " + shortHash(created.artifact_sha256) + ")"
            : ""),
        "success"
      );
    } catch (error) {
      showNotice(error.message, "error");
    } finally {
      state.busy = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Huấn luyện phiên bản mới";
      }
    }
  }

  function bindEvents() {
    const card = el("model-registry-card");
    if (!card) return;

    card.addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-mr-action]");
      if (!btn) return;
      const action = btn.dataset.mrAction;
      const version = btn.dataset.version;
      if (action === "verify" && version) handleVerify(version);
      if (action === "activate" && version) handleActivate(version);
      if (action === "delete" && version) handleDelete(version);
    });

    el("mr-train-form")?.addEventListener("submit", handleTrainSubmit);
  }

  async function init() {
    if (!el("model-registry-card")) return;
    bindEvents();
    await loadModels();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
