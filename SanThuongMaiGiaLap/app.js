const API='/api/marketplace';
const state={user:null,products:[],orderTab:'orders',authMode:'login',toastTimer:null,toastHideTimer:null};
let lastDatabaseStatus=null;
const $=s=>document.querySelector(s);
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=value=>new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND',maximumFractionDigits:0}).format(Number(value||0));
const when=value=>value?new Date(value).toLocaleString('vi-VN',{dateStyle:'short',timeStyle:'short'}):'Chưa ghi nhận';
const labelStatus=s=>({placed:'Đang chuẩn bị',shipped:'Đang giao',delivered:'Đã nhận hàng',cancelled:'Đã hủy',processed_real:'Có vẻ đáng tin',processed_suspected_fake:'Cần Admin rà soát',not_processed:'Chưa phân loại',dataset_import:'Dữ liệu CSV',verified_purchase:'Đã xác minh đơn hàng'}[s]||s||'Đang cập nhật');
async function api(path,options={}){const response=await fetch(API+path,{credentials:'same-origin',headers:{'Content-Type':'application/json',...(options.headers||{})},...options});let data={};try{data=await response.json()}catch{}if(!response.ok)throw new Error(data.error||`Yêu cầu lỗi (${response.status})`);return data}
function dismissToast(){const node=$('#toast');clearTimeout(state.toastTimer);clearTimeout(state.toastHideTimer);node.classList.remove('show');node.classList.add('leaving');state.toastHideTimer=setTimeout(()=>{node.classList.remove('leaving');if(node.hidePopover&&node.matches(':popover-open'))node.hidePopover()},150)}
function toast(message){const node=$('#toast');$('.toast-message').textContent=message;clearTimeout(state.toastTimer);clearTimeout(state.toastHideTimer);node.classList.remove('leaving');if(node.showPopover&&!node.matches(':popover-open'))node.showPopover();requestAnimationFrame(()=>node.classList.add('show'));state.toastTimer=setTimeout(dismissToast,5000)}
function setUser(user){state.user=user;const button=$('#account-button');button.textContent=user?user.name.split(' ')[0]:'Đăng nhập';$('.admin-only').classList.toggle('hidden',!user||user.role!=='admin');renderAccountMenu();}
function renderAccountMenu(){const box=$('#account-menu');if(!state.user){box.classList.add('hidden');return}box.innerHTML=`<strong>${escapeHtml(state.user.name)}</strong><span>${escapeHtml(state.user.email)} · ${state.user.role==='admin'?'Quản trị viên':'Khách hàng'}</span><button data-account-action="orders">Đơn hàng của tôi</button><button data-account-action="favorites">Sản phẩm yêu thích</button>${state.user.role==='admin'?'<button data-account-action="admin">Mở bảng quản trị</button>':''}<button data-account-action="logout">Đăng xuất</button>`}
async function refreshSession(){try{const data=await api('/session');setUser(data.user)}catch(error){$('#db-status').innerHTML='<i style="background:#b84f43"></i> CSDL chưa sẵn sàng';throw error}}
async function loadProducts(){const params=new URLSearchParams();const values={q:$('#q').value.trim(),category:$('#category').value,sort:$('#sort').value,min_price:$('#min-price').value,max_price:$('#max-price').value,min_rating:$('#min-rating').value};Object.entries(values).forEach(([k,v])=>v&&params.set(k,v));const data=await api('/products?'+params.toString());state.products=data.products;const select=$('#category');const previous=select.value;select.innerHTML='<option value="">Tất cả danh mục</option>'+data.categories.map(c=>`<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');select.value=previous;renderProducts(data.products);$('#results-label').textContent=`${data.products.length} sản phẩm hiển thị`;$('#hero-count').textContent=`${Number(data.review_total).toLocaleString('vi-VN')} review có nguồn gốc được ghi nhận`;}
function renderProducts(products){const grid=$('#product-grid');if(!products.length){grid.innerHTML='<div class="empty-state">Không tìm thấy sản phẩm phù hợp. Hãy thử đổi từ khóa hoặc bộ lọc.</div>';return}grid.innerHTML=products.map(p=>`<article class="product-card"><div class="product-image-wrap" data-product="${p.id}"><img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" loading="lazy" onerror="this.onerror=null;this.src='/marketplace/assets/no-image.png'"><button class="favorite-button ${p.favorite?'saved':''}" data-favorite="${p.id}" aria-label="${p.favorite?'Gỡ yêu thích':'Thêm yêu thích'}">${p.favorite?'♥':'♡'}</button></div><div class="product-info"><p class="product-category">${escapeHtml(p.category)}</p><h3 class="product-title">${escapeHtml(p.name)}</h3><div class="product-meta"><span class="rating">★ ${Number(p.rating).toFixed(1)}</span><span>${p.review_count} review</span></div><div class="product-price">${money(p.price)}</div><div class="product-actions"><button class="button button-dark" data-buy="${p.id}">Mua sản phẩm</button><button class="outline-action" data-product="${p.id}">Xem review</button></div></div></article>`).join('')}
function showView(name){if(name==='admin'){window.location.href='/BlockChain_Luu_Ket_Qua_Phan_Loai_Review/roles/admin/index.html';return}document.querySelectorAll('.view').forEach(v=>v.classList.add('hidden'));$(`#${name}-view`).classList.remove('hidden');document.querySelectorAll('.store-nav-link').forEach(b=>b.classList.toggle('active',b.dataset.view===name));if(name==='orders')loadOrders(state.orderTab);if(name==='admin')loadAdmin()}
function showAuth(){state.authMode='login';$('#auth-title').textContent='Đăng nhập';$('#register-name-wrap').classList.add('hidden');$('#auth-mode').textContent='Tạo tài khoản khách hàng';$('#auth-password').autocomplete='current-password';$('#auth-dialog').showModal()}
function showRegister(){state.authMode='register';$('#auth-title').textContent='Tạo tài khoản';$('#register-name-wrap').classList.remove('hidden');$('#auth-mode').textContent='Đã có tài khoản? Đăng nhập';$('#auth-password').autocomplete='new-password'}
async function openProduct(id){try{const data=await api('/product?id='+id);const p=data.product;if(!p){toast('Sản phẩm không còn tồn tại');return}$('#product-detail').innerHTML=`<div class="product-detail-layout"><div class="detail-photo"><img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" onerror="this.onerror=null;this.src='/marketplace/assets/no-image.png'"></div><div class="detail-body"><p class="product-category">${escapeHtml(p.category)}</p><h2>${escapeHtml(p.name)}</h2><p>${escapeHtml(p.description)}</p><div class="detail-price">${money(p.price)}</div><div class="detail-actions"><button class="button button-dark" data-buy="${p.id}">Đặt mua</button><button class="outline-action" data-favorite="${p.id}">♡ Yêu thích</button></div></div><div class="detail-reviews"><h3>Review &amp; nguồn gốc (${data.reviews.length} gần nhất)</h3>${data.reviews.length?data.reviews.map(r=>`<article class="review-card"><div class="product-meta"><span>${'★'.repeat(r.rating)}${'☆'.repeat(5-r.rating)} · ${escapeHtml(r.author)}</span><span class="source-label ${r.ml_status==='processed_suspected_fake'?'fake':''}">${escapeHtml(r.source==='csv'?'Nguồn CSV':r.source==='simulation'?'Mô phỏng':'Khách hàng')}</span></div><p>${escapeHtml(r.content)}</p><small>${escapeHtml(labelStatus(r.verification_status))} · ${escapeHtml(labelStatus(r.ml_status))} · Bản ghi #${r.id} · Hash ${escapeHtml(r.hash||'đang cập nhật')} · ${when(r.registered_at)}</small><button class="text-button" data-complain="${r.id}">Báo cáo review</button>${r.source==='csv'&&r.source_label?`<span class="source-label">Nhãn nguồn: ${escapeHtml(r.source_label)}</span>`:''}</article>`).join(''):'<p class="no-data">Chưa có review cho sản phẩm này.</p>'}</div></div>`;$('#product-dialog').showModal()}catch(error){toast(error.message)}}
async function buyProduct(id){try{const result=await api('/orders/place',{method:'POST',body:JSON.stringify({product_id:id})});$('#product-dialog').close();toast(`Đã tạo đơn #${result.order_id}. Xác nhận đã nhận hàng để gửi review.`);showView('orders')}catch(error){if(error.message.includes('Đăng nhập'))showAuth();else toast(error.message)}}
async function toggleFavorite(id){if(!state.user){showAuth();return}const icon=document.querySelector(`.favorite-button[data-favorite="${id}"]`);if(icon){icon.classList.remove('is-pulsing');void icon.offsetWidth;icon.classList.add('is-pulsing');setTimeout(()=>icon.classList.remove('is-pulsing'),560)}try{const result=await api('/favorites/toggle',{method:'POST',body:JSON.stringify({product_id:id})});toast(result.saved?'Đã thêm vào yêu thích':'Đã gỡ khỏi yêu thích');await loadProducts()}catch(error){toast(error.message)}}
async function loadOrders(tab='orders'){state.orderTab=tab;document.querySelectorAll('[data-order-tab]').forEach(b=>b.classList.toggle('selected',b.dataset.orderTab===tab));const box=$('#orders-list');if(!state.user){$('#orders-hint').textContent='Đăng nhập để tiếp tục';box.innerHTML='<div class="no-data">Đăng nhập hoặc tạo tài khoản để xem đơn hàng và lưu yêu thích.<br><button class="button button-dark" style="margin-top:15px" onclick="document.querySelector(\'#account-button\').click()">Đăng nhập</button></div>';return}try{if(tab==='favorites'){const data=await api('/favorites');$('#orders-hint').textContent=`${data.products.length} sản phẩm đã lưu`;box.innerHTML=data.products.length?data.products.map(p=>`<article class="order-card"><div><h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(p.category)} · ${money(p.price)}</p></div><div class="order-actions"><button class="outline-action" data-product="${p.id}">Xem sản phẩm</button><button class="button button-dark" data-buy="${p.id}">Mua sản phẩm</button></div></article>`).join(''):'<div class="no-data">Danh sách yêu thích đang trống.</div>';return}const data=await api('/orders');$('#orders-hint').textContent=`${data.orders.length} đơn hàng`;box.innerHTML=data.orders.length?data.orders.map(o=>`<article class="order-card"><div><h3>Đơn #${o.id} · ${escapeHtml(o.product_name)}</h3><p>${money(o.total)} · Đặt lúc ${when(o.placed_at)}</p><span class="status-tag">${escapeHtml(labelStatus(o.status))}</span></div><div class="order-actions">${o.status==='placed'||o.status==='shipped'?`<button class="button button-light" data-delivery="${o.item_id}">Xác nhận đã nhận</button>`:''}${o.status==='delivered'&&!o.reviewed?`<button class="button button-dark" data-review="${o.item_id}">Viết review</button>`:''}${o.reviewed?'<span class="status-tag">Đã gửi review</span>':''}</div></article>`).join(''):'<div class="no-data">Bạn chưa có đơn hàng. Chọn một sản phẩm để bắt đầu.</div>'}catch(error){toast(error.message)}}
async function loadAdmin(){if(!state.user||state.user.role!=='admin')return;try{const d=await api('/admin/dashboard');const s=d.stats;$('#simulation-toggle').checked=d.simulation.enabled;$('#admin-stats').innerHTML=[['Tài khoản',s.users],['Sản phẩm đang bán',s.products],['Đơn hàng',s.orders],['Review còn hiệu lực',s.reviews],['Cần rà soát',s.suspected],['Thông báo chưa đọc',s.unread]].map(x=>`<div class="stat-card"><span>${x[0]}</span><b>${Number(x[1]).toLocaleString('vi-VN')}</b></div>`).join('');$('#notification-list').innerHTML=d.notifications.length?d.notifications.map(n=>`<article class="notice ${n.read?'':'unread'}"><span class="notice-mark">${n.type.includes('review')?'R':n.type.includes('order')?'Đ':n.type.includes('product')?'S':'•'}</span><div><b>${escapeHtml(n.title)}</b><p>${escapeHtml(n.message)}</p><time>${when(n.created_at)} ${n.entity_id?`· #${n.entity_id}`:''}</time></div></article>`).join(''):'<div class="no-data">Chưa có thông báo.</div>';$('#admin-products').innerHTML=d.products.map(p=>`<tr><td>${escapeHtml(p.name)}${p.simulated?' <small>· Mô phỏng</small>':''}</td><td>${escapeHtml(p.category)}</td><td>${money(p.price)}</td><td>${escapeHtml(p.status)}</td><td>${p.status==='active'?`<button class="table-action" data-edit-product="${p.id}" data-name="${escapeHtml(p.name)}" data-price="${p.price}">Sửa</button><button class="table-action danger" data-delete-product="${p.id}">Ẩn</button>`:'<span class="muted">Dọn sau 30 ngày</span>'}</td></tr>`).join('');$('#admin-reviews').innerHTML=d.reviews.map(r=>`<article class="admin-review"><div><small>#${r.id} · ${escapeHtml(r.source)} · ${escapeHtml(labelStatus(r.ml_status))}${r.source_label?` · Nhãn nguồn ${escapeHtml(r.source_label)}`:''} · ${when(r.registered_at)}</small><p>${escapeHtml(r.content.slice(0,280))}${r.content.length>280?'…':''}</p></div>${r.ml_status==='processed_suspected_fake'?'<span class="source-label fake">Cần rà soát</span>':`<button class="table-action flag" data-flag-review="${r.id}">Đánh dấu giả</button>`}</article>`).join('')||'<div class="no-data">Chưa có review.</div>';const cd=await api('/admin/complaints');$('#admin-complaints').innerHTML=cd.complaints.map(c=>`<article class="admin-review"><div><small>Khiếu nại #${c.id} · Review #${c.review_id} · ${escapeHtml(c.submitted_by)} · ${when(c.created_at)}</small><p><b>${escapeHtml(c.reason)}</b></p><p>${escapeHtml(c.content.slice(0,240))}</p></div><span class="source-label">${escapeHtml(c.status)}</span></article>`).join('')||'<div class="no-data">Chưa có khiếu nại.</div>';$('#orders-hint').textContent=`Mô phỏng: ${d.simulation.cycle_count} chu kỳ · Quét trùng: ${when(d.simulation.last_scan_at)}`}catch(error){toast(error.message)}}
async function loadAudit(){try{const d=await api('/admin/audit');$('#audit-list').innerHTML=d.events.map(e=>`<div class="audit-row"><span>${when(e.at)}</span><b>${escapeHtml(e.type)}</b><code>${escapeHtml(JSON.stringify(e.details).slice(0,190))}</code></div>`).join('')||'<div class="no-data">Chưa có sự kiện.</div>'}catch(e){toast(e.message)}}
async function verifyProvenance(){const status=$('#provenance-result');status.textContent='Đang kiểm tra…';try{const d=await api('/admin/provenance/verify');status.textContent=d.valid?`Hợp lệ · ${d.records_checked.toLocaleString('vi-VN')} bản ghi · hash cuối ${String(d.latest_hash||'').slice(0,12)}…`:`Có sai lệch ở bản ghi ${d.invalid_record_ids.join(', ')}`;status.style.color=d.valid?'#1d654f':'#a43d35'}catch(e){status.textContent=e.message;status.style.color='#a43d35'}}
async function refreshHealth(){
  try{
    const data=await fetch('/api/health').then(response=>response.json());
    const recovered=lastDatabaseStatus===false&&data.database;
    lastDatabaseStatus=data.database;
    $('#db-status').innerHTML=`<i style="background:${data.database?'#59a982':'#b84f43'}"></i> ${data.database?'PostgreSQL hoạt động':'CSDL gián đoạn'}`;
    if(!recovered)return;
    try{
      await refreshSession();
      await loadProducts();
      if(!$('#orders-view').classList.contains('hidden'))await loadOrders(state.orderTab);
      if(!$('#admin-view').classList.contains('hidden'))await loadAdmin();
    }catch(error){
      toast(error.message);
    }
  }catch{
    lastDatabaseStatus=false;
    $('#db-status').innerHTML='<i style="background:#b84f43"></i> Server gián đoạn';
  }
}
document.addEventListener('click',async e=>{
  const target=e.target.closest('button,[data-product]');
  if(!target)return;
  if(target.dataset.view){showView(target.dataset.view);return}
  if(target.dataset.product){openProduct(target.dataset.product);return}
  if(target.dataset.buy){buyProduct(target.dataset.buy);return}
  if(target.dataset.favorite){toggleFavorite(target.dataset.favorite);return}
  if(target.dataset.delivery){
    try{
      await api('/orders/confirm-delivery',{method:'POST',body:JSON.stringify({order_item_id:target.dataset.delivery})});
      toast('Đã xác nhận nhận hàng. Bạn có thể gửi review.');
      loadOrders();
    }catch(error){toast(error.message)}
    return;
  }
  if(target.dataset.review){$('#review-order-item').value=target.dataset.review;$('#review-dialog').showModal();return}
  if(target.dataset.complain){$('#complaint-review-id').value=target.dataset.complain;$('#complaint-dialog').showModal();return}
  if(target.dataset.orderTab){loadOrders(target.dataset.orderTab);return}
  if(target.dataset.accountAction){
    $('#account-menu').classList.add('hidden');
    if(target.dataset.accountAction==='logout'){
      try{
        await api('/logout',{method:'POST',body:'{}'});
      }catch(error){
        toast(`Không thể đăng xuất: ${error.message}`);
        return;
      }
      setUser(null);
      toast('Đã đăng xuất');
      loadProducts().catch(error=>toast(error.message));
    }else if(target.dataset.accountAction==='admin'){
      showView('admin');
    }else{
      showView('orders');
      loadOrders(target.dataset.accountAction==='favorites'?'favorites':'orders');
    }
    return;
  }
  if(target.dataset.deleteProduct){
    if(confirm('Ẩn sản phẩm ngay? Bản ghi sẽ được xóa vĩnh viễn sau 30 ngày.')){
      try{
        await api('/admin/products/delete',{method:'POST',body:JSON.stringify({product_id:target.dataset.deleteProduct})});
        toast('Đã ẩn sản phẩm');
        loadAdmin();
        loadProducts();
      }catch(error){toast(error.message)}
    }
    return;
  }
  if(target.dataset.editProduct){
    const name=prompt('Tên sản phẩm mới',target.dataset.name);
    if(name===null)return;
    const price=prompt('Giá mới',target.dataset.price);
    if(price===null)return;
    try{
      await api('/admin/products/update',{method:'POST',body:JSON.stringify({product_id:target.dataset.editProduct,name,price})});
      toast('Đã cập nhật sản phẩm');
      loadAdmin();
      loadProducts();
    }catch(error){toast(error.message)}
    return;
  }
  if(target.dataset.flagReview){
    try{
      await api('/admin/reviews/flag',{method:'POST',body:JSON.stringify({review_id:target.dataset.flagReview})});
      toast('Review đã được đánh dấu cần rà soát');
      loadAdmin();
    }catch(error){toast(error.message)}
  }
});
$('#search-form').addEventListener('submit',e=>{e.preventDefault();loadProducts()});$('#sort').addEventListener('change',loadProducts);$('#category').addEventListener('change',loadProducts);$('#clear-filters').addEventListener('click',()=>{$('#search-form').reset();loadProducts()});$('#account-button').addEventListener('click',()=>{if(!state.user){showAuth();return}$('#account-menu').classList.toggle('hidden')});$('#auth-mode').addEventListener('click',()=>{state.authMode=state.authMode==='login'?'register':'login';showRegister();if(state.authMode==='login'){state.authMode='login';$('#auth-title').textContent='Đăng nhập';$('#register-name-wrap').classList.add('hidden');$('#auth-mode').textContent='Tạo tài khoản khách hàng';$('#auth-password').autocomplete='current-password'}});
$('#auth-form').addEventListener('submit',async e=>{e.preventDefault();if(e.submitter?.value==='cancel'){$('#auth-dialog').close();return;}const path=state.authMode==='login'?'/login':'/register';const body=state.authMode==='login'?{email:$('#auth-email').value,password:$('#auth-password').value}:{name:$('#auth-name').value,email:$('#auth-email').value,password:$('#auth-password').value};try{const d=await api(path,{method:'POST',body:JSON.stringify(body)});setUser(d.user);$('#auth-dialog').close();toast(state.authMode==='login'?'Đăng nhập thành công':'Tài khoản đã được tạo');loadProducts()}catch(err){toast(err.message)}});
$('#review-form').addEventListener('submit',async e=>{e.preventDefault();try{const r=await api('/reviews/create',{method:'POST',body:JSON.stringify({order_item_id:$('#review-order-item').value,rating:$('#review-rating').value,content:$('#review-content').value})});$('#review-dialog').close();$('#review-content').value='';toast(`Đã gửi review · ${labelStatus(r.ml_status)} · xác suất nghi giả ${(r.fake_probability*100).toFixed(1)}%`);loadOrders();if(!$('#admin-view').classList.contains('hidden'))loadAdmin()}catch(err){toast(err.message)}});
$('#complaint-form').addEventListener('submit',async e=>{e.preventDefault();try{await api('/reviews/complain',{method:'POST',body:JSON.stringify({review_id:$('#complaint-review-id').value,reason:$('#complaint-reason').value})});$('#complaint-dialog').close();toast('Khiếu nại đã được gửi tới Admin')}catch(err){toast(err.message)}});
$('#admin-product-form').addEventListener('submit',async e=>{e.preventDefault();const form=new FormData(e.currentTarget);try{await api('/admin/products/create',{method:'POST',body:JSON.stringify(Object.fromEntries(form.entries()))});e.currentTarget.reset();toast('Đã thêm sản phẩm');loadAdmin();loadProducts()}catch(err){toast(err.message)}});
$('#simulation-toggle').addEventListener('change',async e=>{try{await api('/admin/simulation',{method:'POST',body:JSON.stringify({enabled:e.target.checked})});toast(e.target.checked?'Đã bật mô phỏng':'Đã tạm dừng mô phỏng');loadAdmin()}catch(err){e.target.checked=!e.target.checked;toast(err.message)}});
$('#read-all').addEventListener('click',async()=>{try{await api('/admin/notifications/read',{method:'POST',body:JSON.stringify({})});loadAdmin()}catch(err){toast(err.message)}});$('#reload-audit').addEventListener('click',loadAudit);$('#verify-provenance').addEventListener('click',verifyProvenance);
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>$('#'+b.dataset.close).close()));document.querySelectorAll('.modal').forEach(d=>d.addEventListener('click',e=>{if(e.target===d)d.close()}));
$('#toast-close').addEventListener('click',dismissToast);
async function boot(){try{await refreshHealth();await refreshSession();await loadProducts()}catch(error){toast(`Sàn chưa khởi tạo: ${error.message}`)}setInterval(refreshHealth,12000);setInterval(()=>{if(state.user?.role==='admin'&&!$('#admin-view').classList.contains('hidden'))loadAdmin()},10000)}
boot();
