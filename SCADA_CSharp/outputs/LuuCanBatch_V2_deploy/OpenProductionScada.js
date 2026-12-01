/* Installed in the existing authenticated write API, not a public web endpoint. */
function openScadaPlan_(kind,p,details){
  const c=openConfig_(kind),results=epBoxRead_(OPEN_RESULT_SHEET_,[],true).rows;
  const items=details.filter(d=>d[c.id]===p[c.id]&&Number(d.phienBan)===Number(p.phienBan));
  const mapped=kind==='film'&&!openIs_(p)?scadaEpFifoState_(scadaEpDetails_(p,details)):items.map(d=>({...d,daXuat:d.trangThaiXuat==='Đã xuất'&&Number(d.soLuongViDaXuat)>0,ngaySanXuatFIFO:epBoxProductionDate_(d.ngaySanXuat),daGhiEpMangIn:results.some(r=>r.congDoan===kind&&r.maKeHoach===p[c.id]&&r.IdThungDungVi===d.IdThungDungVi&&r.trangThai==='Đã lưu')}));
  return {...p,IdEpMangIn:p[c.id],congDoan:kind,cheDoKeHoach:p.cheDoKeHoach||'CHON_TRUOC',items:mapped};
}
function getProductionPlans_(days){
  if(!['2','5'].includes(String(days)))throw Error('Khoảng ngày không hợp lệ.');
  const today=Utilities.formatDate(new Date(),'Asia/Ho_Chi_Minh','yyyy-MM-dd'),start=new Date(today+'T00:00:00Z');start.setUTCDate(start.getUTCDate()-(Number(days)-1));const from=start.toISOString().slice(0,10),plans=[];
  for(const kind of ['film','combo5']){const c=openConfig_(kind),pt=epBoxRead_(c.main,[],true),dt=epBoxRead_(c.detail,[],true);pt.rows.filter(p=>p[c.id]&&!epBoxClosed_(p)&&!p.ngayDongKeHoach&&(openIs_(p)||epBoxProductionDate_(p.thoiGianTao)>=from&&epBoxProductionDate_(p.thoiGianTao)<=today)).forEach(p=>plans.push(openScadaPlan_(kind,p,dt.rows)));}
  plans.sort((a,b)=>String(b.thoiGianTao).localeCompare(String(a.thoiGianTao)));
  return {success:true,plans:epBoxSerialize_(plans),trace:epBoxSerialize_(scadaEpTrace_(plans))};
}
function openReceiveAction_(body,commit){
  const result=openReceive_(body.kind,body.actor,body.payload,commit),c=openConfig_(body.kind),p=openParent_(c,body.payload);
  return {...result,plan:epBoxSerialize_(openScadaPlan_(body.kind,p,epBoxRead_(c.detail,[],true).rows)),trace:epBoxSerialize_(scadaEpTrace_([{items:[{IdThungDungVi:result.IdThungDungVi}]}]))};
}
function openSaveResult_(kind,name,q){
  const actor=openActor_(name),lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    const c=openConfig_(kind);openSchema_(c);q=q||{};const p=openParent_(c,q,true);
    if(kind==='film'&&!openIs_(p))throw Error('Kế hoạch chọn thùng trước dùng lưu ép màng in hiện tại.');
    const details=epBoxRead_(c.detail,c.detailHeaders).rows.filter(d=>d[c.id]===p[c.id]&&Number(d.phienBan)===Number(p.phienBan)&&epBoxText_(d.IdThungDungVi).toLowerCase()===epBoxText_(q.IdThungDungVi).toLowerCase());
    if(details.length!==1||details[0].trangThaiXuat!=='Đã xuất'||!details[0].noiDungNhanThung)throw Error('Phải nhận thùng trước khi ghi kết quả.');const d=details[0];
    const rt=epBoxRead_(OPEN_RESULT_SHEET_,OPEN_RESULT_HEADERS_),key=kind+'_'+p[c.id]+'_'+d.IdThungDungVi,found=rt.rows.filter(r=>r.maKetQua===key);if(found.length>1)throw Error('Trùng mã kết quả.');
    const fields=['noiDungDongTren','noiDungDongDuoi','nhietDoTamTren','nhietDoTamDuoi','giaNhietGio','TocDoCat'];
    const content={};fields.forEach(k=>content[k]=epBoxText_(q[k]));if(!content.noiDungDongTren||!content.noiDungDongDuoi)throw Error('Thiếu nội dung in.');
    if(fields.some(k=>content[k].length>2000))throw Error('Nội dung kết quả quá dài.');
    const cartons=kind==='combo5'?Number(q.soLuongThung):0;if(!Number.isSafeInteger(cartons)||cartons<0||kind==='combo5'&&cartons===0)throw Error('Nhập số thùng combo 5 nguyên dương.');
    const signature=JSON.stringify([content,cartons]),prior=found[0];
    if(prior&&JSON.parse(prior.noiDungKetQua).signature!==signature)throw Error('Thùng đã có lệnh lưu kết quả khác. Tải lại để kiểm tra, không lưu trùng.');
    if(epBoxClosed_(p)||p.ngayDongKeHoach){if(prior&&prior.trangThai==='Đã lưu')return {success:true,insertedRows:0,message:'Kết quả đã lưu trước khi đóng kế hoạch.',plan:epBoxSerialize_(openScadaPlan_(kind,p,epBoxRead_(c.detail,[],true).rows))};throw Error('Kế hoạch đã đóng hoặc hoàn thành.');}
    const total=rt.rows.filter(r=>r.congDoan===kind&&r.maKeHoach===p[c.id]&&r.maKetQua!==key).reduce((n,r)=>n+Number(kind==='combo5'?r.soLuongThung:r.soLuongVi),0)+(kind==='combo5'?cartons:Number(d.soLuongViDaXuat));
    if(!prior&&total>Number(p[c.target])&&q.xacNhanVuot!==true)return {success:true,canXacNhanVuot:true,canhBao:'Kết quả '+total+' '+(kind==='combo5'?'thùng':'vỉ')+' vượt kế hoạch '+p[c.target]+'. Vẫn ghi kết quả?'};
    const data=prior||{maKetQua:key,congDoan:kind,maKeHoach:p[c.id],phienBan:p.phienBan,IdThungDungVi:d.IdThungDungVi,soLuongVi:d.soLuongViDaXuat,soLuongThung:cartons,nguoiLuu:actor.useName,thoiGianLuu:nowText_(),noiDungKetQua:JSON.stringify({signature,content}),trangThai:'Đang ghi'};
    const row=prior?prior._row:rt.sheet.getLastRow()+1;
    if(!prior){epBoxWrite_(rt,row,data);SpreadsheetApp.flush();}
    if(kind==='film'){
      const film=epBoxRead_('EpMangIn',['IdThungDungVi','noiDungDongTren','noiDungDongDuoi','thoiGianLuu','nguoiLuu']);
      const exists=film.rows.filter(r=>epBoxText_(r.IdThungDungVi).toLowerCase()===d.IdThungDungVi.toLowerCase());
      if(exists.length>1)throw Error('Trùng dữ liệu EpMangIn.');
      const safe=v=>/^[=+@-]/.test(v)?"'"+v:v;
      const saved={IdThungDungVi:d.IdThungDungVi,...Object.fromEntries(fields.map(k=>[k,safe(content[k])])),thoiGianLuu:data.thoiGianLuu,nguoiLuu:data.nguoiLuu};
      if(exists.length){if(Object.keys(saved).some(k=>k==='thoiGianLuu'?openTime_(exists[0][k])!==openTime_(saved[k]):epBoxText_(exists[0][k])!==epBoxText_(saved[k])&&epBoxText_(exists[0][k])!==epBoxText_(saved[k]).replace(/^'/,'')))throw Error('EpMangIn đã có kết quả khác, cần kiểm tra.');}
      else {epBoxWrite_(film,film.sheet.getLastRow()+1,saved);SpreadsheetApp.flush();}
    }
    epBoxWrite_(rt,row,{trangThai:'Đã lưu'});SpreadsheetApp.flush();
    const completed=epBoxRead_(OPEN_RESULT_SHEET_,OPEN_RESULT_HEADERS_).rows.filter(r=>r.maKeHoach===p[c.id]&&r.congDoan===kind&&r.trangThai==='Đã lưu'),actual=completed.reduce((n,r)=>n+Number(kind==='combo5'?r.soLuongThung:r.soLuongVi),0);
    epBoxWrite_(epBoxRead_(c.main,c.headers),p._row,{[c.actual]:actual,nguoiBaoCao:data.nguoiLuu,ThoiGianBaoCao:data.thoiGianLuu});
    return {success:true,insertedRows:prior?0:1,message:'Đã lưu kết quả, không trừ tồn lại.',plan:epBoxSerialize_(openScadaPlan_(kind,openParent_(c,q),epBoxRead_(c.detail,[],true).rows))};
  }finally{lock.releaseLock();}
}
