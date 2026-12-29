// View Verify: form chọn lô + mã review, hiển thị kết quả đối chiếu Merkle proof với root đã lưu trong sổ hash nội bộ.
// Chỉ nhận dữ liệu từ Controller, không gọi API.

import { bieuTuong } from '../common/Bieu_Tuong.js';
import { thoat, so, thoiDiem, rutGonHash } from '../common/Dinh_Dang.js';
import { hienLoiBieuMau } from '../common/Bieu_Mau.js';

function docBuocProof(buoc, chiSo) {
  if (typeof buoc === 'string') {
    return {
      hash: buoc,
      viTri: '',
      viTriSo: chiSo,
      currentHash: '',
      leftHash: '',
      rightHash: '',
      parentHash: '',
    };
  }
  return {
    hash: buoc.hash || buoc.value || '',
    viTri: String(buoc.position || buoc.side || buoc.vi_tri || '').toLowerCase(),
    viTriSo: chiSo,
    currentHash: buoc.current_hash || '',
    leftHash: buoc.left_hash || '',
    rightHash: buoc.right_hash || '',
    parentHash: buoc.parent_hash || '',
  };
}

function toDoanTamper(preview) {
  const safe = thoat(preview || '');
  return safe.replace(/\[TAMPERED_DEMO\]/g, '<span class="tamper-snippet-highlight">[TAMPERED_DEMO]</span>');
}

export class XacMinhView {
  render({ loList, dsList, loiLo, tamper }) {
    const app = document.getElementById('app');
    if (!app) return;

    const danhSach = Array.isArray(loList) ? loList : [];
    const danhSachDs = Array.isArray(dsList) ? dsList : [];
    this.loList = danhSach;
    this.dsList = danhSachDs;
    this.tabDangChon = 'dataset';
    this.tamperInfo = tamper || { tampered: false, message: 'Đang kiểm tra trạng thái demo...' };
    const tamperInfo = this.tamperInfo;

    const MODES = {
      dataset: {
        label: 'Dataset · Đối chiếu SHA-256',
        desc: 'Kiểm tra phiên bản CSV đã đăng ký và đối chiếu mã băm gốc (Root SHA-256).',
        icon: 'tap_du_lieu',
      },
      ml: {
        label: 'Kết quả Review / ML & Tra cứu Hash',
        desc: 'Đối chiếu Merkle Proof của bài review trong lô ML hoặc tìm nhanh theo bất kỳ mã Hash nào.',
        icon: 'ket_qua',
      },
    };
    this.modes = MODES;
    const activeMeta = MODES[this.tabDangChon] || MODES.dataset;

    app.innerHTML = `
      <div class="stack">
        <section class="card hien-dan" style="--tre:0ms;overflow:visible">
          <div class="ui-mode-bar">
            <div class="ui-mode-bar__info">
              <span class="ui-mode-bar__icon" data-verify-mode-icon>${bieuTuong(activeMeta.icon, 18)}</span>
              <div>
                <h2 data-verify-mode-title>Xác minh tính toàn vẹn dữ liệu</h2>
                <p data-verify-mode-desc>${thoat(activeMeta.desc)}</p>
              </div>
            </div>
            <div class="ui-mode-bar__right">
              <span class="ui-mode-chip">Dataset: <b>${so(danhSachDs.length)}</b></span>
              <span class="ui-mode-chip">Lô ML: <b>${so(danhSach.length)}</b></span>
              <div class="ui-droplist" data-ui-droplist>
                <button type="button" class="ui-droplist__trigger" data-ui-droplist-toggle aria-haspopup="listbox" aria-expanded="false">
                  <span class="ui-droplist__icon" data-verify-drop-icon>${bieuTuong(activeMeta.icon, 15)}</span>
                  <span class="ui-droplist__text">
                    <small>CHẾ ĐỘ XÁC MINH</small>
                    <strong data-verify-drop-label>${thoat(activeMeta.label)}</strong>
                  </span>
                  <i class="ui-droplist__caret" aria-hidden="true">▾</i>
                </button>
                <div class="ui-droplist__menu" role="listbox" aria-label="Chọn chế độ xác minh">
                  ${Object.entries(MODES).map(([key, m]) => `
                    <button type="button" role="option" aria-selected="${key === this.tabDangChon ? 'true' : 'false'}"
                      class="ui-droplist__option${key === this.tabDangChon ? ' is-selected' : ''}"
                      data-hanh-dong="doi-tab-xac-minh" data-tab="${key}">
                      <span class="ui-droplist__icon">${bieuTuong(m.icon, 14)}</span>
                      <span class="ui-droplist__opt-body">
                        <strong>${thoat(m.label)}</strong>
                        <small>${thoat(m.desc)}</small>
                      </span>
                    </button>
                  `).join('')}
                </div>
              </div>
            </div>
          </div>
          <div class="card-body">

            <div data-tab-panel="dataset">
              <form data-bieu-mau="xac-minh-dataset" novalidate>
                <div class="field-grid">
                  <div class="field">
                    <label class="label" for="dsVersion">Phiên bản dataset</label>
                    <select class="select input-mono" id="dsVersion" name="version">
                      <option value="">-- Chọn dataset --</option>
                      ${danhSachDs.map((d) => {
                        const ver = d.version || d.name || d.id || '';
                        return `<option value="${thoat(ver)}">${thoat(ver)} · ${so(d.row_count ?? d.rows ?? 0)} dòng</option>`;
                      }).join('')}
                    </select>
                  </div>
                  <div class="field field-span-2">
                    <label class="label" for="dsRoot">Root hash dataset (tùy chọn)</label>
                    <input class="input input-mono" id="dsRoot" name="root" placeholder="Dán root hash SHA-256 để đối chiếu" autocomplete="off" />
                    <p class="field-hint" style="margin-top:4px;font-size:12px;color:var(--muted,#6b7280)">Có thể chọn dataset, dán root hash, hoặc cả hai để đối chiếu khớp.</p>
                  </div>
                </div>
                <p class="form-error" data-loi="xac-minh-dataset" hidden></p>
                <div class="form-actions">
                  <button type="submit" class="btn btn-primary">${bieuTuong('xac_minh', 15)} Xác minh dataset</button>
                </div>
              </form>
            </div>

            <div data-tab-panel="ml" hidden>
              <form data-bieu-mau="xac-minh" novalidate>
                <div class="field-grid">
                  <div class="field">
                    <label class="label" for="maLo">Lô kết quả</label>
                    <select class="select input-mono" id="maLo" name="batch">
                      <option value="">-- Chọn lô kết quả --</option>
                      ${danhSach.map((muc) => `<option value="${thoat(muc.id || muc.batch_id || '')}">${thoat(muc.id || muc.batch_id || '')} ${muc.model_version ? '· ' + thoat(muc.model_version) : ''} (${so(muc.review_count ?? (muc.reviews?.length || 0))} review)</option>`).join('')}
                    </select>
                  </div>
                  <div class="field">
                    <label class="label" for="maReview">Mã review</label>
                    <input class="input input-mono" id="maReview" name="review" list="danhSachReview" placeholder="Nhập mã review, ví dụ 1111" autocomplete="off" />
                    <datalist id="danhSachReview"></datalist>
                    <p class="field-hint" id="goiYReview" style="margin-top:4px;font-size:12px;color:var(--muted,#6b7280)">Chọn lô để xem gợi ý mã review.</p>
                  </div>
                  <div class="field field-span-2">
                    <label class="label" for="hashValue">Tìm/Xác minh theo hash value</label>
                    <div style="display:flex;gap:8px;align-items:flex-start">
                      <input class="input input-mono" id="hashValue" name="hash_value" placeholder="Dán hash value (SHA-256) để tìm kiếm và xác minh" autocomplete="off" />
                      <button type="button" class="btn btn-sm" data-hanh-dong="tim-hash" style="white-space:nowrap">${bieuTuong('tim_kiem', 14)} Tìm hash</button>
                    </div>
                    <p class="field-hint" style="margin-top:4px;font-size:12px;color:var(--muted,#6b7280)">Có thể dán bản copy hash từ thẻ hash/batch/review để tìm nhanh.</p>
                  </div>
                </div>
                <p class="form-error" data-loi="xac-minh" hidden></p>
                <div class="form-actions">
                  <button type="submit" class="btn btn-primary">${bieuTuong('xac_minh', 15)} Xác minh</button>
                </div>
              </form>
            </div>
            ${loiLo ? `<p class="form-error" style="margin-top:10px">Không đọc được danh sách lô: ${thoat(loiLo)}</p>` : ''}
          </div>
        </section>

        <section class="card hien-dan" style="--tre:40ms" data-collapse-card="verify-tamper-demo"
                 data-collapse-summary="${tamperInfo.tampered ? 'Đang có sai lệch demo trên sổ hash' : 'Sổ hash đang bình thường'}">
          <div class="card-head">
            <div>
              <h2 class="card-title">Demo phát hiện sửa đổi</h2>
              <p class="card-sub">Tạo sai lệch dữ liệu mô phỏng để thấy hash-chain/Merkle verification phát hiện thay đổi. Chỉ dùng cho demo localhost.</p>
            </div>
            <span id="tamperBadge" class="badge ${tamperInfo.tampered ? 'badge-danger' : 'badge-ok'}"><span class="dot"></span>${tamperInfo.tampered ? 'Đang có sai lệch' : 'Bình thường'}</span>
          </div>
          <div class="card-body">
            <p id="tamperMessage" class="state-text" style="max-width:none;margin-bottom:10px">${thoat(tamperInfo.message || '')}</p>
            <div id="tamperLocator">${this._renderTamperLocator(tamperInfo)}</div>
            <div class="form-actions">
              <button type="button" class="btn btn-sm" data-hanh-dong="tao-tamper">${bieuTuong('canh_bao', 14)} Tạo sai lệch demo</button>
              <button type="button" class="btn btn-sm" data-hanh-dong="khoi-phuc-tamper">${bieuTuong('lam_moi', 14)} Khôi phục dữ liệu</button>
            </div>
          </div>
        </section>

        <div id="vungKetQua">${this.khungCho()}</div>
      </div>`;
  }

  _renderTamperLocator(tamperInfo) {
    if (!tamperInfo?.tampered) return '';
    if (tamperInfo.tamper_kind === 'merkle' && tamperInfo.merkle_break) {
      const mb = tamperInfo.merkle_break;
      const batchKey = mb.batch_key || '';
      const reviewId = mb.review_id ? `Review #${mb.review_id}` : '—';
      const storedRoot = mb.stored_root ? rutGonHash(mb.stored_root, 10, 8) : '—';
      const computedRoot = mb.computed_root ? rutGonHash(mb.computed_root, 10, 8) : '—';
      const extraCount = (tamperInfo.merkle_broken_count || 1) - 1;
      return `
        <div class="tamper-locator">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
            <strong>Vị trí sai lệch trên Cây Merkle (Lô ML)</strong>
            <button type="button" class="btn btn-sm" style="background:#b91c1c;border-color:#b91c1c;color:#fff"
                    data-hanh-dong="nhay-diem-gay"
                    data-batch="${thoat(batchKey)}"
                    data-review="${thoat(mb.review_id ?? '')}">
              Kiểm tra Merkle Proof lô này ↓
            </button>
          </div>
          <div class="tamper-locator__grid">
            <div class="tamper-locator__cell">
              <small>Lô bị sửa lén (Merkle v2)</small>
              <strong>${thoat(batchKey || '—')}</strong>
            </div>
            <div class="tamper-locator__cell">
              <small>Review sai lệch đầu tiên</small>
              <strong>${thoat(reviewId)}</strong>
            </div>
            <div class="tamper-locator__cell">
              <small>Quy mô lô</small>
              <strong>${so(mb.review_count || 0)} bản ghi${extraCount > 0 ? ` (+${extraCount} lô khác)` : ''}</strong>
            </div>
            <div class="tamper-locator__cell">
              <small>Sai lệch Merkle Root</small>
              <code>Tính lại: ${thoat(computedRoot)} ≠ Lưu: ${thoat(storedRoot)}</code>
            </div>
          </div>
          <div class="tamper-repair-bar">
            <button type="button" class="btn btn-sm btn-repair-restore"
                    data-hanh-dong="sua-merkle" data-mode="restore" data-batch="${thoat(batchKey)}">
              ${bieuTuong('lam_moi', 13)} Khôi phục lô Merkle về bản gốc
            </button>
            <button type="button" class="btn btn-sm btn-repair-reseal"
                    data-hanh-dong="sua-merkle" data-mode="reseal" data-batch="${thoat(batchKey)}">
              ${bieuTuong('xac_minh', 13)} Chấp nhận dữ liệu &amp; Niêm phong lại Merkle Root
            </button>
            <span style="font-size:11.5px;opacity:0.88">Niêm phong lại Merkle Root yêu cầu đủ 4/4 vai trò nội bộ bỏ phiếu đồng thuận.</span>
          </div>
        </div>`;
    }

    const br = tamperInfo.break_info || {};
    const recordId = br.record_id ?? tamperInfo.record_id ?? '—';
    const brokenIndex = br.broken_index ? `${so(br.broken_index)} / ${so(br.total_records || br.broken_index)}` : '—';
    const reviewId = br.review_id ? `Review #${br.review_id}` : 'Không gắn review';
    const batchKey = br.batch_key || '';
    const expectedHash = br.expected_hash ? rutGonHash(br.expected_hash, 10, 8) : '—';
    const storedHash = br.stored_hash ? rutGonHash(br.stored_hash, 10, 8) : '—';
    const previewHtml = br.payload_preview ? toDoanTamper(br.payload_preview) : '';
    return `
      <div class="tamper-locator">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
          <strong>Vị trí đứt gãy trên chuỗi Blockchain</strong>
          <button type="button" class="btn btn-sm" style="background:#b91c1c;border-color:#b91c1c;color:#fff"
                  data-hanh-dong="nhay-diem-gay"
                  data-batch="${thoat(batchKey)}"
                  data-review="${thoat(br.review_id ?? '')}"
                  data-record-id="${thoat(recordId)}">
            Đi tới điểm đứt gãy trên sơ đồ ↓
          </button>
        </div>
        <div class="tamper-locator__grid">
          <div class="tamper-locator__cell">
            <small>Bản ghi bị sửa (Provenance)</small>
            <strong>Provenance #${thoat(recordId)} · ${thoat(br.event_type || 'hash_chain')}</strong>
          </div>
          <div class="tamper-locator__cell">
            <small>Thứ tự mắt xích trong sổ</small>
            <strong>Mắt xích ${thoat(brokenIndex)}</strong>
          </div>
          <div class="tamper-locator__cell">
            <small>Đối tượng liên kết</small>
            <strong>${thoat(reviewId)}${batchKey ? ` · Lô ${thoat(batchKey)}` : ''}</strong>
          </div>
          <div class="tamper-locator__cell">
            <small>Sai lệch SHA-256</small>
            <code>Tính lại: ${thoat(expectedHash)} ≠ Lưu: ${thoat(storedHash)}</code>
          </div>
        </div>
        ${previewHtml ? `<p style="margin:9px 0 0;font-size:12px"><b>Đoạn dữ liệu gây đứt gãy:</b> <code style="word-break:break-all">${previewHtml}</code></p>` : ''}
        ${this._renderRepairActions('Chú ý: chọn xử lý để khôi phục hoặc niêm phong lại điểm đứt gãy này.')}
      </div>`;
  }

  _renderRepairActions(noteText = '') {
    return `
      <div class="tamper-repair-bar">
        <button type="button" class="btn btn-sm btn-repair-restore" data-hanh-dong="sua-dut-gay" data-mode="restore">
          ${bieuTuong('lam_moi', 13)} Khôi phục sai lệch về bản gốc
        </button>
        <button type="button" class="btn btn-sm btn-repair-reseal" data-hanh-dong="sua-dut-gay" data-mode="reseal_chain">
          ${bieuTuong('xac_minh', 13)} Chấp nhận dữ liệu &amp; Niêm phong lại chuỗi
        </button>
        ${noteText ? `<span style="font-size:11.5px;opacity:0.88">${thoat(noteText)}</span>` : ''}
      </div>`;
  }

  hienTamper(tamperInfo) {
    this.tamperInfo = tamperInfo || { tampered: false, message: '' };
    const badge = document.getElementById('tamperBadge');
    const message = document.getElementById('tamperMessage');
    const locator = document.getElementById('tamperLocator');
    if (badge) {
      const tampered = Boolean(tamperInfo?.tampered);
      badge.className = `badge ${tampered ? 'badge-danger' : 'badge-ok'}`;
      badge.innerHTML = `<span class="dot"></span>${tampered ? 'Đang có sai lệch' : 'Bình thường'}`;
    }
    if (message) message.textContent = tamperInfo?.message || '';
    if (locator) locator.innerHTML = this._renderTamperLocator(this.tamperInfo);
  }

  khungCho() {
    return `
      <section class="card hien-dan" style="--tre:80ms">
        <div class="state">
          <span class="state-icon">${bieuTuong('xac_minh', 17)}</span>
          <p class="state-title">Chưa có kết quả</p>
          <p class="state-text">Chọn tab Dataset hoặc Kết quả review / ML, sau đó nhập thông tin cần xác minh.</p>
        </div>
      </section>`;
  }

  hienDangTai() {
    const vung = document.getElementById('vungKetQua');
    if (!vung) return;
    vung.innerHTML = `
      <section class="card">
        <div class="card-body">
          <div class="skeleton skeleton-line w-40"></div>
          <div class="skeleton" style="height:52px;margin-top:12px"></div>
          <div class="skeleton" style="height:96px;margin-top:12px"></div>
        </div>
      </section>`;
  }

  hienLoi(thongDiep) {
    const vung = document.getElementById('vungKetQua');
    if (!vung) return;
    vung.innerHTML = `
      <section class="card">
        <div class="state state-error">
          <span class="state-icon">${bieuTuong('canh_bao', 17)}</span>
          <p class="state-title">Không xác minh được</p>
          <p class="state-text">${thoat(thongDiep)}</p>
          <button class="btn btn-sm" data-hanh-dong="thu-lai">${bieuTuong('lam_moi', 14)} Thử lại</button>
        </div>
      </section>`;
  }

  hienKetQua({ loId, reviewId, kq }) {
    const vung = document.getElementById('vungKetQua');
    if (!vung) return;

    const hopLe = Boolean(kq.verified ?? kq.hop_le ?? kq.valid);
    const batchExists = kq.batch_exists !== false;
    const reviewExists = kq.review_exists !== false;
    const inBatch = kq.in_batch !== false;
    const thieuMa = !batchExists || !reviewExists || !inBatch;
    const badgeLabel = hopLe
      ? 'Toàn vẹn · Hợp lệ'
      : (!batchExists || !reviewExists ? 'Không tồn tại' : (!inBatch ? 'Sai lô' : 'Phát hiện sai lệch'));
    const actualBatches = Array.isArray(kq.actual_batches) ? kq.actual_batches : [];
    const gocTinhLai = kq.computed_root || kq.tinh_lai || kq.calculated_root || '';
    const gocOnChain = kq.merkle_root || kq.on_chain_root || kq.root || '';
    const proof = (kq.proof || kq.merkle_proof || kq.path || []).map(docBuocProof);
    const la = kq.leaf || {};
    const luc = kq.verified_at || kq.checked_at || kq.created_at;
    const lyDo = kq.reason || kq.ly_do || '';
    const goiYLoHtml = actualBatches.length ? `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px">
        <span style="font-size:12.5px;color:#475569;font-weight:600">Chuyển sang lô thực tế của Review #${thoat(reviewId)}:</span>
        ${actualBatches.map((b) => `<button type="button" class="btn btn-sm" data-hanh-dong="xac-minh-nhanh" data-batch="${thoat(b.batch_id)}" data-review="${thoat(reviewId)}">${bieuTuong('xac_minh', 13)} Xác minh trong ${thoat(b.batch_id)}</button>`).join('')}
      </div>` : '';

    vung.innerHTML = `
      <div class="stack">
        <section class="card hien-dan" style="--tre:80ms">
          <div class="card-head">
            <div>
              <h2 class="card-title">Kết quả xác minh</h2>
              <p class="card-sub">${thoat(loId)} · Review #${thoat(reviewId)}${luc ? ` · ${thoat(thoiDiem(luc))}` : ''}</p>
            </div>
            <span class="badge ${hopLe ? 'badge-ok' : 'badge-danger'}">
              <span class="dot"></span>${thoat(badgeLabel)}
            </span>
          </div>

          <div class="card-body">
            ${lyDo ? `<p class="state-text" style="max-width:none;margin-bottom:${actualBatches.length ? '8px' : '12px'};${thieuMa ? 'color:#991b1b;font-weight:600' : ''}">${thoat(lyDo)}</p>` : ''}
            ${goiYLoHtml}

            <dl class="kv-3">
              <div class="kv-cell">
                <dt>Hash lá (Leaf v${so(kq.leaf_version || 1)})</dt>
                <dd class="num">${thoat(rutGonHash(la.hash, 10, 8))}</dd>
              </div>
              <div class="kv-cell">
                <dt>Vị trí trong lô</dt>
                <dd class="num">${la.index === undefined || la.index === null ? '—' : so(la.index)}</dd>
              </div>
              <div class="kv-cell">
                <dt>Số bước Sibling Proof</dt>
                <dd class="num">${so(proof.length)}</dd>
              </div>
            </dl>

            <div class="addr">
              <div class="addr-head">
                <span class="addr-label">Root tính lại từ proof</span>
                ${gocTinhLai
                  ? `<button class="icon-btn" data-hanh-dong="sao-chep" data-gia-tri="${thoat(gocTinhLai)}" title="Sao chép root">${bieuTuong('sao_chep', 14)}</button>`
                  : ''}
              </div>
              <div class="addr-row"><code class="hash">${gocTinhLai ? thoat(gocTinhLai) : '—'}</code></div>
              <div class="addr-head" style="margin-top:8px">
                <span class="addr-label">Root đã lưu (sổ hash nội bộ)</span>
                ${gocOnChain
                  ? `<button class="icon-btn" data-hanh-dong="sao-chep" data-gia-tri="${thoat(gocOnChain)}" title="Sao chép root">${bieuTuong('sao_chep', 14)}</button>`
                  : ''}
              </div>
              <div class="addr-row"><code class="hash">${gocOnChain ? thoat(gocOnChain) : '—'}</code></div>
            </div>
            ${!kq.merkle_valid && kq.in_batch
              ? `<div class="tamper-break-actions" style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
                   <button type="button" class="btn btn-sm btn-primary" data-hanh-dong="sua-merkle" data-mode="restore" data-batch="${thoat(loId)}" ${kq.can_restore_merkle ? '' : 'title="Cần có bản chụp mốc gốc (sealed_snapshot)"'}>Khôi phục lô về bản gốc</button>
                   <button type="button" class="btn btn-sm" data-hanh-dong="sua-merkle" data-mode="reseal" data-batch="${thoat(loId)}">Mở biểu quyết niêm phong lại Merkle</button>
                 </div>`
              : ''}
          </div>
        </section>

        ${this._renderCircuitSection({ loId, reviewId, kq, proof, la, gocTinhLai, gocOnChain })}
      </div>`;
  }

  _renderCircuitLegend() {
    return `
      <div class="circuit-legend" aria-label="Chú giải sơ đồ mạch dẫn">
        <span class="circuit-legend__item"><span class="circuit-legend__swatch is-ok"></span> Bước hoàn thành / Toàn vẹn</span>
        <span class="circuit-legend__item"><span class="circuit-legend__swatch is-broken"></span> Bước bị đứt gãy / Sai lệch</span>
        <span class="circuit-legend__item"><span class="circuit-legend__wire is-ok"></span> Liên kết toàn vẹn</span>
        <span class="circuit-legend__item"><span class="circuit-legend__wire is-broken"></span> Liên kết đứt gãy</span>
      </div>`;
  }

  _renderCircuitNode({ id = '', step, statusCls, statusLabel, title, detail, hashLabel = '', hashValue = '', extraHtml = '' }) {
    return `
      <div class="circuit-node ${statusCls}" ${id ? `id="${thoat(id)}"` : ''}>
        <div class="circuit-node__inner">
          <div class="circuit-node__head">
            <span class="circuit-node__step">${thoat(step)}</span>
            <span class="circuit-status-pill">${thoat(statusLabel)}</span>
          </div>
          <h3 class="circuit-node__title">${thoat(title)}</h3>
          <p class="circuit-node__detail">${thoat(detail)}</p>
          ${hashValue ? `
            <div class="circuit-node__hash" title="${thoat(hashValue)}">
              <span>${hashLabel ? `${thoat(hashLabel)}: ` : ''}${thoat(rutGonHash(hashValue, 8, 6))}</span>
              <button type="button" class="icon-btn" data-hanh-dong="sao-chep" data-gia-tri="${thoat(hashValue)}" title="Sao chép">${bieuTuong('sao_chep', 12)}</button>
            </div>` : ''}
          ${extraHtml}
        </div>
      </div>`;
  }

  _renderCircuitWire({ statusCls, label }) {
    return `
      <div class="circuit-wire ${statusCls}" aria-hidden="true">
        <div class="circuit-wire__line"></div>
        <span class="circuit-wire__tag">${thoat(label)}</span>
      </div>`;
  }

  _renderProvenanceSegment(chainBreak, totalRecords, hashChainValid) {
    if (hashChainValid || !chainBreak) {
      return `
        <div class="circuit-sub-block">
          <div class="circuit-sub-title">
            <span>Mạch nối tiếp Hash-chain Provenance</span>
            <span class="badge badge-ok"><span class="dot"></span>${so(totalRecords)} mắt xích liên tục</span>
          </div>
          <div class="circuit-board">
            <div class="provenance-track">
              ${this._renderCircuitNode({
                step: 'Genesis → N-1',
                statusCls: 'is-ok',
                statusLabel: '✓ Toàn vẹn',
                title: 'Chuỗi sự kiện trước',
                detail: 'Mọi record_hash và previous_record_hash khớp liên hoàn SHA-256.',
              })}
              ${this._renderCircuitWire({ statusCls: 'is-ok', label: '✓ Khớp prev_hash' })}
              ${this._renderCircuitNode({
                step: `Mắt xích #${so(totalRecords)}`,
                statusCls: 'is-ok',
                statusLabel: '✓ Toàn vẹn',
                title: 'Bản ghi Provenance mới nhất',
                detail: 'Không có dấu hiệu chỉnh sửa payload hay chèn xóa bản ghi.',
              })}
            </div>
          </div>
        </div>`;
    }

    const br = chainBreak;
    const prevNode = br.prev_record_id
      ? this._renderCircuitNode({
          step: `Mắt xích #${so(br.broken_index - 1)}`,
          statusCls: 'is-ok',
          statusLabel: '✓ Toàn vẹn',
          title: `Provenance #${br.prev_record_id}`,
          detail: 'Bản ghi liền trước vẫn khớp SHA-256 gốc.',
          hashLabel: 'Hash',
          hashValue: br.expected_previous || br.stored_previous || '',
        })
      : this._renderCircuitNode({
          step: 'Khởi đầu chuỗi',
          statusCls: 'is-ok',
          statusLabel: '✓ Toàn vẹn',
          title: 'Genesis Record',
          detail: 'Điểm gốc trước mắt xích lỗi.',
        });

    const brokenSnippet = br.payload_preview
      ? `<p class="circuit-node__detail"><b>Dữ liệu sai:</b> <code>${toDoanTamper(br.payload_preview)}</code></p>`
      : '';

    const brokenNode = this._renderCircuitNode({
      id: 'circuitBreakTarget',
      step: `Mắt xích #${so(br.broken_index)} / ${so(br.total_records)}`,
      statusCls: 'is-broken',
      statusLabel: '✕ Đứt gãy tại đây',
      title: `Provenance #${br.record_id}${br.review_id ? ` · Review #${br.review_id}` : ''}`,
      detail: `SHA-256 payload tính lại không khớp record_hash đã niêm phong (${br.event_type || 'provenance'}).`,
      hashLabel: 'Tính lại',
      hashValue: br.expected_hash || '',
      extraHtml: `
        ${br.stored_hash ? `<div class="circuit-node__hash"><span>Đã lưu: ${thoat(rutGonHash(br.stored_hash, 8, 6))}</span></div>` : ''}
        ${brokenSnippet}
        ${this._renderRepairActions('')}
      `,
    });

    const nextNode = br.next_record_id
      ? [
          this._renderCircuitWire({ statusCls: 'is-broken', label: '✕ Gãy dây chuyền' }),
          this._renderCircuitNode({
            step: `Mắt xích #${so(br.broken_index + 1)}`,
            statusCls: 'is-cascade',
            statusLabel: '! Mất tin cậy',
            title: `Provenance #${br.next_record_id}`,
            detail: 'Mắt xích phía sau phụ thuộc prev_hash từ nút bị sửa nên không còn bảo toàn.',
          }),
        ].join('')
      : '';

    return `
      <div class="circuit-sub-block">
        <div class="circuit-sub-title">
          <span>Vị trí đứt gãy trên mạch Hash-chain Provenance</span>
          <span class="badge badge-danger"><span class="dot"></span>Đứt gãy tại Provenance #${thoat(br.record_id)}</span>
        </div>
        <div class="circuit-board">
          <div class="provenance-track">
            ${prevNode}
            ${this._renderCircuitWire({ statusCls: 'is-broken', label: '✕ Sai lệch SHA-256' })}
            ${brokenNode}
            ${nextNode}
          </div>
        </div>
      </div>`;
  }

  _renderCircuitSection({ loId, reviewId, kq, proof, la, gocTinhLai, gocOnChain }) {
    const leafOk = Boolean(kq.review_exists && la?.hash);
    const merkleOk = Boolean(kq.merkle_valid);
    const chainOk = Boolean(kq.hash_chain_valid);
    const hasBreakTarget = !chainOk && kq.chain_break;
    const totalProv = kq.total_provenance || kq.records_checked || 0;

    const batchExists = kq.batch_exists !== false;
    const reviewExists = kq.review_exists !== false;
    const inBatch = kq.in_batch !== false;
    const leafDetail = leafOk
      ? `Nạp Leaf v${so(kq.leaf_version || 1)} tại vị trí #${la.index ?? '—'} trong lô ${loId}.`
      : (!batchExists
        ? `Không tồn tại lô kết quả “${loId}” trong hệ thống.`
        : (!reviewExists
          ? `Mã Review #${reviewId} không tồn tại hoặc đã bị xóa.`
          : `Review #${reviewId} không nằm trong lô “${loId}”.`));

    const leafNode = this._renderCircuitNode({
      step: 'Bước 1 · Dữ liệu lá',
      statusCls: leafOk ? 'is-ok' : 'is-broken',
      statusLabel: leafOk ? '✓ Hoàn thành' : (!batchExists || !reviewExists ? '✕ Không tồn tại' : '✕ Sai lô'),
      title: `Review #${reviewId}`,
      detail: leafDetail,
      hashLabel: 'Leaf',
      hashValue: la?.hash || '',
    });

    const proofOk = leafOk && Boolean(gocTinhLai);
    const proofNode = this._renderCircuitNode({
      step: 'Bước 2 · Merkle Proof',
      statusCls: proofOk ? 'is-ok' : 'is-broken',
      statusLabel: proofOk ? '✓ Hoàn thành' : '✕ Không tính được',
      title: proof.length ? `Ghép ${so(proof.length)} Sibling` : 'Lô đơn (1 lá)',
      detail: proof.length
        ? `Băm nối tiếp ${so(proof.length)} cặp Trái/Phải từ lá lên đỉnh cây.`
        : 'Lô chỉ có 1 review nên Leaf Hash chính là Merkle Root.',
      hashLabel: 'Computed',
      hashValue: gocTinhLai || '',
    });

    const rootNode = this._renderCircuitNode({
      id: !merkleOk && chainOk ? 'circuitBreakTarget' : '',
      step: 'Bước 3 · So khớp Root',
      statusCls: merkleOk ? 'is-ok' : 'is-broken',
      statusLabel: merkleOk ? '✓ Khớp Root' : '✕ Lệch Root',
      title: merkleOk ? 'Computed == Stored' : 'Computed ≠ Stored',
      detail: merkleOk
        ? 'Merkle Root tính lại khớp hoàn toàn với Root đã niêm phong.'
        : 'Root tính lại khác Root đã lưu — dữ liệu trong lô hoặc tag đã thay đổi.',
      hashLabel: 'Stored',
      hashValue: gocOnChain || '',
    });

    const chainNode = this._renderCircuitNode({
      id: hasBreakTarget ? '' : (!chainOk ? 'circuitBreakTarget' : ''),
      step: 'Bước 4 · Hash-chain',
      statusCls: chainOk ? 'is-ok' : 'is-broken',
      statusLabel: chainOk ? '✓ Toàn vẹn' : '✕ Đứt gãy',
      title: chainOk ? 'Sổ Provenance liền mạch' : `Đứt tại #${kq.chain_break?.record_id ?? '?'}`,
      detail: chainOk
        ? `Kiểm tra toàn bộ ${so(kq.records_checked)} bản ghi provenance đều khớp SHA-256.`
        : `Phát hiện chỉnh sửa tại mắt xích ${so(kq.chain_break?.broken_index || 0)}/${so(totalProv)}.`,
    });

    const siblingStepsHtml = this._renderMerkleGateCircuit({ proof, la, gocTinhLai, gocOnChain, leafOk, proofOk, merkleOk });

    return `
      <section class="card circuit-card hien-dan" id="soDoMachDan" style="--tre:110ms">
        <div class="card-head">
          <div>
            <h2 class="card-title">Sơ đồ mạch dẫn xác minh Blockchain</h2>
            <p class="card-sub">Theo dõi trực tiếp luồng toàn vẹn từ Review lá → Merkle Proof → Merkle Root → Hash-chain Provenance.</p>
          </div>
          <span class="badge ${merkleOk && chainOk ? 'badge-ok' : 'badge-danger'}">
            <span class="dot"></span>${merkleOk && chainOk ? 'Mạch thông suốt' : 'Mạch bị đứt gãy'}
          </span>
        </div>
        <div class="card-body">
          ${this._renderCircuitLegend()}
          <div class="circuit-board">
            <div class="circuit-track">
              ${leafNode}
              ${this._renderCircuitWire({ statusCls: leafOk ? 'is-ok' : 'is-broken', label: leafOk ? '✓ Hợp lệ' : '✕ Lỗi lá' })}
              ${proofNode}
              ${this._renderCircuitWire({ statusCls: merkleOk ? 'is-ok' : 'is-broken', label: merkleOk ? '✓ Khớp Root' : '✕ Lệch Root' })}
              ${rootNode}
              ${this._renderCircuitWire({ statusCls: chainOk ? 'is-ok' : 'is-broken', label: chainOk ? '✓ Khóa sổ' : '✕ Đứt mạch' })}
              ${chainNode}
            </div>
          </div>

          <div class="circuit-sub-block">
            <div class="circuit-sub-title">
              <span>Sơ đồ mạch cổng ghép tầng Sibling Proof (SHA-256 từng tầng)</span>
              <span class="num">${so(proof.length)} tầng ghép</span>
            </div>
            ${siblingStepsHtml}
          </div>

          ${this._renderProvenanceSegment(kq.chain_break, totalProv, chainOk)}
        </div>
      </section>`;
  }

  _renderMerkleGateCircuit({ proof, la, gocTinhLai, gocOnChain, leafOk, proofOk, merkleOk }) {
    if (!proof.length) {
      return `
        <div class="circuit-board">
          <div class="merkle-gates-track">
            ${this._renderCircuitNode({
              step: 'Tầng duy nhất',
              statusCls: leafOk && merkleOk ? 'is-ok' : 'is-broken',
              statusLabel: leafOk && merkleOk ? '✓ Hoàn thành' : '✕ Sai lệch',
              title: 'Lô 1 lá (Leaf = Root)',
              detail: 'Không cần ghép Sibling vì lô chỉ có một bài review.',
              hashLabel: 'Root',
              hashValue: gocTinhLai || la?.hash || '',
            })}
          </div>
        </div>`;
    }

    const parts = [];
    proof.forEach((b, idx) => {
      const siblingIsLeft = b.viTri === 'left' || b.viTri === 'trai';
      const selfLabel = idx === 0 ? 'Lá gốc (Review)' : `Đầu ra Tầng ${idx}`;
      const selfHash = b.currentHash || (idx === 0 ? la?.hash || '' : proof[idx - 1]?.parentHash || '');
      const leftIsSibling = siblingIsLeft;
      const leftRole = leftIsSibling ? `Sibling Tầng ${idx + 1} (Trái)` : `${selfLabel} (Trái)`;
      const rightRole = leftIsSibling ? `${selfLabel} (Phải)` : `Sibling Tầng ${idx + 1} (Phải)`;
      const leftHash = b.leftHash || (leftIsSibling ? b.hash : selfHash);
      const rightHash = b.rightHash || (leftIsSibling ? selfHash : b.hash);
      const outHash = b.parentHash || (idx === proof.length - 1 ? gocTinhLai : '');
      const gateCls = proofOk && (idx < proof.length - 1 || merkleOk) ? 'is-ok' : (proofOk ? 'is-ok' : 'is-broken');

      parts.push(`
        <div class="merkle-gate ${gateCls}">
          <div class="merkle-gate__inner">
            <div class="merkle-gate__head">
              <span class="circuit-node__step">Tầng ${idx + 1}</span>
              <span class="circuit-status-pill">${gateCls === 'is-ok' ? '✓ Đã ghép' : '✕ Lỗi'}</span>
            </div>
            <div class="merkle-gate__inputs">
              <div class="merkle-branch${leftIsSibling ? ' is-sibling' : ''}" title="${thoat(leftHash)}">
                <span class="merkle-branch__role"><span>${thoat(leftRole)}</span><span>L</span></span>
                <div class="merkle-branch__code">
                  <code>${thoat(rutGonHash(leftHash, 7, 5))}</code>
                  ${leftHash ? `<button type="button" class="icon-btn" data-hanh-dong="sao-chep" data-gia-tri="${thoat(leftHash)}" title="Sao chép">${bieuTuong('sao_chep', 11)}</button>` : ''}
                </div>
              </div>
              <div class="merkle-branch${!leftIsSibling ? ' is-sibling' : ''}" title="${thoat(rightHash)}">
                <span class="merkle-branch__role"><span>${thoat(rightRole)}</span><span>R</span></span>
                <div class="merkle-branch__code">
                  <code>${thoat(rutGonHash(rightHash, 7, 5))}</code>
                  ${rightHash ? `<button type="button" class="icon-btn" data-hanh-dong="sao-chep" data-gia-tri="${thoat(rightHash)}" title="Sao chép">${bieuTuong('sao_chep', 11)}</button>` : ''}
                </div>
              </div>
            </div>
            <div class="merkle-gate__core">
              <span>Cổng SHA-256(L || R)</span>
              <span>▼</span>
            </div>
            <div class="merkle-gate__out" title="${thoat(outHash)}">
              <span><b>Out ${idx + 1}:</b> ${thoat(rutGonHash(outHash, 7, 6))}</span>
              ${outHash ? `<button type="button" class="icon-btn" data-hanh-dong="sao-chep" data-gia-tri="${thoat(outHash)}" title="Sao chép">${bieuTuong('sao_chep', 11)}</button>` : ''}
            </div>
          </div>
        </div>`);

      if (idx < proof.length - 1) {
        parts.push(this._renderCircuitWire({
          statusCls: gateCls,
          label: `Tầng ${idx + 1} → ${idx + 2}`,
        }));
      }
    });

    parts.push(this._renderCircuitWire({
      statusCls: merkleOk ? 'is-ok' : 'is-broken',
      label: merkleOk ? '✓ == Stored Root' : '✕ ≠ Stored Root',
    }));

    parts.push(this._renderCircuitNode({
      step: 'Đỉnh cây Merkle',
      statusCls: merkleOk ? 'is-ok' : 'is-broken',
      statusLabel: merkleOk ? '✓ Khớp Root' : '✕ Lệch Root',
      title: merkleOk ? 'Toàn vẹn tới Root' : 'Không khớp Stored Root',
      detail: merkleOk ? 'Đầu ra tầng cuối trùng khít Root đã niêm phong.' : 'Đầu ra tầng cuối khác Root lưu trong DB.',
      hashLabel: 'Stored',
      hashValue: gocOnChain || '',
    }));

    return `
      <div class="circuit-board">
        <div class="merkle-gates-track">${parts.join('')}</div>
      </div>`;
  }

  hienSoDoTamperDocLap(tamperInfo) {
    const vung = document.getElementById('vungKetQua');
    if (!vung) return;
    const totalProv = tamperInfo?.total_records || tamperInfo?.break_info?.total_records || 0;
    const broken = Boolean(tamperInfo?.tampered);
    vung.innerHTML = `
      <section class="card circuit-card hien-dan" id="soDoMachDan" style="--tre:80ms">
        <div class="card-head">
          <div>
            <h2 class="card-title">Sơ đồ mạch dẫn Hash-chain Provenance</h2>
            <p class="card-sub">Định vị trực tiếp mắt xích bị chỉnh sửa trong sổ Provenance.</p>
          </div>
          <span class="badge ${broken ? 'badge-danger' : 'badge-ok'}"><span class="dot"></span>${broken ? 'Đứt gãy mạch' : 'Mạch thông suốt'}</span>
        </div>
        <div class="card-body">
          ${this._renderCircuitLegend()}
          ${this._renderProvenanceSegment(tamperInfo?.break_info, totalProv, !broken)}
        </div>
      </section>`;
  }

  focusDiemDutGay() {
    const target = document.getElementById('circuitBreakTarget') || document.getElementById('soDoMachDan');
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.classList.remove('is-break-spotlight');
    void target.offsetWidth;
    target.classList.add('is-break-spotlight');
  }

  cuonToiKetQua() {
    const vung = document.getElementById('vungKetQua');
    if (!vung) return;
    requestAnimationFrame(() => {
      vung.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  dienForm(loId, reviewId, hashValue) {
    const oLo = document.getElementById('maLo');
    const oReview = document.getElementById('maReview');
    const oHash = document.getElementById('hashValue');
    if (oLo && loId) { oLo.value = loId; this.capNhatGoiYReview(loId); }
    if (oReview && reviewId) oReview.value = reviewId;
    if (oHash && hashValue) oHash.value = hashValue;
  }

  capNhatGoiYReview(batchId) {
    const datalist = document.getElementById('danhSachReview');
    const hint = document.getElementById('goiYReview');
    if (!datalist) return;
    const lo = (this.loList || []).find((m) => String(m.id || m.batch_id) === String(batchId));
    const reviews = Array.isArray(lo?.reviews) ? lo.reviews : [];
    datalist.innerHTML = reviews.map((r) => {
      const id = r.id ?? r.review_id;
      const text = String(r.text || r.content || '').replace(/\s+/g, ' ').trim().slice(0, 40);
      return `<option value="${thoat(id)}">${thoat(text ? id + ' · ' + text : id)}</option>`;
    }).join('');
    if (hint) {
      hint.textContent = reviews.length
        ? `${reviews.length} mã review trong lô. Nhập số để lọc gợi ý (vd: 1, 11...).`
        : (batchId ? 'Lô này chưa có review.' : 'Chọn lô để xem gợi ý mã review.');
    }
  }

  hienKetQuaTimHash(data) {
    const vung = document.getElementById('vungKetQua');
    if (!vung) return;
    const hash = data?.hash || '';
    const matches = Array.isArray(data?.matches) ? data.matches : [];
    vung.innerHTML = `
      <section class="card hien-dan" style="--tre:80ms">
        <div class="card-head">
          <div>
            <h2 class="card-title">Kết quả tìm hash</h2>
            <p class="card-sub"><code class="hash">${thoat(hash)}</code></p>
          </div>
          <span class="badge ${matches.length ? 'badge-ok' : 'badge-danger'}"><span class="dot"></span>${matches.length ? so(matches.length) + ' kết quả' : 'Không tìm thấy'}</span>
        </div>
        <div class="card-body">
          ${!matches.length ? `<p class="state-text" style="max-width:none">Không tìm thấy hash này trong collection, dataset, review, batch merkle root hoặc provenance.</p>`
            : `<div class="entry-list">${matches.map((m) => this._theMatchHash(m)).join('')}</div>`}
        </div>
      </section>`;
  }

  _theMatchHash(m) {
    const src = m.source || '';
    if (src === 'review') {
      const batches = Array.isArray(m.batches) ? m.batches : [];
      return `<article class="entry">
        <div class="entry-top"><span class="chip chip-sm">review</span><span class="entry-title">Review #${thoat(m.review_id)}</span></div>
        <p class="entry-ref">${thoat(m.content || '')}</p>
        <p class="entry-ref">Hash: <code class="hash">${thoat(m.hash_value || '')}</code></p>
        ${batches.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${batches.map((b) => `<button class="btn btn-sm" data-hanh-dong="xac-minh-nhanh" data-batch="${thoat(b.batch_id)}" data-review="${thoat(m.review_id)}">${bieuTuong('xac_minh', 13)} Xác minh trong ${thoat(b.batch_id)}</button>`).join('')}</div>` : '<p class="entry-ref">Review chưa nằm trong batch nào.</p>'}
      </article>`;
    }
    if (src === 'batch_merkle_root') {
      return `<article class="entry">
        <div class="entry-top"><span class="chip chip-sm">batch merkle root</span><span class="entry-title">${thoat(m.batch_id)}</span></div>
        <p class="entry-ref">Model: ${thoat(m.model_version || '-')} · ${so(m.review_count)} review</p>
        <p class="entry-ref">Root: <code class="hash">${thoat(m.merkle_root || '')}</code></p>
      </article>`;
    }
    if (src === 'collection_entry') {
      return `<article class="entry">
        <div class="entry-top"><span class="chip chip-sm">collection entry</span><span class="entry-title">${thoat(m.title || m.ref_id || '')}</span></div>
        <p class="entry-ref">Collection: ${thoat(m.collection_name || '')} · kind: ${thoat(m.kind || '')} · ref: ${thoat(m.ref_id || '')}</p>
        <p class="entry-ref">Hash: <code class="hash">${thoat(m.hash_value || '')}</code></p>
      </article>`;
    }
    if (src === 'dataset') {
      return `<article class="entry">
        <div class="entry-top"><span class="chip chip-sm">dataset</span><span class="entry-title">${thoat(m.version || '')}</span></div>
        <p class="entry-ref">${so(m.row_count)} dòng · ${thoat(m.note || '')}</p>
        <p class="entry-ref">Root: <code class="hash">${thoat(m.root || '')}</code></p>
      </article>`;
    }
    if (src === 'provenance') {
      return `<article class="entry">
        <div class="entry-top"><span class="chip chip-sm">provenance</span><span class="entry-title">Event #${thoat(m.event_id)} · ${thoat(m.action || '')}</span></div>
        <p class="entry-ref">Review: ${thoat(m.review_id ?? '-')} · event_hash: <code class="hash">${thoat(m.event_hash || '')}</code></p>
      </article>`;
    }
    return `<article class="entry"><div class="entry-top"><span class="chip chip-sm">${thoat(src)}</span></div><pre style="white-space:pre-wrap;font-size:12px">${thoat(JSON.stringify(m, null, 2))}</pre></article>`;
  }

  doiTabXacMinh(tab) {
    this.tabDangChon = tab === 'ml' ? 'ml' : 'dataset';
    document.querySelectorAll('[data-tab-panel]').forEach((p) => {
      p.hidden = p.dataset.tabPanel !== this.tabDangChon;
    });
    const m = this.modes?.[this.tabDangChon];
    if (m) {
      const desc = document.querySelector('[data-verify-mode-desc]');
      const label = document.querySelector('[data-verify-drop-label]');
      const icon1 = document.querySelector('[data-verify-mode-icon]');
      const icon2 = document.querySelector('[data-verify-drop-icon]');
      if (desc) desc.textContent = m.desc;
      if (label) label.textContent = m.label;
      if (icon1) icon1.innerHTML = bieuTuong(m.icon, 18);
      if (icon2) icon2.innerHTML = bieuTuong(m.icon, 15);
    }
    document.querySelectorAll('[data-hanh-dong="doi-tab-xac-minh"]').forEach((btn) => {
      const active = btn.dataset.tab === this.tabDangChon;
      btn.classList.toggle('is-selected', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('[data-ui-droplist].is-open').forEach((wrap) => {
      wrap.classList.remove('is-open');
      wrap.querySelector('[data-ui-droplist-toggle]')?.setAttribute('aria-expanded', 'false');
    });
  }

  hienLoiFormDs(thongDiep) {
    hienLoiBieuMau('xac-minh-dataset', thongDiep, ['dsVersion', 'dsRoot']);
  }

  hienKetQuaDataset({ version, rootNhap, ds, timThay, khop, hopLe, storedRoot }) {
    const vung = document.getElementById('vungKetQua');
    if (!vung) return;
    const badgeOk = timThay && hopLe;
    const badgeClass = badgeOk ? 'badge-ok' : 'badge-danger';
    const badgeText = badgeOk ? 'Toàn vẹn' : 'Cần kiểm tra';
    const rootHienThi = storedRoot || rootNhap || '';
    vung.innerHTML = `
      <section class="card hien-dan" style="--tre:80ms">
        <div class="card-head">
          <div>
            <h2 class="card-title">Kết quả xác minh dataset</h2>
            <p class="card-sub">${thoat(version || ds?.version || 'Dataset')}</p>
          </div>
          <span class="badge ${badgeClass}"><span class="dot"></span>${badgeText}</span>
        </div>
        <div class="card-body">
          <dl class="kv-3">
            <div class="kv-cell"><dt>Phiên bản</dt><dd class="num">${thoat(ds?.version || version || '-')}</dd></div>
            <div class="kv-cell"><dt>Số dòng</dt><dd class="num">${so(ds?.row_count ?? ds?.rows ?? 0)}</dd></div>
            <div class="kv-cell"><dt>Tìm thấy trong registry</dt><dd class="num">${timThay ? 'Có' : 'Không'}</dd></div>
          </dl>
          <div class="addr" style="margin-top:12px">
            <div class="addr-head">
              <span class="addr-label">Root hash đã đăng ký</span>
              ${storedRoot ? `<button class="icon-btn" data-hanh-dong="sao-chep" data-gia-tri="${thoat(storedRoot)}" title="Sao chép root">${bieuTuong('sao_chep', 14)}</button>` : ''}
            </div>
            <div class="addr-row"><code class="hash">${thoat(storedRoot || '-')}</code></div>
            ${rootNhap ? `<div class="addr-head" style="margin-top:8px"><span class="addr-label">Root hash nhập vào</span></div><div class="addr-row"><code class="hash">${thoat(rootNhap)}</code></div>` : ''}
          </div>
          <p class="state-text" style="max-width:none;margin-top:12px">
            ${!timThay ? 'Không tìm thấy dataset trong registry. Kiểm tra phiên bản hoặc root hash.' :
              rootNhap ? (khop ? 'Root hash nhập vào khớp với root đã đăng ký.' : 'Root hash nhập vào KHÔNG khớp với root đã đăng ký.') :
              'Dataset có root hash đã đăng ký trong registry. Có thể dán root hash để đối chiếu thêm.'}
          </p>
        </div>
      </section>`;
  }

  hienLoiForm(tenBieuMauOrThongDiep, thongDiepMaybe) {
    const tenBieuMau = thongDiepMaybe === undefined ? 'xac-minh' : tenBieuMauOrThongDiep;
    const thongDiep = thongDiepMaybe === undefined ? tenBieuMauOrThongDiep : thongDiepMaybe;
    hienLoiBieuMau(tenBieuMau, thongDiep, ['maLo', 'maReview']);
  }

  datTrangThaiNut(nut, dangChay, nhanDangChay = 'Đang xử lý…') {
    if (!nut) return;
    if (nut._doneTimer) {
      clearTimeout(nut._doneTimer);
      nut._doneTimer = null;
    }
    if (dangChay) {
      if (nut.dataset.origHtml === undefined) {
        nut.dataset.origHtml = nut.innerHTML;
      }
      nut.disabled = true;
      nut.classList.remove('is-done');
      nut.classList.add('is-busy');
      nut.setAttribute('aria-busy', 'true');
      nut.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>${nhanDangChay}</span>`;
    } else {
      nut.disabled = false;
      nut.classList.remove('is-busy');
      nut.removeAttribute('aria-busy');
      if (nut.dataset.origHtml !== undefined) {
        nut.innerHTML = nut.dataset.origHtml;
      }
    }
  }

  datTrangThaiXong(nut, nhanXong = 'Đã xong') {
    if (!nut) return;
    if (nut._doneTimer) clearTimeout(nut._doneTimer);
    if (nut.dataset.origHtml === undefined) {
      nut.dataset.origHtml = nut.innerHTML;
    }
    nut.disabled = false;
    nut.classList.remove('is-busy');
    nut.removeAttribute('aria-busy');
    nut.classList.add('is-done');
    nut.innerHTML = `<span aria-hidden="true">✓</span><span>${nhanXong}</span>`;
    nut._doneTimer = setTimeout(() => {
      nut.classList.remove('is-done');
      if (nut.dataset.origHtml !== undefined) {
        nut.innerHTML = nut.dataset.origHtml;
      }
      nut._doneTimer = null;
    }, 1600);
  }
}
