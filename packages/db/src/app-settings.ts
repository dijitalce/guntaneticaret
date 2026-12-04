import { sql } from "drizzle-orm";
import { db } from "./client";

// Sunucuda migration elle çalıştırıldığı için tablo ilk erişimde oluşturulur.
let ensured: Promise<void> | null = null;

export function ensureAppSettingsTable(): Promise<void> {
  ensured ??= db
    .execute(
      sql`create table if not exists app_settings (
        setting_key varchar(64) not null primary key,
        setting_value longtext not null,
        updated_at timestamp not null default current_timestamp on update current_timestamp
      )`,
    )
    .then(() => undefined)
    .catch((err) => {
      ensured = null;
      throw err;
    });
  return ensured;
}

export async function getAppSetting<T>(key: string): Promise<{ value: T; updatedAt: Date } | null> {
  await ensureAppSettingsTable();
  const [rows] = (await db.execute(
    // Canlı tabloda setting_key benzersiz olmayabilir (eski kurulum); her zaman en yeni satır okunur.
    sql`select setting_value, updated_at from app_settings where setting_key = ${key} order by updated_at desc limit 1`,
  )) as unknown as [{ setting_value: string; updated_at: Date | string }[]];
  const row = rows[0];
  if (!row) return null;
  try {
    return { value: JSON.parse(row.setting_value) as T, updatedAt: new Date(row.updated_at) };
  } catch {
    return null;
  }
}

/**
 * Önce mevcut satır(lar) güncellenir, yoksa eklenir. Birincil anahtarı olmayan eski tablolarda
 * `on duplicate key update` her seferinde yeni satır eklediği için kullanılmaz.
 */
export async function setAppSetting(key: string, value: unknown): Promise<void> {
  await ensureAppSettingsTable();
  const json = JSON.stringify(value);
  const [res] = (await db.execute(
    sql`update app_settings set setting_value = ${json}, updated_at = current_timestamp where setting_key = ${key}`,
  )) as unknown as [{ affectedRows?: number }];
  if ((res?.affectedRows ?? 0) > 0) return;
  const [rows] = (await db.execute(
    sql`select 1 as found from app_settings where setting_key = ${key} limit 1`,
  )) as unknown as [unknown[]];
  if (rows.length > 0) return;
  await db.execute(
    sql`insert into app_settings (setting_key, setting_value) values (${key}, ${json})
        on duplicate key update setting_value = values(setting_value), updated_at = current_timestamp`,
  );
}
