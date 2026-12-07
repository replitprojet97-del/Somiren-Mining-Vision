---
name: ExcelJS compatibility
description: Buffer typing and archive-engine compatibility constraints for financial workbooks.
---

ExcelJS 4.4.0's `xlsx.load` parameter can disagree with Node's generic `Buffer` type even though a normal Buffer works at runtime. When necessary, cast the Buffer through `unknown` to `Parameters<typeof workbook.xlsx.load>[0]` at the load boundary.

**Why:** The compiler error is a type-definition mismatch, not evidence that the workbook bytes need conversion or that runtime parsing is unsafe.

**How to apply:** Keep the cast local to `xlsx.load` and retain separate validation of file size, archive structure, and workbook contents.

Do not force ExcelJS 4's archive engine onto a newer major merely to remove transitive advisories.

**Why:** Newer archive engines normalize streams by calling `pipe()` synchronously, while ExcelJS's legacy internal stream returns a promise. Ordinary buffered exports can pass even when streamed workbook exports fail.

**How to apply:** Prefer compatible fixes in the affected transitive dependencies. Validate both a buffered save/load round trip and a streamed writer before accepting archive changes; revisit the constraint when ExcelJS changes its internal stream.
