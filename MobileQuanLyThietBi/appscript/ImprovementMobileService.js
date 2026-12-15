const PROJECT_BOOK_ID = "1GyLKh_9gwPeAzTMuowR3OE8eYnSSnoMPMLnWcUYxpoI";

function improvementMobile(token, action, input) {
  const user = EquipmentCore.mobileWorkApi(token,"snapshot",{}).user;
  const norm = value => String(value || "").trim().toLocaleLowerCase("vi");
  const actor = norm(user.email);
  const book = SpreadsheetApp.openById(PROJECT_BOOK_ID);
  const read = name => {
    const sheet = book.getSheetByName(name);
    if (!sheet) throw Error("Admin cần mở Dự án Cải tiến để khởi tạo các sheet.");
    const [headers,...values] = sheet.getDataRange().getDisplayValues();
    return values.filter(row=>row.some(Boolean)).map(row=>Object.fromEntries(headers.map((key,i)=>[key.trim(),row[i] || ""])));
  };
  const accounts = read("TaiKhoan");
  const account = accounts.find(row=>norm(row.tenDangNhap)===actor);
  if (!actor || !account || !["kỹ thuật","ky thuat"].includes(norm(account.phongBan))) {
    throw Error("Menu Dự án dành cho tài khoản thuộc bộ phận Kỹ thuật.");
  }
  const p = input || {};
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const assigned = read("DuAnCongViec");
    const mine = assigned.filter(task=>norm(task.nguoiThucHien)===actor);
    const allProjects = read("DuAnCaiTien");
    const owned = new Set(allProjects.filter(project=>norm(project.phuTrach)===actor).map(project=>project.id));
    const projectIds = new Set([...owned,...mine.map(task=>task.duAnId)]);
    const projects = allProjects.filter(project=>projectIds.has(project.id));
    const tasks = assigned.filter(task=>owned.has(task.duAnId) || norm(task.nguoiThucHien)===actor);
    const taskIds = new Set(tasks.map(task=>task.id));
    const reports = read("DuAnBaoCao").filter(report=>owned.has(report.duAnId) || taskIds.has(report.congViecId));
    const reportIds = new Set(reports.filter(report=>projectIds.has(report.duAnId)).map(report=>report.id));
    const photos = read("DuAnAnhBaoCao").filter(photo=>reportIds.has(photo.baoCaoId));
    if (action === "load") return {
      projects:projects.map(project=>({...project,mine:owned.has(project.id)})),
      tasks:tasks.map(task=>({...task,mine:norm(task.nguoiThucHien)===actor})),
      reports,photos:photos.map(({id,baoCaoId,tenAnh})=>({id,baoCaoId,tenAnh})),
      staff:accounts.map(row=>[norm(row.tenDangNhap),row.hoTen]),
      today:Utilities.formatDate(new Date(),"Asia/Ho_Chi_Minh","yyyy-MM-dd")
    };
    if (action === "photo") {
      const photo = photos.find(item=>item.id===p.id);
      if (!photo) throw Error("Không có quyền xem ảnh.");
      const blob = DriveApp.getFileById(photo.driveFileId).getBlob();
      if (!["image/jpeg","image/png","image/webp"].includes(blob.getContentType())) throw Error("Ảnh không hợp lệ.");
      return "data:"+blob.getContentType()+";base64,"+Utilities.base64Encode(blob.getBytes());
    }
    if (!["report","updateStatus"].includes(action)) throw Error("Thao tác không hợp lệ.");
    const project = projects.find(item=>item.id===p.projectId);
    const task = p.taskId ? mine.find(item=>item.id===p.taskId && item.duAnId===p.projectId) : null;
    if (!project || project.trangThai==="Đã đóng" || (p.taskId ? !task : !owned.has(p.projectId))) {
      throw Error("Bạn không thể cập nhật công việc hoặc dự án này.");
    }
    const statuses = ["Chưa bắt đầu","Đang làm","Tạm dừng","Hoàn thành"];
    const taskSheet = book.getSheetByName("DuAnCongViec");
    const taskRow = task ? taskSheet.getRange(2,1,taskSheet.getLastRow()-1,1).getDisplayValues().findIndex(row=>row[0]===task.id)+2 : 0;
    if (task && taskRow < 2) throw Error("Không tìm thấy đầu việc.");
    if (action === "updateStatus") {
      if (!task || !statuses.includes(p.status)) throw Error("Chọn trạng thái hợp lệ cho đầu việc của bạn.");
      const completedAt = p.status==="Hoàn thành" ? task.lucHoanThanh || new Date().toISOString() : "";
      if (task.trangThai !== p.status || task.lucHoanThanh !== completedAt) {
        const range = taskSheet.getRange(taskRow,6,1,4);
        const [values] = range.getValues();
        values[0] = p.status;
        values[3] = completedAt;
        range.setValues([values]);
        SpreadsheetApp.flush();
      }
      return {status:p.status,completedAt};
    }
    if (!/^[a-f0-9-]{36}$/i.test(p.id || "")) throw Error("Mã báo cáo không hợp lệ.");
    const summary = String(p.description || "").trim(), blockers = String(p.blockers || "").trim();
    const changeStatus = task && p.status != null;
    if (!summary || summary.length>2500 || blockers.length>2000 || (changeStatus && !statuses.includes(p.status))) {
      throw Error("Kiểm tra nội dung báo cáo và trạng thái.");
    }
    if (reports.some(report=>report.id===p.id && norm(report.nguoiGui)===actor)) return {ok:true};
    const files = p.files || [];
    if (!Array.isArray(files) || files.length>5 ||
        files.reduce((sum,file)=>sum+String(file && file.data || "").length,0)>12000000) {
      throw Error("Chọn tối đa 5 ảnh và tổng dung lượng ảnh tối đa 8 MB.");
    }
    const blobs = files.map(file=>{
      const match = /^data:(image\/(?:jpeg|png|webp));base64,([a-zA-Z0-9+/=]+)$/.exec(file && file.data || "");
      if (!match) throw Error("Chọn ảnh JPG, PNG hoặc WebP.");
      const name = String(file.name || "Ảnh").slice(0,150);
      return Utilities.newBlob(Utilities.base64Decode(match[2]),match[1],name);
    });
    const now = new Date().toISOString();
    const safe = values => values.map(value=>/^[=+\-@]/.test(value) ? "'"+value : value);
    const reportSheet = book.getSheetByName("DuAnBaoCao");
    const photoSheet = book.getSheetByName("DuAnAnhBaoCao");
    const created = [];
    const reportRow = reportSheet.getLastRow()+1, photoRow = photoSheet.getLastRow()+1;
    let wroteReport = false, wrotePhotos = false, wroteTask = false;
    try {
      if (blobs.length) {
        const props = PropertiesService.getScriptProperties();
        let rootId = props.getProperty("ImprovementProjectsPhotoFolder");
        if (!rootId) {
          rootId = DriveApp.createFolder("Ảnh báo cáo dự án cải tiến").getId();
          props.setProperty("ImprovementProjectsPhotoFolder",rootId);
        }
        const rootFolder = DriveApp.getFolderById(rootId);
        const folders = rootFolder.getFoldersByName(project.id);
        const folder = folders.hasNext() ? folders.next() : rootFolder.createFolder(project.id);
        for (const blob of blobs) created.push(folder.createFile(blob));
        const rows = created.map(file=>safe([Utilities.getUuid(),p.id,file.getId(),file.getName(),"",actor,now]));
        wrotePhotos = true;
        photoSheet.getRange(photoRow,1,rows.length,7).setNumberFormat("@").setValues(rows);
      }
      wroteReport = true;
      reportSheet.getRange(reportRow,1,1,8).setNumberFormat("@")
        .setValues([safe([p.id,project.id,task?.id || "",summary,blockers,task ? (changeStatus ? p.status : task.trangThai) : "",actor,now])]);
      if (changeStatus) {
        wroteTask = true;
        taskSheet.getRange(taskRow,6).setValue(p.status);
        taskSheet.getRange(taskRow,9).setNumberFormat("@")
          .setValue(p.status==="Hoàn thành" ? task.lucHoanThanh || now : "");
      }
      SpreadsheetApp.flush();
    } catch (error) {
      if (wroteTask) {
        try {
          taskSheet.getRange(taskRow,6).setValue(task.trangThai);
          taskSheet.getRange(taskRow,9).setValue(task.lucHoanThanh);
        } catch (_) {}
      }
      if (wroteReport) try { reportSheet.getRange(reportRow,1,1,8).clearContent(); } catch (_) {}
      if (wrotePhotos) try { photoSheet.getRange(photoRow,1,created.length,7).clearContent(); } catch (_) {}
      for (const file of created) try { file.setTrashed(true); } catch (_) {}
      throw error;
    }
    return {ok:true};
  } finally {
    lock.releaseLock();
  }
}
