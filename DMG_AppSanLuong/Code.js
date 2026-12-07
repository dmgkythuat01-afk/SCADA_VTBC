/*******************************************************
 * WEB APP REPORT QLSL DMG - CODE.GS
 * File HTML trong Apps Script đặt tên: index
 * Sửa SHEET_ID bên dưới trước khi deploy.
 *******************************************************/

const CONFIG = {
  SHEET_ID: '1pRIbXXy6d5nQ6BlitGaZFvjk-gcdS4AqqlJ80FMt53o',
  TIMEZONE: 'Asia/Ho_Chi_Minh',
  SHEETS: {
    ACCOUNTS: 'Accounts',
    CONG_NHAN: 'CongNhan',
    CA_SAN_XUAT: 'CaSanXuat',
    CA_LAM_VIEC: 'CaLamViec',
    SAN_LUONG: 'SanLuongSanXuat',
    KHOAN_CONG_NHAN: 'KhoanCongNhan',
    HE_SO_TINH_TIEN_KHOAN: 'HeSoTinhTienKhoan',
    TY_LE_HUONG: 'TyLeHuong',
    BANG_TINH_TIEN_KHOAN_CN: 'BangTinhTienKhoanCN',
    HE_SO_TINH_TIEN_HO_TRO: 'HeSoTinhTienHoTro',
    BANG_TINH_TIEN_HO_TRO: 'BangTinhTienHoTro',
    BAN_GIAM_DOC: 'BanGiamDoc',
    TY_LE_HUONG_SAN_LUONG_BGD: 'TyLeHuongSanLuongBGD',
    BANG_TINH_TIEN_KHOAN_BGD: 'BangTinhTienKhoanBGD',
    BANG_NHIEN_LIEU: 'BangNhienLieu',
    VI_TRI_KHOAN_NGUYEN_LIEU: 'ViTriKhoanNguyenLieu',
    NHOM_VI_TRI: 'NhomViTri'
  }
};

function doGet() {
  return HtmlService
    .createHtmlOutputFromFile('index')
    .setTitle('Report sản lượng DMG')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function getSS() {
  return SpreadsheetApp.openById(CONFIG.SHEET_ID);
}

function getSheet_(name) {
  const sheet = getSS().getSheetByName(name);
  if (!sheet) {
    throw new Error('Không tìm thấy sheet: ' + name);
  }
  return sheet;
}

function normalize_(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, '');
}

function clean_(value) {
  return String(value == null ? '' : value).trim();
}

function toNumber_(value) {
  if (value == null || value === '') return 0;
  if (typeof value === 'number') return value;
  const n = Number(String(value).replace(/,/g, '').trim());
  return isNaN(n) ? 0 : n;
}

function round_(value, digits) {
  const n = toNumber_(value);
  const d = digits == null ? 2 : digits;
  const p = Math.pow(10, d);
  return Math.round((n + Number.EPSILON) * p) / p;
}

function parseDate_(value) {
  if (!value) return null;
  if (Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value)) {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
  }
  if (typeof value === 'number') {
    const ms = Math.round((value - 25569) * 86400 * 1000);
    const d = new Date(ms);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  const text = String(value).trim();
  const m = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  const d = new Date(text);
  if (!isNaN(d)) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  return null;
}

function formatDate_(value) {
  const d = parseDate_(value);
  if (!d) return '';
  return Utilities.formatDate(d, CONFIG.TIMEZONE, 'yyyy-MM-dd');
}

function formatDateTime_(value) {
  if (!value) return '';
  let d = value;
  if (typeof value === 'number') {
    d = new Date(Math.round((value - 25569) * 86400 * 1000));
  }
  if (!(Object.prototype.toString.call(d) === '[object Date]') || isNaN(d)) {
    d = new Date(value);
  }
  if (isNaN(d)) return clean_(value);
  return Utilities.formatDate(d, CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
}

function isDateInRange_(dateValue, fromText, toText) {
  const d = parseDate_(dateValue);
  if (!d) return false;
  const from = parseDate_(fromText);
  const to = parseDate_(toText);
  if (from && d < from) return false;
  if (to && d > to) return false;
  return true;
}

function getTable_(sheetName) {
  const sheet = getSheet_(sheetName);
  const values = sheet.getDataRange().getValues();
  if (!values.length) return { sheet, headers: [], rows: [], headerMap: {} };

  const headers = values[0].map(clean_);
  const headerMap = {};
  headers.forEach((h, i) => headerMap[normalize_(h)] = i);

  const rows = [];
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    const hasData = row.some(v => clean_(v) !== '');
    if (!hasData) continue;

    const obj = { _rowNumber: r + 1 };
    headers.forEach((h, i) => obj[h] = row[i]);
    rows.push(obj);
  }

  return { sheet, headers, rows, headerMap };
}

function getColIndex_(headerMap, name) {
  const idx = headerMap[normalize_(name)];
  if (idx === undefined) {
    throw new Error('Không tìm thấy cột: ' + name);
  }
  return idx;
}

function makeKey_() {
  return Array.prototype.slice.call(arguments)
    .map(v => normalize_(v))
    .join('|');
}

function getRowValue_(row, names) {
  const keys = Object.keys(row || {});
  for (let i = 0; i < names.length; i++) {
    const target = normalize_(names[i]);
    const found = keys.find(k => normalize_(k) === target);
    if (found !== undefined) return row[found];
  }
  return '';
}

function percentFactor_(value) {
  return toNumber_(value) / 100;
}

function isYesKhoan_(value) {
  const v = normalize_(value);
  if (!v) return true;
  return !(v === 'khong' || v === 'no' || v === 'false' || v === '0');
}

function isExcludedKhoanNhienLieuWorker_(maNhanVien) {
  const ma = normalize_(maNhanVien);

  return ma === normalize_('DMGVP-309') ||
         ma === normalize_('DMGVP-375');
}

function isLeaderBGDRole_(roleBGD) {
  const r = normalize_(roleBGD);
  return r === normalize_('Trưởng ca TT') ||
    r === normalize_('Trưởng ca SPK') ||
    r === normalize_('Trưởng ca VG');
}

function getAllowedProductByBGDRole_(roleBGD) {
  const r = normalize_(roleBGD);
  if (r === normalize_('Trưởng ca TT')) return 'Thủy tinh';
  if (r === normalize_('Trưởng ca SPK')) return 'Speckle';
  if (r === normalize_('Trưởng ca VG')) return 'Tẩy rửa gia dụng';
  return '';
}

function requireReportUser_(user) {
  if (!user || !user.username) {
    throw new Error('Bạn chưa đăng nhập.');
  }
  const role = normalize_(user.role);
  if (role !== 'admin' && role !== 'report') {
    throw new Error('Tài khoản không có quyền xem report.');
  }
  return user;
}

function loginReport(username, password) {
  const table = getTable_(CONFIG.SHEETS.ACCOUNTS);
  const u = clean_(username);
  const p = clean_(password);

  if (!u || !p) {
    return { ok: false, message: 'Vui lòng nhập tên đăng nhập và mật khẩu.' };
  }

  const found = table.rows.find(row => {
    return clean_(row.tenDangNhap) === u && clean_(row.MatKhau) === p;
  });

  if (!found) {
    return { ok: false, message: 'Tên đăng nhập hoặc mật khẩu không đúng.' };
  }

  const role = clean_(found.Role);
  const roleNorm = normalize_(role);
  if (roleNorm !== 'admin' && roleNorm !== 'report') {
    return { ok: false, message: 'Tài khoản không có quyền vào trang report.' };
  }

  return {
    ok: true,
    user: {
      username: clean_(found.tenDangNhap),
      role: role
    }
  };
}

function getReportOptions(user) {
  requireReportUser_(user);

  const caSet = new Set();
  getTable_(CONFIG.SHEETS.CA_SAN_XUAT).rows.forEach(row => {
    const ca = clean_(row.caSanXuat);
    if (ca) caSet.add(ca);
  });
  getTable_(CONFIG.SHEETS.CONG_NHAN).rows.forEach(row => {
    const ca = clean_(row.caSanXuat);
    if (ca) caSet.add(ca);
  });

  const caLamSet = new Set();
  getTable_(CONFIG.SHEETS.CA_LAM_VIEC).rows.forEach(row => {
    const v = clean_(row[Object.keys(row).find(k => normalize_(k) === 'calamviec') || 'caLamViec']);
    if (v) caLamSet.add(v);
  });

  const today = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd');
  const d = new Date();
  const first = Utilities.formatDate(new Date(d.getFullYear(), d.getMonth(), 1), CONFIG.TIMEZONE, 'yyyy-MM-dd');

  return {
    caSanXuatList: Array.from(caSet).sort(),
    caLamViecList: Array.from(caLamSet),
    statusList: ['Đã tạo', 'Đã phê duyệt', 'Đã hủy'],
    defaultFromDate: first,
    defaultToDate: today
  };
}

function getProductionRows(user, filters) {
  requireReportUser_(user);
  filters = filters || {};

  const caSanXuat = clean_(filters.caSanXuat);
  const fromDate = clean_(filters.fromDate);
  const toDate = clean_(filters.toDate);
  const status = clean_(filters.status || filters.TrangThai);

  const rows = getTable_(CONFIG.SHEETS.SAN_LUONG).rows
    .filter(row => {
      if (caSanXuat && clean_(row.caSanXuat) !== caSanXuat) return false;
      if (status && clean_(row.TrangThai) !== status) return false;
      return isDateInRange_(row.ngayLamViec, fromDate, toDate);
    })
    .map(row => ({
      rowNumber: row._rowNumber,
      IDPhieuSanLuong: clean_(row.IDPhieuSanLuong),
      maNhanVien: clean_(row.maNhanVien),
      tenNhanVien: clean_(row.tenNhanVien),
      truongCaPhuTrach: clean_(row.truongCaPhuTrach),
      caSanXuat: clean_(row.caSanXuat),
      loaiSanPham: clean_(row.loaiSanPham),
      nhomViTri: clean_(row.nhomViTri),
      tenViTri: clean_(row.tenViTri),
      tenNguyenLieu: clean_(row.tenNguyenLieu),
      ngayLamViec: formatDate_(row.ngayLamViec),
      caLamViec: clean_(row.caLamViec),
      gioLamViec: toNumber_(row.gioLamViec),
      tongSanLuong: toNumber_(row.tongSanLuong),
      sanLuongHatDat: toNumber_(row.sanLuongHatDat),
      sanLuongHatTho: toNumber_(row.sanLuongHatTho),
      sanLuongHatMin: toNumber_(row.sanLuongHatMin),
      soDien: toNumber_(row.soDien),
      trangThaiHoatDong: clean_(row.trangThaiHoatDong),
      thoiGianTao: formatDateTime_(row.thoiGianTao),
      TrangThai: clean_(row.TrangThai),
      nguoiPheDuyet: clean_(row.nguoiPheDuyet),
      thoiGianDuyet: formatDateTime_(row.thoiGianDuyet)
    }));

  // Sắp xếp theo từng công nhân để không bị A, A, B, A, A, B.
  // Trong mỗi công nhân: ngày mới trước, rồi theo dòng mới trước.
  rows.sort((a, b) => {
    const byMa = a.maNhanVien.localeCompare(b.maNhanVien, 'vi', { numeric: true, sensitivity: 'base' });
    if (byMa !== 0) return byMa;

    const byTen = a.tenNhanVien.localeCompare(b.tenNhanVien, 'vi', { numeric: true, sensitivity: 'base' });
    if (byTen !== 0) return byTen;

    if (a.ngayLamViec < b.ngayLamViec) return 1;
    if (a.ngayLamViec > b.ngayLamViec) return -1;

    const byNhom = a.nhomViTri.localeCompare(b.nhomViTri, 'vi', { numeric: true, sensitivity: 'base' });
    if (byNhom !== 0) return byNhom;

    const byNguyenLieu = a.tenNguyenLieu.localeCompare(b.tenNguyenLieu, 'vi', { numeric: true, sensitivity: 'base' });
    if (byNguyenLieu !== 0) return byNguyenLieu;

    return b.rowNumber - a.rowNumber;
  });

  return {
    ok: true,
    rows: rows,
    totalRows: rows.length,
    totalSanLuong: round_(rows.reduce((s, r) => s + r.tongSanLuong, 0), 3),
    totalHours: round_(rows.reduce((s, r) => s + r.gioLamViec, 0), 3)
  };
}

function updateProductionRow(user, rowNumber, data) {
  requireReportUser_(user);

  rowNumber = Number(rowNumber);
  if (!rowNumber || rowNumber < 2) {
    throw new Error('Dòng cần sửa không hợp lệ.');
  }

  data = data || {};
  const table = getTable_(CONFIG.SHEETS.SAN_LUONG);
  const sheet = table.sheet;
  const maxRow = sheet.getLastRow();

  if (rowNumber > maxRow) {
    throw new Error('Dòng cần sửa không còn tồn tại.');
  }

  const editableCols = [
    'caSanXuat', 'loaiSanPham', 'nhomViTri', 'tenViTri', 'tenNguyenLieu',
    'ngayLamViec', 'caLamViec', 'gioLamViec', 'tongSanLuong',
    'sanLuongHatDat', 'sanLuongHatTho', 'sanLuongHatMin', 'soDien',
    'trangThaiHoatDong', 'TrangThai'
  ];

  editableCols.forEach(col => {
    if (Object.prototype.hasOwnProperty.call(data, col)) {
      const idx = getColIndex_(table.headerMap, col);
      let value = data[col];

      if (col === 'ngayLamViec') {
        value = parseDate_(value) || value;
      }

      if ([
        'gioLamViec', 'tongSanLuong', 'sanLuongHatDat',
        'sanLuongHatTho', 'sanLuongHatMin', 'soDien'
      ].indexOf(col) >= 0) {
        value = toNumber_(value);
      }

      sheet.getRange(rowNumber, idx + 1).setValue(value);
    }
  });

  return { ok: true, message: 'Đã cập nhật phiếu sản lượng.' };
}

function deleteProductionRow(user, rowNumber) {
  requireReportUser_(user);

  rowNumber = Number(rowNumber);
  if (!rowNumber || rowNumber < 2) {
    throw new Error('Dòng cần xóa không hợp lệ.');
  }

  const sheet = getSheet_(CONFIG.SHEETS.SAN_LUONG);
  if (rowNumber > sheet.getLastRow()) {
    throw new Error('Dòng cần xóa không còn tồn tại.');
  }

  sheet.deleteRow(rowNumber);
  return { ok: true, message: 'Đã xóa dòng phiếu sản lượng.' };
}

function getKhoanMoneyRows(user, filters) {
  requireReportUser_(user);
  filters = filters || {};

  const caSanXuat = clean_(filters.caSanXuat);
  const fromDate = clean_(filters.fromDate);
  const toDate = clean_(filters.toDate);

  // 1 = Tính bình thường, 2 = Tính trung bình
  const phuongPhapTinh =
    String(filters.phuongPhapTinh || '1') === '2' ? '2' : '1';

  const khoanMap = buildKhoanCongNhanMap_();
  const heSoMap = buildHeSoKhoanMap_();
  const tyLeMap = buildTyLeHuongMap_();
  const workerMap = buildCongNhanMap_();

  const grouped = {};
  const sanLuongRows = getTable_(CONFIG.SHEETS.SAN_LUONG).rows;

  sanLuongRows.forEach(row => {
    if (normalize_(row.TrangThai) !== normalize_('Đã phê duyệt')) return;
    if (!isDateInRange_(row.ngayLamViec, fromDate, toDate)) return;

    const ma = clean_(row.maNhanVien);
    const ten = clean_(row.tenNhanVien);
    const nhom = clean_(row.nhomViTri);
    const tenViTri = clean_(row.tenViTri);
    const nl = clean_(row.tenNguyenLieu);
    const loai = clean_(row.loaiSanPham);
    const ca = clean_(row.caSanXuat);

    const key = makeKey_(ca, ma, nhom, tenViTri, nl, loai);

    if (!grouped[key]) {
      grouped[key] = {
        caSanXuat: ca,
        maNhanVien: ma,
        tenNhanVien: ten,
        nhomViTri: nhom,
        tenViTri: tenViTri,
        tenNguyenLieu: nl,
        loaiSanPham: loai,
        tongSanLuong: 0,
        soGio: 0
      };
    }

    grouped[key].tongSanLuong += toNumber_(row.tongSanLuong);
    grouped[key].soGio += toNumber_(row.gioLamViec);
  });

  // ======================================================
  // BƯỚC 1: TÍNH DỮ LIỆU CƠ SỞ THEO CÔNG THỨC BÌNH THƯỜNG
  // ======================================================
  const rows = Object.keys(grouped).map(key => {
    const g = grouped[key];

    const worker =
      workerMap[normalize_(g.maNhanVien)] || {};

    const heSo =
      heSoMap[normalize_(g.maNhanVien)] || {};

    const khoan =
      khoanMap[
        makeKey_(
          g.nhomViTri,
          g.tenNguyenLieu,
          g.loaiSanPham
        )
      ] || {};

    // Lấy role gốc của công nhân
    const role = clean_(worker.role) || 'Công nhân';

    // Mặc định giữ nguyên cách tính tỷ lệ hưởng
    let tyLe = tyLeMap[
      makeKey_(role, g.nhomViTri)
    ] || 0;

    // Riêng ca Viên giặt:
    // Công nhân từ bộ phận khác sang làm cũng được xét
    // tỷ lệ hưởng theo role "Công nhân".
    if (
      normalize_(g.caSanXuat) === normalize_('Viên giặt') &&
      toNumber_(tyLe) === 0
    ) {
      tyLe = tyLeMap[
        makeKey_('Công nhân', g.nhomViTri)
      ] || 0;
    }

    const sanLuongKhoan =
      toNumber_(khoan.sanLuongKhoan);

    const tongSanLuong =
      round_(g.tongSanLuong, 3);

    const soGio =
      round_(g.soGio, 3);

    const sanKhoanLuongThucTe =
      soGio > 0
        ? round_(tongSanLuong / soGio, 3)
        : 0;

    const decimalVuot =
      sanLuongKhoan > 0
        ? (sanKhoanLuongThucTe - sanLuongKhoan) / sanLuongKhoan
        : 0;

    const phanTramVuotKhoan =
      round_(decimalVuot * 100, 3);

    const heSoLuongToiThieuVung =
      toNumber_(heSo.heSoLuongToiThieuVung);

    const heSoLuongCoBan =
      toNumber_(heSo.heSoLuongCoBan);

    const heSoLuongKhoan =
      toNumber_(heSo.heSoLuongKhoan);

    const tyLeHuongFactor =
      toNumber_(tyLe) / 100;

    return {
      caSanXuat: g.caSanXuat,
      maNhanVien: g.maNhanVien,
      tenNhanVien: g.tenNhanVien,
      nhomViTri: g.nhomViTri,
      tenViTri: g.tenViTri,
      tenNguyenLieu: g.tenNguyenLieu,
      loaiSanPham: g.loaiSanPham,

      sanLuongKhoan:
        round_(sanLuongKhoan, 3),

      sanKhoanLuongThucTe:
        sanKhoanLuongThucTe,

      heSoLuongToiThieuVung:
        heSoLuongToiThieuVung,

      heSoLuongCoBan:
        heSoLuongCoBan,

      heSoLuongKhoan:
        heSoLuongKhoan,

      tyLeHuong:
        toNumber_(tyLe),

      phanTramVuotKhoan:
        phanTramVuotKhoan,

      tongSanLuong:
        tongSanLuong,

      soGio:
        soGio,

      // Lưu hệ số để bước sau tính tiền
      _tyLeHuongFactor:
        tyLeHuongFactor,

      tienVuotKhoan: 0
    };
  });

  // ======================================================
  // BƯỚC 2: HÀM TÍNH TRUNG BÌNH % VƯỢT KHOÁN
  // CỦA CÁC NHÓM VỊ TRÍ NGUỒN
  // ======================================================
  function getAverageVuotKhoan_(caSanXuat, danhSachNhom) {
    const sourceRows = rows.filter(r => {

      // Chỉ lấy cùng ca sản xuất với dòng đang tính
      if (
        normalize_(r.caSanXuat) !==
        normalize_(caSanXuat)
      ) {
        return false;
      }

      return danhSachNhom.some(nhom =>
        normalize_(r.nhomViTri) ===
        normalize_(nhom)
      );
    });

    if (!sourceRows.length) {
      return 0;
    }

    const tong = sourceRows.reduce(
      (sum, r) =>
        sum + toNumber_(r.phanTramVuotKhoan),
      0
    );

    return round_(
      tong / sourceRows.length,
      3
    );
  }

  // ======================================================
  // BƯỚC 3: GHI ĐÈ % VƯỢT KHOÁN CHO CÁC VỊ TRÍ ĐẶC BIỆT
  // ======================================================
  rows.forEach(r => {

    const nhom =
      normalize_(r.nhomViTri);

    const nguyenLieu =
      normalize_(r.tenNguyenLieu);

    // Nồi hơi: áp dụng cho Than cục 5 và Than cám
    // Các vị trí khác: chỉ áp dụng cho Than cục 5

    const laNoiHoi =
      nhom === normalize_('Nồi hơi');

    const laThanCuc =
      nguyenLieu === normalize_('Than cục 5');

    const laThanCam =
      nguyenLieu === normalize_('Than cám');

    if (
      !laThanCuc &&
      !(laNoiHoi && laThanCam)
    ) {
      return;
    }

    // ------------------------------------------
    // Trạm than 1
    // = TB % vượt khoán của Lò nung 1
    // ------------------------------------------
    if (
      nhom === normalize_('Trạm than 1')
    ) {
      r.phanTramVuotKhoan =
        getAverageVuotKhoan_(
          r.caSanXuat,
          ['Lò nung 1']
        );

      return;
    }

    // ------------------------------------------
    // Trạm than 2
    // = TB Lò nung 2 + 3 + 4
    // ------------------------------------------
    if (
      nhom === normalize_('Trạm than 2')
    ) {
      r.phanTramVuotKhoan =
        getAverageVuotKhoan_(
          r.caSanXuat,
          [
            'Lò nung 2',
            'Lò nung 3',
            'Lò nung 4'
          ]
        );

      return;
    }

    // ------------------------------------------
    // Trạm than 3
    // = TB Lò nung 2 + 3 + 4
    // ------------------------------------------
    if (
      nhom === normalize_('Trạm than 3')
    ) {
      r.phanTramVuotKhoan =
        getAverageVuotKhoan_(
          r.caSanXuat,
          [
            'Lò nung 2',
            'Lò nung 3',
            'Lò nung 4'
          ]
        );

      return;
    }

    // ------------------------------------------
    // Nồi hơi
    // = TB % vượt khoán của Hóa lỏng
    // ------------------------------------------
    if (
      nhom === normalize_('Nồi hơi')
    ) {
      r.phanTramVuotKhoan =
        getAverageVuotKhoan_(
          r.caSanXuat,
          ['Hóa lỏng']
        );

      return;
    }

  });

  // ======================================================
  // PHƯƠNG PHÁP 2 - TRUNG BÌNH 3 VỊ TRÍ VIM
  // Chỉ áp dụng cho ca Viên giặt
  // ======================================================
  if (phuongPhapTinh === '2') {

    const baViTriVIM = [
      ['Tạo viên', 'TV Viên treo bồn cầu VIM'],
      ['Lắp vỉ', 'Lắp vỉ VIM'],
      ['Ép màng in', 'Ép màng in VIM']
    ];

    const laViTriVIM = r =>
      baViTriVIM.some(([nhom, ten]) =>
        normalize_(r.nhomViTri) === normalize_(nhom) &&
        normalize_(r.tenViTri) === normalize_(ten)
      );

    const rowsVienGiat = rows.filter(r =>
      normalize_(r.caSanXuat) === normalize_('Viên giặt')
    );

    if (rowsVienGiat.length > 0) {

      const tyLeBaViTri = baViTriVIM.map(([nhom, ten]) => {

        const ds = rowsVienGiat.filter(r =>
          normalize_(r.nhomViTri) === normalize_(nhom) &&
          normalize_(r.tenViTri) === normalize_(ten)
        );

        // Gộp toàn bộ sản lượng và giờ khoán của
        // tất cả công nhân thuộc cùng vị trí.
        const tongSL = ds.reduce(
          (s, r) => s + toNumber_(r.tongSanLuong), 0
        );

        const tongSLKhoan = ds.reduce(
          (s, r) =>
            s +
            toNumber_(r.sanLuongKhoan) *
            toNumber_(r.soGio),
          0
        );

        return {
          nhom: nhom,
          ten: ten,
          hopLe: ds.length > 0 && tongSLKhoan > 0,
          phanTram: tongSLKhoan > 0
            ? (tongSL / tongSLKhoan - 1) * 100
            : 0
        };
      });

      const viTriThieu = tyLeBaViTri.filter(x => !x.hopLe);

      if (viTriThieu.length > 0) {
        throw new Error(
          'Không đủ dữ liệu để tính trung bình 3 vị trí VIM: ' +
          viTriThieu.map(x => x.ten).join(', ') +
          '. Vui lòng kiểm tra sản lượng, giờ làm và khoán.'
        );
      }

      const trungBinhVIM = round_(
        tyLeBaViTri.reduce((s, x) => s + x.phanTram, 0) / 3,
        3
      );

      // Áp dụng tỷ lệ trung bình VIM cho các vị trí
      // thuộc hoạt động Viên giặt, không phụ thuộc
      // ca thường trực của công nhân.

      rows.forEach(r => {

        // Ba vị trí nguồn giữ nguyên tỷ lệ riêng
        if (laViTriVIM(r)) return;

        // Dòng phát sinh tại ca Viên giặt
        const laCaVienGiat =
          normalize_(r.caSanXuat) === normalize_('Viên giặt');

        // Dòng thuộc nhóm sản phẩm Viên giặt,
        // kể cả khi được ghi nhận dưới ca khác.
        const laSanPhamVienGiat =
          normalize_(r.loaiSanPham) === normalize_('Tẩy rửa gia dụng');

        if (!laCaVienGiat && !laSanPhamVienGiat) return;

        r.phanTramVuotKhoan = trungBinhVIM;

      });
    }
  }

  // ======================================================
  // BƯỚC 4: TÍNH TIỀN SAU KHI ĐÃ XÁC ĐỊNH % VƯỢT KHOÁN
  // ======================================================
  rows.forEach(r => {

    const decimalVuot =
      toNumber_(r.phanTramVuotKhoan) / 100;

    // Quy đổi số công:
    // Tạo hạt sấy: 1 công = 12 giờ
    // Các nhóm vị trí khác: 1 công = 8 giờ
    const soGioMotCong =
      normalize_(r.nhomViTri) === normalize_('Tạo hạt sấy')
        ? 12
        : 8;

    const soCongTinhTien =
      r.soGio > 0
        ? r.soGio / soGioMotCong
        : 0;

    r.soGioMotCong = soGioMotCong;
    r.soCongTinhTien = round_(soCongTinhTien, 3);

    r.tienVuotKhoan = round_(
      (
        (
          r.heSoLuongToiThieuVung
          * r.heSoLuongCoBan
          * r.heSoLuongKhoan
        ) / 26
      )
      * decimalVuot
      * soCongTinhTien
      * r._tyLeHuongFactor,
      0
    );

    delete r._tyLeHuongFactor;
  });

  // Sắp xếp theo mã/tên công nhân trước để các dòng của cùng 1 công nhân đứng liền nhau.
  rows.sort((a, b) => {
    const byMa = a.maNhanVien.localeCompare(b.maNhanVien, 'vi', { numeric: true, sensitivity: 'base' });
    if (byMa !== 0) return byMa;

    const byTen = a.tenNhanVien.localeCompare(b.tenNhanVien, 'vi', { numeric: true, sensitivity: 'base' });
    if (byTen !== 0) return byTen;

    const byNhom = a.nhomViTri.localeCompare(b.nhomViTri, 'vi', { numeric: true, sensitivity: 'base' });
    if (byNhom !== 0) return byNhom;

    return a.tenNguyenLieu.localeCompare(b.tenNguyenLieu, 'vi', { numeric: true, sensitivity: 'base' });
  });

  // Lọc theo ca thường trực trong sheet CongNhan.
  // Không dùng caSanXuat của log để xác định ca của công nhân.
  const filteredRows = rows.filter(r => {
    const worker = workerMap[normalize_(r.maNhanVien)];

    if (!worker) return false;

    const caThuongTruc = clean_(worker.caSanXuat);

    return !caSanXuat ||
      normalize_(caThuongTruc) === normalize_(caSanXuat);
  });

  return {
    ok: true,
    rows: filteredRows,
    totalRows: filteredRows.length,
    totalSanLuong: round_(
      filteredRows.reduce((s, r) => s + r.tongSanLuong, 0), 3
    ),
    totalHours: round_(
      filteredRows.reduce((s, r) => s + r.soGio, 0), 3
    ),
    totalMoney: round_(
      filteredRows.reduce((s, r) => s + r.tienVuotKhoan, 0), 0
    )
  };
}


function getSupportMoneyRows(user, filters) {
  requireReportUser_(user);
  filters = filters || {};

  const caSanXuat = clean_(filters.caSanXuat);
  const fromDate = clean_(filters.fromDate);
  const toDate = clean_(filters.toDate);
  const heSoHoTro = buildHeSoHoTroMap_();

  const grouped = {};
  const sanLuongRows = getTable_(CONFIG.SHEETS.SAN_LUONG).rows;

  sanLuongRows.forEach(row => {
    // Chỉ tính phiếu đã phê duyệt
    if (normalize_(row.TrangThai) !== normalize_('Đã phê duyệt')) return;
    if (caSanXuat && clean_(row.caSanXuat) !== caSanXuat) return;
    if (!isDateInRange_(row.ngayLamViec, fromDate, toDate)) return;

    const nhomViTri = clean_(row.nhomViTri);
    const tenViTri = clean_(row.tenViTri);
    const tenNguyenLieu = clean_(row.tenNguyenLieu);

    // LOẠI TRỪ TIỀN HỖ TRỢ VS CÔNG NGHIỆP
    // Chỉ cần tên vị trí HOẶC tên nguyên liệu là VS công nghiệp
    // thì không được hưởng tiền hỗ trợ.

    if (
      normalize_(tenViTri) === normalize_('VS công nghiệp') ||
      normalize_(tenNguyenLieu) === normalize_('VS công nghiệp')
    ) {
      return;
    }

    const ma = clean_(row.maNhanVien);
    const ten = clean_(row.tenNhanVien);
    const ca = clean_(row.caSanXuat);
    const ngay = formatDate_(row.ngayLamViec);

    const heSo =
      heSoHoTro.byNhomTen[makeKey_(nhomViTri, tenViTri)] ||
      heSoHoTro.byTen[normalize_(tenViTri)] ||
      null;

    if (!heSo) return;

    const loaiTinh = clean_(heSo.loaiTinh) || 'Số giờ';
    const loaiTinhNorm = normalize_(loaiTinh);
    const isSoLuong = loaiTinhNorm.indexOf('soluong') >= 0;
    const isSoNgay = loaiTinhNorm.indexOf('songay') >= 0;

    // Số ngày tính theo nhomViTri, không theo tenViTri.
    // Nếu trong cùng 1 ngày công nhân log nhiều dòng trong cùng nhomViTri thì vẫn tính 1 ngày.
    const groupKey = isSoNgay
      ? makeKey_(ca, ma, nhomViTri, '__SO_NGAY__')
      : makeKey_(ca, ma, nhomViTri, tenViTri);

    if (!grouped[groupKey]) {
      grouped[groupKey] = {
        caSanXuat: ca,
        maNhanVien: ma,
        tenNhanVien: ten,
        nhomViTri: nhomViTri,
        tenViTri: isSoNgay ? 'Theo nhóm vị trí' : tenViTri,
        loaiTinh: loaiTinh,
        donGiaHoTro: toNumber_(heSo.tienHoTro),
        soGio: 0,
        sanLuong: 0,
        ngaySet: {}
      };
    }

    if (isSoLuong) {
      grouped[groupKey].sanLuong += toNumber_(row.tongSanLuong);
    } else if (isSoNgay) {
      if (ngay) grouped[groupKey].ngaySet[ngay] = true;
    } else {
      grouped[groupKey].soGio += toNumber_(row.gioLamViec);
    }
  });

  const rows = Object.keys(grouped).map(key => {
    const g = grouped[key];
    const loaiTinhNorm = normalize_(g.loaiTinh);
    const isSoLuong = loaiTinhNorm.indexOf('soluong') >= 0;
    const isSoNgay = loaiTinhNorm.indexOf('songay') >= 0;

    const donGia = toNumber_(g.donGiaHoTro);
    const soGio = round_(g.soGio, 3);
    const sanLuong = round_(g.sanLuong, 3);
    const soNgay = Object.keys(g.ngaySet || {}).length;

    let tienHoTro = 0;

    if (isSoLuong) {
      // Số lượng: Tổng sản lượng theo nhomViTri + tenViTri x đơn giá
      tienHoTro = round_(sanLuong * donGia, 0);
    } else if (isSoNgay) {
      // Số ngày: Đếm ngày theo nhomViTri x đơn giá
      tienHoTro = round_(soNgay * donGia, 0);
    } else {
      // Số giờ: Tổng giờ theo nhomViTri + tenViTri / 8 x đơn giá
      tienHoTro = round_((soGio / 8) * donGia, 0);
    }

    return {
      caSanXuat: g.caSanXuat,
      maNhanVien: g.maNhanVien,
      tenNhanVien: g.tenNhanVien,
      nhomViTri: g.nhomViTri,
      tenViTri: g.tenViTri,
      loaiTinh: g.loaiTinh,
      donGiaHoTro: donGia,
      soGio: soGio,
      soNgay: soNgay,
      sanLuong: sanLuong,
      tienHoTro: tienHoTro
    };
  });

  rows.sort((a, b) => {
    const byMa = a.maNhanVien.localeCompare(b.maNhanVien, 'vi', { numeric: true, sensitivity: 'base' });
    if (byMa !== 0) return byMa;

    const byTen = a.tenNhanVien.localeCompare(b.tenNhanVien, 'vi', { numeric: true, sensitivity: 'base' });
    if (byTen !== 0) return byTen;

    const byNhom = a.nhomViTri.localeCompare(b.nhomViTri, 'vi', { numeric: true, sensitivity: 'base' });
    if (byNhom !== 0) return byNhom;

    return a.tenViTri.localeCompare(b.tenViTri, 'vi', { numeric: true, sensitivity: 'base' });
  });

  return {
    ok: true,
    rows: rows,
    totalRows: rows.length,
    totalSanLuong: round_(rows.reduce((s, r) => s + r.sanLuong, 0), 3),
    totalHours: round_(rows.reduce((s, r) => s + r.soGio, 0), 3),
    totalMoney: round_(rows.reduce((s, r) => s + r.tienHoTro, 0), 0)
  };
}

function getWorkerTotalMoneyRows(user, filters) {
  requireReportUser_(user);
  filters = filters || {};

  const caFilter = clean_(filters.caSanXuat);
  const workerMap = buildCongNhanMap_();

  // Khoán sản lượng dùng phương pháp 1 hoặc 2.
  // Lấy đủ dữ liệu trước khi lọc theo ca thường trực.
  const khoan = getKhoanMoneyRows(user, {
    ...filters,
    caSanXuat: ''
  }).rows || [];

  // Tiền hỗ trợ và nhiên liệu vẫn tính theo công thức cũ.
  const support = getSupportMoneyRows(user, {
    ...filters,
    caSanXuat: ''
  }).rows || [];

  const nhienLieu =
    getNhienLieuCongNhanMoneyRowsForTotal_(user, {
      ...filters,
      caSanXuat: ''
    }).rows || [];

  const map = {};

  function getCaThuongTruc_(maNhanVien) {
    const worker = workerMap[normalize_(maNhanVien)];
    return worker ? clean_(worker.caSanXuat) : '';
  }

  function thuocCaDangChon_(maNhanVien) {
    const caThuongTruc = getCaThuongTruc_(maNhanVien);

    if (!caThuongTruc) return false;

    return !caFilter ||
      normalize_(caThuongTruc) === normalize_(caFilter);
  }

  function ensureRow_(ca, maNhanVien, tenNhanVien) {
    const key = makeKey_(ca, maNhanVien);
    if (!map[key]) {
      map[key] = {
        caSanXuat: ca,
        maNhanVien: clean_(maNhanVien),
        tenNhanVien: clean_(tenNhanVien),
        tienVuotKhoan: 0,
        tienHoTro: 0,
        tienVuotKhoanNL: 0,
        tongTien: 0
      };
    }
    return map[key];
  }

  khoan.forEach(row => {
    if (!thuocCaDangChon_(row.maNhanVien)) return;

    const ca = getCaThuongTruc_(row.maNhanVien);
    const item = ensureRow_(ca, row.maNhanVien, row.tenNhanVien);

    item.tienVuotKhoan += toNumber_(row.tienVuotKhoan);
  });

  support.forEach(row => {
    if (!thuocCaDangChon_(row.maNhanVien)) return;

    const ca = getCaThuongTruc_(row.maNhanVien);
    const item = ensureRow_(ca, row.maNhanVien, row.tenNhanVien);

    item.tienHoTro += toNumber_(row.tienHoTro);
  });

  nhienLieu.forEach(row => {
    if (!thuocCaDangChon_(row.maNhanVien)) return;

    const ca = getCaThuongTruc_(row.maNhanVien);
    const item = ensureRow_(ca, row.maNhanVien, row.tenNhanVien);

    item.tienVuotKhoanNL += toNumber_(row.tienKhoanNLRaw);
  });
  const rows = Object.keys(map).map(key => {
    const r = map[key];
    r.tienVuotKhoan = round_(r.tienVuotKhoan, 0);
    r.tienHoTro = round_(r.tienHoTro, 0);
    r.tienVuotKhoanNL = round_(r.tienVuotKhoanNL, 0);
    r.tongTien = round_(r.tienVuotKhoan + r.tienHoTro + r.tienVuotKhoanNL, 0);
    return r;
  });

  rows.sort((a, b) => {
    const byMa = a.maNhanVien.localeCompare(b.maNhanVien, 'vi', { numeric: true, sensitivity: 'base' });
    if (byMa !== 0) return byMa;
    return a.tenNhanVien.localeCompare(b.tenNhanVien, 'vi', { numeric: true, sensitivity: 'base' });
  });

  return {
    ok: true,
    rows: rows,
    totalRows: rows.length,
    totalVuotKhoan: round_(rows.reduce((s, r) => s + r.tienVuotKhoan, 0), 0),
    totalHoTro: round_(rows.reduce((s, r) => s + r.tienHoTro, 0), 0),
    totalVuotKhoanNL: round_(rows.reduce((s, r) => s + r.tienVuotKhoanNL, 0), 0),
    totalMoney: round_(rows.reduce((s, r) => s + r.tongTien, 0), 0)
  };
}

function getNhienLieuCongNhanMoneyRowsForTotal_(user, filters) {
  requireReportUser_(user);
  filters = filters || {};

  const fromDate =
    clean_(filters.fromDate);

  const toDate =
    clean_(filters.toDate);

  const nhomKhoanMap =
    buildNhomViTriKhoanNhienLieuMap_();

  const phanTramMap =
    buildPhanTramKhoanNhienLieuCongNhanMap_();

  const sanLuongRows =
    getTable_(CONFIG.SHEETS.SAN_LUONG).rows;

  const groupHours = {};
  const workerGroups = {};

  sanLuongRows.forEach(row => {

    if (
      normalize_(row.TrangThai) !==
      normalize_('Đã phê duyệt')
    ) return;

    if (
      !isDateInRange_(
        row.ngayLamViec,
        fromDate,
        toDate
      )
    ) return;

    const ngay =
      parseDate_(row.ngayLamViec);

    if (!ngay) return;

    const nam =
      ngay.getFullYear();

    const thang =
      ngay.getMonth() + 1;

    const ca =
      clean_(row.caSanXuat);

    const ma =
      clean_(row.maNhanVien);

    if (
      isExcludedKhoanNhienLieuWorker_(ma)
    ) return;

    const ten =
      clean_(row.tenNhanVien);

    const nhomViTri =
      clean_(row.nhomViTri);

    const tenViTri =
      clean_(row.tenViTri);

    const gio =
      toNumber_(row.gioLamViec);

    if (!ma || !gio) return;

    const nhomViTriKhoanNguyenLieu =
      nhomKhoanMap.byNhomTen[
        makeKey_(
          nhomViTri,
          tenViTri
        )
      ] || '';

    if (!nhomViTriKhoanNguyenLieu) {
      return;
    }

    // Tổng nhóm = năm + tháng + nhóm NL
    // Không có ca => cộng tất cả ca.
    const groupKey =
      makeKey_(
        nam,
        thang,
        nhomViTriKhoanNguyenLieu
      );

    const workerKey =
      makeKey_(
        ca,
        ma,
        nam,
        thang,
        nhomViTriKhoanNguyenLieu
      );

    if (!groupHours[groupKey]) {
      groupHours[groupKey] = {
        nam: nam,
        thang: thang,

        nhomViTriKhoanNguyenLieu:
          nhomViTriKhoanNguyenLieu,

        soGioNhom: 0
      };
    }

    groupHours[groupKey].soGioNhom += gio;

    if (!workerGroups[workerKey]) {
      workerGroups[workerKey] = {
        caSanXuat: ca,
        nam: nam,
        thang: thang,

        maNhanVien: ma,
        tenNhanVien: ten,

        nhomViTriKhoanNguyenLieu:
          nhomViTriKhoanNguyenLieu,

        soGioLam: 0
      };
    }

    workerGroups[workerKey].soGioLam += gio;
  });

  const bangNhienLieuCache = {};

  function getBangNhienLieuForMonth_(nam, thang) {
    const key =
      nam + '-' + thang;

    if (!bangNhienLieuCache[key]) {
      bangNhienLieuCache[key] =
        buildBangNhienLieuMap_(
          nam,
          thang
        );
    }

    return bangNhienLieuCache[key];
  }

  const rows =
    Object.keys(workerGroups)
      .map(workerKey => {

        const w =
          workerGroups[workerKey];

        const groupKey =
          makeKey_(
            w.nam,
            w.thang,
            w.nhomViTriKhoanNguyenLieu
          );

        const g =
          groupHours[groupKey] ||
          { soGioNhom: 0 };

        const soGioMotCong =
          normalize_(
            w.nhomViTriKhoanNguyenLieu
          ) === normalize_('Tạo Hạt')
            ? 12
            : 8;

        const soCongNhomNhienLieu =
          toNumber_(g.soGioNhom) /
          soGioMotCong;

        const soCongLam =
          toNumber_(w.soGioLam) /
          soGioMotCong;

        const bangNhienLieuMap =
          getBangNhienLieuForMonth_(
            w.nam,
            w.thang
          );

        const nl =
          bangNhienLieuMap[
            normalize_(
              w.nhomViTriKhoanNguyenLieu
            )
          ] || {};

        const nhanVienNhan =
          toNumber_(nl.nhanVienNhan);

        const phanTramKhoanNhienLieu =
          toNumber_(
            phanTramMap[
              normalize_(
                w.nhomViTriKhoanNguyenLieu
              )
            ] || 0
          );

        const phanTramFactor =
          percentFactor_(
            phanTramKhoanNhienLieu
          );

        // Không round trung gian
        const tienVuotKhoanNLTrenCongCongNhanRaw =
          soCongNhomNhienLieu > 0
            ? (
                nhanVienNhan /
                soCongNhomNhienLieu
              ) * phanTramFactor
            : 0;

        const tienKhoanNLRaw =
          soCongLam *
          tienVuotKhoanNLTrenCongCongNhanRaw;

        return {
          caSanXuat:
            w.caSanXuat,

          nam:
            w.nam,

          thang:
            w.thang,

          maNhanVien:
            w.maNhanVien,

          tenNhanVien:
            w.tenNhanVien,

          nhomViTriKhoanNguyenLieu:
            w.nhomViTriKhoanNguyenLieu,

          phanTramHuong:
            phanTramKhoanNhienLieu,

          nhanVienNhan:
            round_(nhanVienNhan, 0),

          soCongNhomNhienLieu:
            round_(
              soCongNhomNhienLieu,
              3
            ),

          tienVuotKhoanNLTrenCongCongNhan:
            round_(
              tienVuotKhoanNLTrenCongCongNhanRaw,
              0
            ),

          soCongLam:
            round_(
              soCongLam,
              3
            ),

          // Giữ RAW cho tổng tiền
          tienKhoanNLRaw:
            tienKhoanNLRaw,

          // Chỉ dùng hiển thị
          tienKhoanNL:
            round_(
              tienKhoanNLRaw,
              0
            )
        };

      })
      .filter(
        row => row.soCongLam > 0
      );

  return {
    ok: true,
    rows: rows,
    totalRows: rows.length,

    totalSoCongLam:
      round_(
        rows.reduce(
          (s, r) =>
            s + toNumber_(r.soCongLam),
          0
        ),
        3
      ),

    // Cộng RAW
    totalMoney:
      round_(
        rows.reduce(
          (s, r) =>
            s + toNumber_(r.tienKhoanNLRaw),
          0
        ),
        0
      )
  };
}



function getBGDTotalMoneyRows(user, filters) {
  requireReportUser_(user);
  filters = filters || {};

  const khoanBGD = getBGDKhoanMoneyRows(user, filters).rows || [];
  const nhienLieuBGD = getNhienLieuBGDMoneyRowsForTotal_(user, filters).rows || [];
  const map = {};

  const caFilter = clean_(filters.caSanXuat);

  function ensureRow_(ca, maNhanVien, tenNhanVien, roleBGD) {
    // Menu Tiền BGD cần gộp theo đúng người + role.
    // Không đưa caSanXuat vào key để tránh bị tách 2 dòng khi dữ liệu khoán SL trả ca rỗng,
    // còn dữ liệu khoán NL trả theo từng ca.
    // Khi người dùng chọn ca, caFilter đã được truyền xuống các hàm tính bên dưới để lọc trước.
    const key = makeKey_(maNhanVien, roleBGD);
    if (!map[key]) {
      map[key] = {
        caSanXuat: caFilter || '',
        maNhanVien: clean_(maNhanVien),
        tenNhanVien: clean_(tenNhanVien),
        roleBGD: clean_(roleBGD),
        tienVuotKhoanBGD: 0,
        tienVuotKhoanNLBGD: 0,
        tongTienBGD: 0
      };
    }
    return map[key];
  }

  khoanBGD.forEach(row => {
    const ca = clean_(row.caSanXuat);
    const item = ensureRow_(ca, row.maNhanVien, row.tenNhanVien, row.roleBGD);
    item.tienVuotKhoanBGD += toNumber_(row.tienVuotKhoan);
  });

  nhienLieuBGD.forEach(row => {
    const ca = clean_(row.caSanXuat);
    const item = ensureRow_(ca, row.maNhanVien, row.tenNhanVien, row.roleBGD);
    item.tienVuotKhoanNLBGD += toNumber_(row.tienKhoanNLRaw);
  });

  const rows = Object.keys(map).map(key => {
    const r = map[key];
    r.tienVuotKhoanBGD = round_(r.tienVuotKhoanBGD, 0);
    r.tienVuotKhoanNLBGD = round_(r.tienVuotKhoanNLBGD, 0);
    r.tongTienBGD = round_(r.tienVuotKhoanBGD + r.tienVuotKhoanNLBGD, 0);
    return r;
  });

  rows.sort((a, b) => {
    const byMa = a.maNhanVien.localeCompare(b.maNhanVien, 'vi', { numeric: true, sensitivity: 'base' });
    if (byMa !== 0) return byMa;

    const byRole = a.roleBGD.localeCompare(b.roleBGD, 'vi', { numeric: true, sensitivity: 'base' });
    if (byRole !== 0) return byRole;

    return a.tenNhanVien.localeCompare(b.tenNhanVien, 'vi', { numeric: true, sensitivity: 'base' });
  });

  return {
    ok: true,
    rows: rows,
    totalRows: rows.length,
    totalVuotKhoanBGD: round_(rows.reduce((s, r) => s + r.tienVuotKhoanBGD, 0), 0),
    totalVuotKhoanNLBGD: round_(rows.reduce((s, r) => s + r.tienVuotKhoanNLBGD, 0), 0),
    totalMoney: round_(rows.reduce((s, r) => s + r.tongTienBGD, 0), 0)
  };
}

function getNhienLieuBGDMoneyRowsForTotal_(user, filters) {
  requireReportUser_(user);
  filters = filters || {};

  const fromDate =
    clean_(filters.fromDate);

  const toDate =
    clean_(filters.toDate);

  const nhomKhoanMap =
    buildNhomViTriKhoanNhienLieuMap_();

  const viTriItems =
    buildViTriKhoanNhienLieuBGDItems_();

  const bgdList =
    buildBanGiamDocList_();

  const sanLuongRows =
    getTable_(CONFIG.SHEETS.SAN_LUONG).rows;

  const groupHours = {};

  sanLuongRows.forEach(row => {

    if (
      normalize_(row.TrangThai) !==
      normalize_('Đã phê duyệt')
    ) return;

    if (
      !isDateInRange_(
        row.ngayLamViec,
        fromDate,
        toDate
      )
    ) return;

    const ngay =
      parseDate_(row.ngayLamViec);

    if (!ngay) return;

    const nam =
      ngay.getFullYear();

    const thang =
      ngay.getMonth() + 1;

    const ma =
      clean_(row.maNhanVien);

    if (
      isExcludedKhoanNhienLieuWorker_(ma)
    ) return;

    const nhomViTri =
      clean_(row.nhomViTri);

    const tenViTri =
      clean_(row.tenViTri);

    const gio =
      toNumber_(row.gioLamViec);

    if (!gio) return;

    const nhomViTriKhoanNguyenLieu =
      nhomKhoanMap.byNhomTen[
        makeKey_(
          nhomViTri,
          tenViTri
        )
      ] || '';

    if (!nhomViTriKhoanNguyenLieu) {
      return;
    }

    const groupKey =
      makeKey_(
        nam,
        thang,
        nhomViTriKhoanNguyenLieu
      );

    if (!groupHours[groupKey]) {
      groupHours[groupKey] = {
        nam: nam,
        thang: thang,

        nhomViTriKhoanNguyenLieu:
          nhomViTriKhoanNguyenLieu,

        soGioNhom: 0
      };
    }

    groupHours[groupKey].soGioNhom += gio;
  });

  const bangNhienLieuCache = {};

  function getBangNhienLieuForMonth_(nam, thang) {
    const key =
      nam + '-' + thang;

    if (!bangNhienLieuCache[key]) {
      bangNhienLieuCache[key] =
        buildBangNhienLieuMap_(
          nam,
          thang
        );
    }

    return bangNhienLieuCache[key];
  }

  const rows = [];

  bgdList.forEach(bgd => {

    const roleNorm =
      normalize_(bgd.roleBGD);

    if (!roleNorm) return;

    const itemsForRole =
      viTriItems.filter(
        item =>
          normalize_(item.roleBGD) ===
          roleNorm
      );

    if (!itemsForRole.length) {
      return;
    }

    itemsForRole.forEach(item => {

      Object.keys(groupHours)
        .forEach(groupKey => {

          const g =
            groupHours[groupKey];

          if (
            normalize_(
              g.nhomViTriKhoanNguyenLieu
            ) !==
            normalize_(
              item.nhomViTriKhoanNguyenLieu
            )
          ) return;

          const bangNhienLieuMap =
            getBangNhienLieuForMonth_(
              g.nam,
              g.thang
            );

          const nl =
            bangNhienLieuMap[
              normalize_(
                item.nhomViTriKhoanNguyenLieu
              )
            ] || {};

          const nhanVienNhan =
            toNumber_(
              nl.nhanVienNhan
            );

          const phanTramKhoanNhienLieu =
            toNumber_(
              item.phanTramKhoanNhienLieu
            );

          const phanTramFactor =
            percentFactor_(
              phanTramKhoanNhienLieu
            );

          const heSoCong =
            toNumber_(
              item.heSoCong
            );

          // Tất cả nhóm BGD đều /24
          const soCongNhomCoSo =
            toNumber_(g.soGioNhom) /
            24;

          const soCongNhomNhienLieuBGD =
            heSoCong > 0
              ? soCongNhomCoSo *
                heSoCong
              : 0;

          // Không round trung gian
          const tienVuotKhoanNLTrenCongBGDRaw =
            soCongNhomNhienLieuBGD > 0
              ? (
                  nhanVienNhan /
                  soCongNhomNhienLieuBGD
                ) * phanTramFactor
              : 0;

          const duocTinhKhoanNL =
            isYesKhoan_(
              bgd.khoanNguyenLieu
            );

          const tienKhoanNLRaw =
            duocTinhKhoanNL &&
            heSoCong > 0
              ? (
                  tienVuotKhoanNLTrenCongBGDRaw *
                  soCongNhomNhienLieuBGD
                ) / heSoCong
              : 0;

          rows.push({
            caSanXuat: '',

            nam:
              g.nam,

            thang:
              g.thang,

            maNhanVien:
              bgd.maNhanVien,

            tenNhanVien:
              bgd.tenNhanVien,

            roleBGD:
              bgd.roleBGD,

            nhomViTriKhoanNguyenLieu:
              item.nhomViTriKhoanNguyenLieu,

            phanTramHuong:
              phanTramKhoanNhienLieu,

            heSoCong:
              heSoCong,

            nhanVienNhan:
              round_(
                nhanVienNhan,
                0
              ),

            soCongNhomNhienLieuBGD:
              round_(
                soCongNhomNhienLieuBGD,
                3
              ),

            // Chỉ hiển thị
            tienVuotKhoanNLTrenCongBGD:
              round_(
                tienVuotKhoanNLTrenCongBGDRaw,
                0
              ),

            khoanNguyenLieu:
              bgd.khoanNguyenLieu ||
              'Có',

            // Dùng tính/cộng tổng
            tienKhoanNLRaw:
              tienKhoanNLRaw,

            // Chỉ hiển thị
            tienKhoanNL:
              round_(
                tienKhoanNLRaw,
                0
              )
          });
        });
    });
  });

  return {
    ok: true,
    rows: rows,
    totalRows: rows.length,

    totalSoCongBGD:
      round_(
        rows.reduce(
          (s, r) =>
            s +
            toNumber_(
              r.soCongNhomNhienLieuBGD
            ),
          0
        ),
        3
      ),

    // Cộng RAW
    totalMoney:
      round_(
        rows.reduce(
          (s, r) =>
            s +
            toNumber_(
              r.tienKhoanNLRaw
            ),
          0
        ),
        0
      )
  };
}

function getBGDKhoanMoneyRows(user, filters) {
  requireReportUser_(user);
  filters = filters || {};

  const caSanXuat = clean_(filters.caSanXuat);
  const fromDate = clean_(filters.fromDate);
  const toDate = clean_(filters.toDate);

  const bgdList = buildBanGiamDocList_();
  const khoanMap = buildKhoanCongNhanMap_();
  const tyLeBGDMap = buildTyLeHuongSanLuongBGDMap_();
  const heSoKhoanMap = buildHeSoKhoanMap_();
  const soNguoiTrongNhomMap = buildSoNguoiTrongNhomMap_();
  const sanLuongRows = getTable_(CONFIG.SHEETS.SAN_LUONG).rows;

  const approvedRows = sanLuongRows.filter(row => {
    if (normalize_(row.TrangThai) !== normalize_('Đã phê duyệt')) return false;
    if (caSanXuat && clean_(row.caSanXuat) !== caSanXuat) return false;
    return isDateInRange_(row.ngayLamViec, fromDate, toDate);
  });

  const resultRows = [];

  bgdList.forEach(bgd => {
    const allowedProduct = getAllowedProductByBGDRole_(bgd.roleBGD);
    const isLeader = isLeaderBGDRole_(bgd.roleBGD);

    // Nếu khoán sản lượng là Không thì vẫn hiển thị dòng tổng hợp nếu có dữ liệu,
    // nhưng tiền vượt khoán sẽ bằng 0 theo yêu cầu.
    const grouped = {};

    approvedRows.forEach(row => {
      if (isLeader) {
        const tcRow = normalize_(row.truongCaPhuTrach);
        const tcBGDName = normalize_(bgd.tenNhanVien);
        const tcBGDMa = normalize_(bgd.maNhanVien);
        if (tcRow !== tcBGDName && tcRow !== tcBGDMa) return;
      }

      const loaiSanPham = clean_(row.loaiSanPham);
      if (allowedProduct && normalize_(loaiSanPham) !== normalize_(allowedProduct)) return;

      const nhomViTri = clean_(row.nhomViTri);
      const tenNguyenLieu = clean_(row.tenNguyenLieu);
      const key = makeKey_(nhomViTri, tenNguyenLieu, loaiSanPham);

      if (!grouped[key]) {
        grouped[key] = {
          nhomViTri: nhomViTri,
          tenNguyenLieu: tenNguyenLieu,
          loaiSanPham: loaiSanPham,
          tongSanLuong: 0,
          tongGio: 0
        };
      }

      grouped[key].tongSanLuong += toNumber_(row.tongSanLuong);
      grouped[key].tongGio += toNumber_(row.gioLamViec);
    });

    Object.keys(grouped).forEach(key => {
      const g = grouped[key];
      const khoan = khoanMap[makeKey_(g.nhomViTri, g.tenNguyenLieu, g.loaiSanPham)] || {};
      const sanLuongKhoan = toNumber_(khoan.sanLuongKhoan);
      const sanLuongThucTe = g.tongGio > 0 ? round_(g.tongSanLuong / g.tongGio, 3) : 0;
      const decimalVuot = sanLuongKhoan > 0
        ? (sanLuongThucTe - sanLuongKhoan) / sanLuongKhoan
        : 0;
      const phanTramVuotKhoan = round_(decimalVuot * 100, 3);

      const tyLeHuongSanLuong = findTyLeHuongBGD_(tyLeBGDMap, bgd.maNhanVien, bgd.roleBGD, g.nhomViTri, g.tenNguyenLieu, g.loaiSanPham);
      // Tỷ lệ hưởng SL BGD trong sheet luôn nhập theo đơn vị %
      // Ví dụ: 14 = 14%, 1 = 1%, 0.5 = 0.5%
      const tyLeHuongFactor = toNumber_(tyLeHuongSanLuong) / 100;
      // tyLeChia trong sheet BanGiamDoc luôn nhập theo đơn vị %
      // Ví dụ: 21.4 = 21.4%, 1 = 1%, 0.2 = 0.2%
      const tyLeChiaFactor = toNumber_(bgd.tyLeChia) / 100;

      const heSoFallback = heSoKhoanMap[normalize_(bgd.maNhanVien)] || {};
      const heSoLuongToiThieuVung = toNumber_(bgd.heSoLuongToiThieuVung || heSoFallback.heSoLuongToiThieuVung);
      const heSoLuongCoBan = toNumber_(bgd.heSoLuongCoBan || heSoFallback.heSoLuongCoBan);
      const heSoLuongKhoan = toNumber_(bgd.heSoLuongKhoan || heSoFallback.heSoLuongKhoan);
      const duocTinhKhoan = isYesKhoan_(bgd.khoanSanLuong);

      // Quy đổi số công:
      // - Tạo hạt sấy: 1 công = 12 giờ
      // - Các vị trí khác: 1 công = 8 giờ
      const soGioMotCong =
        normalize_(g.nhomViTri) === normalize_('Tạo hạt sấy')
          ? 12
          : 8;

      const soCongTinhTien =
        g.tongGio > 0
          ? g.tongGio / soGioMotCong
          : 0;

      // Số người trong nhóm lấy từ sheet NhomViTri theo nhomViTri.
      // Nếu không khai báo hoặc bằng 0 thì mặc định = 1 để tránh chia cho 0.
      const soNguoiTrongNhom =
        toNumber_(soNguoiTrongNhomMap[normalize_(g.nhomViTri)]) || 1;

      const tienVuotKhoan = duocTinhKhoan
        ? round_(
            (
              ((heSoLuongToiThieuVung * heSoLuongCoBan * heSoLuongKhoan) / 26)
              * decimalVuot
              * tyLeHuongFactor
              * tyLeChiaFactor
              * soCongTinhTien
            ) / soNguoiTrongNhom,
            0
          )
        : 0;

      resultRows.push({
        maNhanVien: bgd.maNhanVien,
        tenNhanVien: bgd.tenNhanVien,
        roleBGD: bgd.roleBGD,
        nhomViTri: g.nhomViTri,
        tenNguyenLieu: g.tenNguyenLieu,

        sanLuongKhoan: round_(sanLuongKhoan, 3),
        sanLuongThucTe: sanLuongThucTe,
        phanTramVuotKhoan: phanTramVuotKhoan,

        tyLeHuongSanLuong: toNumber_(tyLeHuongSanLuong),
        tyLeChia: toNumber_(bgd.tyLeChia),

        heSoLuongToiThieuVung: heSoLuongToiThieuVung,
        heSoLuongCoBan: heSoLuongCoBan,
        heSoLuongKhoan: heSoLuongKhoan,

        khoanSanLuong: bgd.khoanSanLuong || 'Có',

        tongGio: round_(g.tongGio, 3),
        soGioMotCong: soGioMotCong,
        soCongTinhTien: round_(soCongTinhTien, 3),

        soNguoiTrongNhom: soNguoiTrongNhom,

        tienVuotKhoan: tienVuotKhoan,
        caSanXuat: caSanXuat || ''
      });
    });
  });

  resultRows.sort((a, b) => {
    const byMa = a.maNhanVien.localeCompare(b.maNhanVien, 'vi', { numeric: true, sensitivity: 'base' });
    if (byMa !== 0) return byMa;

    const byRole = a.roleBGD.localeCompare(b.roleBGD, 'vi', { numeric: true, sensitivity: 'base' });
    if (byRole !== 0) return byRole;

    const byNhom = a.nhomViTri.localeCompare(b.nhomViTri, 'vi', { numeric: true, sensitivity: 'base' });
    if (byNhom !== 0) return byNhom;

    return a.tenNguyenLieu.localeCompare(b.tenNguyenLieu, 'vi', { numeric: true, sensitivity: 'base' });
  });

  return {
    ok: true,
    rows: resultRows,
    totalRows: resultRows.length,

    totalHours: round_(
      resultRows.reduce(
        (s, r) => s + r.tongGio,
        0
      ),
      3
    ),

    totalMoney: round_(
      resultRows.reduce(
        (s, r) => s + r.tienVuotKhoan,
        0
      ),
      0
    )
  };
}

function buildBanGiamDocList_() {
  const table = getTable_(CONFIG.SHEETS.BAN_GIAM_DOC);
  return table.rows.map(row => {
    return {
      maNhanVien: clean_(getRowValue_(row, ['maNhanVien', 'maNV', 'Mã NV'])),
      tenNhanVien: clean_(getRowValue_(row, ['tenNhanVien', 'hoTen', 'Tên nhân viên'])),
      roleBGD: clean_(getRowValue_(row, ['roleBGD', 'role', 'chucVu', 'Chức vụ'])),
      tyLeChia: toNumber_(getRowValue_(row, ['tyLeChia', 'tỷ lệ chia', 'tyLe'])),
      heSoLuongToiThieuVung: toNumber_(getRowValue_(row, ['heSoLuongToiThieuVung', 'hslToiThieuVung'])),
      heSoLuongCoBan: toNumber_(getRowValue_(row, ['heSoLuongCoBan', 'hslCoBan'])),
      heSoLuongKhoan: toNumber_(getRowValue_(row, ['heSoLuongKhoan', 'hslKhoan'])),
      khoanSanLuong: clean_(getRowValue_(row, ['khoanSanLuong', 'khoán sản lượng', 'tinhKhoanSanLuong'])) || 'Có',
      khoanNguyenLieu: clean_(getRowValue_(row, ['khoanNguyenLieu', 'khoán nguyên liệu', 'khoanNL', 'tinhKhoanNguyenLieu'])) || 'Có'
    };
  }).filter(row => row.maNhanVien || row.tenNhanVien);
}

function buildTyLeHuongSanLuongBGDMap_() {
  const table = getTable_(CONFIG.SHEETS.TY_LE_HUONG_SAN_LUONG_BGD);
  const map = {};

  table.rows.forEach(row => {
    const maNhanVien = clean_(getRowValue_(row, ['maNhanVien', 'maNV', 'Mã NV']));
    const roleBGD = clean_(getRowValue_(row, ['roleBGD', 'role', 'chucVu']));
    const nhomViTri = clean_(getRowValue_(row, ['nhomViTri', 'nhóm vị trí']));
    const tenNguyenLieu = clean_(getRowValue_(row, ['tenNguyenLieu', 'nguyenLieu', 'tên nguyên liệu']));
    const loaiSanPham = clean_(getRowValue_(row, ['loaiSanPham', 'loại sản phẩm']));
    const tyLe = toNumber_(getRowValue_(row, ['tyLeHuongSanLuong', 'tyLeHuong', 'tỷ lệ hưởng sản lượng']));

    // Quan trọng: tỷ lệ BGD bắt buộc map theo nhomViTri.
    // Nếu dòng tỷ lệ không có nhomViTri thì bỏ qua, không tạo fallback theo role/mã NV.
    // Như vậy vị trí nào không khai báo nhomViTri trong TyLeHuongSanLuongBGD sẽ mặc định = 0.
    if (!nhomViTri) return;

    if (maNhanVien) {
      map[makeKey_('MA', maNhanVien, nhomViTri, tenNguyenLieu, loaiSanPham)] = tyLe;
      if (tenNguyenLieu) map[makeKey_('MA', maNhanVien, nhomViTri, tenNguyenLieu, '')] = tyLe;
      map[makeKey_('MA', maNhanVien, nhomViTri, '', '')] = tyLe;
    }

    if (roleBGD) {
      map[makeKey_('ROLE', roleBGD, nhomViTri, tenNguyenLieu, loaiSanPham)] = tyLe;
      if (tenNguyenLieu) map[makeKey_('ROLE', roleBGD, nhomViTri, tenNguyenLieu, '')] = tyLe;
      map[makeKey_('ROLE', roleBGD, nhomViTri, '', '')] = tyLe;
    }

    // Dòng chỉ khai báo nhomViTri, không có mã NV/role, được dùng làm tỷ lệ chung cho nhóm đó.
    if (!maNhanVien && !roleBGD) {
      map[makeKey_('NHOM', nhomViTri, '', '', '')] = tyLe;
    }
  });

  return map;
}

function findTyLeHuongBGD_(map, maNhanVien, roleBGD, nhomViTri, tenNguyenLieu, loaiSanPham) {
  // Không có nhomViTri thì không được fallback sang nhóm/role khác.
  if (!clean_(nhomViTri)) return 0;

  const keys = [
    makeKey_('MA', maNhanVien, nhomViTri, tenNguyenLieu, loaiSanPham),
    makeKey_('MA', maNhanVien, nhomViTri, tenNguyenLieu, ''),
    makeKey_('MA', maNhanVien, nhomViTri, '', ''),
    makeKey_('ROLE', roleBGD, nhomViTri, tenNguyenLieu, loaiSanPham),
    makeKey_('ROLE', roleBGD, nhomViTri, tenNguyenLieu, ''),
    makeKey_('ROLE', roleBGD, nhomViTri, '', ''),
    makeKey_('NHOM', nhomViTri, '', '', '')
  ];

  for (let i = 0; i < keys.length; i++) {
    if (Object.prototype.hasOwnProperty.call(map, keys[i])) {
      return toNumber_(map[keys[i]]);
    }
  }
  return 0;
}


function getNhienLieuCongNhanMoneyRows(user, filters) {
  requireReportUser_(user);
  filters = filters || {};

  const caSanXuat = clean_(filters.caSanXuat);
  const thang = Number(
    filters.thang ||
    filters.month ||
    (new Date().getMonth() + 1)
  );

  const nam = Number(
    filters.nam ||
    filters.year ||
    new Date().getFullYear()
  );

  if (!thang || !nam) {
    throw new Error(
      'Vui lòng chọn đủ tháng và năm để tính khoán nhiên liệu.'
    );
  }

  const nhomKhoanMap =
    buildNhomViTriKhoanNhienLieuMap_();

  const bangNhienLieuMap =
    buildBangNhienLieuMap_(nam, thang);

  const phanTramMap =
    buildPhanTramKhoanNhienLieuCongNhanMap_();

  const sanLuongRows =
    getTable_(CONFIG.SHEETS.SAN_LUONG).rows;

  const groupHours = {};
  const workerGroups = {};

  sanLuongRows.forEach(row => {

    if (
      normalize_(row.TrangThai) !==
      normalize_('Đã phê duyệt')
    ) return;

    const ngay = parseDate_(row.ngayLamViec);
    if (!ngay) return;

    if (
      ngay.getFullYear() !== nam ||
      ngay.getMonth() + 1 !== thang
    ) return;

    const ca =
      clean_(row.caSanXuat);

    const ma =
      clean_(row.maNhanVien);

    // Loại 2 tổ trưởng khỏi toàn bộ khoán NL CN
    // Đồng thời không cộng giờ của họ vào tổng nhóm.
    if (isExcludedKhoanNhienLieuWorker_(ma)) {
      return;
    }

    const ten =
      clean_(row.tenNhanVien);

    const nhomViTri =
      clean_(row.nhomViTri);

    const tenViTri =
      clean_(row.tenViTri);

    const gio =
      toNumber_(row.gioLamViec);

    if (!ma || !gio) return;

    const nhomViTriKhoanNguyenLieu =
      nhomKhoanMap.byNhomTen[
        makeKey_(nhomViTri, tenViTri)
      ] || '';

    if (!nhomViTriKhoanNguyenLieu) {
      return;
    }

    // ==================================================
    // TỔNG GIỜ NHÓM NL:
    // KHÔNG có ca -> cộng tất cả các ca
    // ==================================================
    const groupKey =
      makeKey_(
        nhomViTriKhoanNguyenLieu
      );

    // Công cá nhân vẫn giữ ca để hiển thị/lọc từng người.
    const workerKey =
      makeKey_(
        ca,
        ma,
        nhomViTriKhoanNguyenLieu
      );

    if (!groupHours[groupKey]) {
      groupHours[groupKey] = {
        nhomViTriKhoanNguyenLieu:
          nhomViTriKhoanNguyenLieu,

        soGioNhom: 0
      };
    }

    groupHours[groupKey].soGioNhom += gio;

    if (!workerGroups[workerKey]) {
      workerGroups[workerKey] = {
        caSanXuat: ca,
        maNhanVien: ma,
        tenNhanVien: ten,

        nhomViTriKhoanNguyenLieu:
          nhomViTriKhoanNguyenLieu,

        soGioLam: 0
      };
    }

    workerGroups[workerKey].soGioLam += gio;
  });

  const rows =
    Object.keys(workerGroups)
      .map(workerKey => {

        const w =
          workerGroups[workerKey];

        const groupKey =
          makeKey_(
            w.nhomViTriKhoanNguyenLieu
          );

        const g =
          groupHours[groupKey] ||
          { soGioNhom: 0 };

        // CN:
        // Tạo Hạt = 12 giờ/công
        // Nhóm khác = 8 giờ/công
        const soGioMotCong =
          normalize_(
            w.nhomViTriKhoanNguyenLieu
          ) === normalize_('Tạo Hạt')
            ? 12
            : 8;

        const soCongNhomNhienLieu =
          toNumber_(g.soGioNhom) /
          soGioMotCong;

        const soCongLam =
          toNumber_(w.soGioLam) /
          soGioMotCong;

        const nl =
          bangNhienLieuMap[
            normalize_(
              w.nhomViTriKhoanNguyenLieu
            )
          ] || {};

        const nhanVienNhan =
          toNumber_(nl.nhanVienNhan);

        const phanTramKhoanNhienLieu =
          toNumber_(
            phanTramMap[
              normalize_(
                w.nhomViTriKhoanNguyenLieu
              )
            ] || 0
          );

        const phanTramFactor =
          percentFactor_(
            phanTramKhoanNhienLieu
          );

        // ==================================================
        // KHÔNG ROUND TRUNG GIAN
        // ==================================================
        const tienVuotKhoanNLTrenCongCongNhanRaw =
          soCongNhomNhienLieu > 0
            ? (
                nhanVienNhan /
                soCongNhomNhienLieu
              ) * phanTramFactor
            : 0;

        const tienKhoanNLRaw =
          soCongLam *
          tienVuotKhoanNLTrenCongCongNhanRaw;

        return {
          caSanXuat:
            w.caSanXuat,

          maNhanVien:
            w.maNhanVien,

          tenNhanVien:
            w.tenNhanVien,

          nhomViTriKhoanNguyenLieu:
            w.nhomViTriKhoanNguyenLieu,

          phanTramHuong:
            phanTramKhoanNhienLieu,

          nhanVienNhan:
            round_(nhanVienNhan, 0),

          soCongNhomNhienLieu:
            round_(
              soCongNhomNhienLieu,
              3
            ),

          // Chỉ làm tròn để HIỂN THỊ
          tienVuotKhoanNLTrenCongCongNhan:
            round_(
              tienVuotKhoanNLTrenCongCongNhanRaw,
              0
            ),

          soCongLam:
            round_(soCongLam, 3),

          // Dùng để tính/cộng tổng
          tienKhoanNLRaw:
            tienKhoanNLRaw,

          // Dùng để hiển thị
          tienKhoanNL:
            round_(
              tienKhoanNLRaw,
              0
            )
        };
      })
      .filter(
        row => row.soCongLam > 0
      );

  rows.sort((a, b) => {

    const byMa =
      a.maNhanVien.localeCompare(
        b.maNhanVien,
        'vi',
        {
          numeric: true,
          sensitivity: 'base'
        }
      );

    if (byMa !== 0) return byMa;

    const byTen =
      a.tenNhanVien.localeCompare(
        b.tenNhanVien,
        'vi',
        {
          numeric: true,
          sensitivity: 'base'
        }
      );

    if (byTen !== 0) return byTen;

    return a.nhomViTriKhoanNguyenLieu
      .localeCompare(
        b.nhomViTriKhoanNguyenLieu,
        'vi',
        {
          numeric: true,
          sensitivity: 'base'
        }
      );
  });

  return {
    ok: true,
    rows: rows,
    totalRows: rows.length,

    totalSoCongLam:
      round_(
        rows.reduce(
          (s, r) =>
            s + toNumber_(r.soCongLam),
          0
        ),
        3
      ),

    // Cộng RAW rồi mới làm tròn 1 lần
    totalMoney:
      round_(
        rows.reduce(
          (s, r) =>
            s + toNumber_(r.tienKhoanNLRaw),
          0
        ),
        0
      ),

    totalNhanVienNhan:
      round_(
        Object.keys(
          bangNhienLieuMap
        ).reduce(
          (s, k) =>
            s +
            toNumber_(
              bangNhienLieuMap[k]
                .nhanVienNhan
            ),
          0
        ),
        0
      )
  };
}

function buildNhomViTriKhoanNhienLieuMap_() {
  const table = getTable_(CONFIG.SHEETS.NHOM_VI_TRI || 'NhomViTri');
  const map = {
    byNhomTen: {},
    groups: {}
  };

  table.rows.forEach(row => {
    const nhomViTriKhoanNguyenLieu = clean_(getRowValue_(row, ['nhomViTriKhoanNguyenLieu', 'nhóm vị trí khoán NL', 'nhomViTriKhoanNL']));
    const nhomViTri = clean_(getRowValue_(row, ['nhomViTri', 'nhóm vị trí']));
    const tenViTri = clean_(getRowValue_(row, ['tenViTri', 'tên vị trí']));
    if (!nhomViTriKhoanNguyenLieu || !nhomViTri || !tenViTri) return;

    map.byNhomTen[makeKey_(nhomViTri, tenViTri)] = nhomViTriKhoanNguyenLieu;
    map.groups[normalize_(nhomViTriKhoanNguyenLieu)] = nhomViTriKhoanNguyenLieu;
  });

  return map;
}

function buildBangNhienLieuMap_(nam, thang) {
  const map = {};
  const table = getTable_(CONFIG.SHEETS.BANG_NHIEN_LIEU);

  table.rows.forEach(row => {
    const rowNam = Number(getRowValue_(row, ['nam', 'năm', 'year']));
    const rowThang = Number(getRowValue_(row, ['thang', 'tháng', 'month']));
    if (rowNam !== Number(nam) || rowThang !== Number(thang)) return;

    const nhomViTriKhoanNguyenLieu = clean_(getRowValue_(row, ['nhomViTriKhoanNguyenLieu', 'nhóm vị trí khoán NL', 'nhomViTriKhoanNL']));
    if (!nhomViTriKhoanNguyenLieu) return;

    const nhanVienNhanGoc = toNumber_(getRowValue_(row, ['nhanVienNhan']));
    const tongNhanVienGiuLai = toNumber_(getRowValue_(row, ['tongNhanVienGiuLai']));

    const nhanVienNhanTinhTien = nhanVienNhanGoc < 0
      ? tongNhanVienGiuLai
      : nhanVienNhanGoc;

    map[normalize_(nhomViTriKhoanNguyenLieu)] = {
      nam: rowNam,
      thang: rowThang,
      nhomViTriKhoanNguyenLieu: nhomViTriKhoanNguyenLieu,
      tienChenhLenhNhienLieu: toNumber_(getRowValue_(row, ['tienChenhLenhNhienLieu'])),
      congTyNhan: toNumber_(getRowValue_(row, ['congTyNhan'])),

      // Giá trị dùng để tính tiền CN/BGD.
      // Nếu nhanVienNhan âm thì lấy tongNhanVienGiuLai.
      nhanVienNhan: nhanVienNhanTinhTien,

      // Giữ lại giá trị gốc để sau này cần đối chiếu vẫn có.
      nhanVienNhanGoc: nhanVienNhanGoc,
      nhanVienGiuLai: toNumber_(getRowValue_(row, ['nhanVienGiuLai'])),
      tongNhanVienGiuLai: tongNhanVienGiuLai
    };
  });

  return map;
}

function buildPhanTramKhoanNhienLieuCongNhanMap_() {
  const map = {};
  const table = getTable_(CONFIG.SHEETS.VI_TRI_KHOAN_NGUYEN_LIEU);

  table.rows.forEach(row => {
    const roleBGD = clean_(getRowValue_(row, ['roleBGD', 'role', 'chucVu']));
    if (normalize_(roleBGD) !== normalize_('Công nhân')) return;

    const nhomViTriKhoanNguyenLieu = clean_(getRowValue_(row, ['nhomViTriKhoanNguyenLieu', 'nhóm vị trí khoán NL', 'nhomViTriKhoanNL']));
    if (!nhomViTriKhoanNguyenLieu) return;

    map[normalize_(nhomViTriKhoanNguyenLieu)] = toNumber_(getRowValue_(row, ['phanTramKhoanNhienLieu', 'phanTram', 'tỷ lệ', 'tyLe']));
  });

  return map;
}


function getNhienLieuBGDMoneyRows(user, filters) {
  requireReportUser_(user);
  filters = filters || {};

  const thang = Number(
    filters.thang ||
    filters.month ||
    (new Date().getMonth() + 1)
  );

  const nam = Number(
    filters.nam ||
    filters.year ||
    new Date().getFullYear()
  );

  if (!thang || !nam) {
    throw new Error(
      'Vui lòng chọn đủ tháng và năm để tính khoán nhiên liệu BGD.'
    );
  }

  const nhomKhoanMap =
    buildNhomViTriKhoanNhienLieuMap_();

  const bangNhienLieuMap =
    buildBangNhienLieuMap_(nam, thang);

  const viTriItems =
    buildViTriKhoanNhienLieuBGDItems_();

  const bgdList =
    buildBanGiamDocList_();

  const sanLuongRows =
    getTable_(CONFIG.SHEETS.SAN_LUONG).rows;

  const groupHours = {};

  sanLuongRows.forEach(row => {

    if (
      normalize_(row.TrangThai) !==
      normalize_('Đã phê duyệt')
    ) return;

    const ngay =
      parseDate_(row.ngayLamViec);

    if (!ngay) return;

    if (
      ngay.getFullYear() !== nam ||
      ngay.getMonth() + 1 !== thang
    ) return;

    const ma =
      clean_(row.maNhanVien);

    // Không lấy giờ của 2 tổ trưởng
    if (
      isExcludedKhoanNhienLieuWorker_(ma)
    ) return;

    const nhomViTri =
      clean_(row.nhomViTri);

    const tenViTri =
      clean_(row.tenViTri);

    const gio =
      toNumber_(row.gioLamViec);

    if (!gio) return;

    const nhomViTriKhoanNguyenLieu =
      nhomKhoanMap.byNhomTen[
        makeKey_(
          nhomViTri,
          tenViTri
        )
      ] || '';

    if (!nhomViTriKhoanNguyenLieu) {
      return;
    }

    // Tổng tất cả ca
    const groupKey =
      makeKey_(
        nhomViTriKhoanNguyenLieu
      );

    if (!groupHours[groupKey]) {
      groupHours[groupKey] = {
        nhomViTriKhoanNguyenLieu:
          nhomViTriKhoanNguyenLieu,

        soGioNhom: 0
      };
    }

    groupHours[groupKey].soGioNhom += gio;
  });

  const rows = [];

  bgdList.forEach(bgd => {

    const roleNorm =
      normalize_(bgd.roleBGD);

    if (!roleNorm) return;

    const itemsForRole =
      viTriItems.filter(
        item =>
          normalize_(item.roleBGD) ===
          roleNorm
      );

    if (!itemsForRole.length) {
      return;
    }

    itemsForRole.forEach(item => {

      const groupKey =
        makeKey_(
          item.nhomViTriKhoanNguyenLieu
        );

      const g =
        groupHours[groupKey];

      if (!g) return;

      const nl =
        bangNhienLieuMap[
          normalize_(
            item.nhomViTriKhoanNguyenLieu
          )
        ] || {};

      const nhanVienNhan =
        toNumber_(nl.nhanVienNhan);

      const phanTramKhoanNhienLieu =
        toNumber_(
          item.phanTramKhoanNhienLieu
        );

      const phanTramFactor =
        percentFactor_(
          phanTramKhoanNhienLieu
        );

      const heSoCong =
        toNumber_(item.heSoCong);

      // ==================================================
      // BGD: TẤT CẢ nhóm đều Tổng giờ / 24
      // ==================================================
      const soCongNhomCoSo =
        toNumber_(g.soGioNhom) / 24;

      const soCongNhomNhienLieuBGD =
        heSoCong > 0
          ? soCongNhomCoSo * heSoCong
          : 0;

      // Không round trung gian
      const tienVuotKhoanNLTrenCongBGDRaw =
        soCongNhomNhienLieuBGD > 0
          ? (
              nhanVienNhan /
              soCongNhomNhienLieuBGD
            ) * phanTramFactor
          : 0;

      const duocTinhKhoanNL =
        isYesKhoan_(
          bgd.khoanNguyenLieu
        );

      const tienKhoanNLRaw =
        duocTinhKhoanNL &&
        heSoCong > 0
          ? (
              tienVuotKhoanNLTrenCongBGDRaw *
              soCongNhomNhienLieuBGD
            ) / heSoCong
          : 0;

      rows.push({
        caSanXuat: '',

        maNhanVien:
          bgd.maNhanVien,

        tenNhanVien:
          bgd.tenNhanVien,

        roleBGD:
          bgd.roleBGD,

        nhomViTriKhoanNguyenLieu:
          item.nhomViTriKhoanNguyenLieu,

        phanTramHuong:
          phanTramKhoanNhienLieu,

        heSoCong:
          heSoCong,

        nhanVienNhan:
          round_(
            nhanVienNhan,
            0
          ),

        soCongNhomNhienLieuBGD:
          round_(
            soCongNhomNhienLieuBGD,
            3
          ),

        // Chỉ hiển thị
        tienVuotKhoanNLTrenCongBGD:
          round_(
            tienVuotKhoanNLTrenCongBGDRaw,
            0
          ),

        khoanNguyenLieu:
          bgd.khoanNguyenLieu || 'Có',

        // Dùng tính tổng
        tienKhoanNLRaw:
          tienKhoanNLRaw,

        // Chỉ hiển thị
        tienKhoanNL:
          round_(
            tienKhoanNLRaw,
            0
          )
      });
    });
  });

  rows.sort((a, b) => {

    const byMa =
      a.maNhanVien.localeCompare(
        b.maNhanVien,
        'vi',
        {
          numeric: true,
          sensitivity: 'base'
        }
      );

    if (byMa !== 0) return byMa;

    const byRole =
      a.roleBGD.localeCompare(
        b.roleBGD,
        'vi',
        {
          numeric: true,
          sensitivity: 'base'
        }
      );

    if (byRole !== 0) return byRole;

    return a.nhomViTriKhoanNguyenLieu
      .localeCompare(
        b.nhomViTriKhoanNguyenLieu,
        'vi',
        {
          numeric: true,
          sensitivity: 'base'
        }
      );
  });

  return {
    ok: true,
    rows: rows,
    totalRows: rows.length,

    totalSoCongBGD:
      round_(
        rows.reduce(
          (s, r) =>
            s +
            toNumber_(
              r.soCongNhomNhienLieuBGD
            ),
          0
        ),
        3
      ),

    // Cộng RAW, chỉ round sau cùng
    totalMoney:
      round_(
        rows.reduce(
          (s, r) =>
            s +
            toNumber_(
              r.tienKhoanNLRaw
            ),
          0
        ),
        0
      )
  };
}

function buildViTriKhoanNhienLieuBGDItems_() {
  const table = getTable_(CONFIG.SHEETS.VI_TRI_KHOAN_NGUYEN_LIEU);
  const items = [];

  table.rows.forEach(row => {
    const roleBGD = clean_(getRowValue_(row, ['roleBGD', 'role', 'chucVu']));
    if (!roleBGD || normalize_(roleBGD) === normalize_('Công nhân')) return;

    const nhomViTriKhoanNguyenLieu = clean_(getRowValue_(row, ['nhomViTriKhoanNguyenLieu', 'nhóm vị trí khoán NL', 'nhomViTriKhoanNL']));
    if (!nhomViTriKhoanNguyenLieu) return;

    const heSoCongRaw = getRowValue_(row, ['heSoCong', 'hệ số công', 'heSo']);
    const heSoCong = clean_(heSoCongRaw) === '' ? 1 : toNumber_(heSoCongRaw);

    items.push({
      roleBGD: roleBGD,
      nhomViTriKhoanNguyenLieu: nhomViTriKhoanNguyenLieu,
      phanTramKhoanNhienLieu: toNumber_(getRowValue_(row, ['phanTramKhoanNhienLieu', 'phanTram', 'tỷ lệ', 'tyLe'])),
      heSoCong: heSoCong
    });
  });

  return items;
}

function buildHeSoHoTroMap_() {
  const table = getTable_(CONFIG.SHEETS.HE_SO_TINH_TIEN_HO_TRO);
  const map = {
    byNhomTen: {},
    byTen: {}
  };

  table.rows.forEach(row => {
    const keys = Object.keys(row);
    const nhomKey = keys.find(k => normalize_(k) === 'nhomvitri') || 'nhomViTri';
    const tenKey = keys.find(k => normalize_(k) === 'tenvitri') || 'tenViTri';
    const tienKey = keys.find(k => normalize_(k) === 'tienhotro') || 'tienHoTro';
    const loaiKey = keys.find(k => normalize_(k).indexOf('loaitinh') >= 0) || 'loaiTinh';

    const nhomViTri = clean_(row[nhomKey]);
    const tenViTri = clean_(row[tenKey]);
    if (!tenViTri && !nhomViTri) return;

    const item = {
      nhomViTri: nhomViTri,
      tenViTri: tenViTri,
      tienHoTro: toNumber_(row[tienKey]),
      loaiTinh: clean_(row[loaiKey])
    };

    if (nhomViTri || tenViTri) {
      map.byNhomTen[makeKey_(nhomViTri, tenViTri)] = item;
    }

    // Fallback cho dữ liệu hệ số cũ chưa có nhomViTri
    if (tenViTri && !map.byTen[normalize_(tenViTri)]) {
      map.byTen[normalize_(tenViTri)] = item;
    }
  });

  return map;
}

function buildSoNguoiTrongNhomMap_() {
  const map = {};
  const table = getTable_(CONFIG.SHEETS.NHOM_VI_TRI);

  table.rows.forEach(row => {
    const nhomViTri = clean_(
      getRowValue_(row, ['nhomViTri', 'nhóm vị trí'])
    );

    const soNguoiTrongNhom = toNumber_(
      getRowValue_(row, ['soNguoiTrongNhom', 'số người trong nhóm'])
    );

    if (!nhomViTri) return;

    // Chỉ nhận giá trị > 0.
    // Nếu cùng một nhomViTri xuất hiện nhiều dòng thì giá trị sau giống nhau
    // sẽ ghi đè, không ảnh hưởng.
    if (soNguoiTrongNhom > 0) {
      map[normalize_(nhomViTri)] = soNguoiTrongNhom;
    }
  });

  return map;
}

function buildKhoanCongNhanMap_() {
  const map = {};
  getTable_(CONFIG.SHEETS.KHOAN_CONG_NHAN).rows.forEach(row => {
    const key = makeKey_(row.nhomViTri, row.tenNguyenLieu, row.loaiSanPham);
    map[key] = {
      sanLuongKhoan: toNumber_(row.sanLuongKhoan),
      donVi: clean_(row.donVi)
    };
  });
  return map;
}

function buildHeSoKhoanMap_() {
  const map = {};
  getTable_(CONFIG.SHEETS.HE_SO_TINH_TIEN_KHOAN).rows.forEach(row => {
    const key = normalize_(row.maNhanVien);
    map[key] = {
      heSoLuongToiThieuVung: toNumber_(row.heSoLuongToiThieuVung),
      heSoLuongCoBan: toNumber_(row.heSoLuongCoBan),
      heSoLuongKhoan: toNumber_(row.heSoLuongKhoan)
    };
  });
  return map;
}

function buildTyLeHuongMap_() {
  const map = {};
  getTable_(CONFIG.SHEETS.TY_LE_HUONG).rows.forEach(row => {
    const key = makeKey_(row.role, row.nhomViTri);
    map[key] = toNumber_(row.tyLeHuong);
  });
  return map;
}

function buildCongNhanMap_() {
  const map = {};
  getTable_(CONFIG.SHEETS.CONG_NHAN).rows.forEach(row => {
    map[normalize_(row.maNhanVien)] = {
      maNhanVien: clean_(row.maNhanVien),
      tenNhanVien: clean_(row.tenNhanVien),
      role: clean_(row.role),
      caSanXuat: clean_(row.caSanXuat),
      truongCaPhuTrach: clean_(row.truongCaPhuTrach)
    };
  });
  return map;
}
