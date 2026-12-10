/*******************************************************
 * DMG - WEB APP QUẢN LÝ SẢN LƯỢNG CÔNG NHÂN
 * File: Code.gs
 * Cách dùng:
 * 1) Tạo Google Sheet theo master file đã gửi.
 * 2) Dán SHEET_ID Google Sheet master vào CONFIG.SHEET_ID bên dưới.
 * 3) Extensions > Apps Script > tạo file Code.gs, dán toàn bộ code này.
 * 4) Tạo file HTML tên index, dán file index.html.
 * 5) Deploy > New deployment > Web app.
 *******************************************************/

const CONFIG = {
  // Dán ID Google Sheet master của bạn vào đây.
  // Ví dụ link: https://docs.google.com/spreadsheets/d/1AbCxyz.../edit
  // SHEET_ID là đoạn: 1AbCxyz...
  SHEET_ID: '1pRIbXXy6d5nQ6BlitGaZFvjk-gcdS4AqqlJ80FMt53o',

  TZ: 'Asia/Ho_Chi_Minh',
  SHEETS: {
    CONG_NHAN: 'CongNhan',
    CA_SAN_XUAT: 'CaSanXuat',
    NHOM_VI_TRI: 'NhomViTri',
    TEN_NGUYEN_LIEU: 'TenNguyenLieu',
    CA_LAM_VIEC: 'CaLamViec',
    SAN_LUONG: 'SanLuongSanXuat',
    KHOAN_CONG_NHAN: 'KhoanCongNhan',
  },
  STATUS: {
    CREATED: 'Đã tạo',
    APPROVED: 'Đã phê duyệt',
    REJECTED: 'Đã hủy',
  },
  ROLES: {
    WORKER: 'Công nhân',
    LEADER: 'Trưởng ca',
  },
  NHOM_SANG_CO_HAT: 'Sàng phân loại cỡ hạt',
};

const SAN_LUONG_HEADERS = [
  'IDPhieuSanLuong',
  'maNhanVien',
  'tenNhanVien',
  'truongCaPhuTrach',
  'caSanXuat',
  'loaiSanPham',
  'nhomViTri',
  'tenViTri',
  'tenNguyenLieu',
  'ngayLamViec',
  'caLamViec',
  'gioLamViec',
  'tongSanLuong',
  'sanLuongHatDat',
  'sanLuongHatTho',
  'sanLuongHatMin',
  'soDien',
  'trangThaiHoatDong',
  'thoiGianTao',
  'TrangThai',
  'nguoiPheDuyet',
  'thoiGianDuyet',
  'donViTinh'
];

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('DMG - Quản lý sản lượng')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function getSS_() {
  if (!CONFIG.SHEET_ID || CONFIG.SHEET_ID === 'DAN_SHEET_ID_CUA_BAN_VAO_DAY') {
    throw new Error('Bạn chưa cấu hình CONFIG.SHEET_ID trong Code.gs.');
  }
  return SpreadsheetApp.openById(CONFIG.SHEET_ID);
}

function getSheet_(name) {
  const sh = getSS_().getSheetByName(name);
  if (!sh) throw new Error('Không tìm thấy sheet: ' + name);
  return sh;
}

function norm_(v) {
  return String(v == null ? '' : v).trim();
}

function lower_(v) {
  return norm_(v).toLowerCase();
}

function toNumber_(v, fieldName) {
  const n = Number(v);
  if (!isFinite(n) || n <= 0) throw new Error(fieldName + ' phải là số lớn hơn 0');
  return n;
}

function formatDate_(d, fmt) {
  return Utilities.formatDate(new Date(d), CONFIG.TZ, fmt || 'yyyy-MM-dd');
}

function now_() {
  return new Date();
}

function readObjects_(sheetName) {
  const sh = getSheet_(sheetName);
  const values = sh.getDataRange().getValues();
  if (!values || values.length < 1) return [];
  const headers = values[0].map(norm_);
  const rows = [];
  for (let r = 1; r < values.length; r++) {
    const row = { _rowNumber: r + 1 };
    let hasData = false;
    headers.forEach((h, i) => {
      row[h] = values[r][i];
      if (norm_(values[r][i]) !== '') hasData = true;
    });
    if (hasData) rows.push(row);
  }
  return rows;
}

function ensureSanLuongHeader_() {
  const sh = getSheet_(CONFIG.SHEETS.SAN_LUONG);
  const current = sh.getRange(1, 1, 1, SAN_LUONG_HEADERS.length).getValues()[0].map(norm_);
  const ok = SAN_LUONG_HEADERS.every((h, i) => current[i] === h);
  if (!ok) {
    sh.getRange(1, 1, 1, SAN_LUONG_HEADERS.length).setValues([SAN_LUONG_HEADERS]);
  }
  return sh;
}

function getHeaderMap_(sheetName) {
  const sh = getSheet_(sheetName);
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(norm_);
  const map = {};
  headers.forEach((h, i) => map[h] = i + 1);
  return map;
}

function getLoaiSanPhamByCa_(caSanXuat) {
  const rows = readObjects_(CONFIG.SHEETS.CA_SAN_XUAT);
  const found = rows.find(r => lower_(r.caSanXuat) === lower_(caSanXuat));
  return found ? norm_(found.loaiSanPham) : '';
}

function buildUser_(workerRow) {
  const loaiSanPham = getLoaiSanPhamByCa_(workerRow.caSanXuat);
  return {
    maNhanVien: norm_(workerRow.maNhanVien),
    tenNhanVien: norm_(workerRow.tenNhanVien),
    role: norm_(workerRow.role),
    truongCaPhuTrach: norm_(workerRow.truongCaPhuTrach),
    caSanXuat: norm_(workerRow.caSanXuat),
    loaiSanPham: loaiSanPham,
  };
}

function findWorkerByMa_(maNhanVien) {
  const rows = readObjects_(CONFIG.SHEETS.CONG_NHAN);
  return rows.find(r => lower_(r.maNhanVien) === lower_(maNhanVien));
}

function getCurrentWorker_(user) {
  if (!user || !user.maNhanVien) throw new Error('Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.');
  const worker = findWorkerByMa_(user.maNhanVien);
  if (!worker) throw new Error('Không tìm thấy tài khoản nhân viên trong sheet CongNhan.');
  return buildUser_(worker);
}

function login(username, password) {
  username = norm_(username);
  password = norm_(password);
  if (!username || !password) throw new Error('Vui lòng nhập tên đăng nhập và mật khẩu.');

  const rows = readObjects_(CONFIG.SHEETS.CONG_NHAN);
  const found = rows.find(r => {
    const user1 = norm_(r.tenDangNhap);
    const user2 = norm_(r.maNhanVien);
    const savedPass = norm_(r.matKhau);
    const passOk = savedPass ? savedPass === password : user2 === password; // Nếu chưa có mật khẩu, tạm dùng mã nhân viên để test.
    return (lower_(user1) === lower_(username) || lower_(user2) === lower_(username)) && passOk;
  });

  if (!found) throw new Error('Sai tài khoản hoặc mật khẩu. Nếu cột matKhau đang trống, tạm đăng nhập bằng mã nhân viên/mã nhân viên.');
  const user = buildUser_(found);
  return {
    success: true,
    user: user,
    appData: getAppData(user),
  };
}

function changePassword(user, oldPassword, newPassword) {
  const u = getCurrentWorker_(user);
  oldPassword = norm_(oldPassword);
  newPassword = norm_(newPassword);

  if (!oldPassword) throw new Error('Vui lòng nhập mật khẩu cũ.');
  if (!newPassword) throw new Error('Vui lòng nhập mật khẩu mới.');
  if (newPassword.length < 4) throw new Error('Mật khẩu mới nên có ít nhất 4 ký tự.');
  if (oldPassword === newPassword) throw new Error('Mật khẩu mới không được trùng mật khẩu cũ.');

  const sh = getSheet_(CONFIG.SHEETS.CONG_NHAN);
  const map = getHeaderMap_(CONFIG.SHEETS.CONG_NHAN);

  if (!map.maNhanVien) throw new Error('Sheet CongNhan thiếu cột maNhanVien.');
  if (!map.matKhau) throw new Error('Sheet CongNhan thiếu cột matKhau.');

  const lastRow = sh.getLastRow();
  if (lastRow < 2) throw new Error('Sheet CongNhan chưa có dữ liệu tài khoản.');

  const maValues = sh.getRange(2, map.maNhanVien, lastRow - 1, 1).getValues();
  let targetRow = 0;

  for (let i = 0; i < maValues.length; i++) {
    if (lower_(maValues[i][0]) === lower_(u.maNhanVien)) {
      targetRow = i + 2;
      break;
    }
  }

  if (!targetRow) throw new Error('Không tìm thấy dòng tài khoản trong sheet CongNhan.');

  const currentPassword = norm_(sh.getRange(targetRow, map.matKhau).getValue());
  const defaultPassword = norm_(u.maNhanVien);
  const oldPasswordOk = currentPassword ? currentPassword === oldPassword : defaultPassword === oldPassword;

  if (!oldPasswordOk) {
    throw new Error('Mật khẩu cũ không đúng. Nếu cột matKhau đang trống, mật khẩu cũ tạm thời là mã nhân viên.');
  }

  sh.getRange(targetRow, map.matKhau).setValue(newPassword);

  return {
    success: true,
    message: 'Đổi mật khẩu thành công. Lần đăng nhập sau hãy dùng mật khẩu mới.'
  };
}

function getWorkerAllowedLoaiSanPham_(user) {
  const list = [];

  // Giữ loại sản phẩm của xưởng mình ở đầu danh sách và làm mặc định.
  if (norm_(user.loaiSanPham)) {
    list.push(norm_(user.loaiSanPham));
  }

  // Mọi công nhân đều được nhập thêm sản lượng Tẩy rửa gia dụng.
  const extraLoai = 'Tẩy rửa gia dụng';
  if (!list.some(x => lower_(x) === lower_(extraLoai))) {
    list.push(extraLoai);
  }

  return list;
}

function getAppData(user) {
  const u = getCurrentWorker_(user);

  const allowedLoaiSanPham = getWorkerAllowedLoaiSanPham_(u);

  return {
    user: u,
    caLamViec: getCaLamViec(),

    // Giữ dữ liệu cũ để không ảnh hưởng phần khác
    nhomViTri: getNhomViTri(u.loaiSanPham),

    // Danh sách loại sản phẩm công nhân được nhập
    allowedLoaiSanPham: allowedLoaiSanPham,

    today: formatDate_(now_(), 'yyyy-MM-dd'),
    isSangCoHatName: CONFIG.NHOM_SANG_CO_HAT,
  };
}

function getCaLamViec() {
  return readObjects_(CONFIG.SHEETS.CA_LAM_VIEC)
    .map(r => norm_(r.caLamViec))
    .filter(Boolean);
}

function getNhomViTri(loaiSanPham) {
  const rows = readObjects_(CONFIG.SHEETS.NHOM_VI_TRI);
  const set = {};
  rows.forEach(r => {
    if (!loaiSanPham || lower_(r.loaiSanPham) === lower_(loaiSanPham)) {
      const name = norm_(r.nhomViTri);
      if (name) set[name] = true;
    }
  });
  return Object.keys(set).sort();
}

function getTenViTri(loaiSanPham, nhomViTri) {
  const rows = readObjects_(CONFIG.SHEETS.NHOM_VI_TRI);
  const set = {};
  rows.forEach(r => {
    if (lower_(r.loaiSanPham) === lower_(loaiSanPham) && lower_(r.nhomViTri) === lower_(nhomViTri)) {
      const name = norm_(r.tenViTri);
      if (name) set[name] = true;
    }
  });
  return Object.keys(set).sort();
}

function getTenNguyenLieu(tenViTri) {
  const rows = readObjects_(CONFIG.SHEETS.TEN_NGUYEN_LIEU);
  const set = {};
  rows.forEach(r => {
    if (lower_(r.tenViTri) === lower_(tenViTri)) {
      const name = norm_(r.tenNguyenLieu);
      if (name) set[name] = true;
    }
  });
  return Object.keys(set).sort();
}

function getDonViTinh_(tenViTri, tenNguyenLieu) {
  tenViTri = norm_(tenViTri);
  tenNguyenLieu = norm_(tenNguyenLieu);

  if (!tenNguyenLieu) return '';

  const rows = readObjects_(CONFIG.SHEETS.TEN_NGUYEN_LIEU);

  // Ưu tiên tìm chính xác theo Tên vị trí + Tên nguyên liệu
  let found = rows.find(r =>
    lower_(r.tenViTri) === lower_(tenViTri) &&
    lower_(r.tenNguyenLieu) === lower_(tenNguyenLieu)
  );

  // Fallback:
  // nếu dữ liệu cũ chưa có tenViTri thì thử tìm theo tên nguyên liệu
  if (!found) {
    found = rows.find(r =>
      lower_(r.tenNguyenLieu) === lower_(tenNguyenLieu)
    );
  }

  return found ? norm_(found.donViTinh) : '';
}


/**
 * Hàm frontend gọi để tự điền Đơn vị tính.
 */
function getDonViTinh(tenViTri, tenNguyenLieu) {
  return getDonViTinh_(tenViTri, tenNguyenLieu);
}

function validateItem_(item) {
  if (!norm_(item.loaiSanPham)) throw new Error('Vui lòng chọn loại sản phẩm.');
  if (!norm_(item.nhomViTri)) throw new Error('Vui lòng chọn nhóm vị trí.');
  if (!norm_(item.tenViTri)) throw new Error('Vui lòng chọn tên vị trí.');
  if (!norm_(item.tenNguyenLieu)) throw new Error('Vui lòng chọn nguyên liệu.');

  const donViTinh = getDonViTinh_(
    item.tenViTri,
    item.tenNguyenLieu
  );

  if (!donViTinh) {
    throw new Error(
      'Không tìm thấy đơn vị tính của nguyên liệu "' +
      norm_(item.tenNguyenLieu) +
      '" tại vị trí "' +
      norm_(item.tenViTri) +
      '". Vui lòng kiểm tra sheet TenNguyenLieu.'
    );
  }

  if (!norm_(item.ngayLamViec)) throw new Error('Vui lòng chọn ngày làm việc.');
  if (!norm_(item.caLamViec)) throw new Error('Vui lòng chọn ca làm việc.');
  const gioLamViec = toNumber_(item.gioLamViec, 'Giờ làm việc');
  const tongSanLuong = toNumber_(item.tongSanLuong, 'Tổng sản lượng');
  const soDien = toNumber_(item.soDien, 'Số điện');

  let sanLuongHatDat = 0;
  let sanLuongHatTho = 0;
  let sanLuongHatMin = 0;
  if (norm_(item.nhomViTri) === CONFIG.NHOM_SANG_CO_HAT) {
    sanLuongHatDat = Number(item.sanLuongHatDat || 0);
    sanLuongHatTho = Number(item.sanLuongHatTho || 0);
    sanLuongHatMin = Number(item.sanLuongHatMin || 0);
    if (sanLuongHatDat < 0 || sanLuongHatTho < 0 || sanLuongHatMin < 0) {
      throw new Error('Sản lượng hạt đạt/thô/mịn không được nhỏ hơn 0.');
    }
  }

  return {
    loaiSanPham: norm_(item.loaiSanPham),
    nhomViTri: norm_(item.nhomViTri),
    tenViTri: norm_(item.tenViTri),
    tenNguyenLieu: norm_(item.tenNguyenLieu),
    donViTinh: donViTinh,
    ngayLamViec: norm_(item.ngayLamViec),
    caLamViec: norm_(item.caLamViec),
    gioLamViec,
    tongSanLuong,
    sanLuongHatDat,
    sanLuongHatTho,
    sanLuongHatMin,
    soDien,
    trangThaiHoatDong: norm_(item.trangThaiHoatDong) || 'Hoạt động',
  };
}

function makeTicketId_() {
  return 'DMG' + Utilities.formatDate(now_(), CONFIG.TZ, 'yyyyMMddHHmmssSSS');
}

// Chỉ chuyển phiếu Thủy tinh nhập Tẩy rửa gia dụng sang trưởng ca xưởng nhận.
function isGlassWorker_(user) {
  return lower_(user.caSanXuat) === lower_('Thủy tinh') ||
    lower_(user.loaiSanPham) === lower_('Thủy tinh');
}

function getWorkerProductionApprovers_(user, items) {
  const isGlassWorker = isGlassWorker_(user);
  const householdProduct = lower_('Tẩy rửa gia dụng');
  const needsHouseholdLeader = isGlassWorker && items.some(item =>
    lower_(item.loaiSanPham) === householdProduct);
  if (!needsHouseholdLeader) return items.map(() => user.truongCaPhuTrach);

  const workshops = readObjects_(CONFIG.SHEETS.CA_SAN_XUAT);
  const leaders = readObjects_(CONFIG.SHEETS.CONG_NHAN).filter(worker => {
    if (lower_(worker.role) !== lower_(CONFIG.ROLES.LEADER)) return false;
    const workshop = workshops.find(row => lower_(row.caSanXuat) === lower_(worker.caSanXuat));
    const product = norm_(worker.loaiSanPham) || (workshop ? norm_(workshop.loaiSanPham) : '');
    return lower_(product) === householdProduct && norm_(worker.tenNhanVien);
  });
  if (leaders.length !== 1) {
    throw new Error('Cần cấu hình đúng một trưởng ca cho Tẩy rửa gia dụng trong sheet CongNhan.');
  }
  const leaderName = norm_(leaders[0].tenNhanVien);
  return items.map(item => lower_(item.loaiSanPham) === householdProduct
    ? leaderName : user.truongCaPhuTrach);
}

function saveSanLuong(payload) {
  const user = getCurrentWorker_(payload.user);
  const items = payload.items || [];
  if (!items.length) throw new Error('Chưa có công việc nào để gửi.');

  const cleanItems = items.map(validateItem_);

  const allowedLoaiSanPham = getWorkerAllowedLoaiSanPham_(user);

  cleanItems.forEach(item => {
    const allowed = allowedLoaiSanPham.some(
      x => lower_(x) === lower_(item.loaiSanPham)
    );

    if (!allowed) {
      throw new Error(
        'Bạn không được phép nhập sản lượng cho loại sản phẩm: ' +
        item.loaiSanPham
      );
    }
  });

  const approvers = getWorkerProductionApprovers_(user, cleanItems);
  const sh = ensureSanLuongHeader_();
  const ticketId = makeTicketId_();
  const createdAt = now_();

  const rows = cleanItems.map((item, index) => ([
    ticketId,
    user.maNhanVien,
    user.tenNhanVien,
    approvers[index],
    user.caSanXuat,
    item.loaiSanPham,
    item.nhomViTri,
    item.tenViTri,
    item.tenNguyenLieu,
    item.ngayLamViec,
    item.caLamViec,
    item.gioLamViec,
    item.tongSanLuong,
    item.sanLuongHatDat,
    item.sanLuongHatTho,
    item.sanLuongHatMin,
    item.soDien,
    item.trangThaiHoatDong,
    createdAt,
    CONFIG.STATUS.CREATED,
    '',
    '',
    item.donViTinh
  ]));

  sh.getRange(sh.getLastRow() + 1, 1, rows.length, SAN_LUONG_HEADERS.length).setValues(rows);
  return { success: true, message: 'Đã gửi phiếu sản lượng ' + ticketId, ticketId: ticketId };
}


function getLeaderCreateOptions(user) {
  requireLeader_(user);

  const caSanXuatSet = {};
  readObjects_(CONFIG.SHEETS.CONG_NHAN).forEach(r => {
    const ca = norm_(r.caSanXuat);
    if (ca) caSanXuatSet[ca] = true;
  });

  const loaiSanPhamSet = {};
  readObjects_(CONFIG.SHEETS.NHOM_VI_TRI).forEach(r => {
    const loai = norm_(r.loaiSanPham);
    if (loai) loaiSanPhamSet[loai] = true;
  });
  readObjects_(CONFIG.SHEETS.CA_SAN_XUAT).forEach(r => {
    const loai = norm_(r.loaiSanPham);
    if (loai) loaiSanPhamSet[loai] = true;
  });

  return {
    caSanXuat: Object.keys(caSanXuatSet).sort(),
    loaiSanPham: Object.keys(loaiSanPhamSet).sort(),
    caLamViec: getCaLamViec(),
    today: formatDate_(now_(), 'yyyy-MM-dd'),
    isSangCoHatName: CONFIG.NHOM_SANG_CO_HAT,
  };
}

function getWorkersByCaSanXuat(user, caSanXuat) {
  requireLeader_(user);
  caSanXuat = norm_(caSanXuat);
  if (!caSanXuat) return [];

  return readObjects_(CONFIG.SHEETS.CONG_NHAN)
    .filter(r => lower_(r.caSanXuat) === lower_(caSanXuat))
    .filter(r => norm_(r.maNhanVien) && norm_(r.tenNhanVien))
    .filter(r => lower_(r.role) !== lower_(CONFIG.ROLES.LEADER))
    .map(r => ({
      maNhanVien: norm_(r.maNhanVien),
      tenNhanVien: norm_(r.tenNhanVien),
      caSanXuat: norm_(r.caSanXuat),
      truongCaPhuTrach: norm_(r.truongCaPhuTrach),
    }))
    .sort((a, b) => a.tenNhanVien.localeCompare(b.tenNhanVien));
}

function findWorkerByMaLoose_(maNhanVien) {
  const rows = readObjects_(CONFIG.SHEETS.CONG_NHAN);
  return rows.find(r => lower_(r.maNhanVien) === lower_(maNhanVien));
}

function saveLeaderSanLuong(payload) {
  payload = payload || {};
  const leader = requireLeader_(payload.user);

  const caSanXuat = norm_(payload.caSanXuat);
  const maNhanVien = norm_(payload.maNhanVien);
  const loaiSanPham = norm_(payload.loaiSanPham);
  const items = payload.items || [];

  if (!caSanXuat) throw new Error('Vui lòng chọn ca sản xuất.');
  if (!maNhanVien) throw new Error('Vui lòng chọn công nhân.');
  if (!loaiSanPham) throw new Error('Vui lòng chọn loại sản phẩm.');
  if (!items.length) throw new Error('Chưa có công việc nào để gửi.');

  const workerRow = findWorkerByMaLoose_(maNhanVien);
  if (!workerRow) throw new Error('Không tìm thấy công nhân đã chọn trong sheet CongNhan.');

  const cleanItems = items.map(validateItem_);
  const sh = ensureSanLuongHeader_();
  const ticketId = makeTicketId_();
  const createdAt = now_();
  const approvedAt = createdAt;

  const rows = cleanItems.map(item => ([
    ticketId,
    norm_(workerRow.maNhanVien),
    norm_(workerRow.tenNhanVien),
    leader.tenNhanVien,
    caSanXuat,
    loaiSanPham,
    item.nhomViTri,
    item.tenViTri,
    item.tenNguyenLieu,
    item.ngayLamViec,
    item.caLamViec,
    item.gioLamViec,
    item.tongSanLuong,
    item.sanLuongHatDat,
    item.sanLuongHatTho,
    item.sanLuongHatMin,
    item.soDien,
    item.trangThaiHoatDong,
    createdAt,
    CONFIG.STATUS.APPROVED,
    leader.tenNhanVien,
    approvedAt,
    item.donViTinh
  ]));

  sh.getRange(sh.getLastRow() + 1, 1, rows.length, SAN_LUONG_HEADERS.length).setValues(rows);

  return {
    success: true,
    message: 'Trưởng ca đã tạo và tự phê duyệt phiếu ' + ticketId + ' (' + rows.length + ' dòng).',
    ticketId: ticketId,
  };
}

function dateInRange_(dateValue, from, to) {
  const s = formatDate_(dateValue, 'yyyy-MM-dd');
  if (from && s < from) return false;
  if (to && s > to) return false;
  return true;
}

function mapProductionRow_(r) {
  return {
    rowNumber: r._rowNumber,
    IDPhieuSanLuong: norm_(r.IDPhieuSanLuong),
    maNhanVien: norm_(r.maNhanVien),
    tenNhanVien: norm_(r.tenNhanVien),
    truongCaPhuTrach: norm_(r.truongCaPhuTrach),
    caSanXuat: norm_(r.caSanXuat),
    loaiSanPham: norm_(r.loaiSanPham),
    nhomViTri: norm_(r.nhomViTri),
    tenViTri: norm_(r.tenViTri),
    tenNguyenLieu: norm_(r.tenNguyenLieu),
    donViTinh: norm_(r.donViTinh),
    ngayLamViec: formatDate_(r.ngayLamViec, 'yyyy-MM-dd'),
    caLamViec: norm_(r.caLamViec),
    gioLamViec: Number(r.gioLamViec || 0),
    tongSanLuong: Number(r.tongSanLuong || 0),
    sanLuongHatDat: Number(r.sanLuongHatDat || 0),
    sanLuongHatTho: Number(r.sanLuongHatTho || 0),
    sanLuongHatMin: Number(r.sanLuongHatMin || 0),
    soDien: Number(r.soDien || 0),
    trangThaiHoatDong: norm_(r.trangThaiHoatDong),
    thoiGianTao: r.thoiGianTao ? Utilities.formatDate(new Date(r.thoiGianTao), CONFIG.TZ, 'dd/MM/yyyy HH:mm') : '',
    TrangThai: norm_(r.TrangThai),
    nguoiPheDuyet: norm_(r.nguoiPheDuyet),
    thoiGianDuyet: r.thoiGianDuyet ? Utilities.formatDate(new Date(r.thoiGianDuyet), CONFIG.TZ, 'dd/MM/yyyy HH:mm') : '',
  };
}

function getMyTickets(user, fromDate, toDate, statusFilter) {
  const u = getCurrentWorker_(user);
  const from = fromDate || formatDate_(now_(), 'yyyy-MM-dd');
  const to = toDate || formatDate_(now_(), 'yyyy-MM-dd');
  const status = norm_(statusFilter);

  return readObjects_(CONFIG.SHEETS.SAN_LUONG)
    .filter(r => lower_(r.maNhanVien) === lower_(u.maNhanVien))
    .filter(r => dateInRange_(r.ngayLamViec, from, to))
    .filter(r => !status || norm_(r.TrangThai) === status)
    .map(mapProductionRow_)
    .sort((a, b) => String(b.IDPhieuSanLuong).localeCompare(String(a.IDPhieuSanLuong)));
}

function requireLeader_(user) {
  const u = getCurrentWorker_(user);
  if (lower_(u.role) !== lower_(CONFIG.ROLES.LEADER)) throw new Error('Chỉ tài khoản trưởng ca được thao tác chức năng này.');
  return u;
}

/**
 * Trưởng ca chỉ quản lý / phê duyệt công nhân được phân công cho mình,
 * không phụ thuộc ca sản xuất hoặc loại sản phẩm đang nhập.
 */
function canLeaderManageProduction_(u, row) {
  if (!u || !row) return false;

  return lower_(row.truongCaPhuTrach) === lower_(u.tenNhanVien);
}

function getLeaderApprovalData(user) {
  const u = requireLeader_(user);
  const today = formatDate_(now_(), 'yyyy-MM-dd');
  const d = new Date();
  d.setDate(d.getDate() - 2);
  const from3 = formatDate_(d, 'yyyy-MM-dd');

  const monthText = Utilities.formatDate(now_(), CONFIG.TZ, 'yyyy-MM');
  const fromMonth = monthText + '-01';
  const toMonth = lastDayOfMonth_(monthText);

  const rows = readObjects_(CONFIG.SHEETS.SAN_LUONG)
    .filter(r => canLeaderManageProduction_(u, r))
    .filter(r => norm_(r.TrangThai) === CONFIG.STATUS.CREATED)
    .map(mapProductionRow_);

  return {
    today: rows.filter(r => r.ngayLamViec === today),
    last3Days: rows.filter(r => r.ngayLamViec >= from3 && r.ngayLamViec <= today),
    monthPending: rows.filter(r => r.ngayLamViec >= fromMonth && r.ngayLamViec <= toMonth),
    monthFrom: fromMonth,
    monthTo: toMonth
  };
}

function getLeaderPendingByDateRange(user, filters) {
  const u = requireLeader_(user);
  filters = filters || {};

  const monthText = Utilities.formatDate(now_(), CONFIG.TZ, 'yyyy-MM');
  const fromDate = norm_(filters.fromDate || (monthText + '-01'));
  const toDate = norm_(filters.toDate || lastDayOfMonth_(monthText));

  if (fromDate && toDate && fromDate > toDate) {
    throw new Error('Từ ngày không được lớn hơn Đến ngày.');
  }

  return readObjects_(CONFIG.SHEETS.SAN_LUONG)
    .filter(r => canLeaderManageProduction_(u, r))
    .filter(r => norm_(r.TrangThai) === CONFIG.STATUS.CREATED)
    .map(mapProductionRow_)
    .filter(r => {
      const d = norm_(r.ngayLamViec);
      if (!d) return false;
      if (fromDate && d < fromDate) return false;
      if (toDate && d > toDate) return false;
      return true;
    })
    .sort((a, b) => {
      const dateCompare = b.ngayLamViec.localeCompare(a.ngayLamViec);
      if (dateCompare !== 0) return dateCompare;
      return String(b.IDPhieuSanLuong).localeCompare(String(a.IDPhieuSanLuong));
    });
}

function updateProductionRowBeforeApprove(user, item) {
  const u = requireLeader_(user);
  const rowNumber = Number(item.rowNumber);
  if (!rowNumber || rowNumber < 2) throw new Error('Dòng cập nhật không hợp lệ.');

  const sh = getSheet_(CONFIG.SHEETS.SAN_LUONG);
  const map = getHeaderMap_(CONFIG.SHEETS.SAN_LUONG);
  const row = sh.getRange(rowNumber, 1, 1, sh.getLastColumn()).getValues()[0];
  const getVal = h => row[map[h] - 1];

  const productionRow = {
    truongCaPhuTrach: getVal('truongCaPhuTrach'),
    caSanXuat: getVal('caSanXuat')
  };

  if (!canLeaderManageProduction_(u, productionRow)) {
    throw new Error('Bạn không có quyền sửa phiếu này.');
  }
  if (norm_(getVal('TrangThai')) !== CONFIG.STATUS.CREATED) throw new Error('Chỉ được sửa phiếu đang ở trạng thái Đã tạo.');

  const clean = validateItem_(item);
  const updates = {
    loaiSanPham: clean.loaiSanPham,
    nhomViTri: clean.nhomViTri,
    tenViTri: clean.tenViTri,
    tenNguyenLieu: clean.tenNguyenLieu,
    donViTinh: clean.donViTinh,
    ngayLamViec: clean.ngayLamViec,
    caLamViec: clean.caLamViec,
    gioLamViec: clean.gioLamViec,
    tongSanLuong: clean.tongSanLuong,
    sanLuongHatDat: clean.sanLuongHatDat,
    sanLuongHatTho: clean.sanLuongHatTho,
    sanLuongHatMin: clean.sanLuongHatMin,
    soDien: clean.soDien,
    trangThaiHoatDong: clean.trangThaiHoatDong,
  };

  // Khi đổi loại sản phẩm của phiếu Thủy tinh, quyền duyệt đi theo xưởng nhận.
  const household = lower_('Tẩy rửa gia dụng');
  if (lower_(getVal('loaiSanPham')) === household || lower_(clean.loaiSanPham) === household) {
    const workerRow = findWorkerByMa_(getVal('maNhanVien'));
    if (workerRow) {
      const worker = buildUser_(workerRow);
      if (isGlassWorker_(worker)) {
        updates.truongCaPhuTrach = getWorkerProductionApprovers_(worker, [clean])[0];
      }
    }
  }

  Object.keys(updates).forEach(h => {
    if (map[h]) sh.getRange(rowNumber, map[h]).setValue(updates[h]);
  });
  return { success: true, message: 'Đã cập nhật phiếu trước phê duyệt.' };
}

function approveTicket(user, ticketId, action) {
  const u = requireLeader_(user);
  ticketId = norm_(ticketId);
  if (!ticketId) throw new Error('Thiếu mã phiếu.');

  const status = action === 'approve' ? CONFIG.STATUS.APPROVED : CONFIG.STATUS.REJECTED;
  const sh = getSheet_(CONFIG.SHEETS.SAN_LUONG);
  const map = getHeaderMap_(CONFIG.SHEETS.SAN_LUONG);
  const values = sh.getDataRange().getValues();
  let count = 0;
  const approveTime = now_();

  for (let i = 1; i < values.length; i++) {
    const id = norm_(values[i][map.IDPhieuSanLuong - 1]);
    const currentStatus = norm_(values[i][map.TrangThai - 1]);

    const productionRow = {
      truongCaPhuTrach: values[i][map.truongCaPhuTrach - 1],
      caSanXuat: values[i][map.caSanXuat - 1]
    };

    if (
      id === ticketId &&
      canLeaderManageProduction_(u, productionRow) &&
      currentStatus === CONFIG.STATUS.CREATED
    ) {
      sh.getRange(i + 1, map.TrangThai).setValue(status);
      sh.getRange(i + 1, map.nguoiPheDuyet).setValue(u.tenNhanVien);
      sh.getRange(i + 1, map.thoiGianDuyet).setValue(approveTime);
      count++;
    }
  }

  if (!count) throw new Error('Không tìm thấy dòng phiếu đang chờ duyệt thuộc quyền của bạn.');
  return { success: true, message: status + ' phiếu ' + ticketId + ' (' + count + ' dòng).' };
}


function approveProductionRow(user, rowNumber, action) {
  const u = requireLeader_(user);
  rowNumber = Number(rowNumber);
  if (!rowNumber || rowNumber < 2) throw new Error('Dòng phê duyệt không hợp lệ.');

  const status = action === 'approve' ? CONFIG.STATUS.APPROVED : CONFIG.STATUS.REJECTED;
  if (action !== 'approve' && action !== 'reject') throw new Error('Trạng thái phê duyệt không hợp lệ.');

  const sh = getSheet_(CONFIG.SHEETS.SAN_LUONG);
  const map = getHeaderMap_(CONFIG.SHEETS.SAN_LUONG);
  const row = sh.getRange(rowNumber, 1, 1, sh.getLastColumn()).getValues()[0];
  const getVal = h => row[map[h] - 1];

  const leader = norm_(getVal('truongCaPhuTrach'));
  const currentStatus = norm_(getVal('TrangThai'));
  const ticketId = norm_(getVal('IDPhieuSanLuong'));

  const productionRow = {
    truongCaPhuTrach: leader,
    caSanXuat: getVal('caSanXuat')
  };

  if (!canLeaderManageProduction_(u, productionRow)) {
    throw new Error('Bạn không có quyền duyệt dòng phiếu này.');
  }
  if (currentStatus !== CONFIG.STATUS.CREATED) throw new Error('Chỉ duyệt/hủy được dòng phiếu đang ở trạng thái Đã tạo.');

  const approveTime = now_();
  sh.getRange(rowNumber, map.TrangThai).setValue(status);
  sh.getRange(rowNumber, map.nguoiPheDuyet).setValue(u.tenNhanVien);
  sh.getRange(rowNumber, map.thoiGianDuyet).setValue(approveTime);

  return {
    success: true,
    message: status + ' dòng phiếu ' + ticketId + '.',
  };
}

function getLeaderMonthForms(user, monthText) {
  const u = requireLeader_(user);
  monthText = monthText || Utilities.formatDate(now_(), CONFIG.TZ, 'yyyy-MM');
  return readObjects_(CONFIG.SHEETS.SAN_LUONG)
    .filter(r => lower_(r.truongCaPhuTrach) === lower_(u.tenNhanVien))
    .map(mapProductionRow_)
    .filter(r => r.ngayLamViec.substring(0, 7) === monthText)
    .sort((a, b) => b.ngayLamViec.localeCompare(a.ngayLamViec));
}


function getLeaderFormsByDateRange(user, filters) {
  const u = requireLeader_(user);
  filters = filters || {};

  const monthText = filters.month || Utilities.formatDate(now_(), CONFIG.TZ, 'yyyy-MM');
  const fromDate = norm_(filters.fromDate || (monthText + '-01'));
  const toDate = norm_(filters.toDate || lastDayOfMonth_(monthText));

  if (fromDate && toDate && fromDate > toDate) {
    throw new Error('Từ ngày không được lớn hơn Đến ngày.');
  }

  return readObjects_(CONFIG.SHEETS.SAN_LUONG)
    .filter(r => lower_(r.truongCaPhuTrach) === lower_(u.tenNhanVien))
    .map(mapProductionRow_)
    .filter(r => {
      const d = norm_(r.ngayLamViec);
      if (!d) return false;
      if (fromDate && d < fromDate) return false;
      if (toDate && d > toDate) return false;
      return true;
    })
    .sort((a, b) => b.ngayLamViec.localeCompare(a.ngayLamViec));
}

function lastDayOfMonth_(monthText) {
  const parts = String(monthText || '').split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);

  if (!year || !month) {
    return Utilities.formatDate(now_(), CONFIG.TZ, 'yyyy-MM-dd');
  }

  const d = new Date(year, month, 0);
  return Utilities.formatDate(d, CONFIG.TZ, 'yyyy-MM-dd');
}


function getWorkerTargetProduction(user, filters) {
  const u = getCurrentWorker_(user);
  filters = filters || {};
  const monthText = norm_(filters.month) || Utilities.formatDate(now_(), CONFIG.TZ, 'yyyy-MM');

  const currentMa = lower_(u.maNhanVien);
  const currentTen = lower_(u.tenNhanVien);

  function monthKey_(value) {
    if (!value) return '';

    if (Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime())) {
      return Utilities.formatDate(value, CONFIG.TZ, 'yyyy-MM');
    }

    const s = norm_(value);

    let m = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
    if (m) return m[1] + '-' + ('0' + m[2]).slice(-2);

    m = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
    if (m) return m[3] + '-' + ('0' + m[2]).slice(-2);

    return '';
  }

  function isApproved_(status) {
    const s = lower_(status);
    return s === lower_(CONFIG.STATUS.APPROVED) || s.indexOf('phê duyệt') >= 0 || s.indexOf('phe duyet') >= 0;
  }

  function makeKey_(r) {
    return [lower_(r.nhomViTri), lower_(r.tenNguyenLieu), lower_(r.loaiSanPham)].join('||');
  }

  function putMeta_(map, key, r) {
    if (!key || key === '||||') return;

    if (!map[key]) {
      map[key] = {
        nhomViTri: norm_(r.nhomViTri),
        tenNguyenLieu: norm_(r.tenNguyenLieu),
        loaiSanPham: norm_(r.loaiSanPham),
        donVi: norm_(r.donVi || ''),
      };
    }
  }

  function isCurrentWorkerRow_(r) {
    const rowMa = lower_(r.maNhanVien);
    const rowTen = lower_(r.tenNhanVien);

    if (currentMa) return rowMa === currentMa;
    if (currentTen) return rowTen === currentTen;

    return false;
  }

  // Sheet KhoanCongNhan có thể rỗng, target vẫn lấy theo dữ liệu thực tế đã duyệt của công nhân đang đăng nhập.
  let targetRows = [];
  try {
    targetRows = readObjects_(CONFIG.SHEETS.KHOAN_CONG_NHAN)
      .map(r => ({
        nhomViTri: norm_(r.nhomViTri),
        tenNguyenLieu: norm_(r.tenNguyenLieu),
        loaiSanPham: norm_(r.loaiSanPham),
        sanLuongKhoan: Number(r.sanLuongKhoan || 0),
        donVi: norm_(r.donVi),
      }))
      .filter(r => r.nhomViTri && r.tenNguyenLieu && r.loaiSanPham)
      .filter(r => !u.loaiSanPham || lower_(r.loaiSanPham) === lower_(u.loaiSanPham));
  } catch (err) {
    targetRows = [];
  }

  const approvedRows = readObjects_(CONFIG.SHEETS.SAN_LUONG)
    .map(r => ({
      maNhanVien: norm_(r.maNhanVien),
      tenNhanVien: norm_(r.tenNhanVien),
      caSanXuat: norm_(r.caSanXuat),
      loaiSanPham: norm_(r.loaiSanPham),
      nhomViTri: norm_(r.nhomViTri),
      tenViTri: norm_(r.tenViTri),
      tenNguyenLieu: norm_(r.tenNguyenLieu),
      ngayLamViec: r.ngayLamViec,
      gioLamViec: Number(r.gioLamViec || 0),
      tongSanLuong: Number(r.tongSanLuong || 0),
      TrangThai: norm_(r.TrangThai),
    }))
    .filter(r => isApproved_(r.TrangThai))
    .filter(r => monthKey_(r.ngayLamViec) === monthText)
    .filter(r => r.nhomViTri && r.tenNguyenLieu && r.loaiSanPham);

  // Chỉ dùng dòng của account đang đăng nhập để tạo dòng, tính SL thực tế CN, số công và SL thực tế tổng.
  const currentWorkerRows = approvedRows.filter(isCurrentWorkerRow_);

  const workerAgg = {};
  const totalAgg = {};
  const targetMap = {};
  const rowMeta = {};
  const keySet = {};

  targetRows.forEach(t => {
    const key = makeKey_(t);
    if (!key || key === '||||') return;

    putMeta_(rowMeta, key, t);

    if (!targetMap[key]) {
      targetMap[key] = {
        sanLuongKhoan: 0,
        donVi: t.donVi,
      };
    }

    targetMap[key].sanLuongKhoan += Number(t.sanLuongKhoan || 0);
    if (t.donVi) targetMap[key].donVi = t.donVi;
  });

  // Tổng tất cả công nhân dùng riêng để tính cột SL thực tế tổng.
  approvedRows.forEach(r => {
    const key = makeKey_(r);
    if (!key || key === '||||') return;

    putMeta_(rowMeta, key, r);

    if (!totalAgg[key]) {
      totalAgg[key] = { sanLuong: 0, gioLamViec: 0 };
    }

    totalAgg[key].sanLuong += Number(r.tongSanLuong || 0);
    totalAgg[key].gioLamViec += Number(r.gioLamViec || 0);
  });

  // Chỉ dòng của công nhân đang đăng nhập mới dùng để tạo dòng, tính SL thực tế CN và số công.
  currentWorkerRows.forEach(r => {
    const key = makeKey_(r);
    if (!key || key === '||||') return;

    keySet[key] = true;
    putMeta_(rowMeta, key, r);

    if (!workerAgg[key]) {
      workerAgg[key] = { sanLuong: 0, gioLamViec: 0 };
    }

    workerAgg[key].sanLuong += Number(r.tongSanLuong || 0);
    workerAgg[key].gioLamViec += Number(r.gioLamViec || 0);
  });

  const rows = Object.keys(keySet)
    .map(key => {
      const meta = rowMeta[key] || {};
      const target = targetMap[key] || { sanLuongKhoan: 0, donVi: '' };
      const w = workerAgg[key] || { sanLuong: 0, gioLamViec: 0 };
      const t = totalAgg[key] || { sanLuong: 0, gioLamViec: 0 };
      const khoan = Number(target.sanLuongKhoan || 0);
      const slCuaCongNhanDangNhap = Number(w.sanLuong || 0);
      const slTatCaCongNhan = Number(t.sanLuong || 0);

      // Số công không chia 8 nữa: lấy đúng tổng gioLamViec của công nhân đang đăng nhập.
      const soCongCuaCongNhanDangNhap = Number(Number(w.gioLamViec || 0).toFixed(2));

      // SL thực tế tổng = sản lượng thực tế của công nhân đang đăng nhập / số giờ của công nhân đó.
      const slThucTeTongTheoCong = soCongCuaCongNhanDangNhap > 0
        ? Number((slCuaCongNhanDangNhap / soCongCuaCongNhanDangNhap).toFixed(2))
        : 0;

      return {
        nhomViTri: meta.nhomViTri || '',
        tenNguyenLieu: meta.tenNguyenLieu || '',
        loaiSanPham: meta.loaiSanPham || '',
        sanLuongThucTeCongNhan: slCuaCongNhanDangNhap,
        sanLuongKhoan: khoan,
        donVi: target.donVi || meta.donVi || '',
        sanLuongThucTeTong: slThucTeTongTheoCong,
        tyLeHoanThanh: khoan > 0 ? Number((slThucTeTongTheoCong / khoan * 100).toFixed(2)) : 0,
        soCong: soCongCuaCongNhanDangNhap,
      };
    })
    .filter(r => Number(r.sanLuongThucTeCongNhan || 0) > 0)
    .sort((a, b) => {
      const aa = [a.nhomViTri, a.tenNguyenLieu, a.loaiSanPham].join(' ');
      const bb = [b.nhomViTri, b.tenNguyenLieu, b.loaiSanPham].join(' ');
      return aa.localeCompare(bb, 'vi');
    });

  const summary = rows.reduce((acc, r) => {
    acc.sanLuongThucTeCongNhan += Number(r.sanLuongThucTeCongNhan || 0);
    acc.sanLuongKhoan += Number(r.sanLuongKhoan || 0);
    acc.sanLuongThucTeTong += Number(r.sanLuongThucTeTong || 0);
    acc.soCong += Number(r.soCong || 0);
    return acc;
  }, {
    sanLuongThucTeCongNhan: 0,
    sanLuongKhoan: 0,
    sanLuongThucTeTong: 0,
    soCong: 0,
  });

  summary.soCong = Number(summary.soCong.toFixed(2));
  summary.sanLuongThucTeTong = Number(summary.sanLuongThucTeTong.toFixed(2));

  summary.tyLeHoanThanh = summary.sanLuongKhoan > 0
    ? Number((summary.sanLuongThucTeTong / summary.sanLuongKhoan * 100).toFixed(2))
    : 0;

  return {
    month: monthText,
    tenNhanVien: u.tenNhanVien,
    maNhanVien: u.maNhanVien,
    rows: rows,
    summary: summary,
    debug: {
      maNhanVienDangNhap: u.maNhanVien,
      tenNhanVienDangNhap: u.tenNhanVien,
      soDongKhoan: targetRows.length,
      soDongSanLuongDaDuyetTrongThang: approvedRows.length,
      soDongCuaCongNhanDangNhap: currentWorkerRows.length,
      ghiChuTinhMoi: 'Số giờ = tổng giờ công nhân đăng nhập. SL thực tế tổng = SL thực tế CN / số giờ của công nhân đăng nhập.',
    },
  };
}


function getLeaderTargetProduction(user, filters) {
  const u = requireLeader_(user);
  filters = filters || {};
  const monthText = norm_(filters.month) || Utilities.formatDate(now_(), CONFIG.TZ, 'yyyy-MM');

  const leaderCaSanXuat = lower_(u.caSanXuat);
  if (!leaderCaSanXuat) {
    throw new Error('Tài khoản trưởng ca chưa có caSanXuat trong sheet CongNhan. Vui lòng kiểm tra lại cột caSanXuat.');
  }

  function monthKey_(value) {
    if (!value) return '';

    if (Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime())) {
      return Utilities.formatDate(value, CONFIG.TZ, 'yyyy-MM');
    }

    const s = norm_(value);

    let m = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
    if (m) return m[1] + '-' + ('0' + m[2]).slice(-2);

    m = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
    if (m) return m[3] + '-' + ('0' + m[2]).slice(-2);

    return '';
  }

  function isApproved_(status) {
    const s = lower_(status);
    return s === lower_(CONFIG.STATUS.APPROVED) || s.indexOf('phê duyệt') >= 0 || s.indexOf('phe duyet') >= 0;
  }

  function makeKey_(r) {
    return [lower_(r.nhomViTri), lower_(r.tenNguyenLieu), lower_(r.loaiSanPham)].join('||');
  }

  function putMeta_(map, key, r) {
    if (!key || key === '||||') return;

    if (!map[key]) {
      map[key] = {
        nhomViTri: norm_(r.nhomViTri),
        tenNguyenLieu: norm_(r.tenNguyenLieu),
        loaiSanPham: norm_(r.loaiSanPham),
        donVi: norm_(r.donVi || ''),
      };
    }
  }

  // Đọc khoán. Sheet KhoanCongNhan có thể rỗng, target vẫn lấy theo dữ liệu thực tế đã duyệt.
  let targetRows = [];
  try {
    targetRows = readObjects_(CONFIG.SHEETS.KHOAN_CONG_NHAN)
      .map(r => ({
        nhomViTri: norm_(r.nhomViTri),
        tenNguyenLieu: norm_(r.tenNguyenLieu),
        loaiSanPham: norm_(r.loaiSanPham),
        sanLuongKhoan: Number(r.sanLuongKhoan || 0),
        donVi: norm_(r.donVi),
      }))
      .filter(r => r.nhomViTri && r.tenNguyenLieu && r.loaiSanPham)
      .filter(r => !u.loaiSanPham || lower_(r.loaiSanPham) === lower_(u.loaiSanPham));
  } catch (err) {
    targetRows = [];
  }

  // QUAN TRỌNG: Target trưởng ca chỉ lấy đúng caSanXuat của trưởng ca đang đăng nhập.
  // Ví dụ trưởng ca Ca A chỉ tính các dòng SanLuongSanXuat có caSanXuat = Ca A.
  const approvedRows = readObjects_(CONFIG.SHEETS.SAN_LUONG)
    .map(r => ({
      maNhanVien: norm_(r.maNhanVien),
      tenNhanVien: norm_(r.tenNhanVien),
      truongCaPhuTrach: norm_(r.truongCaPhuTrach),
      caSanXuat: norm_(r.caSanXuat),
      loaiSanPham: norm_(r.loaiSanPham),
      nhomViTri: norm_(r.nhomViTri),
      tenViTri: norm_(r.tenViTri),
      tenNguyenLieu: norm_(r.tenNguyenLieu),
      ngayLamViec: r.ngayLamViec,
      gioLamViec: Number(r.gioLamViec || 0),
      tongSanLuong: Number(r.tongSanLuong || 0),
      TrangThai: norm_(r.TrangThai),
    }))
    .filter(r => isApproved_(r.TrangThai))
    .filter(r => monthKey_(r.ngayLamViec) === monthText)
    .filter(r => lower_(r.caSanXuat) === leaderCaSanXuat)
    .filter(r => r.nhomViTri && r.tenNguyenLieu && r.loaiSanPham);

  const totalAgg = {};
  const targetMap = {};
  const rowMeta = {};
  const keySet = {};

  targetRows.forEach(t => {
    const key = makeKey_(t);
    if (!key || key === '||||') return;

    putMeta_(rowMeta, key, t);

    if (!targetMap[key]) {
      targetMap[key] = {
        sanLuongKhoan: 0,
        donVi: t.donVi,
      };
    }

    targetMap[key].sanLuongKhoan += Number(t.sanLuongKhoan || 0);
    if (t.donVi) targetMap[key].donVi = t.donVi;
  });

  approvedRows.forEach(r => {
    const key = makeKey_(r);
    if (!key || key === '||||') return;

    keySet[key] = true;
    putMeta_(rowMeta, key, r);

    if (!totalAgg[key]) {
      totalAgg[key] = { sanLuong: 0, gioLamViec: 0 };
    }

    totalAgg[key].sanLuong += Number(r.tongSanLuong || 0);
    totalAgg[key].gioLamViec += Number(r.gioLamViec || 0);
  });

  const rows = Object.keys(keySet)
    .map(key => {
      const meta = rowMeta[key] || {};
      const target = targetMap[key] || { sanLuongKhoan: 0, donVi: '' };
      const all = totalAgg[key] || { sanLuong: 0, gioLamViec: 0 };
      const khoan = Number(target.sanLuongKhoan || 0);
      const tongSanLuongTheoCa = Number(all.sanLuong || 0);

      // Số công không chia 8 nữa: lấy tổng gioLamViec của đúng caSanXuat của trưởng ca.
      const soCongTheoCa = Number(Number(all.gioLamViec || 0).toFixed(2));

      // SL thực tế tổng = tổng sản lượng của đúng caSanXuat / số công của đúng caSanXuat.
      const slThucTeTongTheoCong = soCongTheoCa > 0
        ? Number((tongSanLuongTheoCa / soCongTheoCa).toFixed(2))
        : 0;

      return {
        nhomViTri: meta.nhomViTri || '',
        tenNguyenLieu: meta.tenNguyenLieu || '',
        loaiSanPham: meta.loaiSanPham || '',
        sanLuongKhoan: khoan,
        donVi: target.donVi || meta.donVi || '',
        sanLuongThucTeTong: slThucTeTongTheoCong,
        tyLeHoanThanh: khoan > 0 ? Number((slThucTeTongTheoCong / khoan * 100).toFixed(2)) : 0,
        soCong: soCongTheoCa,
      };
    })
    .filter(r => Number(r.sanLuongThucTeTong || 0) > 0 || Number(r.soCong || 0) > 0)
    .sort((a, b) => {
      const aa = [a.nhomViTri, a.tenNguyenLieu, a.loaiSanPham].join(' ');
      const bb = [b.nhomViTri, b.tenNguyenLieu, b.loaiSanPham].join(' ');
      return aa.localeCompare(bb, 'vi');
    });

  const summary = rows.reduce((acc, r) => {
    acc.sanLuongKhoan += Number(r.sanLuongKhoan || 0);
    acc.sanLuongThucTeTong += Number(r.sanLuongThucTeTong || 0);
    acc.soCong += Number(r.soCong || 0);
    return acc;
  }, {
    sanLuongKhoan: 0,
    sanLuongThucTeTong: 0,
    soCong: 0,
  });

  summary.tyLeHoanThanh = summary.sanLuongKhoan > 0
    ? Number((summary.sanLuongThucTeTong / summary.sanLuongKhoan * 100).toFixed(2))
    : 0;

  return {
    month: monthText,
    truongCa: u.tenNhanVien,
    caSanXuat: u.caSanXuat,
    rows: rows,
    summary: summary,
    debug: {
      truongCaDangNhap: u.tenNhanVien,
      caSanXuatDangNhap: u.caSanXuat,
      soDongKhoan: targetRows.length,
      soDongSanLuongDaDuyetTrongThangTheoCaSanXuat: approvedRows.length,
      ghiChuTinhMoi: 'Trưởng ca chỉ lấy đúng caSanXuat của tài khoản đăng nhập. Số công không chia 8. SL thực tế tổng = tổng SL theo ca / số công theo ca.',
    },
  };
}

function getLeaderFilterOptions(user, monthText) {
  const rows = getLeaderMonthForms(user, monthText).filter(r => r.TrangThai === CONFIG.STATUS.APPROVED);
  const names = {};
  const groups = {};
  const positions = {};
  rows.forEach(r => {
    if (r.tenNhanVien) names[r.tenNhanVien] = true;
    if (r.nhomViTri) groups[r.nhomViTri] = true;
    if (r.tenViTri) positions[r.tenViTri] = true;
  });
  return {
    tenNhanVien: Object.keys(names).sort(),
    nhomViTri: Object.keys(groups).sort(),
    tenViTri: Object.keys(positions).sort(),
  };
}

function getWorkerMonthlyProduction(user, filters) {
  const u = requireLeader_(user);
  filters = filters || {};
  const monthText = filters.month || Utilities.formatDate(now_(), CONFIG.TZ, 'yyyy-MM');
  const tenNhanVien = lower_(filters.tenNhanVien || '');
  const nhomViTri = lower_(filters.nhomViTri || '');
  const tenViTri = lower_(filters.tenViTri || '');

  const detail = readObjects_(CONFIG.SHEETS.SAN_LUONG)
    .filter(r => lower_(r.truongCaPhuTrach) === lower_(u.tenNhanVien))
    .map(mapProductionRow_)
    .filter(r => r.TrangThai === CONFIG.STATUS.APPROVED)
    .filter(r => r.ngayLamViec.substring(0, 7) === monthText)
    .filter(r => !tenNhanVien || lower_(r.tenNhanVien) === tenNhanVien)
    .filter(r => !nhomViTri || lower_(r.nhomViTri) === nhomViTri)
    .filter(r => !tenViTri || lower_(r.tenViTri) === tenViTri);

  const agg = {};
  detail.forEach(r => {
    const key = [r.tenNhanVien, r.nhomViTri, r.tenViTri, r.tenNguyenLieu].join('||');
    if (!agg[key]) {
      agg[key] = {
        tenNhanVien: r.tenNhanVien,
        nhomViTri: r.nhomViTri,
        tenViTri: r.tenViTri,
        tenNguyenLieu: r.tenNguyenLieu,
        donViTinh: r.donViTinh,
        soDong: 0,
        tongGio: 0,
        tongSanLuong: 0,
        tongSoDien: 0,
      };
    }
    agg[key].soDong += 1;
    agg[key].tongGio += Number(r.gioLamViec || 0);
    agg[key].tongSanLuong += Number(r.tongSanLuong || 0);
    agg[key].tongSoDien += Number(r.soDien || 0);
  });

  return {
    detail: detail,
    summary: Object.keys(agg).map(k => agg[k]).sort((a, b) => a.tenNhanVien.localeCompare(b.tenNhanVien)),
  };
}
