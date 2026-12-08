/** Quantity-only Excel import. File decoding happens locally in the browser. */
const STOCK_EXCEL_KEYS_=['maNguyenLieu','MaKeToan','tenNguyenLieu','LotNo'];
const STOCK_EXCEL_MAX_ROWS_=20000;
function stockExcelText_(value){return String(value==null?'':value).normalize('NFC').trim();}
function stockExcelKey_(row){return JSON.stringify(STOCK_EXCEL_KEYS_.map(k=>stockExcelText_(row[k])));}
function stockExcelQuantity_(value){
  if(typeof value==='string'&&/^\d+$/.test(value.trim()))value=Number(value.trim());
  if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>Number.MAX_SAFE_INTEGER)throw Error('Khối lượng phải là ô số Excel từ 0 trở lên; không dùng văn bản có dấu phân cách.');
  return value===0?0:value;
}
function stockExcelIssue_(row,reason){const out={excelRow:row.excelRow,reason};STOCK_EXCEL_KEYS_.forEach(k=>out[k]=stockExcelText_(row[k]));out.khoiLuongNhap=typeof row.khoiLuongNhap==='number'&&Number.isFinite(row.khoiLuongNhap)?row.khoiLuongNhap:stockExcelText_(row.khoiLuongNhap);return out;}
function stockExcelPlan_(payload){
  payload=payload||{};
  if(!['KhoNguyenLieu','TonKhoDau'].includes(payload.target))throw Error('Sheet đích không hợp lệ.');
  if(!Array.isArray(payload.rows)||!payload.rows.length||payload.rows.length>STOCK_EXCEL_MAX_ROWS_)throw Error('File cần có từ 1 đến '+STOCK_EXCEL_MAX_ROWS_+' dòng dữ liệu.');
  const sheet=getSheet_(payload.target),values=sheet.getDataRange().getValues(),headers=(values[0]||[]).map(stockExcelText_),columns={};
  STOCK_EXCEL_KEYS_.concat('khoiLuongNhap').forEach(k=>{if(headers.filter(h=>h===k).length!==1)throw Error(payload.target+' thiếu hoặc trùng cột '+k);columns[k]=headers.indexOf(k);});
  const quantityCol=columns.khoiLuongNhap,formulas=sheet.getRange(1,quantityCol+1,values.length,1).getFormulas(),lookup=new Map(),incoming=new Map();
  for(let i=1;i<values.length;i++){
    const row={};STOCK_EXCEL_KEYS_.forEach(k=>row[k]=values[i][columns[k]]);const key=stockExcelKey_(row);
    if(!lookup.has(key))lookup.set(key,[]);lookup.get(key).push(i);
  }
  const rows=payload.rows.map((r,i)=>{
    if(!r||typeof r!=='object')throw Error('Dòng Excel không hợp lệ.');
    const row={excelRow:Number.isSafeInteger(r.excelRow)&&r.excelRow>=2?r.excelRow:i+2,khoiLuongNhap:r.khoiLuongNhap,inputError:stockExcelText_(r.inputError)};
    STOCK_EXCEL_KEYS_.forEach(k=>{row[k]=stockExcelText_(r[k]);if(row[k].length>2000)throw Error('Nội dung mã/tên nguyên liệu quá dài.');});
    const key=stockExcelKey_(row);incoming.set(key,(incoming.get(key)||0)+1);return row;
  });
  const errors=[],changes=[],unchanged=[],state=[];
  for(const row of rows){
    const key=stockExcelKey_(row),positions=lookup.get(key)||[];
    if(!row.maNguyenLieu||!row.tenNguyenLieu){errors.push(stockExcelIssue_(row,'Thiếu mã hoặc tên nguyên liệu.'));continue;}
    if(incoming.get(key)>1){errors.push(stockExcelIssue_(row,'Trùng bộ 4 khóa trong file Excel; bỏ qua để tránh cập nhật nhầm.'));continue;}
    if(row.inputError){errors.push(stockExcelIssue_(row,row.inputError));continue;}
    let next;try{next=stockExcelQuantity_(row.khoiLuongNhap);}catch(error){errors.push(stockExcelIssue_(row,error.message));continue;}
    if(!positions.length){errors.push(stockExcelIssue_(row,'Không tìm thấy dòng khớp đủ mã NL + mã kế toán + tên NL + LotNo trong '+payload.target+'.'));continue;}
    if(positions.length>1){errors.push(stockExcelIssue_(row,'Có '+positions.length+' dòng trùng bộ 4 khóa trong '+payload.target+' (dòng '+positions.map(i=>i+1).join(', ')+'); không tự chọn một dòng.'));continue;}
    const index=positions[0],before=values[index][quantityCol],formula=formulas[index]?.[0]||'',item={...row,row:index+1,before,after:next};
    state.push([index+1,headers.includes('Id')?values[index][headers.indexOf('Id')]:'',STOCK_EXCEL_KEYS_.map(k=>values[index][columns[k]]),before,formula]);
    if(before===next&&!formula)unchanged.push(item);else changes.push(item);
  }
  changes.sort((a,b)=>a.row-b.row);
  const digest=Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify({target:payload.target,sheetId:sheet.getSheetId(),rows,state,errors}),Utilities.Charset.UTF_8));
  const preview={success:true,target:payload.target,totalRows:rows.length,matchedCount:changes.length+unchanged.length,updateCount:changes.length,unchangedCount:unchanged.length,errorCount:errors.length,errors,sample:changes.slice(0,20).map(r=>({...stockExcelIssue_(r,''),sheetRow:r.row,before:typeof r.before==='number'?r.before:stockExcelText_(r.before),after:r.after})),digest};
  return {sheet,quantityCol,rows,changes,errors,unchanged,preview};
}
function previewStockExcelImport(token,payload){requireInventoryRole_(token);return stockExcelPlan_(payload).preview;}
function applyStockExcelImport(token,payload){
  const session=requireInventoryRole_(token),lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    const plan=stockExcelPlan_(payload);
    if(!payload.previewDigest||payload.previewDigest!==plan.preview.digest)return {success:true,stale:true,preview:plan.preview,message:'Dữ liệu kho đã thay đổi. Xem lại kết quả đối chiếu rồi xác nhận lần nữa.'};
    const errors=plan.errors.slice(),groups=[];
    for(const item of plan.changes){let group=groups[groups.length-1];if(!group||group[group.length-1].row+1!==item.row||group.length>=500){group=[];groups.push(group);}group.push(item);}
    let updated=0,unconfirmed=0;const started=Date.now();
    for(let i=0;i<groups.length;i++){
      if(Date.now()-started>240000){groups.slice(i).flat().forEach(row=>errors.push(stockExcelIssue_(row,'Chưa cập nhật do giới hạn thời gian xử lý; tải lại cùng file để tiếp tục các dòng còn lại.')));break;}
      const group=groups[i],range=plan.sheet.getRange(group[0].row,plan.quantityCol+1,group.length,1);
      try{range.setValues(group.map(row=>[row.after]));SpreadsheetApp.flush();updated+=group.length;}
      catch(writeError){
        let actual=null;try{actual=range.getValues();}catch(readError){/* Unknown write outcome is reported explicitly. */}
        group.forEach((row,j)=>{if(actual&&actual[j]?.[0]===row.after)updated++;else{if(!actual)unconfirmed++;errors.push(stockExcelIssue_(row,actual?'Không ghi được khối lượng (kiểm tra quyền sửa hoặc vùng bảo vệ của sheet).':'Chưa xác nhận được kết quả ghi. Tải lại kho để kiểm tra trước khi nhập lại.'));}});
      }
    }
    console.info('Stock Excel import',JSON.stringify({target:payload.target,user:session?.useName||'',updated,unchanged:plan.unchanged.length,errors:errors.length,unconfirmed}));
    return {success:true,target:payload.target,totalRows:plan.rows.length,updatedCount:updated,unchangedCount:plan.unchanged.length,errorCount:errors.length,unconfirmedCount:unconfirmed,errors,message:'Đã cập nhật '+updated+' dòng; '+plan.unchanged.length+' dòng giữ nguyên; '+errors.length+' dòng lỗi/chưa cập nhật.'};
  }finally{lock.releaseLock();}
}
