// Controller chi tiết Trạng thái on-chain (admin): chỉ đọc data_meta.js và render.

import { DuLieuDemoModel } from '../model/Du_Lieu_Demo_Model.js';
import { ChiTietTrangThaiOnChainView } from '../view/Chi_Tiet_Trang_Thai_OnChain_View.js';

export class ChiTietTrangThaiOnChainController {
  constructor() {
    this.model = new DuLieuDemoModel();
    this.view = new ChiTietTrangThaiOnChainView();
  }

  async init() {
    try {
      const meta = await this.model.taiMeta();
      this.view.render({ duLieu: { meta } });
    } catch (loi) {
      this.view.render({ loi: loi.message });
    }
  }
}
