/** Chạy bằng tài khoản backup, độc lập với các app sản xuất. */
const BACKUP_CONFIG = Object.freeze({
  sourceId: '1yFlCpC6JzLRmv9hukNw05vYpeYmkhXRcPC-0nCNOjAQ',
  backupEmail: 'dmg.cokhi01@gmail.com',
  timeZone: 'Asia/Ho_Chi_Minh',
  folderName: 'BACKUP_V2_SCADA_VTBC',
  handler: 'backupHangNgay'
});

function kiemTraTaiKhoanBackup_() {
  const email = String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase();
  if (email !== BACKUP_CONFIG.backupEmail.toLowerCase()) {
    throw new Error('Hãy đăng nhập và chạy bằng ' + BACKUP_CONFIG.backupEmail + '. Tài khoản đang chạy: ' + (email || 'không xác định'));
  }
  return email;
}

function thuMucBackup_() {
  const props = PropertiesService.getUserProperties();
  const id = props.getProperty('BACKUP_FOLDER_ID');
  if (id) {
    const folder = DriveApp.getFolderById(id);
    if (folder.isTrashed() || !folder.getOwner() || folder.getOwner().getEmail().toLowerCase() !== BACKUP_CONFIG.backupEmail) {
      throw new Error('Thư mục backup phải còn tồn tại và thuộc tài khoản backup.');
    }
    return folder;
  }
  const folder = DriveApp.createFolder(BACKUP_CONFIG.folderName);
  props.setProperty('BACKUP_FOLDER_ID', folder.getId());
  return folder;
}

/** Có thể chạy thủ công; một bản thành công mỗi ngày, không xóa các bản cũ. */
function backupHangNgay() {
  kiemTraTaiKhoanBackup_();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const source = DriveApp.getFileById(BACKUP_CONFIG.sourceId);
    if (source.isTrashed() || source.getMimeType() !== MimeType.GOOGLE_SHEETS) {
      throw new Error('File nguồn không phải Google Sheets hợp lệ hoặc đã bị xóa.');
    }
    const folder = thuMucBackup_();
    const now = new Date();
    const day = Utilities.formatDate(now, BACKUP_CONFIG.timeZone, 'yyyy-MM-dd');
    const name = 'V2_SCADA_VTBC_BACKUP_' + day;
    const found = folder.getFilesByName(name);
    // Tên ổn định giúp phục hồi khi copy thành công nhưng chưa kịp lưu nhật ký.
    if (found.hasNext()) {
      const existing = found.next();
      if (existing.getMimeType() !== MimeType.GOOGLE_SHEETS || existing.getOwner().getEmail().toLowerCase() !== BACKUP_CONFIG.backupEmail) {
        throw new Error('Bản backup cùng tên không hợp lệ, cần kiểm tra thư mục.');
      }
      const result = {success: true, alreadyExists: true, date: day, url: existing.getUrl(), folderUrl: folder.getUrl()};
      console.log(JSON.stringify(result));
      return result;
    }
    const copy = source.makeCopy(name, folder);
    const result = {success: true, alreadyExists: false, date: day, id: copy.getId(), url: copy.getUrl(), folderUrl: folder.getUrl()};
    PropertiesService.getUserProperties().setProperties({
      LAST_BACKUP_AT: now.toISOString(), LAST_BACKUP_ID: copy.getId(), LAST_BACKUP_URL: copy.getUrl()
    });
    console.log(JSON.stringify(result));
    return result;
  } finally {
    lock.releaseLock();
  }
}

/** Chạy một lần: backup thử thành công trước khi tạo lịch 0–1h hàng ngày. */
function caiDatBackupHangNgay() {
  kiemTraTaiKhoanBackup_();
  const result = backupHangNgay();
  // getProjectTriggers chỉ trả về trigger của người đang chạy, không sửa lịch app khác.
  const old = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === BACKUP_CONFIG.handler);
  const created = ScriptApp.newTrigger(BACKUP_CONFIG.handler).timeBased()
    .atHour(0).everyDays(1).inTimezone(BACKUP_CONFIG.timeZone).create();
  old.forEach(t => ScriptApp.deleteTrigger(t));
  console.log('Đã cài lịch backup 0–1h hàng ngày (giờ Việt Nam). Trigger: ' + created.getUniqueId());
  return result;
}

function xemTrangThaiBackup() {
  kiemTraTaiKhoanBackup_();
  const props = PropertiesService.getUserProperties();
  const result = {
    taiKhoan: BACKUP_CONFIG.backupEmail,
    thuMuc: props.getProperty('BACKUP_FOLDER_ID') ? 'https://drive.google.com/drive/folders/' + props.getProperty('BACKUP_FOLDER_ID') : '',
    backupThanhCongGanNhat: props.getProperty('LAST_BACKUP_AT') || '',
    fileGanNhat: props.getProperty('LAST_BACKUP_URL') || '',
    soLichBackup: ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === BACKUP_CONFIG.handler).length
  };
  console.log(JSON.stringify(result));
  return result;
}
