/* Server-only API credentials. Never expose these properties to the browser. */
function callEpPlanApi_(action,body) {
  const properties=PropertiesService.getScriptProperties(),url=properties.getProperty('VTBC_STOCK_API_URL'),token=properties.getProperty('VTBC_STOCK_API_TOKEN');
  if(!url||!token)throw Error('Chưa cấu hình API kế hoạch ép màng in.');
  let result=null,status=0;
  try{
    const response=UrlFetchApp.fetch(url+'?action='+encodeURIComponent(action)+'&token='+encodeURIComponent(token),{method:'post',contentType:'application/json',payload:JSON.stringify(body),muteHttpExceptions:true});
    status=response.getResponseCode();
    try{result=JSON.parse(response.getContentText().replace(/^\uFEFF/,''));}catch(parseError){/* Google can return an HTML page after the write already committed. */}
  }catch(fetchError){/* Do not expose a URL containing the API token in client errors. */}
  if(status===200&&result&&result.success===true)return result;
  const committed=findCommittedEpPlanRequest_(action,body);
  if(committed)return committed;
  console.warn(JSON.stringify({event:'epPlanApiUnconfirmed',action,httpStatus:status,receivedJson:!!result}));
  if(result&&result.message)throw Error(result.message);
  throw Error('API chưa xác nhận kết quả (HTTP '+(status||'không kết nối')+'). Bấm Tải lại để kiểm tra danh sách; nếu thử lưu lại hãy giữ nguyên nội dung, không tạo yêu cầu mới.');
}
/** Read-only reconciliation. Never replay a production mutation on an uncertain response. */
function findCommittedEpPlanRequest_(action,body){
  if(!['mutateEpMangInPlan','mutateCombo5Plan'].includes(action)||!body||!['create','update'].includes(body.mode))return null;
  const q=body.payload||{},key=epBoxText_(q.maYeuCau);
  if(!/^[A-Za-z0-9_-]{16,100}$/.test(key))return null;
  try{
    const kind=action==='mutateEpMangInPlan'?'film':'combo5',c=openConfig_(kind),table=epBoxRead_(c.main,[c.id,'phienBan','maYeuCau','lichSuYeuCau',c.target]);
    const matches=table.rows.filter(p=>epBoxText_(p.maYeuCau)===key&&epBoxRequests_(p).some(r=>r.maYeuCau===key));
    if(matches.length!==1)return null;const p=matches[0];
    if(!Number.isSafeInteger(Number(p.phienBan))||Number(p.phienBan)<=Number(q.phienBan||0))return null;
    if(body.mode==='update'&&(epBoxText_(p[c.id])!==epBoxText_(q[c.id])||Number(p.STT)!==Number(q.STT)))return null;
    if(epBoxText_(p.maSanPham)!==epBoxText_(q.maSanPham)||Number(p[c.target])!==Number(q.soLuongKeHoach))return null;
    const ids=Array.isArray(q.items)?q.items.map(epBoxText_).sort():[];
    if((body.mode==='create'||q.cheDoKeHoach!=null)&&(q.cheDoKeHoach==='PHAT_SINH')!==openIs_(p))return null;
    if(openIs_(p)&&ids.length)return null;
    const signature=JSON.stringify(openIs_(p)?[kind,body.mode,Number(q.STT)||0,q.maSanPham,Number(q.soLuongKeHoach),'PHAT_SINH']:[body.mode,body.mode==='create'?'':Number(q.STT),epBoxText_(q.maSanPham),Number(q.soLuongKeHoach),ids]);
    if(epBoxRequests_(p).find(r=>r.maYeuCau===key).noiDungYeuCau!==signature)return null;
    if(!openIs_(p)){
      const selected=epBoxRead_(c.detail,c.detailHeaders).rows.filter(d=>d[c.id]===p[c.id]&&Number(d.phienBan)===Number(p.phienBan)).map(d=>epBoxText_(d.IdThungDungVi)).sort();
      if(JSON.stringify(ids)!==JSON.stringify(selected))return null;
    }
    return {success:true,[c.id]:p[c.id],plans:c.plans(),message:'Đã kiểm tra dữ liệu: kế hoạch đã lưu. Phản hồi API trước đó bị gián đoạn.'};
  }catch(readError){console.warn('Cannot reconcile uncertain plan response using read-only data.');return null;}
}
function kiemTraKetNoiKeHoachEpMangIn() {
  const result=callEpPlanApi_('epPlanPing',{});console.log('Kết nối API ép màng in thành công. Không thay đổi tồn kho.');return result;
}
