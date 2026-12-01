using System;
using System.Collections.Generic;
using CanScadaVienTreoBC.Models;
using Newtonsoft.Json;

class EpMangInPlanRulesTests
{
    static void Assert(bool condition, string message) { if (!condition) throw new Exception(message); }
    static void Main()
    {
        var plan = new KeHoachEpMangInModel {
            IdEpMangIn = "P", PhienBan = 2,
            Items = new List<ThungEpMangInModel> {
                new ThungEpMangInModel { IdThungDungVi = "ISSUED", DaXuat = true, SoLuongViDaXuat = 30, NgaySanXuatFifo = "2026-11-18" },
                new ThungEpMangInModel { IdThungDungVi = "WAIT", DaXuat = false, SoLuongViDaXuat = 0, NgaySanXuatFifo = "2026-11-18" }
            }
        };
        Assert(EpMangInPlanRules.Validate(null, "ISSUED") != "", "Require selected plan");
        Assert(EpMangInPlanRules.Validate(plan, " issued ") == "", "Accept exact issued box with whitespace/case normalization");
        Assert(EpMangInPlanRules.Validate(plan, "OTHER") != "", "Reject wrong plan box");
        Assert(EpMangInPlanRules.Validate(plan, "WAIT") != "", "Reject unissued box");
        Assert(EpMangInPlanRules.Validate(plan, "") != "", "Reject empty scan");
        plan.Items.Add(plan.Items[0]);
        Assert(EpMangInPlanRules.Validate(plan, "ISSUED") != "", "Reject duplicate box definition");
        var decoded = JsonConvert.DeserializeObject<KeHoachEpMangInModel>(
            "{\"IdEpMangIn\":\"P\",\"phienBan\":2,\"items\":[{\"IdThungDungVi\":\"B\",\"daXuat\":true,\"soLuongViDaXuat\":10,\"ngaySanXuatFIFO\":\"2026-11-18\"}]}");
        Assert(EpMangInPlanRules.Validate(decoded, "B") == "", "Accept actual API JSON shape");
        decoded.Items.Clear();
        foreach (int day in new[] { 18, 19, 20 })
            for (int i = 1; i <= (day == 18 ? 5 : day == 19 ? 8 : 10); i++)
                decoded.Items.Add(new ThungEpMangInModel { IdThungDungVi = day + "-" + i,
                    DaXuat = true, SoLuongViDaXuat = 10, NgaySanXuatFifo = "2026-11-" + day });
        Assert(EpMangInPlanRules.Validate(decoded, "19-1") != "", "Day 19 blocked by day 18");
        Assert(EpMangInPlanRules.Validate(decoded, "18-5") == "", "Any order in day 18");
        foreach (var box in decoded.Items) if (box.NgaySanXuatFifo == "2026-11-18" && box.IdThungDungVi != "18-2") box.DaGhiEpMangIn = true;
        Assert(EpMangInPlanRules.Validate(decoded, "19-1") != "", "One old box still blocks day 19");
        decoded.Items.Find(box => box.IdThungDungVi == "18-2").DaGhiEpMangIn = true;
        Assert(EpMangInPlanRules.Validate(decoded, "19-8") == "", "Unlock day 19 after complete day 18");
        Assert(EpMangInPlanRules.Validate(decoded, "20-1") != "", "Day 20 still blocked by day 19");
        Assert(EpMangInPlanRules.Validate(decoded, "18-1") != "", "Do not process completed box again");
        Console.WriteLine("PASS: selected plan, issued box, pending/wrong/empty/duplicate box and API deserialization");
    }
}
