// View Verify: form chọn lô + mã review, hiển thị kết quả đối chiếu Merkle proof với root đã lưu trong sổ hash nội bộ.
// Chỉ nhận dữ liệu từ Controller, không gọi API.

import { bieuTuong } from '../common/Bieu_Tuong.js';
import { thoat, so, thoiDiem, rutGonHash } from '../common/Dinh_Dang.js';
import { hienLoiBieuMau } from '../common/Bieu_Mau.js';

function docBuocProof(buoc, chiSo) {
  if (typeof buoc === 'string') return { hash: buoc, viTri: '', viTriSo: chiSo };
  return {
    hash: buoc.hash || buoc.value || '',
    viTri: String(buoc.position || buoc.side || buoc.vi_tri || '').toLowerCase(),
    viTriSo: chiSo,
  };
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
    const tamperInfo = tamper || { tampered: false, message: 'Đang kiểm tra trạng thái demo...' };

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
            <p id="tamperMessage" class="state-text" style="max-width:none;margin-bottom:12px">${thoat(tamperInfo.message || '')}</p>
            <div class="form-actions">
              <button type="button" class="btn btn-sm" data-hanh-dong="tao-tamper">${bieuTuong('canh_bao', 14)} Tạo sai lệch demo</button>
              <button type="button" class="btn btn-sm" data-hanh-dong="khoi-phuc-tamper">${bieuTuong('lam_moi', 14)} Khôi phục dữ liệu</button>
            </div>
          </div>
        </section>

        <div id="vungKetQua">${this.khungCho()}</div>
      </div>`;
  }

  hienTamper(tamperInfo) {
    const badge = document.getElementById('tamperBadge');
    const message = document.getElementById('tamperMessage');
    if (badge) {
      const tampered = Boolean(tamperInfo?.tampered);
      badge.className = `badge ${tampered ? 'badge-danger' : 'badge-ok'}`;
      badge.innerHTML = `<span class="dot"></span>${tampered ? 'Đang có sai lệch' : 'Bình thường'}`;
    }
    if (message) message.textContent = tamperInfo?.message || '';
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
    const gocTinhLai = kq.computed_root || kq.tinh_lai || kq.calculated_root || '';
    const gocOnChain = kq.merkle_root || kq.on_chain_root || kq.root || '';
    const proof = (kq.proof || kq.merkle_proof || kq.path || []).map(docBuocProof);
    const la = kq.leaf || {};
    const luc = kq.verified_at || kq.checked_at || kq.created_at;
    const lyDo = kq.reason || kq.ly_do || '';

    vung.innerHTML = `
      <section class="card hien-dan" style="--tre:80ms">
        <div class="card-head">
          <div>
            <h2 class="card-title">Kết quả xác minh</h2>
            <p class="card-sub">${thoat(loId)} · ${thoat(reviewId)}${luc ? ` · ${thoat(thoiDiem(luc))}` : ''}</p>
          </div>
          <span class="badge ${hopLe ? 'badge-ok' : 'badge-danger'}">
            <span class="dot"></span>${hopLe ? 'Proof hợp lệ' : 'Không khớp'}
          </span>
        </div>

        <div class="card-body">
          ${lyDo ? `<p class="state-text" style="max-width:none;margin-bottom:12px">${thoat(lyDo)}</p>` : ''}

          <dl class="kv-3">
            <div class="kv-cell">
              <dt>Hash của review</dt>
              <dd class="num">${thoat(rutGonHash(la.hash, 10, 8))}</dd>
            </div>
            <div class="kv-cell">
              <dt>Vị trí trong lô</dt>
              <dd class="num">${la.index === undefined || la.index === null ? '—' : so(la.index)}</dd>
            </div>
            <div class="kv-cell">
              <dt>Số bước proof</dt>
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

          <section style="margin-top:16px">
            <div class="section-label"><span>Đường dẫn proof</span><span class="num">${so(proof.length)}</span></div>
            ${proof.length === 0
              ? `<div class="state state-inline">
                   <span class="state-icon">${bieuTuong('trong', 15)}</span>
                   <p class="state-text">Lô chỉ có một review nên proof rỗng.</p>
                 </div>`
              : `<div class="entry-list">${proof.map((buoc) => this.theBuocProof(buoc)).join('')}</div>`}
          </section>
        </div>
      </section>`;
  }

  theBuocProof(buoc) {
    const nhan = buoc.viTri === 'left' || buoc.viTri === 'trai'
      ? 'Bên trái'
      : buoc.viTri === 'right' || buoc.viTri === 'phai'
        ? 'Bên phải'
        : `Bước ${buoc.viTriSo + 1}`;

    return `
      <article class="entry">
        <div class="entry-top">
          <span class="chip chip-sm">${thoat(nhan)}</span>
          <code class="hash" style="flex:1">${thoat(rutGonHash(buoc.hash, 14, 12))}</code>
          <button class="icon-btn" data-hanh-dong="sao-chep" data-gia-tri="${thoat(buoc.hash)}" title="Sao chép hash">${bieuTuong('sao_chep', 13)}</button>
        </div>
      </article>`;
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

  datTrangThaiNut(nut, dangChay) {
    if (!nut) return;
    nut.disabled = dangChay;
  }
}
