$("homeArticles").append(...ARTICLES.map(articleCard));

const LENS = { x: 206, y: 222, r: 170 };
const ORDER = ["nv", "mel", "bcc", "akiec", "bkl", "df", "vasc"];

/* ---------- Kính soi trong banner ---------- */
function lookAt(info) {
  const spots = [...document.querySelectorAll(".spot")];
  const spot = spots.find((s) => s.dataset.label === info.label);
  spots.forEach((s) => {
    s.classList.toggle("on", s === spot);
    s.setAttribute("aria-pressed", s === spot);
  });
  $("view").innerHTML = ART[info.label];
  $("viewName").textContent = info.name;
  $("viewRisk").textContent = info.risk;
  $("viewRisk").setAttribute("class", riskClass(info.risk));

  // Tia nối từ mép kính tới viền quanh nốt
  const [sx, sy] = spot.getAttribute("transform").match(/[\d.]+/g).map(Number);
  const angle = Math.atan2(sy - LENS.y, sx - LENS.x);
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  $("beam").setAttribute(
    "d",
    `M${LENS.x + cos * LENS.r} ${LENS.y + sin * LENS.r}L${sx - cos * 23} ${sy - sin * 23}`
  );
}

function setupLens(byLabel) {
  document.querySelectorAll(".spot").forEach((spot) => {
    const info = byLabel[spot.dataset.label];
    spot.querySelector(".mini").innerHTML = ART[info.label];
    spot.setAttribute("aria-label", `Soi ${info.name}`);
    for (const type of ["pointerenter", "click", "focus"]) spot.addEventListener(type, () => lookAt(info));
  });
  lookAt(byLabel.nv);
}

/* ---------- Hàng 7 nhóm bệnh ---------- */
function drawGallery(byLabel) {
  for (const label of ORDER) {
    const info = byLabel[label];
    const link = element("a", riskClass(info.risk));
    link.href = `benh.html#${label}`;
    link.innerHTML = lensSvg(ART[label]);
    link.append(element("strong", "", info.name), info.risk);
    $("gallery").append(link);
  }
}

/* ---------- Kết quả mẫu ---------- */
const SAMPLES = [
  {
    tab: "Lành tính",
    values: { nv: 0.91, bkl: 0.04, mel: 0.02, vasc: 0.01, df: 0.01, bcc: 0.005, akiec: 0.005 },
    text: "Tiếp tục theo dõi. Đi khám nếu nốt to lên, đổi màu, đổi hình dạng hoặc chảy máu.",
  },
  {
    tab: "Cần chú ý",
    values: { nv: 0.52, mel: 0.27, akiec: 0.08, bkl: 0.06, bcc: 0.03, df: 0.03, vasc: 0.01 },
    text: "Nhóm đứng đầu là lành tính, nhưng các nhóm ác tính và tiền ung thư cộng lại vẫn chiếm 38%. Website sẽ nhắc bạn đi khám thay vì chỉ báo “lành tính”.",
  },
  {
    tab: "Ác tính",
    values: { mel: 0.78, nv: 0.13, bkl: 0.05, bcc: 0.02, akiec: 0.01, df: 0.005, vasc: 0.005 },
    text: "Website khuyên đặt lịch khám da liễu sớm. Chỉ bác sĩ mới xác định được có phải ung thư hay không.",
  },
];

function showSample(sample, byLabel) {
  [...$("sampleTabs").children].forEach((b) => b.setAttribute("aria-pressed", b.textContent === sample.tab));
  const entries = Object.entries(sample.values);
  const [label, share] = entries[0];
  const info = byLabel[label];
  $("sampleText").replaceChildren(
    element("p", `risk ${riskClass(info.risk)}`, info.risk),
    element("h3", "", info.name),
    element("p", "", `${percent(share)} điểm mô hình (số liệu mẫu)`),
    element("p", "", sample.text)
  );
  $("sampleArt").innerHTML = lensSvg(ART[label]);

  const length = 2 * Math.PI * 222;
  let start = 0;
  $("sampleArcs").innerHTML = entries
    .map(([key, value]) => {
      const size = value * length;
      const arc =
        size > 6
          ? `<circle class="arc ${riskClass(byLabel[key].risk)}" cx="240" cy="240" r="222" stroke-dasharray="${size - 5} ${length}" transform="rotate(${(start / length) * 360 - 90} 240 240)"/>`
          : "";
      start += size;
      return arc;
    })
    .join("");
}

function setupSamples(byLabel) {
  SAMPLES.forEach((sample) => {
    const button = element("button", "", sample.tab);
    button.type = "button";
    button.addEventListener("click", () => showSample(sample, byLabel));
    $("sampleTabs").append(button);
  });
  showSample(SAMPLES[0], byLabel);
}

api("/api/classes")
  .then((items) => {
    const byLabel = Object.fromEntries(items.map((item) => [item.label, item]));
    setupLens(byLabel);
    drawGallery(byLabel);
    setupSamples(byLabel);
  })
  .catch((err) => $("gallery").append(element("p", "", err.message)));
