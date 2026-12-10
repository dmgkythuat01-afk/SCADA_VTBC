const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../../QuanLySanLuong_DMG_v2/Code.js'), 'utf8');
function harness() {
 const tables = {
  CongNhan: [
   ['maNhanVien','tenNhanVien','role','truongCaPhuTrach','caSanXuat'],
   ['CN1','Một','Công nhân','Trưởng A','Viên Giặt'],
   ['CN2','Hai','Công nhân','Trưởng A','Thủy tinh'],
   ['CN3','Ba','Công nhân','Trưởng A','Speckle'],
   ['CN4','Bốn','Công nhân','Trưởng A','Gia dụng'],
   ['LA','Trưởng A','Trưởng ca','','Speckle'],
   ['LB','Trưởng B','Trưởng ca','','Viên Giặt']
  ],
  CaSanXuat: [['caSanXuat','loaiSanPham'],['Viên Giặt','Viên giặt'],['Thủy tinh','Thủy tinh'],['Speckle','Speckle'],['Gia dụng','Tẩy rửa gia dụng']],
  CaLamViec: [['caLamViec'],['Ca ngày']],
  NhomViTri: [['loaiSanPham','nhomViTri','tenViTri'],['Tẩy rửa gia dụng','Đóng gói','Đóng chai']],
  TenNguyenLieu: [['tenViTri','tenNguyenLieu','donViTinh'],['Đóng chai','Nước rửa','Chai']]
 };
 const writes=[];
 const sheet = name => ({
  getDataRange:()=>({getValues:()=>tables[name].map(r=>[...r])}),
  getLastRow:()=>tables[name].length,
  getLastColumn:()=>tables[name][0].length,
  getRange:(r,c,n=1,m=1)=>({
   getValues:()=>Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>tables[name][r+i-1]?.[c+j-1]??'')),
   setValues:values=>{values.forEach((row,i)=>row.forEach((value,j)=>{tables[name][r+i-1]??=[];tables[name][r+i-1][c+j-1]=value;}));writes.push({name,r,c,values});},
   setValue:value=>{tables[name][r-1][c-1]=value;writes.push({name,r,c,value});}
  })
 });
 const ctx=vm.createContext({SpreadsheetApp:{openById:()=>({getSheetByName:sheet})},Utilities:{formatDate:(_,__,fmt)=>fmt==='yyyy-MM'?'2026-12':fmt==='yyyy-MM-dd'?'2026-12-10':'20261210120000001'}});
 vm.runInContext(source,ctx);
 tables.SanLuongSanXuat=[Array.from(vm.runInContext('SAN_LUONG_HEADERS',ctx))];
 return {ctx,tables,writes,headers:tables.SanLuongSanXuat[0]};
}
const item={loaiSanPham:'Tẩy rửa gia dụng',nhomViTri:'Đóng gói',tenViTri:'Đóng chai',tenNguyenLieu:'Nước rửa',ngayLamViec:'2026-12-10',caLamViec:'Ca ngày',gioLamViec:8,tongSanLuong:1200,soDien:1};
for(const [ma,defaultLoai,ca] of [['CN1','Viên giặt','Viên Giặt'],['CN2','Thủy tinh','Thủy tinh'],['CN3','Speckle','Speckle'],['CN4','Tẩy rửa gia dụng','Gia dụng']]){
 test(ma+': product options include household cleaning and preserve workshop default',()=>{
  const h=harness();const data=h.ctx.getAppData({maNhanVien:ma});
  assert.equal(data.user.loaiSanPham,defaultLoai);assert.equal(data.allowedLoaiSanPham[0],defaultLoai);
  assert.ok(data.allowedLoaiSanPham.includes('Tẩy rửa gia dụng'));
  assert.equal(new Set(data.allowedLoaiSanPham.map(x=>x.toLowerCase())).size,data.allowedLoaiSanPham.length);
 });
 test(ma+': can save household cleaning without changing assigned workshop or leader',()=>{
  const h=harness();assert.equal(h.ctx.saveSanLuong({user:{maNhanVien:ma},items:[item]}).success,true);
  const row=Object.fromEntries(h.headers.map((key,i)=>[key,h.tables.SanLuongSanXuat[1][i]]));
  assert.equal(row.loaiSanPham,'Tẩy rửa gia dụng');assert.equal(row.caSanXuat,ca);assert.equal(row.truongCaPhuTrach,'Trưởng A');assert.equal(row.TrangThai,'Đã tạo');
 });
}
test('unrelated product types remain rejected without writing',()=>{
 const h=harness();assert.throws(()=>h.ctx.saveSanLuong({user:{maNhanVien:'CN1'},items:[{...item,loaiSanPham:'Loại chưa được phép'}]}),/không được phép/);assert.equal(h.writes.length,0);
});
test('existing required-field validation remains enforced',()=>{
 const h=harness();assert.throws(()=>h.ctx.saveSanLuong({user:{maNhanVien:'CN1'},items:[{...item,tenNguyenLieu:''}]}),/nguyên liệu/);assert.equal(h.writes.length,0);
});
function pending(h,leader){
 const row={IDPhieuSanLuong:'P1',maNhanVien:'CN1',truongCaPhuTrach:leader,caSanXuat:'Viên Giặt',loaiSanPham:'Tẩy rửa gia dụng',ngayLamViec:'2026-12-10',TrangThai:'Đã tạo'};
 h.tables.SanLuongSanXuat.push(h.headers.map(key=>row[key]??''));
}
test('assigned leader can approve household cleaning produced in another workshop',()=>{
 const h=harness();pending(h,'Trưởng A');h.ctx.approveProductionRow({maNhanVien:'LA'},2,'approve');assert.equal(h.tables.SanLuongSanXuat[1][h.headers.indexOf('TrangThai')],'Đã phê duyệt');
});
test('Speckle leader cannot approve a Vien Giat worker assigned to another leader',()=>{
 const h=harness();pending(h,'Trưởng B');assert.throws(()=>h.ctx.approveProductionRow({maNhanVien:'LA'},2,'approve'),/không có quyền/);assert.equal(h.writes.length,0);
});
test('Speckle leader cannot approve another leader ticket in bulk',()=>{
 const h=harness();pending(h,'Trưởng B');assert.throws(()=>h.ctx.approveTicket({maNhanVien:'LA'},'P1','approve'),/thuộc quyền/);assert.equal(h.writes.length,0);
});
test('Speckle approval list excludes another leader worker regardless of product',()=>{
 const h=harness();pending(h,'Trưởng B');const rows=h.ctx.getLeaderPendingByDateRange({maNhanVien:'LA'},{fromDate:'2026-12-01',toDate:'2026-12-31'});assert.equal(rows.length,0);
});
test('Speckle leader cannot edit another leader pending row',()=>{
 const h=harness();pending(h,'Trưởng B');assert.throws(()=>h.ctx.updateProductionRowBeforeApprove({maNhanVien:'LA'},{...item,rowNumber:2}),/không có quyền/);assert.equal(h.writes.length,0);
});
