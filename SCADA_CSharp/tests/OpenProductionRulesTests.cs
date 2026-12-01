using System;
using System.Collections.Generic;
using CanScadaVienTreoBC.Models;
class OpenProductionRulesTests {
 static void Assert(bool ok,string msg){if(!ok)throw new Exception(msg);}
 static void Main(){
  var p=new KeHoachEpMangInModel{IdEpMangIn="P",PhienBan=1,CheDoKeHoach="PHAT_SINH",CongDoan="film",Items=new List<ThungEpMangInModel>{new ThungEpMangInModel{IdThungDungVi="A",DaXuat=true,SoLuongViDaXuat=10,NgaySanXuatFifo="2026-11-01"},new ThungEpMangInModel{IdThungDungVi="B",DaXuat=true,SoLuongViDaXuat=10,NgaySanXuatFifo="2026-11-02"}}};
  Assert(EpMangInPlanRules.Validate(p,"B")=="","An open box accepted by server may have a recorded FIFO exception");
  Assert(EpMangInPlanRules.Validate(p,"UNKNOWN")!="","Open still requires successful receiving, not arbitrary box bypass");
  p.Items[1].DaGhiEpMangIn=true;Assert(EpMangInPlanRules.Validate(p,"B")!="","Saved box cannot be repeated");
  p.Items[1].DaGhiEpMangIn=false;p.CheDoKeHoach="CHON_TRUOC";Assert(EpMangInPlanRules.Validate(p,"B")!="","Fixed film FIFO remains strict");
  p.CongDoan="combo5";Assert(EpMangInPlanRules.Validate(p,"B")=="","Combo receiving uses live server FIFO confirmation");
  Console.WriteLine("PASS open and fixed plan receiving rules");
 }
}
