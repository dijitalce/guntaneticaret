import assert from "node:assert/strict";
import { test } from "node:test";
import { needsChallenge } from "./traffic-gate.mjs";

test("çerezsiz filtre ve arama istekleri kontrol edilir", () => {
  assert.equal(needsChallenge("GET", "/kategori/fren?brand=bmw&mfr=bosch", ""), true);
  assert.equal(needsChallenge("GET", "/arama?q=31690986", undefined), true);
  assert.equal(needsChallenge("GET", "/bmw?sort=price_asc", "a=1"), true);
});

test("reklam tıklaması ve izinli botlar kontrole takılmaz", () => {
  assert.equal(needsChallenge("GET", "/bmw?sort=price_asc&gclid=abc", ""), false);
  assert.equal(needsChallenge("GET", "/kategori/fren?brand=bmw", "", "AdsBot-Google (+http://www.google.com/adsbot.html)"), false);
  assert.equal(needsChallenge("GET", "/arama?q=1", "", "Mozilla/5.0 (compatible; ChatGPT-User/1.0)"), false);
  assert.equal(needsChallenge("GET", "/arama?q=1", "", "Mozilla/5.0 Chrome/140"), true);
});

test("çerezli istek, normal sayfa ve API geçer", () => {
  assert.equal(needsChallenge("GET", "/arama?q=1", "a=1; gk=1"), false);
  assert.equal(needsChallenge("GET", "/urun/balata", ""), false);
  assert.equal(needsChallenge("GET", "/kategori/fren?page=2", ""), false);
  assert.equal(needsChallenge("GET", "/api/search?q=abc&brand=x", ""), false);
  assert.equal(needsChallenge("POST", "/arama?q=1", ""), false);
});
