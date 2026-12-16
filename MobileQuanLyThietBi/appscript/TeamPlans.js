function teamPlansApi(token, action, payload) {
  const user = EquipmentCore.mobileWorkApi(token, "snapshot", {}).user;
  if (!user || !user.email) throw Error("Phiên đăng nhập không hợp lệ.");
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const book = SpreadsheetApp.openById("1GyLKh_9gwPeAzTMuowR3OE8eYnSSnoMPMLnWcUYxpoI");
    const accounts = teamPlanRows_(book.getSheetByName("TaiKhoan"));
    const actor = accounts.find(a => teamPlanKey_(a.tenDangNhap) === teamPlanKey_(user.email));
    if (!actor || !actor.phongSanXuat || !actor.truongNhom) throw Error("Tài khoản cần có phòng sản xuất và trưởng nhóm trong TaiKhoan.");
    const group = JSON.stringify([teamPlanKey_(actor.phongSanXuat), teamPlanKey_(actor.truongNhom)]);
    const members = accounts.filter(a => JSON.stringify([teamPlanKey_(a.phongSanXuat), teamPlanKey_(a.truongNhom)]) === group)
      .filter(a => a.tenDangNhap && a.hoTen).map(a => ({id: teamPlanKey_(a.tenDangNhap), name: a.hoTen}));
    const sheet = book.getSheetByName("KeHoachNhom") || book.insertSheet("KeHoachNhom");
    if (!sheet.getLastRow()) sheet.appendRow(["nhom","loai","tuNgay","denNgay","maViec","noiDung","nguoiThucHien","viecNguon","trangThai","ghiChu","nguoiTao","lucTao","nguoiDanhGia","lucDanhGia","maYeuCau"]);
    const jobs = teamPlanRows_(sheet).filter(j => j.nhom === group);
    const today = Utilities.formatDate(new Date(), "Asia/Ho_Chi_Minh", "yyyy-MM-dd");
    const tomorrow = teamPlanShift_(today, 1);
    const weekday = new Date(today + "T00:00:00Z").getUTCDay();
    const monday = teamPlanShift_(today, weekday === 0 ? 1 : 1 - weekday);
    const sunday = teamPlanShift_(monday, 6);
    const pending = jobs.filter(j => !j.trangThai && teamPlanDue_(j) <= today);
    const name = String(actor.tenDangNhap);
    const now = new Date().toISOString();
    payload = payload || {};
    if (action === "create") {
      if (!/^[a-f0-9-]{36}$/i.test(payload.requestId || "")) throw Error("Mã yêu cầu không hợp lệ.");
      if (jobs.some(j => j.maYeuCau === payload.requestId)) return {saved:true};
      if (pending.length) throw Error("Hãy đánh giá hết các kế hoạch đã đến hạn trước khi đăng ký.");
      const weekly = payload.kind === "week";
      if (!weekly && payload.kind !== "day") throw Error("Loại kế hoạch không hợp lệ.");
      const start = weekly ? monday : tomorrow, end = weekly ? sunday : tomorrow;
      if (payload.period !== start) throw Error("Kỳ đăng ký đã đổi. Vui lòng tải lại.");
      if (!Array.isArray(payload.items) || !payload.items.length || payload.items.length > 50) throw Error("Nhập từ 1 đến 50 công việc.");
      const sourceIds = new Set();
      const classifications = [];
      const sources = teamPlanCarryOptions_(jobs, today);
      const values = payload.items.map(item => {
        const source = item.source ? sources.find(j => j.maViec === item.source) : null;
        if (item.source && (weekly || !source || sourceIds.has(item.source) || jobs.some(j => j.tuNgay === start && j.viecNguon === item.source))) throw Error("Việc làm tiếp không hợp lệ hoặc đã được đăng ký.");
        if (source) sourceIds.add(item.source);
        const text = String(source ? source.noiDung : item.text || "").trim();
        const ids = Array.isArray(item.members) ? [...new Set(item.members)] : [];
        if (!text || text.length > 2000 || !ids.length || ids.some(id => !members.some(m => m.id === id))) throw Error("Kiểm tra nội dung và người thực hiện của từng việc.");
        const from = weekly ? item.from : start, to = weekly ? item.to : end;
        if (!teamPlanValidDate_(from) || !teamPlanValidDate_(to) || from < start || to > end || from > to) throw Error("Khoảng thực hiện phải nằm trong tuần đăng ký.");
        const classification = item.classification ?? source?.phanLoai ?? "Công việc";
        if (!weekly && !["Công việc","Thuê ngoài"].includes(classification)) {
          throw Error("Phân loại công việc không hợp lệ.");
        }
        classifications.push(classification);
        return [group,payload.kind,from,to,Utilities.getUuid(),teamPlanCell_(text),JSON.stringify(members.filter(m => ids.includes(m.id))),source ? source.maViec : "","","",teamPlanCell_(name),now,"","",payload.requestId];
      });
      let width = 15;
      if (!weekly) {
        const headers = sheet.getDataRange().getDisplayValues()[0];
        let column = headers.indexOf("phanLoai");
        if (column < 0) {
          column = headers.length;
          sheet.getRange(1,column+1,1,1).setValues([["phanLoai"]]);
        }
        width = Math.max(width,column+1);
        values.forEach((row,i)=>{
          while (row.length < width) row.push("");
          row[column] = classifications[i];
        });
      }
      sheet.getRange(sheet.getLastRow()+1,1,values.length,width).setNumberFormat("@").setValues(values);
      SpreadsheetApp.flush();
      return {saved:true};
    }
    if (action === "reviewBatch") {
      const {kind,items,extras = []} = payload;
      if (!["day","week"].includes(kind) || !Array.isArray(items) || !Array.isArray(extras) ||
          (!items.length && !extras.length) || extras.length > 50 ||
          (extras.length && (kind !== "day" || payload.day !== today))) {
        throw Error("Danh sách đánh giá không hợp lệ.");
      }
      const eligible = new Map(jobs.filter(j => j.loai === kind && teamPlanDue_(j) <= today)
        .map(j => [j.maViec,j]));
      const seen = new Set();
      const updates = [];
      for (const item of items) {
        const job = item && eligible.get(item.id);
        if (!job || seen.has(item.id)) throw Error("Danh sách công việc đã thay đổi. Hãy tải lại.");
        seen.add(item.id);
        const status = item.status, note = String(item.note || "").trim();
        if (!["Hoàn thành","Chưa hoàn thành","Hủy kế hoạch"].includes(status) ||
            note.length > 2000 || (status !== "Hoàn thành" && !note)) {
          throw Error("Hãy đánh giá đầy đủ và ghi lý do cho các việc chưa hoàn thành hoặc hủy.");
        }
        if (!job.trangThai) {
          updates.push({job,status,note});
        } else if (job.trangThai !== status || job.ghiChu !== note || job.nguoiDanhGia !== name) {
          throw Error("Có công việc đã được đánh giá. Hãy tải lại.");
        }
      }
      if (pending.some(job => job.loai === kind && !seen.has(job.maViec))) {
        throw Error("Còn công việc chưa đánh giá. Hãy tải lại để kiểm tra danh sách.");
      }
      const extraIds = new Set();
      const extraValues = [];
      for (const extra of extras) {
        if (!extra || !/^[a-f0-9-]{36}$/i.test(extra.id || "") || extraIds.has(extra.id)) {
          throw Error("Mã việc phát sinh không hợp lệ.");
        }
        extraIds.add(extra.id);
        const text = String(extra.text || "").trim(), note = String(extra.note || "").trim();
        const cause = String(extra.cause || "").trim(), solution = String(extra.solution || "").trim();
        if (cause.length > 2000 || solution.length > 2000) {
          throw Error("Nguyên nhân và giải pháp tối đa 2.000 ký tự mỗi mục.");
        }
        const assigned = Array.isArray(extra.members) ? [...new Set(extra.members)] : [];
        const people = members.filter(member => assigned.includes(member.id));
        const status = extra.status;
        if (!text || text.length > 2000 || !people.length || people.length !== assigned.length ||
            !["Hoàn thành","Chưa hoàn thành"].includes(status) || note.length > 2000 ||
            (status === "Chưa hoàn thành" && !note)) {
          throw Error("Kiểm tra nội dung, người thực hiện và lý do của từng việc phát sinh.");
        }
        const id = "PS-" + extra.id;
        const saved = eligible.get(id);
        if (saved) {
          if (saved.tuNgay !== today || saved.nguoiTao !== name || saved.noiDung !== text ||
              saved.trangThai !== status || saved.ghiChu !== note ||
              (saved.nguyenNhan || "") !== cause || (saved.giaiPhap || "") !== solution ||
              saved.nguoiThucHien !== JSON.stringify(people)) {
            throw Error("Việc phát sinh đã được lưu với nội dung khác. Hãy tải lại.");
          }
          continue;
        }
        extraValues.push({cause,solution,values:[group,kind,today,today,id,teamPlanCell_(text),JSON.stringify(people),"",
          status,teamPlanCell_(note),teamPlanCell_(name),now,teamPlanCell_(name),now,""]});
      }
      for (const {job,status,note} of updates) {
        sheet.getRange(job.row,9,1,6).setValues([[status,teamPlanCell_(note),teamPlanCell_(job.nguoiTao),job.lucTao,teamPlanCell_(name),now]]);
      }
      if (extraValues.length) {
        const headers = sheet.getDataRange().getDisplayValues()[0].slice();
        const columns = ["nguyenNhan","giaiPhap"].map(key=>{
          const index = headers.indexOf(key);
          if (index >= 0) return index;
          const next = headers.length;
          sheet.getRange(1,next+1,1,1).setValues([[key]]);
          headers.push(key);
          return next;
        });
        const rows = extraValues.map(({cause,solution,values})=>{
          const row = Array.from({length:headers.length},(_,i)=>values[i] || "");
          row[columns[0]] = teamPlanCell_(cause);
          row[columns[1]] = teamPlanCell_(solution);
          return row;
        });
        sheet.getRange(sheet.getLastRow()+1,1,rows.length,headers.length).setNumberFormat("@").setValues(rows);
      }
      SpreadsheetApp.flush();
      return {saved:true};
    }
    if (action === "review") {
      const job = jobs.find(j => j.maViec === payload.id);
      const status = payload.status, note = String(payload.note || "").trim();
      if (!job || teamPlanDue_(job) > today) throw Error("Công việc chưa đến hạn đánh giá.");
      if (job.trangThai) throw Error("Công việc đã được đánh giá. Hãy tải lại.");
      if (!["Hoàn thành","Chưa hoàn thành","Hủy kế hoạch"].includes(status) || note.length > 2000 || (status !== "Hoàn thành" && !note)) throw Error("Chọn kết quả và nhập lý do khi chưa hoàn thành hoặc hủy.");
      sheet.getRange(job.row,9,1,6).setValues([[status,teamPlanCell_(note),teamPlanCell_(job.nguoiTao),job.lucTao,teamPlanCell_(name),now]]);
      SpreadsheetApp.flush();
      return {saved:true};
    }
    if (action === "history") {
      const {kind, from, to} = payload;
      if (!["day","week"].includes(kind) || !teamPlanValidDate_(from) ||
          !teamPlanValidDate_(to) || from > to ||
          (kind === "week" && [from,to].some(day => new Date(day + "T00:00:00Z").getUTCDay() !== 1)))
        throw Error("Khoảng lịch sử không hợp lệ.");
      return teamPlanHistory_(jobs,kind,from,to);
    }
    if (action !== "load") throw Error("Thao tác không hợp lệ.");
    return {carryOptions:teamPlanCarryOptions_(jobs,today),members,today,tomorrow,historyStart:jobs.map(j=>j.tuNgay).filter(teamPlanValidDate_).sort()[0] || today,monday,sunday,weekday,week:teamPlanWeek_(monday),jobs:jobs.filter(j => !j.trangThai || teamPlanDue_(j) >= teamPlanShift_(today,-14)).map(j => ({...j,hanDanhGia:teamPlanDue_(j)})),blocked:pending.length};
  } finally {
    lock.releaseLock();
  }
}
function teamPlanRows_(sheet) {
  if (!sheet) throw Error("Thiếu sheet TaiKhoan.");
  const [headers,...rows] = sheet.getDataRange().getDisplayValues();
  return rows.map((row,index) => Object.assign({row:index+2},Object.fromEntries(headers.map((key,i) => [key.trim(),(row[i] || "").trim()]))));
}
function teamPlanCell_(value) { return /^[=+@'-]/.test(value) ? "'" + value : value; }
function teamPlanKey_(value) { return String(value || "").trim().normalize("NFC").toLowerCase(); }
function teamPlanShift_(date, days) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate()+days);
  return d.toISOString().slice(0,10);
}
function teamPlanValidDate_(date) {
  try { return /^\d{4}-\d{2}-\d{2}$/.test(date) && teamPlanShift_(date,0) === date; } catch (_) { return false; }
}
function teamPlanWeek_(monday) {
  const thursday = teamPlanShift_(monday,3), year = thursday.slice(0,4);
  const day = (Date.parse(thursday)-Date.parse(year+"-01-01"))/86400000;
  return "Tuần " + (Math.floor(day/7)+1) + "/" + year;
}

function teamPlanDue_(job) {
  if (job.loai !== "week") return job.denNgay;
  const weekday = new Date(job.denNgay + "T00:00:00Z").getUTCDay();
  return teamPlanShift_(job.denNgay, (7-weekday)%7);
}

function teamPlanCarryOptions_(jobs, today) {
  const continued = new Set(jobs.map(job => job.viecNguon).filter(Boolean));
  return jobs.filter(job => job.loai === "day" && job.denNgay <= today &&
    job.trangThai === "Chưa hoàn thành" && !continued.has(job.maViec))
    .sort((a,b) => a.denNgay.localeCompare(b.denNgay))
    .map(({maViec, noiDung, denNgay, phanLoai}) => ({maViec, noiDung, denNgay, ...(phanLoai === "Thuê ngoài" ? {phanLoai} : {})}));
}

function teamPlanMonday_(day) {
  const weekday = new Date(day + "T00:00:00Z").getUTCDay();
  return teamPlanShift_(day, -((weekday + 6) % 7));
}
function teamPlanHistory_(jobs, kind, from, to) {
  const groups = new Map();
  jobs.filter(j => j.loai === kind && teamPlanValidDate_(j.tuNgay)).forEach(job => {
    const start = kind === "week" ? teamPlanMonday_(job.tuNgay) : job.tuNgay;
    if (start < from || start > to) return;
    if (!groups.has(start)) groups.set(start, {
      start, end:kind === "week" ? teamPlanShift_(start,6) : start,
      title:kind === "week" ? teamPlanWeek_(start) : "", jobs:[]
    });
    groups.get(start).jobs.push(job);
  });
  return [...groups.values()].sort((a,b) => b.start.localeCompare(a.start));
}
