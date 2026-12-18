// 回归/属性测试：抓取白名单必须挡住本机、内网、元数据、非 http(s) 地址，同时放行公开站点。
import { test } from "node:test";
import assert from "node:assert/strict";
const mod = await import("../agent/lib/urlsafe.ts").catch(() => import("../dist-test/urlsafe.js"));
const isAllowedFetchUrl = mod.isAllowedFetchUrl;

test("urlsafe: 允许公开 http(s) 网页", () => {
  for (const u of ["https://example.com/books", "http://www.suqu.cc/", "https://43.156.152.70.sslip.io/books/agent/", "https://www.example-books.com/x?y=1"]) {
    assert.equal(isAllowedFetchUrl(u), true, u);
  }
});

test("urlsafe: 拒绝内网/本机/元数据/非 http 协议", () => {
  for (const u of [
    "http://127.0.0.1:8113/api/cast-progress", "http://localhost:3216/eve/v1/web/books", "http://169.254.169.254/latest/meta-data/",
    "http://10.0.0.5/admin", "http://192.168.1.1/", "http://172.16.0.1/", "http://172.31.255.255/", "http://100.64.1.1/",
    "http://[::1]:8113/", "http://[fe80::1]/", "http://0.0.0.0/", "file:///etc/passwd", "javascript:alert(1)", "ftp://example.com/",
    "http://foo.localhost/", "http://service.internal/", "http://2130706433/", "http://user:pass@example.com/", "http://example.com:65536/",
  ]) {
    assert.equal(isAllowedFetchUrl(u), false, u);
  }
});

test("urlsafe 属性：任意 10.x/127.x/192.168.x/172.16-31.x/169.254.x 地址都不允许", () => {
  for (let i = 0; i < 50; i++) {
    const a = [10, 127, 169, 192, 172][i % 5];
    const b = a === 172 ? 16 + (i % 16) : a === 169 ? 254 : a === 192 ? 168 : i % 256;
    const u = "http://" + [a, b, (i * 7) % 256, (i * 13) % 256].join(".") + "/x";
    assert.equal(isAllowedFetchUrl(u), false, u);
  }
  for (const u of ["http://8.8.8.8/", "https://1.1.1.1/", "http://93.184.216.34/"]) assert.equal(isAllowedFetchUrl(u), true, u);
});
