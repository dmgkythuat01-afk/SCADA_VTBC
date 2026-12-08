const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
function setup(){const c=vm.createContext({console});for(const file of ['Code.js','ExportLotHistoryGs.js','LichSuXuatSanXuatTuDongService.js','LichSuXuatSanXuatThuCongService.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../../QuanLyKho',file),'utf8'),c);return c;}
const row={PhieuXuatThuCongId:'TC01',thoiGianLuu:'2026-12-07 09:00:00',thoiGianDuyet:'2026-12-08 10:00:00',nguoiXuatKhoThuCong:' cn.an ',ghiChu:'Xuất thủ công',maNguyenLieu:'NL1',MaKeToan:'00123',Id:'OLD',IdKhoDaTru:'K1, K2',tenNguyenLieu:'Nguyên liệu',donVi:'kg',khoiLuongNhap:15,LotNo:'L1, L2',khoiLuongXuatThucTeTheoLotNo:'5, 10',ngaySanXuat:'2026-01-01, 2026-02-01',hanSuDung:'2027-01-01, 2027-02-01',TrangThaiXuatThuCong:'Đã xuất'};
const source=rows=>({headers:Object.keys(row),rows});
test('exported legacy receipts without approval time use saved date without inventing approval timestamp',()=>{
 const c=setup(),legacy={...row,PhieuXuatThuCongId:'PXTC202611280817422511',thoiGianLuu:'2026-11-28 08:17:42',thoiGianDuyet:''};
 const r=c.buildManualProductionExportHistory_(source([legacy,{...legacy,TrangThaiXuatThuCong:'Chờ duyệt'}]),'2026-11-28','2026-11-28');
 a.equal(r.rows.length,1);a.equal(r.rows[0]['Thời gian duyệt'],'');a.equal(r.rows[0]._slip.approvalDate,'2026-11-28');a.equal(r.warnings.length,1);
 a.equal(c.buildManualProductionExportHistory_(source([legacy]),'2026-11-29','2026-11-29').rows.length,0);
 const approved={...legacy,thoiGianDuyet:'2026-11-30 10:00:00'};
 a.equal(c.buildManualProductionExportHistory_(source([approved]),'2026-11-28','2026-11-28').rows.length,0);
 a.equal(c.buildManualProductionExportHistory_(source([approved]),'2026-11-30','2026-11-30').rows.length,1);
});
test('manual history uses approval date, only exported status and manual field mapping',()=>{const c=setup(),r=c.buildManualProductionExportHistory_(source([row,{...row,TrangThaiXuatThuCong:'Chờ duyệt'},{...row,thoiGianDuyet:'2026-12-09'}]),'2026-12-08','2026-12-08');a.equal(r.rows.length,1);const x=r.rows[0];a.equal(x['Số KHSX'],'TC01');a.equal(x['Số lượng'],15);a.equal(x['Kho'],'K1, K2');a.equal(x['Mã kế toán'],'00123');a.equal(x._slip.manufactured,row.ngaySanXuat);a.deepEqual(Array.from(x._slip.lotQuantities),[5,10]);a.equal(r.warnings.length,0);a.equal(r.headers.length,15);});
test('manual service checks authorization and date before reading sheets',()=>{const c=setup();let reads=0;c.requireInventoryRole_=()=>{};c.getSpreadsheet_=()=>{reads++;throw Error('unexpected read');};a.throws(()=>c.getManualProductionExportHistory('t',{fromDate:'2026-02-30',toDate:'2026-12-08'}),/Khoảng ngày/);a.equal(reads,0);c.requireInventoryRole_=()=>{throw Error('denied');};a.throws(()=>c.getManualProductionExportHistory('t',{}),/denied/);});
test('manual recipient resolves case-insensitively without returning account secrets',()=>{const c=setup();c.requireInventoryRole_=()=>{};c.todayText_=()=>'2026-12-08';c.getSpreadsheet_=()=>({getSheetByName:name=>({name})});c.readSheetRowsAsObjects_=()=>source([row]);c.readAutoSlipColumns_=(_,fields)=>{a.deepEqual(Array.from(fields),['useName','name']);return [{useName:'CN.An',name:'Nguyễn An',passWord:'SECRET'}];};const r=c.getManualProductionExportHistory('t');a.equal(r.slipPeople.TC01.recipient,'Nguyễn An');a.ok(!JSON.stringify(r).includes('SECRET'));});

test('manual card filters receipts, exports loaded lots and identifies manual print ownership',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../../QuanLyKho/LichSuXuatSanXuatThuCong.html'),'utf8');
 const elements=new Map();const el=id=>{if(!elements.has(id))elements.set(id,{value:'2026-10-28',disabled:false,style:{},options:[],querySelector:()=>null,replaceChildren(...items){this.options=items;},add(item){this.options.push(item);},appendChild(){}});return elements.get(id);};
 let success, failure, request, exported, rendered, slipSelection;
 const runner={withSuccessHandler(fn){success=fn;return this;},withFailureHandler(fn){failure=fn;return this;},getManualProductionExportHistory(token,range){request={token,range};}};
 const ctx=vm.createContext({Intl,Date,AutoProductionSlip:{setData(...args){slipSelection=args;}},Option:function(text,value){this.text=text;this.value=value;},sessionToken:'token',document:{getElementById:el,addEventListener:(name,fn)=>fn(),createElement:()=>({})},google:{script:{run:runner}},showMessage(){},renderGenericReportTable:(id,heads,rows)=>{rendered=rows;},exportRowsToExcel:(...args)=>{exported=args;}});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../../QuanLyKho/LichSuXuatSanXuatTuDong.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1],ctx);
 vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],ctx);
 vm.runInContext('ManualProductionExportHistory.load()',ctx);a.equal(request.token,'token');a.equal(request.range.fromDate,el('manualProductionHistoryFrom').value);
 const rows=[{'Số KHSX':'KH01','Số lượng':12,'Lot No':'Lot 1: A; Lot 2: B'},{'Số KHSX':'KH02','Số lượng':3},{'Số KHSX':'KH01','Số lượng':4}];success({success:true,headers:['Số KHSX','Số lượng','Lot No'],rows,warnings:[],slipPeople:{KH01:{recipient:'Người cân'}}});
 a.equal(rendered.length,3);a.equal(el('manualProductionHistoryExcel').disabled,false);
 a.equal(el('manualProductionHistoryPlan').options.length,3);
 el('manualProductionHistoryPlan').value='KH01';vm.runInContext('ManualProductionExportHistory.render()',ctx);a.equal(rendered.length,2);
 a.equal(slipSelection[4],'manual');a.equal(slipSelection[0],'KH01');a.equal(slipSelection[1].length,2);a.equal(slipSelection[2].recipient,'Người cân');
 vm.runInContext('ManualProductionExportHistory.download()',ctx);a.equal(exported[2].length,2);a.equal(exported[2][0]['Số KHSX'],rows[0]['Số KHSX']);
 el('manualProductionHistoryPlan').value='';vm.runInContext('ManualProductionExportHistory.render()',ctx);a.equal(rendered.length,3);
 vm.runInContext('ManualProductionExportHistory.load()',ctx);failure({message:'Failed'});a.equal(el('manualProductionHistoryExcel').disabled,true);a.equal(rendered.length,0);
 a.equal(slipSelection[0],'');a.equal(slipSelection[1].length,0);
});
