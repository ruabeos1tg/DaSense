const GROUPS = [
  ["danger", "Ác tính", "Cần đi khám da liễu sớm."],
  ["warning", "Tiền ung thư", "Nên khám và điều trị trước khi tiến triển."],
  ["safe", "Lành tính", "Thường vô hại, nhưng vẫn cần theo dõi thay đổi."],
];

api("/api/classes")
  .then((items) => {
    for (const [level, title, hint] of GROUPS) {
      const section = element("section", "group");
      const head = element("div");
      head.append(element("h2", level, title), element("p", "note", hint));
      const body = element("div");
      items
        .filter((item) => riskClass(item.risk) === level)
        .forEach((item) => {
          const entry = element("article");
          entry.id = item.label;
          const en = element("p", "en", item.en);
          en.lang = "en";
          const art = element("div", "class-art");
          art.innerHTML = lensSvg(ART[item.label]);
          entry.append(art, element("h3", "", item.name), en, element("p", "", item.description));
          body.append(entry);
        });
      section.append(head, body);
      $("classList").append(section);
    }
    drawCommon();
    jump();
  })
  .catch((err) => setStatus(err.message, true));

// Tới đúng bệnh khi mở từ ô tìm kiếm
function jump() {
  const target = location.hash && $(location.hash.slice(1));
  if (target) target.scrollIntoView({ block: "center" });
}
addEventListener("hashchange", jump);

// Những bệnh thường gặp nằm ngoài khả năng của mô hình
function drawCommon() {
  const section = element("section", "group");
  section.id = "benh-khac";
  const head = element("div");
  head.append(
    element("h2", "", "Bệnh da thường gặp khác"),
    element("p", "note", "Thông tin để tra cứu. Mô hình không nhận diện được các bệnh này, đừng dùng Soi da để kiểm tra chúng.")
  );
  const body = element("div");
  for (const item of COMMON) {
    const entry = element("article");
    entry.id = item.id;
    const en = element("p", "en", item.en);
    en.lang = "en";
    entry.append(element("h3", "", item.name), en, element("p", "", item.signs), element("p", "", item.care));
    if (item.urgent) entry.append(element("p", "urgent", item.urgent));
    const link = element("a", "", `Nguồn: ${item.source[0]}`);
    link.href = item.source[1];
    link.target = "_blank";
    link.rel = "noopener";
    const source = element("p", "note");
    source.append(link);
    entry.append(source);
    body.append(entry);
  }
  section.append(head, body);
  $("classList").append(section);
}
