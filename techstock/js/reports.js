/* Laporan dihitung dari snapshot transaksi yang tidak dibatalkan. */
$(function () {
  const { esc, rupiah, number, list, day, cancelled } = Utils;
  const charts = {};
  let sales = [],
    from = "",
    to = "";
  const sum = (items, fn) => items.reduce((s, x) => s + fn(x), 0);

  function period() {
    const now = new Date(),
      type = $("#range").val();
    $("#from, #to")
      .parent()
      .prop("hidden", type !== "custom");
    if (type === "custom") return [$("#from").val(), $("#to").val()];
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (type === "week")
      start.setDate(start.getDate() - ((start.getDay() + 6) % 7)); // Senin
    if (type === "month") start.setDate(1);
    return [day(start), day(now)];
  }

  function draw(id, type, labels, data, horizontal) {
    const css = getComputedStyle(document.documentElement);
    const color = (name) => css.getPropertyValue(name).trim();
    charts[id]?.destroy();
    const value = {
      beginAtZero: true,
      ticks: {
        color: color("--muted"),
        callback: (v) =>
          Intl.NumberFormat("id-ID", { notation: "compact" }).format(v),
      },
      grid: { color: color("--line") },
    };
    const category = {
      ticks: { color: color("--muted") },
      grid: { display: false },
    };
    charts[id] = new Chart(document.getElementById(id), {
      type,
      data: {
        labels,
        datasets: [
          {
            data,
            backgroundColor: color("--accent"),
            borderRadius: 6,
            maxBarThickness: 40,
          },
        ],
      },
      options: {
        maintainAspectRatio: false,
        animation: false,
        indexAxis: horizontal ? "y" : "x",
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (c) => rupiah(c.raw) } },
        },
        scales: horizontal
          ? { x: value, y: category }
          : { x: category, y: value },
      },
    });
  }

  // Per jam untuk satu hari, per hari sampai 62 hari, selebihnya per bulan.
  function timeline() {
    const buckets = new Map();
    let key = (t) => day(t.date);
    const start = new Date(from + "T00:00"),
      end = new Date(to + "T00:00");
    if (from === to) {
      for (let h = 0; h < 24; h++)
        buckets.set(String(h).padStart(2, "0") + ":00", 0);
      key = (t) => String(new Date(t.date).getHours()).padStart(2, "0") + ":00";
    } else {
      const monthly = (end - start) / 864e5 > 62;
      if (monthly) key = (t) => day(t.date).slice(0, 7);
      for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1))
        buckets.set(monthly ? day(d).slice(0, 7) : day(d), 0);
    }
    sales.forEach((t) =>
      buckets.set(key(t), (buckets.get(key(t)) || 0) + t.total),
    );
    return buckets;
  }

  function render() {
    [from, to] = period();
    const valid = from && to && from <= to;
    $("#notice").text(
      valid
        ? ""
        : "Isi tanggal awal dan akhir. Tanggal awal tidak boleh setelah tanggal akhir.",
    );
    $("#csv").prop("disabled", true);
    sales = valid
      ? list(Store.get("transactions", [])).filter(
          (t) => !cancelled(t) && day(t.date) >= from && day(t.date) <= to,
        )
      : [];
    const current = new Map(
      list(Store.get("products", [])).map((p) => [p.id, p]),
    );
    const items = sales.flatMap((t) => t.items);
    const products = new Map(),
      categories = new Map();
    items.forEach((i) => {
      const row = products.get(i.productId) || {
        name: i.name,
        qty: 0,
        value: 0,
      };
      row.qty += i.qty;
      row.value += i.price * i.qty;
      products.set(i.productId, row);
      // Transaksi lama belum menyimpan kategori, jadi dibaca dari produk.
      const c = i.category || current.get(i.productId)?.category || "Lainnya";
      categories.set(c, (categories.get(c) || 0) + i.price * i.qty);
    });
    const discount = sum(sales, (t) => t.discount || 0);
    $("#revenue").text(rupiah(sum(sales, (t) => t.total)));
    $("#count").text(number(sales.length));
    $("#sold").text(number(sum(items, (i) => i.qty)));
    $("#profit").text(
      rupiah(sum(items, (i) => (i.price - i.buyPrice) * i.qty)),
    );
    $("#profit-note").text(
      discount ? `Belum dikurangi diskon ${rupiah(discount)}` : "",
    );
    $("#best").html(
      [...products.values()]
        .sort((a, b) => b.qty - a.qty || b.value - a.value)
        .slice(0, 10)
        .map(
          (r) =>
            `<tr><td>${esc(r.name)}</td><td class="num">${r.qty}</td><td class="num">${rupiah(r.value)}</td></tr>`,
        )
        .join("") ||
        '<tr><td colspan="3" class="none">Belum ada penjualan pada periode ini.</td></tr>',
    );
    const time = valid ? timeline() : new Map();
    draw("overview", "bar", [...time.keys()], [...time.values()]);
    const ranked = [...categories].sort((a, b) => b[1] - a[1]);
    draw(
      "categories",
      "bar",
      ranked.map((x) => x[0]),
      ranked.map((x) => x[1]),
      true,
    );
    $("#csv").prop("disabled", !sales.length);
  }

  function exportCsv() {
    const cell = (v) => {
      let s = String(v ?? "");
      if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s; // cegah formula di Excel
      return `"${s.replace(/"/g, '""')}"`;
    };
    const current = new Map(
      list(Store.get("products", [])).map((p) => [p.id, p]),
    );
    const rows = [
      [
        "Invoice",
        "Tanggal",
        "Jam",
        "Metode",
        "SKU",
        "Produk",
        "Kategori",
        "Qty",
        "Harga Beli",
        "Harga Jual",
        "Subtotal",
        "Laba Kotor",
        "Diskon Invoice",
      ],
    ];
    sales.forEach((t) =>
      t.items.forEach((i, n) =>
        rows.push([
          t.invoice,
          day(t.date),
          new Date(t.date).toTimeString().slice(0, 5),
          t.method,
          i.sku,
          i.name,
          i.category || current.get(i.productId)?.category || "Lainnya",
          i.qty,
          i.buyPrice,
          i.price,
          i.price * i.qty,
          (i.price - i.buyPrice) * i.qty,
          n ? 0 : t.discount || 0,
        ]),
      ),
    );
    const blob = new Blob(
      ["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    );
    const url = URL.createObjectURL(blob);
    $("<a>")
      .attr({ href: url, download: `laporan_${from}_${to}.csv` })[0]
      .click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  $("#range, #from, #to").on("change", render);
  $("#csv").on("click", () => {
    render();
    if (sales.length) exportCsv();
  });
  $(window).on("storage", render);
  new MutationObserver(render).observe(document.documentElement, {
    attributeFilter: ["data-theme"],
  });
  render();
});
