import { TrangChinhModel } from '../model/Trang_Chinh_Model.js';
import { TrangChinhView } from '../view/Trang_Chinh_View.js';
import { api } from '../common/Goi_API.js';

const TITLES = { flagged:'Review bị gắn cờ', batches:'Batch đã ghi nhận', predictions:'Review đã phân loại', collections:'Hash Collection', provenance:'Review có nguồn gốc', customer_reviews:'Review từ khách hàng', active_product_reviews:'Review sản phẩm đang mở bán' };

export class TrangChinhController {
  constructor() {
    this.model = new TrangChinhModel(); this.view = new TrangChinhView(); this.daGanSuKien = false;
    this.duLieu = null; this.soDanhMuc = 10; this.soReview = 10; this.danhMucMoRong = false; this.reviewMoRong = false;
    this.modalState = null;
  }
  async init() {
    try { this.duLieu = await this.model.taiTongQuan(); this.view.render(this.state()); }
    catch (e) { this.view.render({ loi:e.message }); }
    this.ganSuKien();
  }
  state() { return { duLieu:this.duLieu, soDanhMuc:this.soDanhMuc, soReview:this.soReview, danhMucMoRong:this.danhMucMoRong, reviewMoRong:this.reviewMoRong }; }
  ganSuKien() {
    if (this.daGanSuKien) return; const app = document.getElementById('app'); if (!app) return; this.daGanSuKien = true;
    app.addEventListener('click', async e => {
      const retry=e.target.closest('[data-hanh-dong="thu-lai"]'); if(retry){this.init();return;}
      const act=e.target.closest('[data-hanh-dong]')?.dataset.hanhDong;
      if(act==='more-category'){this.soDanhMuc+=10;this.view.render(this.state());return;}
      if(act==='all-category'){this.danhMucMoRong=!this.danhMucMoRong;this.view.render(this.state());return;}
      if(act==='more-review'){this.soReview+=10;this.reviewMoRong=false;await this.taiReviewThem();this.view.render(this.state());return;}
      if(act==='all-review'){this.reviewMoRong=!this.reviewMoRong;this.soReview=this.reviewMoRong?(this.duLieu.flagged_total||this.duLieu.flagged_reviews.length):10;if(this.reviewMoRong)await this.taiTatCaReview();this.view.render(this.state());return;}
      if(e.target.closest('[data-modal-close]')){this.modalState=null;this.view.render(this.state());return;}
      const page=e.target.closest('[data-modal-page]'); if(page&&this.modalState){this.modalState.offset=Math.max(0,this.modalState.offset+(page.dataset.modalPage==='next'?10:-10));await this.taiModal();return;}
      const pageButton=e.target.closest('[data-dashboard-modal] [data-trang]');
      if(pageButton&&this.modalState){
        const target=Math.max(1,Number(pageButton.dataset.trang)||1);
        this.modalState.direction=target>Math.floor(this.modalState.offset/this.modalState.limit)+1?'next':'prev';
        this.modalState.offset=(target-1)*this.modalState.limit;
        await this.taiModal();return;
      }
      const target=e.target.closest('[data-modal-type]'); if(target){this.modalState={type:target.dataset.modalType,category:target.dataset.category||'',batch_id:target.dataset.batch||'',offset:0,limit:10};await this.taiModal();}
    });
    app.addEventListener('change',async e=>{
      const sizeSelect=e.target.closest('[data-dashboard-modal] [data-pg-size]');
      if(!sizeSelect||!this.modalState)return;
      this.modalState.limit=Math.max(5,Number(sizeSelect.value)||10);
      this.modalState.offset=0;
      this.modalState.direction='next';
      await this.taiModal();
    });
    app.addEventListener('submit',async e=>{
      const form=e.target.closest('[data-page-jump-form]');
      if(!form||!this.modalState)return;
      e.preventDefault();
      const input=form.querySelector('[data-page-jump]');
      const target=Math.max(1,Math.min(Number(input?.dataset.max)||1,Number(input?.value)||1));
      this.modalState.direction=target>Math.floor(this.modalState.offset/this.modalState.limit)+1?'next':'prev';
      this.modalState.offset=(target-1)*this.modalState.limit;
      await this.taiModal();
    });
    app.addEventListener('change', async e => {
      const sizeSel = e.target.closest('[data-dashboard-modal] [data-pg-size]');
      if (!sizeSel || !this.modalState) return;
      this.modalState.limit = Math.max(1, Number(sizeSel.value) || 10);
      this.modalState.offset = 0;
      this.modalState.direction = 'next';
      await this.taiModal();
    });
    app.addEventListener('keydown',e=>{const row=e.target.closest('tr[data-modal-type]');if(row&&(e.key==='Enter'||e.key===' ')){e.preventDefault();row.click();}});
  }
  async taiReviewThem(){
    const current=this.duLieu.flagged_reviews.length;
    const res=await api.dashboardDetails({type:'flagged',offset:current,limit:10});
    this.duLieu.flagged_reviews=[...this.duLieu.flagged_reviews,...res.rows];
  }
  async taiTatCaReview(){
    const first=await api.dashboardDetails({type:'flagged',offset:0,limit:100});
    const rows=[...first.rows];
    for(let offset=rows.length;offset<first.total;offset+=100){
      const next=await api.dashboardDetails({type:'flagged',offset,limit:100});
      rows.push(...next.rows);
      if(!next.rows.length) break;
    }
    this.duLieu.flagged_reviews=rows;
  }
  async taiModal(){
    const m=this.modalState; this.view.modal({title:TITLES[m.type]||'Chi tiết',loading:true,total:m.total||0,offset:m.offset,limit:m.limit,direction:m.direction});
    try {const res=await api.dashboardDetails({type:m.type,offset:m.offset,limit:m.limit,...(m.category?{category:m.category}:{}),...(m.batch_id?{batch_id:m.batch_id}:{})});m.total=res.total;this.view.modal({title:TITLES[m.type]||'Chi tiết',...res,direction:m.direction});}
    catch(e){this.view.modal({title:TITLES[m.type]||'Chi tiết',error:e.message});}
  }
}
