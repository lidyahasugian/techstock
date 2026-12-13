/* Riwayat transaksi dan pembatalan. */
$(function () {
  const { esc, rupiah, list, day, cancelled } = Utils;
  const PER_PAGE = 10;
  let page = 1,
    current = null;
  const all = () => list(Store.get("transactions", []));
  const find = () => all().find((t) => t.id === current);

  function render() {
    const q = $("#search").val().trim().toLowerCase();
    const from = $("#from").val(),
      to = $("#to").val(),
      method = $("#method").val();
    const invalid = from && to && from > to;
    const found = invalid
      ? []
      : all()
          .filter(
            (t) =>
              String(t.invoice).toLowerCase().includes(q) &&
              (!method || t.method === method) &&
              (!from || day(t.date) >= from) &&
              (!to || day(t.date) <= to),
          )
          .sort(
            (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id),
          );
    const pages = Math.max(1, Math.ceil(found.length / PER_PAGE));
    page = Math.min(page, pages);
    $("#rows").html(
      found
        .slice((page - 1) * PER_PAGE, page * PER_PAGE)
        .map(
          (t) => `<tr>
      <td><b>${esc(t.invoice)}</b></td><td>${Receipt.when(t)}</td>
      <td class="num">${list(t.items).reduce((s, i) => s + i.qty, 0)}</td>
      <td class="num">${rupiah(t.total)}</td><td>${esc(t.method)}</td>
      <td><span class="badge ${cancelled(t) ? "out" : "in"}">${cancelled(t) ? "Cancelled" : "Completed"}</span></td>
      <td class="num"><button type="button" class="btn" data-id="${esc(t.id)}">Detail</button></td></tr>`,
        )
        .join("") ||
        `<tr><td colspan="7" class="none">${all().length ? "Tidak ada transaksi yang cocok." : "Belum ada transaksi. Buat penjualan di halaman Sales."}</td></tr>`,
    );
    $("#notice").text(
      invalid ? "Tanggal awal tidak boleh setelah tanggal akhir." : "",
    );
    $("#count").text(`${found.length} transaksi`);
    $("#page").text(`${page} / ${pages}`);
    $("#prev").prop("disabled", page === 1);
    $("#next").prop("disabled", page === pages);
  }

  function detail() {
    const t = find();
    if (!t) return;
    $("#receipt").html(Receipt.html(t));
    $("#void").prop("hidden", cancelled(t));
  }

  // Status dan stok disimpan bersama. Jika salah satu gagal, keduanya kembali.
  function cancel(id) {
    const history = Store.get("transactions", null),
      products = Store.get("products", null);
    if (!Array.isArray(history) || !Array.isArray(products))
      return "Data di browser rusak. Tidak ada yang diubah.";
    const sale = history.find((t) => t.id === id);
    if (!sale || cancelled(sale))
      return "Transaksi sudah dibatalkan atau tidak ditemukan.";
    let missing = false;
    const restored = products.map((p) => ({ ...p }));
    sale.items.forEach((i) => {
      const p = restored.find((x) => x.id === i.productId);
      if (p) p.stock += i.qty;
      else missing = true;
    });
    const updated = history.map((t) =>
      t.id === id
        ? { ...t, status: "Cancelled", cancelledAt: new Date().toISOString() }
        : t,
    );
    if (!Store.set("transactions", updated))
      return "Gagal menyimpan pembatalan.";
    if (!Store.set("products", restored)) {
      Store.set("transactions", history);
      return "Gagal mengembalikan stok. Pembatalan tidak disimpan.";
    }
    return (
      `${sale.invoice} dibatalkan.` +
      (missing
        ? " Sebagian produk tidak ditemukan, stoknya tidak dikembalikan."
        : " Stok dikembalikan.")
    );
  }
  const locked = (fn) =>
    navigator.locks
      ? navigator.locks.request("techstock-checkout", fn)
      : Promise.resolve(fn());

  $("#rows").on("click", "[data-id]", function () {
    current = String($(this).data("id"));
    detail();
    $("#receipt-dialog")[0].showModal();
  });
  $("#close").on("click", () => $("#receipt-dialog")[0].close());
  $("#print").on("click", () => window.print());
  $("#pdf").on("click", () => Receipt.pdf(find()));
  $("#void").on("click", () => {
    $("#confirm p").text(
      `${find().invoice} akan berstatus Cancelled dan stoknya dikembalikan. Tindakan ini tidak bisa diurungkan.`,
    );
    $("#yes").prop("disabled", false);
    $("#confirm")[0].showModal();
  });
  $("#keep").on("click", () => $("#confirm")[0].close());
  $("#yes").on("click", async () => {
    $("#yes").prop("disabled", true);
    const message = await locked(() => cancel(current));
    $("#confirm")[0].close();
    $("#receipt-dialog")[0].close();
    render();
    $("#notice").text(message);
  });
  $("#search, #from, #to, #method").on("input change", () => {
    page = 1;
    render();
  });
  $("#prev").on("click", () => {
    page--;
    render();
  });
  $("#next").on("click", () => {
    page++;
    render();
  });
  $(window).on("storage", () => {
    render();
    if ($("#receipt-dialog")[0].open) detail();
  });
  render();
});
