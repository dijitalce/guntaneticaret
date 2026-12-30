import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, orderItems, orders, payments, products, shipments, tenantBankAccounts } from "@guntan/db";
import { getTenant } from "../../../../src/tenant";
import { getCurrentCustomer } from "../../../../src/customer";
import { formatDateTr, formatMoney, orderStatusLabel, orderStatusTone } from "../../../../src/order-labels";
import { arasTrackingUrl } from "@guntan/ecommerce";
import { VAT_RATE, vatBreakdown } from "../../../../src/vat";

const SHIPMENT_STATUS: Record<string, string> = { pending: "Hazırlanıyor", shipped: "Kargoda", delivered: "Teslim edildi" };

const yurticiTrackingUrl = (no: string) =>
  `https://www.yurticikargo.com/tr/online-servisler/gonderi-sorgula?code=${encodeURIComponent(no)}`;

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tenant = await getTenant();
  const user = await getCurrentCustomer();
  if (!user) redirect("/hesabim");

  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, id), eq(orders.tenantId, tenant.tenant.id), eq(orders.customerId, user.id)))
    .limit(1);
  if (!order) notFound();

  const [items, pay, ships, banks] = await Promise.all([
    db
      .select({ id: orderItems.id, name: orderItems.name, qty: orderItems.qty, unitPrice: orderItems.unitPrice, slug: products.slug })
      .from(orderItems)
      .leftJoin(products, eq(products.id, orderItems.productId))
      .where(eq(orderItems.orderId, order.id)),
    db.select().from(payments).where(eq(payments.orderId, order.id)),
    db.select().from(shipments).where(eq(shipments.orderId, order.id)),
    db.select().from(tenantBankAccounts).where(eq(tenantBankAccounts.tenantId, tenant.tenant.id)),
  ]);

  const addr = order.shippingAddress ?? {};
  const awaiting = pay.some((p) => p.status === "awaiting" && p.method === "bank_transfer");
  const installmentFee = Number(addr.installmentFee ?? "0");
  const ship = ships[0];
  const canReview = order.status === "shipped" || order.status === "completed";

  return (
    <section className="account-section">
      <nav className="breadcrumb">
        <Link href="/hesabim">Hesabım</Link>
        {" › "}
        <Link href="/hesabim/siparisler">Siparişler</Link>
        {" › "}
        {order.orderNo}
      </nav>

      <div className="account-section-head">
        <div>
          <h2>Sipariş {order.orderNo}</h2>
          <p className="muted">{formatDateTr(order.createdAt)}</p>
        </div>
        <em className={`order-badge is-${orderStatusTone(order.status)}`}>{orderStatusLabel(order.status)}</em>
      </div>

      <div className="account-detail-grid">
        <div className="account-panel">
          <h3>Ürünler</h3>
          <ul className="account-item-list">
            {items.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>{item.name}</strong>
                  <span className="muted">{item.qty} adet</span>
                  {canReview && item.slug && (
                    <Link className="account-review-link" href={`/urun/${item.slug}#degerlendirmeler`}>★ Değerlendir</Link>
                  )}
                </div>
                <b>{formatMoney(Number(item.unitPrice) * item.qty)}</b>
              </li>
            ))}
          </ul>
          <dl className="account-totals">
            <div><dt>Ara toplam</dt><dd>{formatMoney(order.subtotal)}</dd></div>
            <div><dt>Kargo</dt><dd>{formatMoney(order.shippingTotal)}</dd></div>
            {Number(order.discountTotal) > 0 && (
              <div><dt>İndirim</dt><dd>-{formatMoney(order.discountTotal)}</dd></div>
            )}
            {installmentFee > 0 && (
              <div><dt>Vade farkı ({addr.installments} taksit)</dt><dd>{formatMoney(installmentFee)}</dd></div>
            )}
            <div><dt>KDV (%{VAT_RATE}) dahil</dt><dd>{formatMoney(vatBreakdown(Number(order.grandTotal)).vat)}</dd></div>
            <div className="is-grand"><dt>Toplam</dt><dd>{formatMoney(order.grandTotal)}</dd></div>
          </dl>
        </div>

        <div className="account-side-stack">
          <div className="account-panel">
            <h3>İletişim</h3>
            <p>
              <strong>{order.fullName}</strong><br />
              {order.phone}<br />
              {order.email}
            </p>
          </div>

          <div className="account-panel">
            <h3>Fatura</h3>
            <p>
              <strong>{addr.invoiceType === "corporate" ? "Kurumsal" : "Bireysel"}</strong>
              {addr.companyName ? <><br />{addr.companyName}</> : null}
              {addr.taxOffice || addr.taxNumber ? (
                <><br />{[addr.taxOffice, addr.taxNumber].filter(Boolean).join(" · ")}</>
              ) : null}
              {addr.nationalId ? <><br />TCKN: {addr.nationalId}</> : null}
            </p>
            <p className="muted">
              {[
                addr.billingLine1 || addr.line1,
                addr.billingDistrict || addr.district,
                addr.billingCity || addr.city,
                addr.billingPostalCode || addr.postalCode,
              ]
                .filter(Boolean)
                .join(", ")}
            </p>
          </div>

          <div className="account-panel">
            <h3>Teslimat</h3>
            <p>
              <strong>{addr.shipFullName || order.fullName}</strong><br />
              {addr.shipPhone || order.phone}
            </p>
            <p className="muted">
              {[addr.line1, addr.district, addr.city, addr.postalCode].filter(Boolean).join(", ")}
            </p>
            {order.notes ? <p className="muted">Not: {order.notes}</p> : null}
          </div>

          {ship && (ship.trackingNo || ship.carrier) && (
            <div className="account-panel">
              <h3>Kargo</h3>
              {ship.carrier && <p>Firma: {ship.carrier}</p>}
              {ship.trackingNo ? (
                <p>
                  Takip no: <strong>{ship.trackingNo}</strong>
                  {(ship.carrier === "Aras Kargo" || /yurti[cç]i/i.test(ship.carrier ?? "")) && (
                    <>
                      {" · "}
                      <a href={ship.carrier === "Aras Kargo" ? arasTrackingUrl(ship.trackingNo) : yurticiTrackingUrl(ship.trackingNo)} target="_blank" rel="noreferrer">
                        Kargom nerede?
                      </a>
                    </>
                  )}
                </p>
              ) : (
                <p className="muted">Takip numarası kargo şubeye teslim edilince burada görünür.</p>
              )}
              <p className="muted">Durum: {SHIPMENT_STATUS[ship.status] ?? ship.status}</p>
            </div>
          )}

          {awaiting && (
            <div className="account-panel is-highlight">
              <h3>Havale bilgileri</h3>
              <p>Açıklamaya <strong>{order.orderNo}</strong> yazın.</p>
              {banks.map((b) => (
                <p key={b.id}>
                  <strong>{b.bankName}</strong><br />
                  İSİM: {b.accountHolder}<br />
                  İBAN: <code>{b.iban}</code>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
