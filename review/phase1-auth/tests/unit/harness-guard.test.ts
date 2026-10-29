import { describe, expect, it } from "vitest";
import { assertIsolated } from "../../harness/db.ts";

describe("integration harness guard", () => {
  it("refuses missing, remote or hosted database URLs", () => {
    expect(() => assertIsolated(undefined)).toThrow(/BLOCKED/);
    expect(() => assertIsolated("postgres://u@db.example.com:5432/postgres")).toThrow(/loopback/);
    expect(() => assertIsolated("postgres://u@10.0.0.5:6543/postgres")).toThrow(/loopback/);
    expect(() => assertIsolated("postgres://postgres.supabase@127.0.0.1:5432/postgres")).toThrow(/hosted/);
  });
  it("accepts a loopback disposable server", () => {
    expect(assertIsolated("postgres://review@127.0.0.1:54330/postgres").port).toBe("54330");
  });
});
