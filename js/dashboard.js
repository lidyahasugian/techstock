/* Ringkasan baca-saja dari LocalStorage. */
$(function () {
  const { esc, rupiah, number, list, day, cancelled } = Utils;
  const charts = {};

  // Tampilkan isi atau empty state.
  const toggle = (key, hasData) => {
    $(`#${key}-body`).prop("hidden", !hasData);
    $(`#${key}-empty`).prop("hidden", hasData);
  };

  function draw(key, type, data, format, horizontal) {
    charts[key]?.destroy();
    const hasData = [...data.values()].some((v) => v > 0);
    toggle(key, hasData);
    if (!hasData) return;
    const css = getComputedStyle(document.documentElement);
    const color = (name) => css.getPropertyValue(name).trim();
    const value = {
      beginAtZero: true,
      grid: { color: color("--line") },
      ticks: {
        color: color("--muted"),
        precision: 0,
        callback: (v) =>
          (format === rupiah ? "Rp" : "") +
          Intl.NumberFormat("id-ID", { notation: "compact" }).format(v),
      },
    };
    const label = {
      grid: { display: false },
      ticks: { color: color("--muted") },
    };
    charts[key] = new Chart(document.getElementById(`${key}-chart`), {
      type,
      data: {
        labels: [...data.keys()],
        datasets: [
          {
            data: [...data.values()],
            backgroundColor: color("--accent"),
            borderColor: color("--accent"),
            borderRadius: 6,
            maxBarThickness: 36,
            cubicInterpolationMode: "monotone",
          },
        ],
      },
      options: {
        maintainAspectRatio: false,
        animation: false,
        indexAxis: horizontal ? "y" : "x",
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (c) => format(c.raw) } },
        },
        scales: horizontal ? { x: value, y: label } : { x: label, y: value },
      },
    });
  }

  function render() {
    const admin = (Store.get("settings", {}) || {}).adminName;
    $(".page-head p").text(
      admin
        ? `Halo, ${admin}. Ringkasan inventaris toko Anda.`
        : "Ringkasan inventaris toko Anda.",
    );
    const products = list(Store.get("products", [])).filter((p) => !p.archived);
    const transactions = list(Store.get("transactions", []));
    const valid = transactions.filter((t) => !cancelled(t));

    const stats = {
      products: products.length,
      units: products.reduce((sum, p) => sum + (Number(p.stock) || 0), 0),
      low: products.filter((p) => Utils.status(p) !== "in").length,
      transactions: valid.length,
    };
    $.each(stats, (key, value) =>
      $(`[data-stat="${key}"]`).text(number(value)),
    );
    $("#low-note").text("Menipis atau habis");

    const week = new Map(),
      labels = new Map();
    for (let ago = 6; ago >= 0; ago--) {
      const date = new Date();
      date.setDate(date.getDate() - ago);
      labels.set(
        day(date),
        date.toLocaleDateString("id-ID", { day: "numeric", month: "short" }),
      );
      week.set(day(date), 0);
    }
    valid.forEach((t) => {
      const key = day(t.date);
      if (week.has(key)) week.set(key, week.get(key) + t.total);
    });
    draw(
      "sales",
      "line",
      new Map([...week].map(([k, v]) => [labels.get(k), v])),
      rupiah,
    );

    const categories = new Map();
    products.forEach((p) =>
      categories.set(
        p.category,
        (categories.get(p.category) || 0) + (Number(p.stock) || 0),
      ),
    );
    draw(
      "stock",
      "bar",
      new Map([...categories].sort((a, b) => b[1] - a[1])),
      (v) => `${number(v)} unit`,
      true,
    );

    const recent = [...transactions]
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
      .slice(0, 5);
    toggle("recent", recent.length > 0);
    $("#recent").html(
      recent
        .map(
          (t) => `<tr><td><b>${esc(t.invoice)}</b></td>
      <td>${new Date(t.date).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}</td>
      <td class="num">${rupiah(t.total)}</td>
      <td><span class="badge ${cancelled(t) ? "out" : "in"}">${cancelled(t) ? "Cancelled" : "Completed"}</span></td></tr>`,
        )
        .join(""),
    );
  }

  // Perbarui saat data berubah di tab lain, saat kembali lewat tombol Back, dan saat tema berganti.
  $(window).on("storage pageshow", render);
  new MutationObserver(render).observe(document.documentElement, {
    attributeFilter: ["data-theme"],
  });
  render();
});
