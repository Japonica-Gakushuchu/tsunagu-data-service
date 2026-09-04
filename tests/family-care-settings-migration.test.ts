import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

describe("family care settings compatibility migration", () => {
  it("repairs legacy mojibake values and the update RPC contract", async () => {
    const sql = await readFile(new URL("../supabase/migrations/20260904100000_repair_family_care_settings_labels.sql", import.meta.url), "utf8");
    for (const value of ["毎日", "週5回", "週3回", "週1回", "9:00〜11:00", "10分後に再発信", "その日は再発信しない", "家族へ近況として通知"]) expect(sql).toContain(value);
    expect(sql).toContain("pg_get_functiondef");
    expect(sql).toContain("update_family_settings");
  });
});
