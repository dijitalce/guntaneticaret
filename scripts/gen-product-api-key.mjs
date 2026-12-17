#!/usr/bin/env node
// Ürün arama API'si için yeni anahtar üretir. Sunucuda çalıştırın; anahtarı sohbete/e-postaya yazmayın.
// Yazdığı ANAHTAR entegrasyona (ör. --api-token) verilir; ÖZET ise sunucu .env'sinde PRODUCT_API_KEYS'e eklenir.
// Yenileme: yeni özeti virgülle ekle → entegrasyonu yeni anahtara geçir → eski özeti sil.
import { randomBytes, createHash } from "node:crypto";
const key = `gtn_${randomBytes(32).toString("base64url")}`;
console.log(`ANAHTAR (entegrasyona ver): ${key}`);
console.log(`ÖZET   (PRODUCT_API_KEYS)  : ${createHash("sha256").update(key).digest("hex")}`);
