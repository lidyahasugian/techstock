/* Kasir. Semua data lewat Store (storage.js). */
$(function () {
  const { esc, rupiah, list } = Utils;
  const cart = new Map(); // productId -> qty
  let busy = false,
    receipt = null;

  const products = () => list(Store.get("products", []));
  const active = () => products().filter((p) => !p.archived);
  const notice = (text) => $("#notice").text(text);
  const lines = () =>
    [...cart].map(([id, qty]) => {
      const p = products().find((x) => x.id === id);
      return {
        productId: id,
        name: p.name,
        sku: p.sku,
        category: p.category,
        buyPrice: p.buyPrice,
        price: p.price,
        qty,
        subtotal: p.price * qty,
      };
    });

  function totals() {
    const subtotal = lines().reduce((s, l) => s + l.subtotal, 0);
    const discount = Number($("#discount").val() || 0);
    const total = subtotal - discount;
    const method = $("#method").val();
    const cash = method === "Cash";
    $("#paid").prop("readonly", !cash);
    if (!cash) $("#paid").val(Math.max(total, 0));
    const paid = Number($("#paid").val() || 0);
    let error = "";
    if (
      $("#discount")[0].validity.badInput ||
      !Number.isInteger(discount) ||
      discount < 0
    )
      error = "Diskon harus bilangan bulat, minimal 0.";
    else if (discount > subtotal)
      error = "Diskon tidak boleh melebihi subtotal.";
    else if (!cart.size) error = "Keranjang masih kosong.";
    else if ($("#paid").val() === "" && total > 0)
      error = "Isi jumlah uang yang dibayarkan.";
    else if (!Number.isInteger(paid) || paid < total)
      error = `Uang kurang ${rupiah(total - paid)}.`;
    return {
      subtotal,
      discount,
      total,
      method,
      paid,
      change: paid - total,
      error,
    };
  }

  function renderTotals() {
    const t = totals();
    $("#subtotal").text(rupiah(t.subtotal));
    $("#total").text(rupiah(Math.max(t.total, 0)));
    $("#change").text(rupiah(t.error ? 0 : t.change));
    notice(cart.size ? t.error : "");
    $("#checkout").prop("disabled", !!t.error);
  }

  function renderCatalog() {
    const q = $("#search").val().trim().toLowerCase();
    const category = $("#category").val();
    $("#catalog").html(
      active()
        .filter(
          (p) =>
            (!category || p.category === category) &&
            `${p.name} ${p.sku}`.toLowerCase().includes(q),
        )
        .map((p) => {
          const full = (cart.get(p.id) || 0) >= p.stock;
          return `<button type="button" class="item" data-id="${esc(p.id)}" ${full ? "disabled" : ""}>
          <b>${esc(p.name)}</b><small>${esc(p.sku)}</small><span>${rupiah(p.price)}</span>
          <small>${p.stock <= 0 ? "Stok habis" : `Stok ${p.stock}${full ? ", semua di keranjang" : ""}`}</small></button>`;
        })
        .join("") || "<p>Tidak ada produk yang cocok.</p>",
    );
  }

  // Samakan keranjang dengan stok terbaru, lalu gambar ulang.
  function render() {
    const stock = new Map(active().map((p) => [p.id, p.stock]));
    cart.forEach((qty, id) => {
      const max = stock.get(id) || 0;
      if (max <= 0) cart.delete(id);
      else if (qty > max) cart.set(id, max);
    });
    $("#cart").html(
      lines()
        .map(
          (l) => `<li data-id="${esc(l.productId)}">
      <div><b>${esc(l.name)}</b><small>${rupiah(l.price)}</small></div><strong>${rupiah(l.subtotal)}</strong>
      <div class="qty"><button type="button" data-step="-1" aria-label="Kurangi" ${l.qty <= 1 ? "disabled" : ""}>-</button><span>${l.qty}</span>
      <button type="button" data-step="1" aria-label="Tambah" ${l.qty >= stock.get(l.productId) ? "disabled" : ""}>+</button>
      <button type="button" class="remove" data-remove>Hapus</button></div></li>`,
        )
        .join("") || "<li><small>Pilih produk dari katalog.</small></li>",
    );
    renderCatalog();
    renderTotals();
  }

  function nextInvoice(history, now) {
    const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
      .map((n) => String(n).padStart(2, "0"))
      .join("");
    const prefix = `INV-${day}-`;
    const last = history.reduce(
      (max, t) =>
        String(t.id).startsWith(prefix)
          ? Math.max(max, Number(t.id.slice(prefix.length)) || 0)
          : max,
      0,
    );
    return prefix + String(last + 1).padStart(3, "0");
  }

  const shopInfo = () => {
    const {
      storeName = "TECHSTOCK",
      address = "",
      phone = "",
      email = "",
    } = Store.get("settings", {}) || {};
    return { storeName, store: { storeName, address, phone, email } };
  };

  // Validasi ulang dengan data terbaru, lalu simpan transaksi dan stok bersama-sama.
  function commit(expected) {
    const history = Store.get("transactions", null);
    const stock = Store.get("products", null);
    if (!Array.isArray(history) || !Array.isArray(stock))
      return { error: "Data di browser rusak. Tidak ada yang disimpan." };
    const changed =
      expected.items.length !== cart.size ||
      expected.items.some((i) => {
        const p = stock.find((x) => x.id === i.productId);
        return !p || p.archived || p.stock < i.qty || p.price !== i.price;
      });
    if (changed)
      return {
        error: "Stok atau harga berubah. Periksa keranjang lalu ulangi.",
      };

    const now = new Date();
    const id = nextInvoice(history, now);
    const sale = {
      id,
      invoice: id,
      date: now.toISOString(),
      ...shopInfo(),
      ...expected,
    };
    const updated = stock.map((p) => {
      const item = sale.items.find((i) => i.productId === p.id);
      return item ? { ...p, stock: p.stock - item.qty } : p;
    });
    if (!Store.set("transactions", [...history, sale]))
      return { error: "Gagal menyimpan transaksi." };
    if (!Store.set("products", updated)) {
      Store.set("transactions", history);
      return { error: "Gagal memperbarui stok. Transaksi dibatalkan." };
    }
    return { sale };
  }
  // Kunci antar tab agar nomor invoice dan stok tidak bertabrakan.
  const locked = (fn) =>
    navigator.locks
      ? navigator.locks.request("techstock-checkout", fn)
      : Promise.resolve(fn());

  let pending = null;
  $("#pay").on("submit", (e) => {
    e.preventDefault();
    const { error, ...t } = totals();
    if (error || busy) return notice(error);
    pending = { items: lines(), ...t };
    $("#summary").html(Receipt.table(pending));
    $("#process").prop("disabled", false);
    $("#confirm")[0].showModal();
  });
  $("#process").on("click", async () => {
    if (busy || !pending) return;
    busy = true;
    $("#process").prop("disabled", true);
    const expected = pending;
    pending = null;
    try {
      const { sale, error } = await locked(() => commit(expected));
      $("#confirm")[0].close();
      if (error) {
        render();
        return notice(error);
      }
      receipt = sale;
      cart.clear();
      $("#pay")[0].reset();
      render();
      $("#receipt").html(Receipt.html(sale));
      $("#receipt-dialog")[0].showModal();
    } finally {
      busy = false;
    }
  });
  $("#cancel").on("click", () => $("#confirm")[0].close());
  $("#done").on("click", () => $("#receipt-dialog")[0].close());
  $("#print").on("click", () => window.print());
  $("#pdf").on("click", () => Receipt.pdf(receipt));

  $("#catalog").on("click", ".item", function () {
    const id = this.dataset.id;
    cart.set(id, (cart.get(id) || 0) + 1);
    render();
  });
  $("#cart").on("click", "button", function () {
    const id = String($(this).closest("li").data("id"));
    if ("remove" in this.dataset) cart.delete(id);
    else cart.set(id, Math.max(1, cart.get(id) + Number(this.dataset.step)));
    render();
  });
  $("#search").on("input", renderCatalog);
  $("#category").on("change", renderCatalog);
  $("#discount, #paid").on("input", renderTotals);
  $("#method").on("change", () => {
    $("#paid").val("");
    renderTotals();
  });
  $(window).on("storage", render);
  render();
});
