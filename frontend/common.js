// Hàm dùng chung cho mọi trang
const $ = (id) => document.getElementById(id);

function riskClass(risk) {
  if (risk.includes("Ác tính") || risk.includes("Nguy hiểm")) return "danger";
  if (risk.includes("Tiền ung thư")) return "warning";
  return "safe";
}

const percent = (value) => (value * 100).toFixed(1).replace(".", ",") + "%";

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function setStatus(text, isError = false) {
  $("status").textContent = text;
  $("status").classList.toggle("error", isError);
}

async function api(path, options) {
  let res;
  try {
    res = await fetch(path, options);
  } catch {
    throw new Error("Không kết nối được máy chủ. Kiểm tra cửa sổ chạy CHAY_WEB.bat còn mở không, rồi thử lại.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Máy chủ gặp lỗi. Hãy thử lại.");
  return data;
}

/* ---------- Phần đầu trang và nút nổi ---------- */

$("themeBtn").addEventListener("click", () => {
  const root = document.documentElement;
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  try {
    localStorage.setItem("theme", root.dataset.theme);
  } catch {}
});

const tidy = (text) => ` ${text.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
// Bỏ dấu để gõ "ung thu" vẫn ra "Ung thư"
const plain = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
// Từ quá chung, bỏ qua khi tìm: "bị nổi mề đay" chỉ cần tìm "mề đay"
const COMMON_WORDS = new Set("bị bệnh nổi da là gì có không cách làm sao thế nào của tôi em mình trị chữa hay và ở".split(" "));

let searchIndex = null;
async function loadIndex() {
  if (searchIndex) return searchIndex;
  const classes = await api("/api/classes").catch(() => []);
  searchIndex = [
    ...classes.map((c) => ["Soi được", c.name, `benh.html#${c.label}`, `${c.en} ${c.risk} ${c.description}`]),
    ...COMMON.map((c) => ["Bệnh da", c.name, `benh.html#${c.id}`, `${c.en} ${c.words} ${c.signs} ${c.care}`]),
    ...ARTICLES.map((a) => ["Bài viết", a.title, `bai-viet.html?id=${a.id}`, `${a.summary} ${a.sections.flat(2).join(" ")}`]),
    ...PAGES.map(([title, url, words]) => ["Trang", title, url, words]),
  ].map(([kind, title, url, words]) => ({ kind, title, url, head: tidy(title), body: tidy(words) }));
  return searchIndex;
}

function rank(index, query, convert) {
  const phrase = convert(tidy(query)).trimEnd();
  const all = tidy(query).trim().split(" ");
  const useful = all.filter((word) => !COMMON_WORDS.has(word));
  const words = (useful.length ? useful : all).map((word) => ` ${convert(word)}`);
  const core = words.join("");
  return index
    .map((item) => {
      const [head, body] = [convert(item.head), convert(item.body)];
      if (!words.every((word) => head.includes(word) || body.includes(word))) return { item, score: 0 };
      const score =
        (head.includes(phrase) ? 100 : 0) +
        (head.includes(core) ? 60 : 0) +
        (body.includes(core) ? 20 : 0) +
        words.filter((word) => head.includes(word)).length * 5 + 1;
      return { item, score };
    })
    .filter((entry) => entry.score)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item);
}

const searchInput = $("searchInput");
const searchList = $("searchList");

async function search() {
  const query = searchInput.value.trim();
  if (!tidy(query).trim()) {
    searchList.hidden = true;
    return;
  }
  const index = await loadIndex();
  if (query !== searchInput.value.trim()) return; // người dùng đã gõ tiếp
  // Tìm đúng dấu trước, để "đay" không lẫn với "dày"; không có mới tìm bỏ dấu
  let found = rank(index, query, (text) => text);
  if (!found.length) found = rank(index, query, plain);
  searchList.replaceChildren(
    ...found.slice(0, 7).map((item) => {
      const link = element("a", "", item.title);
      link.href = item.url;
      link.append(element("span", "", item.kind));
      return link;
    })
  );
  if (!found.length) {
    const more = element("a", "", "Xem các bệnh da thường gặp");
    more.href = "benh.html#benh-khac";
    searchList.append(element("p", "", `Chưa có nội dung về “${query}”.`), more);
  }
  searchList.hidden = false;
}

searchInput.addEventListener("input", search);
searchInput.addEventListener("focus", search);
$("searchForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  await search();
  searchList.querySelector("a")?.click();
});
$("searchForm").addEventListener("keydown", (e) => {
  if (e.key === "Escape") searchList.hidden = true;
});
document.addEventListener("click", (e) => {
  if (!$("searchForm").contains(e.target) || e.target.closest(".search-list a")) searchList.hidden = true;
});

addEventListener("scroll", () => ($("topBtn").hidden = scrollY < 500), { passive: true });
$("topBtn").addEventListener("click", () => scrollTo({ top: 0 }));

const twoDigits = (n) => String(n).padStart(2, "0");
$("remindBtn").addEventListener("click", () => {
  const now = new Date();
  $("remindDate").value = `${now.getFullYear()}-${twoDigits(now.getMonth() + 1)}-${twoDigits(now.getDate())}`;
  $("remindBox").showModal();
});
$("remindSave").addEventListener("click", () => {
  if (!$("remindDate").reportValidity()) return;
  const day = $("remindDate").value.replaceAll("-", "");
  // Ngày 29-31 không có ở mọi tháng, nên dùng ngày cuối tháng
  const rule = Number(day.slice(6)) > 28 ? "FREQ=MONTHLY;BYMONTHDAY=-1" : "FREQ=MONTHLY";
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//DaSense//VI", "BEGIN:VEVENT",
    `UID:dasense-${Date.now()}@localhost`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`,
    `DTSTART:${day}T200000`, "DURATION:PT15M", `RRULE:${rule}`,
    "SUMMARY:Tự kiểm tra da", "DESCRIPTION:Xem lại các nốt trên da theo quy tắc ABCDE",
    "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Tự kiểm tra da", "TRIGGER:PT0M", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
  const link = element("a");
  link.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  link.download = "nhac-kiem-tra-da.ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  $("remindBox").close();
});

function articleCard(article) {
  const link = element("a", "card");
  link.href = `bai-viet.html?id=${article.id}`;
  const art = element("span", "art");
  art.innerHTML = `<svg viewBox="0 0 320 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${ARTICLE_ART[article.id] || ""}</svg>`;
  link.append(
    art,
    element("strong", "", article.title),
    element("span", "", article.summary)
  );
  return link;
}

/* ---------- Tài khoản trên đầu trang ---------- */
// Mọi trang dùng chung: whoami.then(({ user, first_run }) => ...)
const whoami = api("/api/me").catch(() => ({ user: null, first_run: false }));
whoami.then(({ user }) => {
  const link = element("a", user ? "me" : "btn small", user ? user.name : "Đăng nhập");
  link.href = "tai-khoan.html";
  if (user) link.title = "Tài khoản của tôi";
  $("account").append(link);
  $("adminLink").hidden = user?.role !== "admin";
});

const postJson = (path, data, method = "POST") =>
  api(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
