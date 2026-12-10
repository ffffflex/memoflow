import assert from "node:assert/strict";
import test from "node:test";
import { accentVariables, contrast, defaultAppearance, normalizeHex, readAppearance, readableInk, readCloudTheme } from "../lib/appearance.ts";

test("accepts only three or six hexadecimal digits and sanitizes persisted values", () => {
  assert.equal(normalizeHex(" #aBc "), "#aabbcc");
  assert.equal(normalizeHex("url(https://example.invalid)"), "");
  assert.deepEqual(readAppearance("broken"), defaultAppearance);
  assert.deepEqual(readAppearance('{"mode":"system","accent":"#DEF","background":"bad-value"}'), {
    mode: "system", accent: "#ddeeff", background: "",
  });
});

test("custom fills and text remain readable on light and dark surfaces", () => {
  for (const fill of ["#ffffbb", "#000000", "#ffffff", "#777777", "#8465e2", "#ff3300"]) {
    assert(contrast(fill, readableInk(fill)) >= 4.5);
    for (const surface of ["#101927", "#ffffff"]) {
      const vars = accentVariables(fill, surface);
      assert(contrast(vars["--accent-text-color"], surface) >= 4.5);
      assert(contrast(vars["--accent-focus"], surface) >= 3);
    }
  }
});


test("retains native system preference and falls back for unknown cloud values", () => {
  assert.equal(readCloudTheme("system"), "system");
  assert.equal(readCloudTheme("warm"), "warm");
  assert.equal(readCloudTheme("invalid"), "default");
});
