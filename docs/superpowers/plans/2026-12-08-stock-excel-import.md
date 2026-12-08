# Stock quantity import implementation plan

**Goal:** Add a file picker to current/opening stock menus. Match four fields and replace only khoiLuongNhap in the selected sheet, with per-row results.

**Architecture:** New StockExcelImportGs.js validates and previews rows, fingerprints relevant target state, then revalidates under ScriptLock before grouped writes to the single quantity column. New StockExcelImportClient.html parses one-sheet Excel locally using pinned SheetJS (native xlsx/xls); handles the app's HTML-xls exports using their Vietnamese number convention. No Drive upload, source sheet replacement, inserts, deletes, or other-field changes. Reuse current inventory authentication.

**Matching decisions:** Exact NFC/trim comparison of maNguyenLieu, MaKeToan, tenNguyenLieu and LotNo; case is preserved. Blank accounting code/lot matches only the same blank value; missing material code/name is an error. Duplicate keys on either side skip all ambiguous input rows. Quantity must be nonnegative finite numeric (zero valid); native Excel numeric cells use raw values, ambiguous formatted text is rejected. Preserve zero-padded text identifiers.

**Flow:** User selects target through its menu button → native file dialog → local parse → server preview counts, sample changes and errors → explicit confirmation → server stale check and quantity-only writes → report confirmed updates, unchanged rows and errors (downloadable) → refresh only the corresponding stock view. No production import will be executed during verification.

- [x] Write mapping/auth/duplicate/zero/stale/quantity-only/partial-write tests and watch red.
- [x] Implement server preview and commit, with fingerprints and targeted batching, no inserts or deletes.
- [x] Implement local file parser, one-sheet/header validation, modal preview/results, two menu buttons and targeted refresh.
- [x] Test real xlsx/xls/HTML parsing and browser flow, server regressions and independent review.
- [x] Compare cloud baseline, deploy existing QuanLyKho URL, verify sources, push only authorized files to Git. Leave untracked QuanLyCongViec untouched.

## Verification and usage

- File constraints: `.xlsx` or `.xls`, one worksheet, headers on row 1, at most 20,000 data rows / 10 MB. Required column names are exactly the four matching keys plus `khoiLuongNhap`; other file columns are ignored. Native Excel numeric cells preserve decimals; formatted text quantities must be converted to numeric cells. Existing HTML-xls exports use Vietnamese grouping/decimal conventions.
- Browser test used real XLSX, BIFF8 XLS and HTML-xls files against mock stock only: picker, zero-padded codes, preview, stale reconfirmation, quantity updates, target isolation, error reporting, refresh and mobile containment passed. Desktop screenshot inspected; hidden-button CSS fixed.
- All 77 warehouse tests passed. Independent review findings resolved: snapshot replacement now shares the import lock; parser uses A1-origin ranges consistently and rejects misplaced header rows/date-valued keys/quantities.
- Read-only live preview validated both target schemas and digest generation. No production import or quantity update was executed during verification.
- Deployed QuanLyKho stable v82; all 28 deployed files matched local source and the public dialog rendered. Pinned SheetJS 0.20.3 loads from its official CDN with SHA-384 integrity checking; workbook content is parsed locally, not uploaded to the CDN or Drive.
- After choosing a file, review counts/sample/errors and click **Xác nhận cập nhật**. Final results distinguish updated, unchanged and failed/unconfirmed rows; errors can be downloaded. Reopening the same file rechecks current balances and does not add quantities cumulatively.
