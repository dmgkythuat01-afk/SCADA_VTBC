/** Lịch sử xuất thủ công theo ngày duyệt. */
function getManualProductionExportHistory(token, filter) {
  requireInventoryRole_(token);
  filter = filter || {};
  const from = String(filter.fromDate || todayText_()), to = String(filter.toDate || todayText_());
  const valid = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && !isNaN(new Date(value + 'T00:00:00Z')) && new Date(value + 'T00:00:00Z').toISOString().slice(0,10) === value;
  if (!valid(from) || !valid(to) || from > to) throw new Error('Khoảng ngày không hợp lệ.');
  const ss = getSpreadsheet_(), sheet = ss.getSheetByName('PhieuXuatThuCong');
  if (!sheet) throw new Error('Không tìm thấy sheet PhieuXuatThuCong.');
  const source = readSheetRowsAsObjects_(sheet);
  const result = buildManualProductionExportHistory_(source, from, to);
  result.slipPeople = {};
  try {
    const accounts = readAutoSlipColumns_(ss.getSheetByName('account') || ss.getSheetByName('Account'), ['useName','name']);
    const users = source.rows.map(row => ({KeHoachId: String(row.PhieuXuatThuCongId || '').trim(), nguoiCan: row.nguoiXuatKhoThuCong}));
    const plans = [...new Set(result.rows.map(row => row['Số KHSX']))];
    result.slipPeople = buildAutoProductionSlipPeople_(users, accounts, plans);
    plans.forEach(plan => { if (!result.slipPeople[plan].recipient) result.slipPeople[plan].warning = 'Chưa xác định được một người nhận hàng từ nguoiXuatKhoThuCong và Account; để trống điền tay.'; });
  } catch(error) { result.slipWarning = 'Chưa tra được người nhận hàng: ' + error.message; }
  return result;
}

function buildManualProductionExportHistory_(exports, from, to) {
  const columns = [
    ['Số phiếu', 'PhieuXuatThuCongId'],
    ['Thời gian tạo', 'thoiGianLuu'], ['Thời gian duyệt', 'thoiGianDuyet'],
    ['Tên nhân viên', 'nguoiXuatKhoThuCong'], ['Diễn giải', 'ghiChu'], ['Số KHSX', 'PhieuXuatThuCongId'],
    ['Mã NLVT', 'maNguyenLieu'], ['Mã kế toán', 'MaKeToan'], ['Kho', 'Id'], ['Tên nguyên vật liệu', 'tenNguyenLieu'],
    ['Đvt', 'donVi'], ['Số lượng', 'khoiLuongNhap'], ['Lot No', 'LotNo']
  ];
  columns.map(function(column) { return column[1]; }).concat(['TrangThaiXuatThuCong']).forEach(function(field) {
    if (exports.headers.indexOf(field) < 0) throw new Error('PhieuXuatThuCong thiếu cột ' + field);
  });
  const text = value => String(value == null ? '' : value).trim();
  const warnings = new Set();
  const rows = [];
  exports.rows.forEach(function(source) {
    if (text(source.TrangThaiXuatThuCong).toLocaleLowerCase('vi') !== 'đã xuất') return;
    const approvalDay = extractDateTextForReport_(source.thoiGianDuyet);
    const day = approvalDay || extractDateTextForReport_(source.thoiGianLuu);
    if (!day || day < from || day > to) return;
    if (!approvalDay) warnings.add(text(source.PhieuXuatThuCongId) + ': Chưa có thời gian duyệt; dùng thời gian lưu để lọc ngày và điền ngày phiếu in.');
    const row = {};
    columns.forEach(function(column) {
      row[column[0]] = source[column[1]] === null || source[column[1]] === undefined ? '' : source[column[1]];
    });
    const allocation = exportLotHistoryDetails_(source.LotNo, source.khoiLuongXuatThucTeTheoLotNo, source.khoiLuongNhap, source.donVi);
    row['Số lượng theo lô'] = allocation.text;
    if (allocation.warning) warnings.add(text(source.PhieuXuatThuCongId) + ': ' + allocation.warning);
    const lots = text(source.LotNo).split(/\s*,\s*|[\r\n]+/).map(text).filter(Boolean);
    row['Lot No'] = lots.length > 1 ? lots.map(function(lot, index) { return 'Lot ' + (index + 1) + ': ' + lot; }).join('; ') : (lots[0] || '');
    row['Mã sản phẩm'] = '';
    row['Kho'] = text(source.IdKhoDaTru) || text(source.Id);
    row._slip = {
      approvalDate: day,
      accountingCode: text(source.MaKeToan), recipe: text(source.ghiChu),
      lotQuantities: allocation.quantities, lotAllocationWarning: allocation.warning,
      lots: text(source.LotNo), manufactured: String(source.ngaySanXuat || ''),
      expires: String(source.hanSuDung || ''), voucher: text(source.PhieuXuatThuCongId)
    };
    rows.push(row);
  });
  rows.sort(function(a, b) { return String(b['Thời gian duyệt']).localeCompare(String(a['Thời gian duyệt'])); });
  return {success: true, headers: columns.map(function(column) { return column[0]; }).concat(['Số lượng theo lô', 'Mã sản phẩm']), rows: rows, warnings: Array.from(warnings)};
}

