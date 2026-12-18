// 后端审计回归：urlsafe.ts 的 SSRF 白名单遗漏（IPv6 私网/链路本地/组播/映射、FQDN 尾点 localhost）。
import { test } from "node:test";
import assert from "node:assert/strict";
import { isAllowedFetchUrl } from "../agent/lib/urlsafe.ts";

test("urlsafe: 拒绝带尾点的 localhost/local/internal 主机名", () => {
  for (const u of [
    "http://localhost./",
    "http://localhost.:8080/x",
    "http://foo.localhost./",
    "http://printer.local./",
    "http://metadata.google.internal./",
    "http://LOCALHOST../",
  ]) {
    assert.equal(isAllowedFetchUrl(u), false, u);
  }
});

test("urlsafe: 拒绝 IPv6 链路本地 fe80::/10、唯一本地 fc00::/7、站点本地、组播、IPv4 映射/NAT64/6to4", () => {
  for (const u of [
    "http://[febf::1]/",
    "http://[fe80::1]/",
    "http://[fd00::1]/",
    "http://[fc00::1]/",
    "http://[fec0::1]/",
    "http://[ff02::1]/",
    "http://[ff00::]/",
    "http://[::7f00:1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[::ffff:7f00:1]/",
    "http://[64:ff9b::7f00:1]/",
    "http://[2002:7f00:1::]/",
    "http://[2001:0:4136:e378:8000:63bf:3fff:fdd2]/",
  ]) {
    assert.equal(isAllowedFetchUrl(u), false, u);
  }
  for (const u of [
    "http://[2606:4700:4700::1111]/",
    "http://[2001:4860:4860::8888]/",
    "https://example.com./books",
  ]) {
    assert.equal(isAllowedFetchUrl(u), true, u);
  }
});

test("urlsafe 属性：任意 fe80::/10、fc00::/7、ff00::/8 地址都不允许", () => {
  const rnd = (seed) => (seed * 1103515245 + 12345) >>> 0;
  let s = 42;
  for (let i = 0; i < 60; i++) {
    s = rnd(s);
    const suffix = [(s >>> 16) & 0xffff, (s >>> 8) & 0xffff, s & 0xffff];
    const tail = suffix.map((x) => x.toString(16)).join(":");
    const a = rnd(s + i);
    const heads = [0xfe80 + (a & 0x3f), 0xfc00 + (a & 0x1ff), 0xff00 + (a & 0xff)];
    for (const head of heads) {
      const u = `http://[${head.toString(16)}::${tail}]/x`;
      assert.equal(isAllowedFetchUrl(u), false, u);
    }
  }
});
