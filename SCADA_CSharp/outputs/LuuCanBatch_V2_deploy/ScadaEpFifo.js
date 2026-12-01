/* FIFO is scoped to the current plan and compares production calendar dates only. */
function scadaEpFifoData_() {
  const key=v=>String(v||'').trim().toLowerCase();
  const stock=new Map();
  epBoxRead_('KetQuaLapVi',['IdThungDungVi','ngaySanXuat'],true).rows.forEach(row=>{
    const id=key(row.IdThungDungVi);if(!id)return;
    if(stock.has(id))throw Error('Trùng mã thùng trong KetQuaLapVi: '+row.IdThungDungVi);
    stock.set(id,row);
  });
  const saved=new Set(epBoxRead_('EpMangIn',['IdThungDungVi'],true).rows.map(row=>key(row.IdThungDungVi)).filter(Boolean));
  return {stock,saved};
}
function scadaEpProductionDate_(value) {
  let date=scadaEpDate_(value);
  if(!date){
    const lot=String(value||'').trim().match(/^NSX(\d{2})(\d{2})(\d{4})DM\d+\.\d+$/i);
    if(lot)date=lot[3]+'-'+lot[2]+'-'+lot[1];
  }
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return '';
  const parsed=new Date(date+'T00:00:00Z');
  return !isNaN(parsed)&&parsed.toISOString().slice(0,10)===date?date:'';
}
function scadaEpFifoState_(details,data) {
  data=data||scadaEpFifoData_();
  return details.map(box=>{
    const key=String(box.IdThungDungVi||'').trim().toLowerCase(),row=data.stock.get(key);
    return {...box,ngaySanXuatFIFO:scadaEpProductionDate_(row&&row.ngaySanXuat),daGhiEpMangIn:data.saved.has(key)};
  });
}
function scadaEpAssertFifo_(details,boxIds) {
  const state=scadaEpFifoState_(details);
  const selected=boxIds.map(id=>state.find(box=>box.IdThungDungVi.toLowerCase()===String(id).trim().toLowerCase()));
  selected.forEach(box=>{if(box.daGhiEpMangIn)throw Error('Thùng '+box.IdThungDungVi+' đã lưu EpMangIn, không được lưu lại.');});
  const pending=state.filter(box=>!box.daGhiEpMangIn);
  const unknown=pending.find(box=>!box.ngaySanXuatFIFO);
  if(unknown)throw Error('Thùng '+unknown.IdThungDungVi+' thiếu hoặc sai ngày sản xuất (NSX). Cần kiểm tra trước khi làm tiếp.');
  const oldest=pending.map(box=>box.ngaySanXuatFIFO).sort()[0];
  const remaining=pending.filter(box=>box.ngaySanXuatFIFO===oldest).length;
  selected.forEach(box=>{
    if(box.ngaySanXuatFIFO!==oldest)
      throw Error('Sai thứ tự ngày sản xuất: phải làm hết '+remaining+' thùng ngày '+oldest+' trước. Thùng '+box.IdThungDungVi+' thuộc ngày '+box.ngaySanXuatFIFO+'.');
  });
}
