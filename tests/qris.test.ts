import assert from "node:assert/strict";
import test from "node:test";
import {
  convertStaticToDynamicQris,
  crc16Ccitt,
  extractMerchantNameFromQris,
  isValidQrisPayload,
  parseEmvTlv,
} from "../src/lib/qris";

function buildSampleStaticQris(): string {
  const body =
    "000201" +
    "010211" +
    "52045999" +
    "5303360" +
    "5802ID" +
    "5914KEJEPRET PHOTO" +
    "6007JAKARTA" +
    "6304";
  return body + crc16Ccitt(body);
}

test("crc16Ccitt and isValidQrisPayload validate EMVCo QRIS checksum", () => {
  const sample = buildSampleStaticQris();
  assert.equal(isValidQrisPayload(sample), true);
  assert.equal(isValidQrisPayload(sample.slice(0, -1) + "0"), false);
  assert.equal(extractMerchantNameFromQris(sample), "KEJEPRET PHOTO");
});

test("convertStaticToDynamicQris sets dynamic flag 01=12, injects amount tag 54, and recalculates CRC", () => {
  const staticPayload = buildSampleStaticQris();
  const dynamicPayload = convertStaticToDynamicQris(staticPayload, 20143);

  assert.equal(isValidQrisPayload(dynamicPayload), true);
  const fields = parseEmvTlv(dynamicPayload);
  assert.equal(fields.find((f) => f.tag === "01")?.value, "12");
  assert.equal(fields.find((f) => f.tag === "54")?.value, "20143");
  assert.equal(fields.find((f) => f.tag === "59")?.value, "KEJEPRET PHOTO");
});
