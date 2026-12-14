function adminTeamPlansReport(token, filters) {
  adminBeginRequest_();
  requireAdminSession_(token);
  const {mode, from, to} = filters || {};
  const valid = day => typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10) === day;
  if (!["overview","day","week"].includes(mode) || !valid(from) || !valid(to) || from > to) {
    throw Error("Khoảng báo cáo không hợp lệ.");
  }
  const sheet = adminWorkbook_().getSheetByName("KeHoachNhom");
  if (!sheet || sheet.getLastRow() < 2) return [];
  const [headers,...rows] = sheet.getDataRange().getDisplayValues();
  const fields = ["nhom","loai","tuNgay","denNgay","maViec","noiDung","nguoiThucHien","trangThai","ghiChu","nguoiTao","lucTao","nguoiDanhGia","lucDanhGia"];
  const index = fields.map(field => headers.indexOf(field));
  if (index.includes(-1)) throw Error("Sheet KeHoachNhom thiếu cột báo cáo.");
  const jobs = [];
  for (const row of rows) {
    const job = Object.fromEntries(fields.map((field,i) => [field,row[index[i]].trim()]));
    if (!job.maViec || !["day","week"].includes(job.loai) || (mode !== "overview" && job.loai !== mode) ||
        !valid(job.tuNgay) || !valid(job.denNgay)) continue;
    const start = new Date(job.tuNgay), end = new Date(job.denNgay);
    if (job.loai === "week") {
      start.setUTCDate(start.getUTCDate() - (start.getUTCDay()+6)%7);
      end.setTime(start.getTime()+6*86400000);
    }
    const period = start.toISOString().slice(0,10);
    if (period > to || end.toISOString().slice(0,10) < from) continue;
    let department = "", leader = "", people = [];
    try {
      const group = JSON.parse(job.nhom);
      if (Array.isArray(group)) [department,leader] = group;
    } catch (error) {}
    try {
      const members = JSON.parse(job.nguoiThucHien);
      if (Array.isArray(members)) people = members.map(member => member.name).filter(Boolean);
    } catch (error) {}
    jobs.push({...job, department:department || "Chưa xác định", leader:leader || "", people, period,
      extra:job.maViec.startsWith("PS-")});
  }
  if (mode !== "overview" && jobs.length) {
    const names = new Map(readAdminRows_("TaiKhoan").map(row => [
      adminNorm_(row.tenDangNhap), row.hoTen
    ]));
    for (const job of jobs) {
      job.creatorName = names.get(adminNorm_(job.nguoiTao)) || job.nguoiTao;
      job.reviewerName = names.get(adminNorm_(job.nguoiDanhGia)) || job.nguoiDanhGia;
    }
  }
  return jobs.sort((a,b) => b.period.localeCompare(a.period) || a.department.localeCompare(b.department,"vi"));
}
