let users = [];
let myId = null;
let names = {};

function drawBars(box, rows) {
  const max = Math.max(1, ...rows.map(([, count]) => count));
  box.replaceChildren(
    ...rows.flatMap(([label, count]) => {
      const track = element("span");
      const bar = element("i");
      bar.style.width = `${(count / max) * 100}%`;
      track.append(bar);
      return [element("span", "", label), track, element("b", "", count)];
    })
  );
}

function drawStats({ totals, labels, days }) {
  const items = [
    ["Tài khoản", totals.users],
    ["Lần phân tích", totals.analyses],
    ["Từ khách hoặc tài khoản đã xóa", totals.guests],
    ["Kết quả đã lưu", totals.saved],
  ];
  $("totals").replaceChildren(
    ...items.map(([label, value]) => {
      const box = element("div");
      box.append(element("dt", "", label), element("dd", "", value.toLocaleString("vi-VN")));
      return box;
    })
  );
  drawBars($("byLabel"), Object.keys(names).map((key) => [names[key], labels[key] || 0]).sort((a, b) => b[1] - a[1]));
  drawBars($("byDay"), days.map(({ day, count }) => [day.slice(8) + "/" + day.slice(5, 7), count]));
}

async function change(action) {
  try {
    await action();
    await load();
    setStatus("Đã cập nhật.");
  } catch (err) {
    setStatus(err.message, true);
  }
}

function actionButton(text, handler, className) {
  const button = element("button", className, text);
  button.type = "button";
  button.addEventListener("click", handler);
  return button;
}

let resetId = null;
function openReset(user) {
  resetId = user.id;
  $("resetForm").reset();
  $("resetError").textContent = "";
  $("resetFor").textContent = `Cho ${user.name} (${user.username}). Hãy báo mật khẩu tạm cho họ và nhắc họ đổi lại.`;
  $("resetBox").showModal();
}
$("resetCancel").addEventListener("click", () => $("resetBox").close());
$("resetForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await postJson(`/api/admin/users/${resetId}`, { password: e.target.elements.password.value }, "PATCH");
    $("resetBox").close();
    setStatus("Đã đặt mật khẩu tạm.");
  } catch (err) {
    $("resetError").textContent = err.message;
  }
});

function drawUsers() {
  const query = plain(tidy($("userFilter").value)).trim();
  const shown = users.filter((u) => plain(tidy(`${u.name} ${u.username}`)).includes(query));
  $("userRows").replaceChildren(
    ...shown.map((u) => {
      const row = element("tr");
      const name = element("td", "", u.name);
      name.append(element("small", "", u.username));
      const actions = element("td");
      if (u.id === myId) {
        actions.textContent = "Tài khoản của bạn";
      } else {
        const url = `/api/admin/users/${u.id}`;
        const links = element("div", "links");
        links.append(
          actionButton(u.active ? "Khóa" : "Mở khóa", () => change(() => postJson(url, { active: !u.active }, "PATCH"))),
          actionButton(u.role === "admin" ? "Bỏ quyền admin" : "Cho làm admin", () => {
            const text = u.role === "admin" ? `Bỏ quyền quản trị của ${u.name}?` : `Cho ${u.name} toàn quyền quản trị?`;
            if (confirm(text)) change(() => postJson(url, { role: u.role === "admin" ? "user" : "admin" }, "PATCH"));
          }),
          actionButton("Đặt lại mật khẩu", () => openReset(u)),
          actionButton("Xóa", () => {
            if (confirm(`Xóa tài khoản ${u.name} và toàn bộ lịch sử của họ? Không khôi phục lại được.`))
              change(() => api(url, { method: "DELETE" }));
          }, "del")
        );
        actions.append(links);
      }
      row.append(
        name,
        element("td", "", u.role === "admin" ? "Quản trị viên" : "Người dùng"),
        element("td", u.active ? "safe" : "danger", u.active ? "Hoạt động" : "Đã khóa"),
        element("td", "", u.analyses),
        element("td", "", u.last_login ? new Date(u.last_login).toLocaleString("vi-VN") : "Chưa"),
        actions
      );
      return row;
    })
  );
  if (!shown.length) {
    const cell = element("td", "", "Không có tài khoản nào khớp.");
    cell.colSpan = 6;
    const row = element("tr");
    row.append(cell);
    $("userRows").append(row);
  }
}
$("userFilter").addEventListener("input", drawUsers);

async function load() {
  const [stats, list] = await Promise.all([api("/api/admin/stats"), api("/api/admin/users")]);
  users = list;
  drawStats(stats);
  drawUsers();
  $("adminBody").hidden = false;
}

whoami.then(async ({ user }) => {
  if (!user) {
    location.replace("tai-khoan.html?next=admin.html");
    return;
  }
  if (user.role !== "admin") {
    setStatus("Chỉ quản trị viên mới xem được trang này.", true);
    return;
  }
  myId = user.id;
  try {
    names = Object.fromEntries((await api("/api/classes")).map((c) => [c.label, c.name]));
    await load();
  } catch (err) {
    setStatus(err.message, true);
  }
});
