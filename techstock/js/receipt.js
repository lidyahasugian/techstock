/* Struk bersama untuk Sales dan Transactions. */
const Receipt = (() => {
  const { esc, rupiah } = Utils;
  const rows = (t) => [
    ["Subtotal", rupiah(t.subtotal)],
    ...(t.discount ? [["Diskon", "-" + rupiah(t.discount)]] : []),
    ["Total", rupiah(t.total)],
    ["Metode", t.method],
    ["Dibayar", rupiah(t.paid)],
    ["Kembalian", rupiah(t.change)],
  ];
  const table = (t) =>
    '<ul class="lines">' +
    t.items
      .map(
        (i) =>
          `<li><span>${esc(i.name)}<small>${i.qty} x ${rupiah(i.price)}</small></span><span>${rupiah(i.subtotal)}</span></li>`,
      )
      .join("") +
    '</ul><ul class="lines">' +
    rows(t)
      .map(([k, v]) => `<li><span>${k}</span><span>${v}</span></li>`)
      .join("") +
    "</ul>";
  // Data toko: snapshot transaksi, dilengkapi pengaturan saat ini untuk transaksi lama.
  const store = (t) => {
    const s = Store.get("settings", {}) || {};
    const snap = t.store || {
      storeName: t.storeName,
      address: s.address,
      phone: s.phone,
      email: s.email,
    };
    return {
      name: snap.storeName || "TECHSTOCK",
      logo: s.logo,
      lines: [
        snap.address,
        [snap.phone, snap.email].filter(Boolean).join(" | "),
      ].filter(Boolean),
    };
  };
  const when = (t) =>
    new Date(t.date).toLocaleString("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    });

  function pdf(t) {
    const width = 80,
      right = width - 5;
    const measure = new jspdf.jsPDF({ unit: "mm" }).setFontSize(9);
    const items = t.items.map((i) => ({
      ...i,
      text: measure.splitTextToSize(i.name, width - 10),
    }));
    const shop = store(t);
    const head = measure
      .splitTextToSize(shop.lines.join("\n"), width - 10)
      .filter(Boolean);
    const title = measure.splitTextToSize(shop.name, 50);
    const height =
      60 +
      head.length * 5 +
      title.length * 5 +
      (shop.logo ? 22 : 0) +
      items.reduce((h, i) => h + i.text.length * 4 + 5, 0) +
      rows(t).length * 5;
    const doc = new jspdf.jsPDF({
      unit: "mm",
      format: [width, Math.max(height, width + 1)],
    });
    let y = 10;
    const center = (text) => {
      doc.text(String(text), width / 2, y, { align: "center" });
      y += 5;
    };
    const pair = (a, b) => {
      doc.text(a, 5, y);
      doc.text(b, right, y, { align: "right" });
      y += 5;
    };
    const rule = () => {
      doc.line(5, y - 2, right, y - 2);
      y += 3;
    };
    if (shop.logo) {
      const image = doc.getImageProperties(shop.logo);
      const scale = Math.min(30 / image.width, 18 / image.height);
      const w = image.width * scale,
        h = image.height * scale;
      doc.addImage(shop.logo, "PNG", (width - w) / 2, 5, w, h);
      y = h + 12;
    }
    doc.setFontSize(13);
    title.forEach(center);
    doc.setFontSize(9);
    head.forEach(center);
    center(t.invoice);
    center(when(t));
    if (t.status === "Cancelled") center("DIBATALKAN");
    rule();
    items.forEach((i) => {
      doc.text(i.text, 5, y);
      y += i.text.length * 4;
      pair(`${i.qty} x ${rupiah(i.price)}`, rupiah(i.subtotal));
    });
    rule();
    rows(t).forEach((r) => pair(...r));
    y += 4;
    center("Terima kasih");
    doc.save(`${t.invoice}.pdf`);
  }

  const html = (t) => {
    const shop = store(t);
    return `<header>${shop.logo ? `<img class="receipt-logo" src="${esc(shop.logo)}" alt="">` : ""}<h2>${esc(shop.name)}</h2>
      ${shop.lines.map((l) => `<p>${esc(l)}</p>`).join("")}<p>${esc(t.invoice)}<br>${when(t)}</p>${t.status === "Cancelled" ? "<p><b>DIBATALKAN</b></p>" : ""}</header>${table(t)}<p>Terima kasih</p>`;
  };
  return { table, html, pdf, when };
})();
