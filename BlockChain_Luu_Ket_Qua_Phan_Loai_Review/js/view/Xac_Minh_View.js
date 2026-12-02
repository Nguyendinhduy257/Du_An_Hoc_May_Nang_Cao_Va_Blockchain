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
  render({ loList, loiLo, tamper }) {
    const app = document.getElementById('app');
    if (!app) return;

    const danhSach = Array.isArray(loList) ? loList : [];
    const tamperInfo = tamper || { tampered: false, message: 'Đang kiểm tra trạng thái demo...' };

    app.innerHTML = `
      <div class="stack">
        <section class="card hien-dan" style="--tre:0ms">
          <div class="card-head">
            <div>
              <h2 class="card-title">Đối chiếu Merkle proof</h2>
              <p class="card-sub">Tính lại root từ hash của review và đường dẫn proof, rồi so với root đã lưu trong sổ hash nội bộ (mô phỏng blockchain).</p>
            </div>
          </div>
          <div class="card-body">
            <form data-bieu-mau="xac-minh" novalidate>
              <div class="field-grid">
                <div class="field">
                  <label class="label" for="maLo">Lô kết quả</label>
                  <input class="input input-mono" id="maLo" name="batch" list="danhSachLo"
                         placeholder="batch-2026-11-30-a" required />
                  <datalist id="danhSachLo">
                    ${danhSach.map((muc) => `<option value="${thoat(muc.id)}">${thoat(muc.model_version || muc.model || '')}</option>`).join('')}
                  </datalist>
                </div>
                <div class="field">
                  <label class="label" for="maReview">Mã review</label>
                  <input class="input input-mono" id="maReview" name="review" placeholder="rv-9f31a2" required />
                </div>
              </div>
              <p class="form-error" data-loi="xac-minh" hidden></p>
              <div class="form-actions">
                <button type="submit" class="btn btn-primary">${bieuTuong('xac_minh', 15)} Xác minh</button>
              </div>
            </form>
            ${loiLo ? `<p class="form-error" style="margin-top:10px">Không đọc được danh sách lô: ${thoat(loiLo)}</p>` : ''}
          </div>
        </section>

        <section class="card hien-dan" style="--tre:40ms">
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
          <p class="state-text">Chọn lô và nhập mã review, hoặc mở từ trang ML Results / Provenance để tự điền.</p>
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

  dienForm(loId, reviewId) {
    const oLo = document.getElementById('maLo');
    const oReview = document.getElementById('maReview');
    if (oLo && loId) oLo.value = loId;
    if (oReview && reviewId) oReview.value = reviewId;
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
