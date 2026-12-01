# Two-mode production plans implementation plan

**Goal:** Keep preselected box plans and add open receiving plans for film-print/combo5, accepting over-target output with warning.

**Approved behavior:** PCN opens one plan per product without reserving future boxes; operator scans at receiving station, confirms live source quantity, optionally explains FIFO exception, atomically records membership and consumes stock. Existing preselected workflow remains compatible. Open plans explicitly close by PCN. Source is KetQuaLapVi; source quantities are trays, combo output is independently entered cartons.

**Architecture:** New shared `OpenProductionPlansGs.js` provides plan lifecycle and recoverable per-box receiving under the stock API ScriptLock. Frozen detail-row intent precedes stock mutation; retries reconcile before/after snapshots and cannot double-issue. New SCADA API adapter supplies current plans, box preview/receive and trace; existing film save remains guarded; combo results are separate. Append named columns only, keep existing revision and idempotency safeguards.

**Files:** PCN EpMangInBoxesGs/Combo5PlansGs + both clients + index; new OpenProductionPlansGs.js; integrations/OpenProductionScada.js + API routes; active C# plan partial/model/service/scan handler, sanitized copies in SCADA_CSharp. Tests in tests/pcn-khsx and C# checks.

## Constraints and verification
- [x] Snapshot current cloud modules and active C# privately; never expose tokens or signing keys. Retain unrelated active changes.
- [x] Test open create/edit/close, unchanged old clients, source/role/stale guards, cross-plan reservation, FIFO explanation, over-target, retry after each partial write and source conflict.
- [x] Implement PCN two-mode form; hide source picker only for open plans, display mode/actuals, explicit close action. Existing preselected default.
- [x] Implement receiving preview then confirmation, frozen intent and recovery; separate combo result log and idempotent output reporting; do not compare cartons with trays.
- [x] C# same scan area selects film/combo plan, open QR previews fresh stock+trace, confirms and receives before print; fixed plan checks remain; combo output quantity entered at save. Reject stale async responses.
- [x] Compile actual C# project; test JS server and client/browser flows; independent review and resolve significant findings.
- [x] Append live schemas with preservation checks, deploy API and PCN at current URLs, synchronize active API/C# source, commit/push sanitized Git changes. Do not operate production inventory for validation.

## Review focus
Partial Sheets writes/retries; actor/revision changes during dialogs; source consumed by another plan; unconfirmed FIFO/overrun warnings; distinct source trays and combo output cartons; old preselected plans/worker remain valid.

## Release and operating notes

- PCN stable v45, worker stable v46 (open plans excluded from the pre-export list), stock API stable v27. Exact deployed sources and public pages verified; new read route and invalid-actor rejection checked without issuing production stock.
- New `KetQuaSanXuatTheoKeHoach` stores film/combo result intents and completion records; existing plan/detail sheets receive mode, close audit and per-box receiving-intent columns. Schema audit verified existing data/formulas unchanged.
- PCN selects **Chọn thùng trước** (default) or **Nhận thùng phát sinh** when creating. Mode is fixed after creation. Open plans remain available beyond the date filter until closed. Close requires every received box to have a completed result; close reconciles actual output totals.
- C# plan dropdown labels film/combo and receiving mode. Scan + Enter previews current stock, requests FIFO exception reason if necessary, then confirms receiving. Save results using the existing first save option (vỉ); selected plan determines film vs combo storage. Combo asks for carton output. Legacy carton save remains unchanged.
- Active WinForms sources updated with original credentials retained. Private original files saved under solution `backups/OpenPlans_20261201_original`. Build and restart WinForms to use the new code; no running production executable was replaced.
- 118 JS regression tests passed; browser PCN open/fixed create/edit/close and mobile containment passed; new C# rule executable and full active C# source compilation passed. Physical scanner, printer and PLC execution are not part of these checks.
- Independent review findings fixed: reconcile actuals on close after interrupted aggregation; acknowledge exact completed result retries after close; clear carton cache on a definitely cancelled over-target prompt; recheck captured account/selection around async result saving.
- Latest active C# changes (print date permissions/format and fixed-plan FIFO/saved-state checks) were preserved and included in the sanitized Git snapshot.

