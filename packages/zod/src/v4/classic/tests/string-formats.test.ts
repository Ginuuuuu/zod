import { expect, test } from "vitest";

import * as z from "zod/v4";

test("string format methods", () => {
  const a = z.email().min(10);
  const b = z.email().max(10);
  const c = z.email().length(10);
  const d = z.email().uppercase();
  const e = z.email().lowercase();

  // Positive and negative cases for `a`
  expect(a.safeParse("longemail@example.com").success).toBe(true); // Positive
  expect(a.safeParse("ort@e.co").success).toBe(false); // Negative

  // Positive and negative cases for `b`
  expect(b.safeParse("sho@e.co").success).toBe(true); // Positive
  expect(b.safeParse("longemail@example.com").success).toBe(false); // Negative

  // Positive and negative cases for `c`
  expect(c.safeParse("56780@e.co").success).toBe(true); // Positive
  expect(c.safeParse("shoasdfasdfrt@e.co").success).toBe(false); // Negative

  // Positive and negative cases for `d`
  expect(d.safeParse("EMAIL@EXAMPLE.COM").success).toBe(true); // Positive
  expect(d.safeParse("email@example.com").success).toBe(false); // Negative

  // Positive and negative cases for `e`
  expect(e.safeParse("email@example.com").success).toBe(true); // Positive
  expect(e.safeParse("EMAIL@EXAMPLE.COM").success).toBe(false); // Negative
});

test("z.stringFormat", () => {
  const ccRegex = /^(?:\d{14,19}|\d{4}(?: \d{3,6}){2,4}|\d{4}(?:-\d{3,6}){2,4})$/u;

  const a = z
    .stringFormat("creditCard", (val) => ccRegex.test(val), {
      error: `Invalid credit card number`,
    })
    .refine((_) => false, "Also bad");

  expect(a.safeParse("asdf")).toMatchInlineSnapshot(`
    {
      "error": [ZodError: [
      {
        "code": "invalid_format",
        "format": "creditCard",
        "path": [],
        "message": "Invalid credit card number"
      },
      {
        "code": "custom",
        "path": [],
        "message": "Also bad"
      }
    ]],
      "success": false,
    }
  `);
  expect(a.safeParse("1234-5678-9012-3456")).toMatchInlineSnapshot(`
    {
      "error": [ZodError: [
      {
        "code": "custom",
        "path": [],
        "message": "Also bad"
      }
    ]],
      "success": false,
    }
  `);
  expect(a.def.pattern).toMatchInlineSnapshot(`undefined`);

  const b = z
    .stringFormat("creditCard", ccRegex, {
      abort: true,
      error: `Invalid credit card number`,
    })
    .refine((_) => false, "Also bad");

  expect(b.safeParse("asdf")).toMatchInlineSnapshot(`
    {
      "error": [ZodError: [
      {
        "code": "invalid_format",
        "format": "creditCard",
        "path": [],
        "message": "Invalid credit card number"
      }
    ]],
      "success": false,
    }
  `);
  expect(b.safeParse("1234-5678-9012-3456")).toMatchInlineSnapshot(`
    {
      "error": [ZodError: [
      {
        "code": "custom",
        "path": [],
        "message": "Also bad"
      }
    ]],
      "success": false,
    }
  `);
  expect(b.def.pattern).toMatchInlineSnapshot(
    `/\\^\\(\\?:\\\\d\\{14,19\\}\\|\\\\d\\{4\\}\\(\\?: \\\\d\\{3,6\\}\\)\\{2,4\\}\\|\\\\d\\{4\\}\\(\\?:-\\\\d\\{3,6\\}\\)\\{2,4\\}\\)\\$/u`
  );
});

test("z.hex", () => {
  const hexSchema = z.hex();

  // Valid hex strings
  expect(hexSchema.safeParse("").success).toBe(true); // Empty string is valid hex
  expect(hexSchema.safeParse("123abc").success).toBe(true);
  expect(hexSchema.safeParse("DEADBEEF").success).toBe(true);
  expect(hexSchema.safeParse("0123456789abcdefABCDEF").success).toBe(true);

  // Invalid hex strings
  expect(hexSchema.safeParse("xyz").success).toBe(false);
  expect(hexSchema.safeParse("123g").success).toBe(false);
  expect(hexSchema.safeParse("hello world").success).toBe(false);
  expect(hexSchema.safeParse("123-abc").success).toBe(false);
});

test("z.stringFormat async callbacks", async () => {
  let calls = 0;
  const failSchema = z.stringFormat("token", async () => {
    calls++;
    return false;
  });
  const failRes = await failSchema.safeParseAsync("invalid");
  expect(calls).toBe(1);
  expect(failRes.success).toBe(false);
  if (!failRes.success) {
    expect(failRes.error.issues).toMatchObject([{ code: "invalid_format", format: "token", message: "Invalid token" }]);
  }
  await expect(failSchema.parseAsync("invalid")).rejects.toThrow();

  let passCalls = 0;
  const passSchema = z.stringFormat("token", async () => {
    passCalls++;
    return true;
  });
  expect(await passSchema.safeParseAsync("valid")).toEqual({ success: true, data: "valid" });
  expect(passCalls).toBe(1);

  const promiseSchema = z.stringFormat("token", () => Promise.resolve(false), { error: "Bad token" });
  const promiseRes = await promiseSchema.safeParseAsync("invalid");
  expect(promiseRes.success).toBe(false);
  if (!promiseRes.success) {
    expect(promiseRes.error.issues).toMatchObject([{ code: "invalid_format", format: "token", message: "Bad token" }]);
  }
  await expect(promiseSchema.parseAsync("invalid")).rejects.toThrow();
  expect(() => promiseSchema.parse("invalid")).toThrow(z.core.$ZodAsyncError);
  expect(() => promiseSchema.safeParse("invalid")).toThrow(z.core.$ZodAsyncError);

  const promiseTrue = z.stringFormat("token", () => Promise.resolve(true));
  expect(await promiseTrue.safeParseAsync("valid")).toEqual({ success: true, data: "valid" });

  const rejectSchema = z.stringFormat("token", async () => {
    throw new Error("boom");
  });
  await expect(rejectSchema.safeParseAsync("invalid")).rejects.toThrow("boom");
  await expect(rejectSchema.parseAsync("invalid")).rejects.toThrow("boom");

  expect(() => failSchema.parse("invalid")).toThrow(z.core.$ZodAsyncError);
  expect(() => failSchema.safeParse("invalid")).toThrow(z.core.$ZodAsyncError);
  expect(calls).toBe(4);

  const attached = z.string().check(z.stringFormat("token", async () => false));
  expect((await attached.safeParseAsync("invalid")).success).toBe(false);
  expect(() => attached.safeParse("invalid")).toThrow(z.core.$ZodAsyncError);

  let downstreamRuns = 0;
  const aborting = z
    .stringFormat("token", async () => false, { abort: true })
    .transform((v) => {
      downstreamRuns++;
      return v.toUpperCase();
    });
  const abortRes = await aborting.safeParseAsync("invalid");
  expect(abortRes.success).toBe(false);
  expect(downstreamRuns).toBe(0);

  const syncSchema = z.stringFormat("token", (val) => val === "ok");
  expect(syncSchema.safeParse("ok")).toEqual({ success: true, data: "ok" });
  expect(syncSchema.safeParse("bad").success).toBe(false);
});
