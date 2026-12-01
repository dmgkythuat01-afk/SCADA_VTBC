/* Shared by PCN and the stock API. All mutations use the stock API's lock. */
const OPEN_RESULT_SHEET_='KetQuaSanXuatTheoKeHoach';
const OPEN_RESULT_HEADERS_=['maKetQua','congDoan','maKeHoach','phienBan','IdThungDungVi','soLuongVi','soLuongThung','nguoiLuu','thoiGianLuu','noiDungKetQua','trangThai'];
function closeKeHoachEpMangIn(token,payload){const actor=requireAdmin_(token);return callEpPlanApi_('mutateEpMangInPlan',{actor:actor.useName,payload,mode:'close'});}
function closeKeHoachCombo5(token,payload){const actor=requireAdmin_(token);return callEpPlanApi_('mutateCombo5Plan',{actor:actor.useName,payload,mode:'close'});}
function openConfig_(kind){
  if(kind==='film')return {kind,main:SHEET_KE_HOACH_EP_MANG_IN,detail:EP_BOX_DETAIL_SHEET_,id:'IdEpMangIn',exportId:'IdXuatEpMangIn',target:'soLuongViKeHoach',actual:'soLuongViThucHien',headers:getKeHoachEpMangInHeaders_().concat(EP_BOX_PARENT_EXTRA_),detailHeaders:EP_BOX_DETAIL_HEADERS_,plans:epBoxPlans_};
  if(kind==='combo5')return {kind,main:COMBO5_MAIN_SHEET_,detail:COMBO5_DETAIL_SHEET_,id:'IdDongThungCombo5',exportId:'IdXuatDongThungCombo5',target:'soLuongThungKeHoach',actual:'soLuongThungThucHien',headers:combo5Headers_().concat(COMBO5_EXTRA_),detailHeaders:combo5DetailHeaders_(),plans:combo5Plans_};
  throw Error('Công đoạn không hợp lệ.');
}
function openSchema_(c){const ss=getSpreadsheet_();epBoxEnsureSheet_(ss,c.main,c.headers.concat(['cheDoKeHoach','ngayDongKeHoach','nguoiDongKeHoach']));epBoxEnsureSheet_(ss,c.detail,c.detailHeaders.concat(['noiDungNhanThung','lyDoNgoaiFIFO']));epBoxEnsureSheet_(ss,OPEN_RESULT_SHEET_,OPEN_RESULT_HEADERS_);}
function openIs_(p){return p&&p.cheDoKeHoach==='PHAT_SINH';}
function openTime_(v){return Object.prototype.toString.call(v)==='[object Date]'?Utilities.formatDate(v,'Asia/Ho_Chi_Minh','yyyy-MM-dd HH:mm:ss'):epBoxText_(v);}
function openHandles_(kind,payload,mode){
  if(payload&&payload.cheDoKeHoach==='PHAT_SINH'||mode==='close')return true;
  if(mode==='create')return false;
  const c=openConfig_(kind);return epBoxRead_(c.main,[],true).rows.some(p=>Number(p.STT)===Number(payload&&payload.STT)&&openIs_(p));
}
function openPlanMutation_(kind,actor,payload,mode){
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    const c=openConfig_(kind);openSchema_(c);payload=payload||{};
    if(!['create','update','cancel','close'].includes(mode))throw Error('Thao tác kế hoạch không hợp lệ.');
    const pt=epBoxRead_(c.main,c.headers),dt=epBoxRead_(c.detail,c.detailHeaders);
    const request=epBoxText_(payload.maYeuCau),signature=JSON.stringify([kind,mode,Number(payload.STT)||0,payload.maSanPham,Number(payload.soLuongKeHoach),'PHAT_SINH']);
    if(mode==='create'||mode==='update'){
      if(!/^[A-Za-z0-9_-]{16,100}$/.test(request))throw Error('Thiếu mã yêu cầu.');
      const replay=pt.rows.find(p=>epBoxRequests_(p).some(r=>r.maYeuCau===request));
      if(replay){if(epBoxRequests_(replay).find(r=>r.maYeuCau===request).noiDungYeuCau!==signature)throw Error('Mã yêu cầu đã dùng cho nội dung khác.');return {success:true,plans:c.plans(),message:'Kế hoạch đã lưu.'};}
    }
    const p=mode==='create'?null:epBoxParent_(pt.rows,payload.STT);
    if(p){
      if(epBoxText_(payload[c.id])!==p[c.id]||Number(payload.phienBan)!==Number(p.phienBan))throw Error('Kế hoạch đã thay đổi. Tải lại trước khi sửa.');
      if(!openIs_(p))throw Error('Không thể đổi chế độ kế hoạch đã tạo.');
      if(epBoxClosed_(p)||p.ngayDongKeHoach)throw Error('Kế hoạch đã đóng hoặc hoàn thành.');
      const rows=dt.rows.filter(d=>d[c.id]===p[c.id]&&Number(d.phienBan)===Number(p.phienBan));
      if(mode==='close'){
        const results=epBoxRead_(OPEN_RESULT_SHEET_,OPEN_RESULT_HEADERS_).rows;
        if(rows.some(d=>d.trangThaiXuat!=='Đã xuất'||!results.some(r=>r.maKeHoach===p[c.id]&&r.IdThungDungVi===d.IdThungDungVi&&r.trangThai==='Đã lưu')))throw Error('Còn thùng đã nhận nhưng chưa ghi kết quả. Hoàn tất trước khi đóng kế hoạch.');
        const actual=results.filter(r=>r.congDoan===kind&&r.maKeHoach===p[c.id]&&r.trangThai==='Đã lưu').reduce((n,r)=>n+Number(kind==='combo5'?r.soLuongThung:r.soLuongVi),0);
        epBoxWrite_(pt,p._row,{[c.actual]:actual,trangThai:'Hoàn thành',ngayDongKeHoach:nowText_(),nguoiDongKeHoach:actor.useName});return {success:true,plans:c.plans(),message:'Đã đóng kế hoạch.'};
      }
      if(rows.length)throw Error('Kế hoạch đã nhận thùng, không thể sửa/hủy. Có thể đóng sau khi hoàn tất.');
      if(mode==='cancel'){epBoxWrite_(pt,p._row,{trangThai:'Hủy kế hoạch',thoiGianHuy:nowText_(),nguoiHuy:actor.useName});return {success:true,plans:c.plans(),message:'Đã hủy kế hoạch.'};}
    }
    const product=getSimplePlanProductByMa_(epBoxText_(payload.maSanPham)),qty=Number(payload.soLuongKeHoach);
    if(!product||!Number.isSafeInteger(qty)||qty<=0)throw Error('Chọn sản phẩm và số lượng kế hoạch nguyên dương.');
    if(payload.items&&payload.items.length)throw Error('Chế độ phát sinh không chọn trước thùng.');
    const id=p&&p[c.id]||(kind==='film'?'EMI':'DTC5')+Utilities.formatDate(new Date(),'Asia/Ho_Chi_Minh','yyyyMMddHHmmssSSS')+'_'+Utilities.getUuid().slice(0,8);
    const changes={[c.id]:id,STT:p?p.STT:Math.max(0,...pt.rows.map(x=>Number(x.STT)||0))+1,phienBan:Number(p&&p.phienBan||0)+1,cheDoKeHoach:'PHAT_SINH',maSanPham:product.maSanPham,tenSanPham:product.tenSanPham,[c.target]:qty,maYeuCau:request,lichSuYeuCau:JSON.stringify((p?epBoxRequests_(p):[]).concat([{maYeuCau:request,noiDungYeuCau:signature}])),thoiGianCapNhat:nowText_(),nguoiCapNhat:actor.useName};
    if(changes.lichSuYeuCau.length>45000)throw Error('Lịch sử kế hoạch quá dài.');
    if(!p)Object.assign(changes,{thoiGianTao:nowText_(),nguoiTao:actor.useName,trangThai:'Đã tạo',[c.actual]:'',nguoiBaoCao:'',ThoiGianBaoCao:''});
    epBoxWrite_(pt,p?p._row:pt.sheet.getLastRow()+1,changes);return {success:true,plans:c.plans(),message:'Đã lưu kế hoạch nhận thùng phát sinh.'};
  }finally{lock.releaseLock();}
}
function openActor_(name){const actor=epBoxText_(name),rows=epBoxRead_('account',['useName','role']).rows.filter(r=>epBoxText_(r.useName).toLowerCase()===actor.toLowerCase()&&['admin','worker'].includes(epBoxText_(r.role).toLowerCase()));if(rows.length!==1)throw Error('Tài khoản không có quyền nhận thùng.');return {useName:epBoxText_(rows[0].useName)};}
function openParent_(c,q,allowClosed){const rows=epBoxRead_(c.main,[c.id,'phienBan','maSanPham',c.target]).rows.filter(p=>p[c.id]===epBoxText_(q.id));if(rows.length!==1)throw Error('Không tìm thấy đúng một kế hoạch.');const p=rows[0];if(Number(p.phienBan)!==Number(q.phienBan))throw Error('Kế hoạch đã thay đổi. Tải lại.');if(!allowClosed&&(epBoxClosed_(p)||p.ngayDongKeHoach))throw Error('Kế hoạch đã đóng hoặc hoàn thành.');return p;}
function openReceive_(kind,name,q,commit){
  const actor=openActor_(name),lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    const c=openConfig_(kind);openSchema_(c);q=q||{};const p=openParent_(c,q);
    if(!openIs_(p)&&kind==='film')throw Error('Kế hoạch chọn trước cần quét xuất trên app công nhân như hiện tại.');
    const dt=epBoxRead_(c.detail,c.detailHeaders),details=dt.rows.filter(d=>d[c.id]===p[c.id]&&Number(d.phienBan)===Number(p.phienBan));
    const stocks=epBoxStock_(),matches=stocks.filter(s=>epBoxText_(s.IdThungDungVi).toLowerCase()===epBoxText_(q.IdThungDungVi).toLowerCase());
    if(matches.length!==1)throw Error('Không tìm thấy đúng một thùng tồn.');const box=matches[0],id=box.IdThungDungVi;
    if(box.maSanPham!==p.maSanPham)throw Error('Thùng không thuộc sản phẩm của kế hoạch.');
    const previous=details.filter(d=>d.IdThungDungVi===id);if(previous.length>1)throw Error('Trùng chi tiết nhận thùng.');
    const d=previous[0];
    if(d&&d.noiDungNhanThung){
      const intent=JSON.parse(d.noiDungNhanThung);if(intent.plan!==p[c.id]||intent.box!==id||intent.revision!==Number(p.phienBan))throw Error('Lệnh nhận thùng không hợp lệ.');
      if(!commit)return {success:true,daNhan:d.trangThaiXuat==='Đã xuất',canPhucHoi:d.trangThaiXuat!=='Đã xuất',soLuongVi:intent.quantity,IdThungDungVi:id,stamp:'recovery',canhBao:'Thùng đã có lệnh nhận, xác nhận để tiếp tục.'};
      return openApplyReceive_(c,p,dt,d,intent);
    }
    const alreadyPrinted=epBoxRead_('EpMangIn',['IdThungDungVi'],true).rows.some(r=>epBoxText_(r.IdThungDungVi).toLowerCase()===id.toLowerCase());
    const alreadyReported=epBoxRead_(OPEN_RESULT_SHEET_,OPEN_RESULT_HEADERS_).rows.some(r=>epBoxText_(r.IdThungDungVi).toLowerCase()===id.toLowerCase());
    if(alreadyPrinted||alreadyReported)throw Error('Thùng đã có kết quả sản xuất trước đó. Cần kiểm tra tồn, không được nhận lại.');
    if(!openIs_(p)&&!d)throw Error('Thùng không thuộc danh sách đã chọn.');
    if(!openIs_(p)&&(Number(d.soLuongViKhiChon)!==Number(box.soLuongViDaLap)||Number(d.daXuatKhiChon||0)!==Number(box.daXuat||0)))throw Error('Tồn thùng đã thay đổi so với kế hoạch chọn trước.');
    const film=epBoxTables_(),holds=epBoxAllReservations_(film.parents,film.details,p[c.id]);
    epBoxValidate_(p.maSanPham,1,[id],[box],holds);
    const date=epBoxProductionDate_(box.ngaySanXuat);if(!date)throw Error('Thùng thiếu hoặc sai ngày sản xuất.');
    const older=stocks.filter(s=>s.maSanPham===p.maSanPham&&Number(s.soLuongViDaLap)>0&&!holds.has(s.IdThungDungVi)&&s.IdThungDungVi!==id).map(s=>({...s,date:epBoxProductionDate_(s.ngaySanXuat)}));
    if(older.some(s=>!s.date))throw Error('Còn thùng thiếu ngày sản xuất, cần cập nhật trước khi nhận.');
    const fifo=older.filter(s=>s.date<date).sort((a,b)=>a.date.localeCompare(b.date)||a.IdThungDungVi.localeCompare(b.IdThungDungVi));
    const total=details.reduce((n,d)=>n+(d.noiDungNhanThung?Number(d.soLuongViDaXuat||d.soLuongViKhiChon)||0:0),0)+Number(box.soLuongViDaLap);
    const over=kind==='film'&&total>Number(p[c.target]);
    const warning=(fifo.length?'Còn thùng ngày cũ '+fifo[0].date+' ('+fifo[0].IdThungDungVi+'). Cần ghi lý do nếu nhận thùng mới. ':'')+(over?'Vượt kế hoạch '+(total-Number(p[c.target]))+' vỉ.':'');
    const stamp=JSON.stringify([p[c.id],Number(p.phienBan),id,Number(box.soLuongViDaLap),Number(box.daXuat||0),date,total,fifo.map(s=>s.IdThungDungVi).sort()]);
    if(!commit)return {success:true,IdThungDungVi:id,soLuongVi:Number(box.soLuongViDaLap),ngaySanXuat:date,canLyDo:fifo.length>0,vuotKeHoach:over,canhBao:warning,stamp};
    if(q.stamp!==stamp)throw Error('Thông tin xác nhận đã thay đổi hoặc chưa xác nhận. Quét lại thùng.');
    if(over&&q.xacNhanVuot!==true)throw Error('Cần xác nhận cảnh báo vượt kế hoạch.');
    const reason=epBoxText_(q.lyDo);if(fifo.length&&!reason)throw Error('Cần nhập lý do chọn ngoài FIFO.');if(reason.length>2000)throw Error('Lý do quá dài.');
    const raw=epBoxRead_('KetQuaLapVi',['IdThungDungVi','soLuongViDaLap','daXuat','thoiGianXuat']).rows.find(s=>s.IdThungDungVi===id);
    const intent={plan:p[c.id],revision:Number(p.phienBan),box:id,quantity:Number(box.soLuongViDaLap),issued:Number(box.daXuat||0),beforeTime:openTime_(raw.thoiGianXuat),afterTime:openTime_(raw.thoiGianXuat)||nowText_(),actor:actor.useName,time:nowText_()};
    const data={[c.id]:p[c.id],STTKeHoach:p.STT,phienBan:p.phienBan,IdThungDungVi:id,IdLapVi:box.IdLapVi,maSanPham:p.maSanPham,tenSanPham:p.tenSanPham,ngaySanXuat:box.ngaySanXuat||'',soLuongViKhiChon:intent.quantity,daXuatKhiChon:intent.issued,trangThaiXuat:'Đang nhận',noiDungNhanThung:JSON.stringify(intent),lyDoNgoaiFIFO:/^[=+@-]/.test(reason)?"'"+reason:reason};
    const row=d?d._row:dt.sheet.getLastRow()+1;epBoxWrite_(dt,row,data);SpreadsheetApp.flush();
    return openApplyReceive_(c,p,dt,{...data,_row:row},intent);
  }finally{lock.releaseLock();}
}
function openApplyReceive_(c,p,dt,d,intent){
  const st=epBoxRead_('KetQuaLapVi',['IdThungDungVi','soLuongViDaLap','daXuat','thoiGianXuat']),rows=st.rows.filter(s=>s.IdThungDungVi===intent.box);if(rows.length!==1)throw Error('Không tìm thấy đúng một thùng.');const s=rows[0];
  if(!Number.isSafeInteger(intent.quantity)||intent.quantity<=0||!Number.isSafeInteger(intent.issued)||intent.issued<0||!Number.isSafeInteger(intent.issued+intent.quantity))throw Error('Lệnh nhận có số lượng không hợp lệ.');
  const after=Number(s.soLuongViDaLap)===0&&Number(s.daXuat)===intent.issued+intent.quantity&&openTime_(s.thoiGianXuat)===intent.afterTime;
  const recoverable=[intent.quantity,0].includes(Number(s.soLuongViDaLap))&&[intent.issued,intent.issued+intent.quantity].includes(Number(s.daXuat||0))&&[intent.beforeTime,intent.afterTime].includes(openTime_(s.thoiGianXuat));
  if(!after&&(!recoverable||d.trangThaiXuat==='Đã xuất'))throw Error('Tồn kho đã thay đổi ngoài lệnh nhận. Cần kiểm tra.');
  if(!after){epBoxWrite_(st,s._row,{soLuongViDaLap:0,daXuat:intent.issued+intent.quantity,thoiGianXuat:intent.afterTime});SpreadsheetApp.flush();}
  epBoxWrite_(dt,d._row,{trangThaiXuat:'Đã xuất',soLuongViDaXuat:intent.quantity,thoiGianXuat:intent.time,nguoiXuat:intent.actor,[c.exportId]:'NHAN_'+p[c.id]+'_'+intent.box});SpreadsheetApp.flush();
  return {success:true,daNhan:true,IdThungDungVi:intent.box,soLuongVi:intent.quantity,message:'Đã nhận thùng. Tồn đã xuất một lần.'};
}
