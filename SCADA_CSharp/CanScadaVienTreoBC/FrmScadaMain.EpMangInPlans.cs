using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using System.Windows.Forms;
using CanScadaVienTreoBC.Models;

namespace CanScadaVienTreoBC
{
    public partial class FrmScadaMain
    {
        private bool _changingEpPlanFilter;
        private int _epPlanRequest;
        private bool _productionReceiving;
        private readonly Dictionary<string, int> _combo5Output = new Dictionary<string, int>();

        private void InitializeEpMangInPlans()
        {
            ckHomQuaVaHomNay.Checked = true;
            ck5NgayGanNhat.Checked = false;
            ckHomQuaVaHomNay.CheckedChanged += EpPlanFilter_CheckedChanged;
            ck5NgayGanNhat.CheckedChanged += EpPlanFilter_CheckedChanged;
            btnTaiKHEpMangIn.Click += btnTaiKHEpMangIn_Click;
            cbbKHEpMangIn.DropDownStyle = ComboBoxStyle.DropDownList;
            cbbKHEpMangIn.DisplayMember = "DisplayText";
            cbbKHEpMangIn.DropDownWidth = 950;
            btnTaiKHEpMangIn.Text = "Tải KH ép màng / Combo 5";
            if (cbbLuuDL.Items.Count > 0) cbbLuuDL.Items[0] = "Vỉ / Combo 5";
            cbbKHEpMangIn.SelectedIndexChanged += cbbKHEpMangIn_SelectedIndexChanged;
            txtIdThungViVTBC.TextChanged += (sender, args) => ClearEpPlanPrintContent();
            RenderEpPlanBoxes(null);
        }

        private void ClearEpPlanPrintContent()
        {
            txtLotNoNSXCuNhat.Clear();
            txtNoiDungDongTrenInVi.Clear();
            txtNoiDungDongDuoiInVi.Clear();
        }

        private void EpPlanFilter_CheckedChanged(object sender, EventArgs e)
        {
            if (_changingEpPlanFilter) return;
            _changingEpPlanFilter = true;
            try
            {
                if (sender == ck5NgayGanNhat && ck5NgayGanNhat.Checked) ckHomQuaVaHomNay.Checked = false;
                else if (sender == ckHomQuaVaHomNay && ckHomQuaVaHomNay.Checked) ck5NgayGanNhat.Checked = false;
                if (!ckHomQuaVaHomNay.Checked && !ck5NgayGanNhat.Checked) ckHomQuaVaHomNay.Checked = true;
            }
            finally { _changingEpPlanFilter = false; }
            ++_epPlanRequest; // Discard a response fetched for an old date filter.
            cbbKHEpMangIn.DataSource = null;
            RenderEpPlanBoxes(null);
            ClearEpPlanPrintContent();
            btnTaiKHEpMangIn.Enabled = true;
            btnTaiKHEpMangIn.Text = "Tải KH ép màng / Combo 5";
        }

        private async void btnTaiKHEpMangIn_Click(object sender, EventArgs e)
        {
            int request = ++_epPlanRequest;
            int days = ck5NgayGanNhat.Checked ? 5 : 2;
            btnTaiKHEpMangIn.Enabled = false;
            btnTaiKHEpMangIn.Text = "Đang tải...";
            cbbKHEpMangIn.DataSource = null;
            RenderEpPlanBoxes(null);
            ClearEpPlanPrintContent();
            try
            {
                var data = await _googleSheetApiService.GetScadaEpMangInPlansAsync(days);
                if (IsDisposed || request != _epPlanRequest) return;
                var plans = data.Plans ?? new List<KeHoachEpMangInModel>();
                var trace = data.Trace ?? new CongDoanEpMangInData();
                _dsKeHoachLapVi = trace.KeHoachLapVi ?? new List<KeHoachLapViVTBCModel>();
                _dsKetQuaLapVi = trace.KetQuaLapVi ?? new List<KetQuaLapViModel>();
                _dsChiTietBTPTheoThung = trace.ChiTietBTPTheoThung ?? new List<ChiTietBTPTheoThungModel>();
                HienThiDuLieuCongDoanEpMangIn();
                cbbKHEpMangIn.DataSource = plans;
                AppendLogScada("Đã tải " + plans.Count + " kế hoạch ép màng in theo ngày tạo, " + days + " ngày gần nhất.");
                if (plans.Count == 0) MessageBox.Show("Không có kế hoạch ép màng in trong khoảng ngày đã chọn.");
            }
            catch (Exception ex)
            {
                if (!IsDisposed && request == _epPlanRequest)
                    MessageBox.Show("Không tải được kế hoạch ép màng in: " + ex.Message);
            }
            finally
            {
                if (!IsDisposed && request == _epPlanRequest)
                {
                    btnTaiKHEpMangIn.Enabled = true;
                    btnTaiKHEpMangIn.Text = "Tải KH ép màng / Combo 5";
                }
            }
        }

        private void cbbKHEpMangIn_SelectedIndexChanged(object sender, EventArgs e)
        {
            var plan = cbbKHEpMangIn.SelectedItem as KeHoachEpMangInModel;
            RenderEpPlanBoxes(plan == null ? null : plan.Items);
            txtIdThungViVTBC.Clear();
            ClearEpPlanPrintContent();
        }

        private void RenderEpPlanBoxes(List<ThungEpMangInModel> boxes)
        {
            var grid = dataGridViewIDThungEpMangIn;
            grid.AutoGenerateColumns = false;
            grid.Columns.Clear();
            grid.AllowUserToAddRows = false;
            grid.ReadOnly = true;
            grid.RowHeadersVisible = false;
            grid.AutoSizeColumnsMode = DataGridViewAutoSizeColumnsMode.DisplayedCells;
            grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "IdThungDungVi", DataPropertyName = "IdThungDungVi", HeaderText = "ID thùng" });
            grid.Columns.Add(new DataGridViewTextBoxColumn { DataPropertyName = "NgaySanXuatDisplay", HeaderText = "Ngày sản xuất" });
            grid.Columns.Add(new DataGridViewTextBoxColumn { DataPropertyName = "TrangThaiXuat", HeaderText = "Trạng thái xuất" });
            grid.Columns.Add(new DataGridViewCheckBoxColumn { DataPropertyName = "DaGhiEpMangIn", HeaderText = "Đã lưu ép màng" });
            grid.Columns.Add(new DataGridViewTextBoxColumn { DataPropertyName = "SoLuongViDaXuat", HeaderText = "Số vỉ đã xuất" });
            grid.Columns.Add(new DataGridViewTextBoxColumn { DataPropertyName = "ThoiGianXuat", HeaderText = "Thời gian xuất" });
            grid.DataSource = (boxes ?? new List<ThungEpMangInModel>())
                .OrderBy(box => box.NgaySanXuatDate ?? DateTime.MinValue)
                .ThenBy(box => box.IdThungDungVi).ToList();
            foreach (DataGridViewRow row in grid.Rows)
            {
                var box = row.DataBoundItem as ThungEpMangInModel;
                row.DefaultCellStyle.BackColor = box != null && box.DaGhiEpMangIn ? Color.LightGray :
                    box != null && box.DaXuat ? Color.LightGreen : Color.LightYellow;
            }
            grid.ClearSelection();
        }

        private void MarkEpPlanBoxSaved(KeHoachEpMangInModel savedPlan, string boxId)
        {
            var selected = cbbKHEpMangIn.SelectedItem as KeHoachEpMangInModel;
            foreach (var plan in new[] { savedPlan, selected }.Where(plan => plan != null &&
                plan.IdEpMangIn == savedPlan.IdEpMangIn && plan.PhienBan == savedPlan.PhienBan).Distinct())
                foreach (var box in plan.Items ?? new List<ThungEpMangInModel>())
                    if (string.Equals(box.IdThungDungVi, boxId, StringComparison.OrdinalIgnoreCase)) box.DaGhiEpMangIn = true;
            if (selected != null && selected.IdEpMangIn == savedPlan.IdEpMangIn && selected.PhienBan == savedPlan.PhienBan)
            {
                RenderEpPlanBoxes(selected.Items);
                ClearEpPlanPrintContent();
            }
        }

        private void SetProductionInputsEnabled(bool enabled)
        {
            if (IsDisposed) return;
            cbbKHEpMangIn.Enabled = enabled;
            btnTaiKHEpMangIn.Enabled = enabled;
            ckHomQuaVaHomNay.Enabled = enabled;
            ck5NgayGanNhat.Enabled = enabled;
            txtIdThungViVTBC.ReadOnly = !enabled;
            btnLuuDuLieuInDate.Enabled = enabled;
        }

        private bool SameProductionScan(KeHoachEpMangInModel plan, string box, string actor)
        {
            return !IsDisposed && ReferenceEquals(cbbKHEpMangIn.SelectedItem, plan) &&
                string.Equals(txtIdThungViVTBC.Text.Trim(), box, StringComparison.OrdinalIgnoreCase) &&
                string.Equals((Form1.nguoiTH ?? "").Trim(), actor, StringComparison.OrdinalIgnoreCase);
        }

        private void ApplyProductionReply(JObject reply, KeHoachEpMangInModel plan)
        {
            var updated = reply["plan"] == null ? null : reply["plan"].ToObject<KeHoachEpMangInModel>();
            if (updated != null) plan.Items = updated.Items;
            var trace = reply["trace"] == null ? null : reply["trace"].ToObject<CongDoanEpMangInData>();
            if (trace != null)
            {
                _dsKeHoachLapVi = _dsKeHoachLapVi.Where(x => !trace.KeHoachLapVi.Any(n => n.IdLapVi == x.IdLapVi)).Concat(trace.KeHoachLapVi).ToList();
                _dsKetQuaLapVi = _dsKetQuaLapVi.Where(x => !trace.KetQuaLapVi.Any(n => n.IdThungDungVi == x.IdThungDungVi)).Concat(trace.KetQuaLapVi).ToList();
                _dsChiTietBTPTheoThung = _dsChiTietBTPTheoThung.Where(x => !trace.ChiTietBTPTheoThung.Any(n => n.IdThungBanThanhPham == x.IdThungBanThanhPham)).Concat(trace.ChiTietBTPTheoThung).ToList();
                HienThiDuLieuCongDoanEpMangIn();
            }
            RenderEpPlanBoxes(plan.Items);
        }

        private string PromptProductionText(string title, string label)
        {
            using (var dialog = new Form { Text = title, Width = 520, Height = 250, StartPosition = FormStartPosition.CenterParent, FormBorderStyle = FormBorderStyle.FixedDialog, MaximizeBox = false, MinimizeBox = false })
            {
                var description = new Label { Text = label, Left = 16, Top = 14, Width = 470, Height = 55, AutoSize = false };
                var input = new TextBox { Left = 16, Top = 75, Width = 470, Font = new Font("Segoe UI", 13), MaxLength = 2000 };
                var ok = new Button { Text = "Xác nhận", Left = 265, Top = 135, Width = 110, Height = 35, DialogResult = DialogResult.OK };
                var cancel = new Button { Text = "Hủy", Left = 385, Top = 135, Width = 100, Height = 35, DialogResult = DialogResult.Cancel };
                dialog.Controls.AddRange(new Control[] { description, input, ok, cancel });
                dialog.AcceptButton = ok; dialog.CancelButton = cancel;
                return dialog.ShowDialog(this) == DialogResult.OK ? input.Text.Trim() : null;
            }
        }

        private async Task<bool> PrepareProductionBoxAsync()
        {
            if (_productionReceiving) return false;
            var plan = cbbKHEpMangIn.SelectedItem as KeHoachEpMangInModel;
            if (plan == null || (!plan.NhanPhatSinh && plan.CongDoan != "combo5")) return ValidateEpPlanBox(true);
            string box = txtIdThungViVTBC.Text.Trim(), actor = (Form1.nguoiTH ?? "").Trim();
            if (box.Length == 0 || actor.Length == 0) { MessageBox.Show("Quét thùng và kiểm tra tài khoản đăng nhập."); return false; }
            _productionReceiving = true; SetProductionInputsEnabled(false);
            try
            {
                var payload = new Dictionary<string, object> { { "id", plan.IdEpMangIn }, { "phienBan", plan.PhienBan }, { "IdThungDungVi", box } };
                var body = new Dictionary<string, object> { { "kind", plan.CongDoan }, { "actor", actor }, { "payload", payload } };
                var preview = await _googleSheetApiService.ProductionPlanRequestAsync("previewProductionBox", body);
                if (!SameProductionScan(plan, box, actor)) return false;
                if (preview["daNhan"] != null && preview["daNhan"].Value<bool>()) { ApplyProductionReply(preview, plan); return true; }
                string reason = "";
                if (preview["canLyDo"] != null && preview["canLyDo"].Value<bool>())
                {
                    reason = PromptProductionText("Chọn ngoài thứ tự ngày sản xuất", Convert.ToString(preview["canhBao"]) + " Nhập lý do:");
                    if (string.IsNullOrWhiteSpace(reason)) return false;
                }
                if (MessageBox.Show("Nhận thùng " + box + " — " + Convert.ToString(preview["soLuongVi"]) + " vỉ?" + Environment.NewLine + Convert.ToString(preview["canhBao"]), "Xác nhận nhận / xuất thùng", MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return false;
                if (!SameProductionScan(plan, box, actor)) return false;
                payload["stamp"] = Convert.ToString(preview["stamp"]); payload["lyDo"] = reason; payload["xacNhanVuot"] = true;
                var received = await _googleSheetApiService.ProductionPlanRequestAsync("receiveProductionBox", body);
                if (!SameProductionScan(plan, box, actor)) return false;
                ApplyProductionReply(received, plan); AppendLogScada("Đã nhận thùng " + box + " vào " + plan.DisplayText);
                return true;
            }
            catch (Exception ex) { if (!IsDisposed) MessageBox.Show(ex.Message + Environment.NewLine + "Nếu mất mạng, quét lại cùng thùng để tiếp tục lệnh cũ.", "Nhận thùng", MessageBoxButtons.OK, MessageBoxIcon.Warning); return false; }
            finally { _productionReceiving = false; SetProductionInputsEnabled(true); }
        }

        private async Task<SaveRowsApiResponse> SaveSelectedProductionResultAsync(KeHoachEpMangInModel plan, string box, string above, string below, DateTime time, string actor, string topHeat, string bottomHeat, string air, string speed)
        {
            if (!plan.NhanPhatSinh && plan.CongDoan != "combo5")
                return await _googleSheetApiService.SaveEpMangInAsync(box, above, below, time, actor, topHeat, bottomHeat, air, speed, plan.IdEpMangIn, plan.PhienBan);
            SetProductionInputsEnabled(false);
            try
            {
                int cartons = 0;
                string key = plan.IdEpMangIn + "|" + box;
                if (plan.CongDoan == "combo5" && !_combo5Output.TryGetValue(key, out cartons))
                {
                    string entered = PromptProductionText("Kết quả đóng combo 5", "Số thùng thành phẩm hoàn thành từ thùng nguồn này (không phải số vỉ):");
                    if (!int.TryParse(entered, out cartons) || cartons <= 0) throw new OperationCanceledException("Chưa ghi kết quả: cần số thùng nguyên dương.");
                    _combo5Output[key] = cartons;
                }
                var payload = new Dictionary<string, object> { { "id", plan.IdEpMangIn }, { "phienBan", plan.PhienBan }, { "IdThungDungVi", box }, { "noiDungDongTren", above }, { "noiDungDongDuoi", below }, { "nhietDoTamTren", topHeat }, { "nhietDoTamDuoi", bottomHeat }, { "giaNhietGio", air }, { "TocDoCat", speed }, { "soLuongThung", cartons } };
                var body = new Dictionary<string, object> { { "kind", plan.CongDoan }, { "actor", actor }, { "payload", payload } };
                if (!SameProductionScan(plan, box, actor)) throw new OperationCanceledException("Phiên đăng nhập hoặc thùng đã thay đổi. Tải lại kế hoạch.");
                var result = await _googleSheetApiService.ProductionPlanRequestAsync("saveProductionResult", body);
                if (!SameProductionScan(plan, box, actor)) throw new OperationCanceledException("Yêu cầu đã gửi bằng tài khoản trước. Tải lại để kiểm tra kết quả.");
                if (result["canXacNhanVuot"] != null && result["canXacNhanVuot"].Value<bool>())
                {
                    if (MessageBox.Show(Convert.ToString(result["canhBao"]), "Vượt kế hoạch", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) { _combo5Output.Remove(key); throw new OperationCanceledException("Đã hủy ghi kết quả vượt kế hoạch. Có thể nhập lại số thùng."); }
                    if (!SameProductionScan(plan, box, actor)) throw new OperationCanceledException("Phiên đăng nhập đã thay đổi. Tải lại kế hoạch.");
                    payload["xacNhanVuot"] = true;
                    result = await _googleSheetApiService.ProductionPlanRequestAsync("saveProductionResult", body);
                    if (!SameProductionScan(plan, box, actor)) throw new OperationCanceledException("Yêu cầu đã gửi bằng tài khoản trước. Tải lại để kiểm tra kết quả.");
                }
                ApplyProductionReply(result, plan);
                return result.ToObject<SaveRowsApiResponse>();
            }
            finally { SetProductionInputsEnabled(true); }
        }

        private bool ValidateEpPlanBox(bool notify)
        {
            string error = EpMangInPlanRules.Validate(cbbKHEpMangIn.SelectedItem as KeHoachEpMangInModel, txtIdThungViVTBC.Text);
            if (string.IsNullOrEmpty(error)) return true;
            txtNoiDungDongTrenInVi.Clear();
            txtNoiDungDongDuoiInVi.Clear();
            if (notify) MessageBox.Show(error, "Kiểm tra thùng ép màng in", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return false;
        }

    }
}
