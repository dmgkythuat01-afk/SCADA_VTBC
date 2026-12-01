using System;
using System.Collections.Generic;
using System.Linq;
using System.Globalization;
using Newtonsoft.Json;

namespace CanScadaVienTreoBC.Models
{
    public class KeHoachEpMangInModel
    {
        public string IdEpMangIn { get; set; }
        [JsonProperty("congDoan")]
        public string CongDoan { get; set; }
        [JsonProperty("cheDoKeHoach")]
        public string CheDoKeHoach { get; set; }
        public bool NhanPhatSinh { get { return CheDoKeHoach == "PHAT_SINH"; } }
        public string STT { get; set; }
        [JsonProperty("phienBan")]
        public int PhienBan { get; set; }
        [JsonProperty("tenSanPham")]
        public string TenSanPham { get; set; }
        [JsonProperty("thoiGianTao")]
        public string ThoiGianTao { get; set; }
        [JsonProperty("trangThai")]
        public string TrangThai { get; set; }
        [JsonProperty("items")]
        public List<ThungEpMangInModel> Items { get; set; }
        public string DisplayText
        {
            get { return (CongDoan == "combo5" ? "[Combo 5] " : "[Ép màng in] ") + STT + " - " + TenSanPham + " - " + (NhanPhatSinh ? "Nhận phát sinh" : "Chọn trước") + " - " + ThoiGianTao + " - " + TrangThai; }
        }
    }

    public class ThungEpMangInModel
    {
        public string IdThungDungVi { get; set; }
        public string IdLapVi { get; set; }
        [JsonProperty("trangThaiXuat")]
        public string TrangThaiXuat { get; set; }
        [JsonProperty("daXuat")]
        public bool DaXuat { get; set; }
        [JsonProperty("soLuongViDaXuat")]
        public decimal SoLuongViDaXuat { get; set; }
        [JsonProperty("thoiGianXuat")]
        public string ThoiGianXuat { get; set; }
        [JsonProperty("ngaySanXuatFIFO")]
        public string NgaySanXuatFifo { get; set; }
        [JsonProperty("daGhiEpMangIn")]
        public bool DaGhiEpMangIn { get; set; }
        public DateTime? NgaySanXuatDate
        {
            get
            {
                DateTime date;
                return DateTime.TryParseExact(NgaySanXuatFifo, "yyyy-MM-dd", CultureInfo.InvariantCulture,
                    DateTimeStyles.None, out date) ? (DateTime?)date.Date : null;
            }
        }
        public string NgaySanXuatDisplay
        {
            get { return NgaySanXuatDate.HasValue ? NgaySanXuatDate.Value.ToString("dd/MM/yyyy") : "Thiếu NSX"; }
        }
    }

    public static class EpMangInPlanRules
    {
        public static string Validate(KeHoachEpMangInModel plan, string boxId)
        {
            if (plan == null || string.IsNullOrWhiteSpace(plan.IdEpMangIn) || plan.PhienBan < 1)
                return "Vui lòng tải và chọn kế hoạch ép màng in trước khi quét thùng.";
            if (string.IsNullOrWhiteSpace(boxId)) return "Vui lòng nhập hoặc quét mã thùng.";
            var matches = (plan.Items ?? new List<ThungEpMangInModel>()).Where(item =>
                string.Equals((item.IdThungDungVi ?? "").Trim(), boxId.Trim(), StringComparison.OrdinalIgnoreCase)).ToList();
            if (matches.Count == 0) return "Sai thùng: " + boxId + " không thuộc kế hoạch đang chọn.";
            if (matches.Count != 1) return "Mã thùng bị trùng trong kế hoạch. Vui lòng kiểm tra lại dữ liệu.";
            if (!matches[0].DaXuat || matches[0].SoLuongViDaXuat <= 0)
                return "Thùng " + boxId + " chưa được xác nhận xuất theo kế hoạch.";
            if (matches[0].DaGhiEpMangIn) return "Thùng " + boxId + " đã lưu EpMangIn, không được lưu lại.";
            if (plan.NhanPhatSinh || plan.CongDoan == "combo5") return ""; // Live receiving API validates FIFO/exception before issuing.
            var pending = plan.Items.Where(item => !item.DaGhiEpMangIn).ToList();
            var unknown = pending.FirstOrDefault(item => !item.NgaySanXuatDate.HasValue);
            if (unknown != null) return "Thùng " + unknown.IdThungDungVi + " thiếu hoặc sai ngày sản xuất. Vui lòng tải lại/kiểm tra dữ liệu.";
            DateTime oldest = pending.Min(item => item.NgaySanXuatDate.Value);
            if (matches[0].NgaySanXuatDate.Value != oldest)
                return "Sai thứ tự ngày sản xuất. Phải làm hết " + pending.Count(item => item.NgaySanXuatDate.Value == oldest) +
                    " thùng ngày " + oldest.ToString("dd/MM/yyyy") + " trước; thùng đang quét thuộc ngày " + matches[0].NgaySanXuatDisplay + ".";
            return "";
        }
    }
}
