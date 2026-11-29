---
name: ExcelJS buffer typing
description: TypeScript compatibility note for loading binary workbooks with ExcelJS and Node Buffer typings.
---

ExcelJS 4.4.0's `xlsx.load` parameter can disagree with Node's generic `Buffer` type even though a normal Buffer works at runtime. When necessary, cast the Buffer through `unknown` to `Parameters<typeof workbook.xlsx.load>[0]` at the load boundary.

**Why:** The compiler error is a type-definition mismatch, not evidence that the workbook bytes need conversion or that runtime parsing is unsafe.

**How to apply:** Keep the cast local to `xlsx.load` and retain separate validation of file size, archive structure, and workbook contents.
