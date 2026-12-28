const list = $("historyList");

function showEmpty() {
  $("clearBtn").hidden = true;
  const box = element("p", "empty", "Chưa có lần phân tích nào được lưu. ");
  const link = element("a", "", "Phân tích một ảnh");
  link.href = "soi-da.html";
  box.append(link, " và đánh dấu ô “Lưu vào Lịch sử”.");
  list.replaceChildren(box);
}

function card(item) {
  const top = item.results[0];
  const node = element("article", "record");
  const img = element("img");
  img.src = item.thumb;
  img.alt = `Ảnh ${item.filename}`;

  const body = element("div");
  body.append(
    element("p", `risk ${riskClass(top.risk)}`, top.risk),
    element("h2", "", top.name),
    element("p", "", `${percent(top.confidence)} theo ${item.model}`),
    element("p", "note", `Tiếp theo: ${item.results.slice(1, 3).map((r) => `${r.name} ${percent(r.confidence)}`).join(", ")}`),
    element("p", "note", `${new Date(item.created).toLocaleString("vi-VN")}, ${item.filename}`)
  );

  const remove = element("button", "btn", "Xóa");
  remove.type = "button";
  remove.setAttribute("aria-label", `Xóa kết quả ${item.filename}`);
  remove.addEventListener("click", async () => {
    try {
      await api(`/api/history/${item.id}`, { method: "DELETE" });
      node.remove();
      if (!list.children.length) showEmpty();
    } catch (err) {
      setStatus(err.message, true);
    }
  });
  node.append(img, body, remove);
  return node;
}

$("clearBtn").addEventListener("click", async () => {
  if (!confirm("Xóa toàn bộ lịch sử? Không khôi phục lại được.")) return;
  try {
    await api("/api/history", { method: "DELETE" });
    showEmpty();
  } catch (err) {
    setStatus(err.message, true);
  }
});

function askLogin() {
  const box = element("p", "empty");
  const link = element("a", "", "Đăng nhập");
  link.href = "tai-khoan.html?next=lich-su.html";
  box.append(link, " để xem và lưu lịch sử của bạn. Bạn vẫn soi da được khi chưa đăng nhập.");
  list.replaceChildren(box);
}

whoami.then(({ user }) => {
  if (!user) return askLogin();
  return api("/api/history")
    .then((items) => {
      if (!items.length) return showEmpty();
      $("clearBtn").hidden = false;
      list.replaceChildren(...items.map(card));
    })
    .catch((err) => setStatus(err.message, true));
});
