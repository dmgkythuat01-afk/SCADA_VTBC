const IMPROVEMENT_SHEETS = {
  DuAnCaiTien:["id","tenDuAn","mucTieu","phuTrach","ngayBatDau","hanDuAn","trangThai","nguoiTao","lucTao","tenXuong"],
  DuAnCongViec:["id","duAnId","noiDung","nguoiThucHien","hanCongViec","trangThai","nguoiTao","lucTao","lucHoanThanh"],
  DuAnBaoCao:["id","duAnId","congViecId","noiDung","vuongMac","ketQua","nguoiGui","lucGui"],
  DuAnAnhBaoCao:["id","baoCaoId","driveFileId","tenAnh","chuThich","nguoiTai","lucTai"],
  DuAnNhacHan:["id","loai","doiTuongId","nguoiNhan","deadline","mocNgay","lucGui","ketQua"]
};

function improvementAdmin(token, action, input) {
  adminBeginRequest_();
  const user = requireAdminSession_(token);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const book = adminWorkbook_(), sheets = {};
    for (const [name,headers] of Object.entries(IMPROVEMENT_SHEETS)) {
      const sheet = book.getSheetByName(name) || book.insertSheet(name);
      if (name === "DuAnCaiTien" && sheet.getMaxColumns() < headers.length) {
        const count = sheet.getMaxColumns();
        sheet.insertColumnsAfter(count,headers.length-count);
      }
      if (!sheet.getLastRow()) {
        sheet.getRange(1,1,1,headers.length).setValues([headers]).setFontWeight("bold");
        sheet.setFrozenRows(1);
      } else {
        const actual = sheet.getRange(1,1,1,headers.length).getDisplayValues()[0];
        const last = headers.length-1;
        if (name === "DuAnCaiTien" && !actual[last] &&
            headers.slice(0,last).every((key,i) => key === actual[i])) {
          sheet.getRange(1,last+1).setValue(headers[last]).setFontWeight("bold");
          actual[last] = headers[last];
        }
        if (headers.some((key,i) => key !== actual[i])) throw Error("Kiểm tra tiêu đề cột của sheet "+name+".");
      }
      sheets[name] = sheet;
    }
    const read = name => {
      const data = sheets[name].getDataRange().getDisplayValues();
      return data.slice(1).filter(row => row[0]).map(row =>
        Object.fromEntries(IMPROVEMENT_SHEETS[name].map((key,i) => [key,row[i] || ""])));
    };
    const accountSheet = book.getSheetByName("TaiKhoan");
    const [headers,...accounts] = accountSheet.getDataRange().getDisplayValues();
    const idx = key => headers.findIndex(value => adminNorm_(value) === adminNorm_(key));
    const department = idx("phongBan"), login = idx("tenDangNhap"), name = idx("hoTen");
    const staff = new Map();
    if ([department,login,name].every(index => index >= 0)) {
      for (const row of accounts) {
        const id = adminNorm_(row[login]);
        if (id && ["kỹ thuật","ky thuat"].includes(adminNorm_(row[department]))) {
          staff.set(id,row[name].trim() || id);
        }
      }
    }
    const workshops = [...new Set(readAdminRows_("DanhMucXuong")
      .map(row=>String(row.tenXuong || "").trim()).filter(Boolean))]
      .sort((a,b)=>a.localeCompare(b,"vi"));
    const projects = read("DuAnCaiTien");
    const tasks = read("DuAnCongViec");
    if (action === "load") return {
      projects,tasks,reports:read("DuAnBaoCao"),photos:read("DuAnAnhBaoCao"),staff:[...staff],
      today:Utilities.formatDate(new Date(),"Asia/Ho_Chi_Minh","yyyy-MM-dd"),
      staffReady:department >= 0,workshops
    };
    const p = input || {};
    if (!/^[a-f0-9-]{36}$/i.test(p.id || "")) throw Error("Mã yêu cầu không hợp lệ.");
    const validDate = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
    const content = (value,max) => {
      const text = String(value || "").trim();
      if (!text || text.length > max) throw Error("Kiểm tra nội dung bắt buộc và độ dài.");
      return text;
    };
    const person = value => {
      if (!staff.has(value)) throw Error("Chọn tài khoản trong bộ phận Kỹ thuật.");
      return value;
    };
    const append = (name,values) => {
      const sheet = sheets[name];
      sheet.getRange(sheet.getLastRow()+1,1,1,values.length).setNumberFormat("@")
        .setValues([values.map(value => /^[=+\-@]/.test(value) ? "'"+value : value)]);
    };
    const now = new Date().toISOString();
    if (action === "saveProject") {
      const existing = projects.find(item=>item.id===p.id);
      if (!validDate(p.from) || !validDate(p.due) || p.from > p.due) throw Error("Kiểm tra ngày bắt đầu và hạn dự án.");
      if (tasks.some(task => task.duAnId === p.id && (task.hanCongViec < p.from || task.hanCongViec > p.due))) {
        throw Error("Các hạn đầu việc phải nằm trong thời gian dự án.");
      }
      if (!workshops.includes(p.workshop)) throw Error("Chọn xưởng trong danh mục.");
      const workshop = p.workshop;
      const values = [content(p.title,180),content(p.goal,2500),person(p.owner),p.from,p.due];
      if (existing) {
        const sheet = sheets.DuAnCaiTien;
        const row = sheet.getRange(2,1,sheet.getLastRow()-1,1).getDisplayValues().findIndex(cell=>cell[0]===p.id)+2;
        sheet.getRange(row,2,1,5).setValues([values.map(value => /^[=+\-@]/.test(value) ? "'"+value : value)]);
        sheet.getRange(row,10).setNumberFormat("@").setValue(/^[=+\-@]/.test(workshop) ? "'"+workshop : workshop);
      } else append("DuAnCaiTien",[p.id,...values,"Đang thực hiện",user.username,now,workshop]);
    } else if (action === "saveTask") {
      const project = projects.find(item => item.id === p.project);
      if (!project || project.trangThai === "Đã đóng") throw Error("Chọn dự án đang thực hiện.");
      if (!validDate(p.due) || p.due < project.ngayBatDau || p.due > project.hanDuAn) throw Error("Hạn đầu việc phải nằm trong thời gian dự án.");
      const values = [content(p.text,2500),person(p.assignee),p.due];
      const sheet = sheets.DuAnCongViec;
      const existing = tasks.find(item=>item.id===p.id);
      if (existing && existing.duAnId !== p.project) throw Error("Đầu việc không thuộc dự án.");
      if (existing) {
        const row = sheet.getRange(2,1,sheet.getLastRow()-1,1).getDisplayValues().findIndex(cell=>cell[0]===p.id)+2;
        sheet.getRange(row,3,1,3).setValues([values.map(value => /^[=+\-@]/.test(value) ? "'"+value : value)]);
      } else append("DuAnCongViec",[p.id,p.project,...values,"Chưa bắt đầu",user.username,now,""]);
    } else if (action === "closeProject") {
      const project = projects.find(item=>item.id===p.id);
      if (!project) throw Error("Không tìm thấy dự án.");
      const sheet = sheets.DuAnCaiTien;
      const row = sheet.getRange(2,1,sheet.getLastRow()-1,1).getDisplayValues().findIndex(cell=>cell[0]===p.id)+2;
      sheet.getRange(row,7).setValue("Đã đóng");
    } else throw Error("Thao tác không hợp lệ.");
    SpreadsheetApp.flush();
    return {ok:true};
  } finally {
    lock.releaseLock();
  }
}
