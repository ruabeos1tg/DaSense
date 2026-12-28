const ALLOWED = /\.(jpe?g|png|webp|bmp)$/i; // khớp với ALLOWED_EXTENSIONS trong app.py
const LOW_CONFIDENCE = 0.6; // điểm thấp thì cảnh báo; đây chưa phải ngưỡng đã hiệu chuẩn lâm sàng
const CLOSE_SECOND = 0.12; // hai nhóm đầu gần nhau thì cảnh báo mô hình phân vân
const HIDDEN_RISK = 0.15; // nhóm lành tính đứng đầu nhưng tổng các nhóm nguy hiểm vượt mức này

const SVG_NS = "http://www.w3.org/2000/svg";
const scope = $("scope");
const fileInput = $("fileInput");
const preview = $("preview");
const analyzeBtn = $("analyzeBtn");
const resetBtn = $("resetBtn");

let selectedFile = null;
let previewUrl = null;
let busy = false;
let user = null; // tài khoản đang đăng nhập
let stream = null; // camera đang bật

const ADVICE = {
  danger: "Hãy đặt lịch khám da liễu sớm và mang theo ảnh này. Chỉ bác sĩ mới xác định được, thường bằng soi da hoặc sinh thiết.",
  warning: "Nên đi khám da liễu để được kiểm tra và điều trị nếu cần. Che chắn vùng da này khỏi nắng.",
  safe: "Tiếp tục theo dõi. Nếu nốt to lên, đổi màu, đổi hình dạng, chảy máu hoặc ngứa kéo dài thì đi khám da liễu.",
};

function drawTicks() {
  for (let i = 0; i < 120; i++) {
    const long = i % 10 === 0;
    const line = document.createElementNS(SVG_NS, "line");
    line.setAttribute("x1", 240);
    line.setAttribute("x2", 240);
    line.setAttribute("y1", 6);
    line.setAttribute("y2", long ? 34 : i % 5 === 0 ? 24 : 17);
    line.setAttribute("stroke-width", long ? 3 : 1.4);
    line.setAttribute("transform", `rotate(${i * 3} 240 240)`);
    $("ticks").appendChild(line);
  }
}

// Mỗi lúc chỉ hiện những nút dùng được
function updateButtons() {
  const done = scope.classList.contains("done");
  const show = (id, on) => ($(id).hidden = !on);
  show("shootBtn", stream);
  show("cancelBtn", stream);
  show("analyzeBtn", !stream && selectedFile && !done);
  show("uploadBtn", !stream);
  show("cameraBtn", !stream);
  show("resetBtn", !stream && selectedFile && !done);
  show("saveRow", user && !stream && selectedFile && !done);
  show("saveLogin", !user && !stream && selectedFile);
  $("uploadBtn").classList.toggle("primary", !selectedFile || done);
  $("uploadBtn").textContent = selectedFile ? "Tải ảnh khác" : "Tải ảnh lên";
  $("cameraBtn").textContent = selectedFile ? "Chụp lại" : "Chụp bằng camera";
  for (const id of ["uploadBtn", "cameraBtn"]) $(id).disabled = busy;
  fileInput.disabled = busy || Boolean(stream);
}

function clearResult() {
  scope.classList.remove("done");
  $("arcs").replaceChildren();
  $("allList").replaceChildren();
  $("result").hidden = true;
  $("allSection").hidden = true;
  $("treatment").hidden = true;
  $("treatList").replaceChildren();
  $("legend").hidden = true;
  $("heatToggle").hidden = true;
  $("heatmap").hidden = true;
  $("heatInput").checked = false;
  $("intro").hidden = false;
}

function handleFile(file) {
  if (!file || busy) return;
  if (stream) stopCamera();
  if (!ALLOWED.test(file.name)) {
    setStatus("Ảnh này chưa dùng được. Hãy chọn ảnh JPG, PNG, WEBP hoặc BMP.", true);
    return;
  }
  clearResult();
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  selectedFile = file;
  previewUrl = URL.createObjectURL(file);
  preview.src = previewUrl;
  preview.hidden = false;
  $("lensEmpty").hidden = true;
  updateButtons();
  setStatus(`Đã chọn ${file.name}.`);
}

function resetAll() {
  clearResult();
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  selectedFile = previewUrl = null;
  preview.removeAttribute("src");
  preview.hidden = true;
  $("lensEmpty").hidden = false;
  updateButtons();
  setStatus("");
}

async function startCamera() {
  if (busy || stream) return;
  if (!navigator.mediaDevices) {
    setStatus("Trình duyệt này không cho dùng camera. Hãy mở http://127.0.0.1:5000 bằng Chrome hoặc Edge.", true);
    return;
  }
  resetAll();
  setStatus("Đang mở camera. Nếu trình duyệt hỏi, hãy chọn Cho phép.");
  $("cameraBtn").disabled = true;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 960 } },
    });
    $("video").srcObject = stream;
    $("video").hidden = false;
    $("lensEmpty").hidden = true;
    setStatus("Đưa vết da vào giữa vòng tròn rồi bấm Chụp.");
  } catch (err) {
    const reasons = {
      NotAllowedError: "Camera đang bị chặn. Bấm biểu tượng bên trái thanh địa chỉ, cho phép Camera rồi thử lại.",
      NotFoundError: "Máy này không có camera. Hãy chụp bằng điện thoại rồi tải ảnh lên.",
      NotReadableError: "Camera đang được ứng dụng khác dùng. Đóng Zoom, Zalo hoặc Teams rồi thử lại.",
    };
    setStatus(reasons[err.name] || "Không mở được camera. Hãy tải ảnh lên thay thế.", true);
  }
  updateButtons();
}

function stopCamera() {
  stream.getTracks().forEach((track) => track.stop());
  stream = null;
  $("video").srcObject = null;
  $("video").hidden = true;
  $("lensEmpty").hidden = Boolean(selectedFile);
  setStatus("");
  updateButtons();
}

function shoot() {
  const video = $("video");
  const size = Math.min(video.videoWidth, video.videoHeight);
  if (!size) return; // camera chưa có hình
  // Cắt vuông ở giữa, đúng phần nhìn thấy trong vòng tròn
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  canvas
    .getContext("2d")
    .drawImage(video, (video.videoWidth - size) / 2, (video.videoHeight - size) / 2, size, size, 0, 0, size, size);
  canvas.toBlob((blob) => handleFile(new File([blob], "anh-chup.jpg", { type: "image/jpeg" })), "image/jpeg", 0.95);
}

function setBusy(value) {
  busy = value;
  scope.classList.toggle("busy", value);
  analyzeBtn.disabled = value;
  resetBtn.disabled = value;
  analyzeBtn.textContent = value ? "Đang phân tích…" : "Phân tích ảnh";
  updateButtons();
}

async function analyze() {
  if (!selectedFile || busy) return;
  setBusy(true);
  setStatus("Đang so ảnh với 7 nhóm tổn thương…");

  const formData = new FormData();
  formData.append("image", selectedFile);
  formData.append("save", $("saveInput").checked ? "1" : "0");
  try {
    const data = await api("/api/predict", { method: "POST", body: formData });
    renderResult(data);
    setStatus(data.saved ? "Đã lưu vào Lịch sử." : "");
  } catch (err) {
    setStatus(err.message, true);
  } finally {
    setBusy(false);
  }
}

function highlight(label) {
  document.querySelectorAll(".arc").forEach((arc) => arc.classList.toggle("on", arc.dataset.label === label));
}

// Vòng quanh ảnh: mỗi cung là một nhóm, độ dài cung là xác suất
function drawArcs(items) {
  const radius = 222;
  const length = 2 * Math.PI * radius;
  const gap = 5;
  let start = 0;
  items.forEach((item) => {
    const size = item.confidence * length;
    if (size > gap + 1) {
      const arc = document.createElementNS(SVG_NS, "circle");
      arc.setAttribute("cx", 240);
      arc.setAttribute("cy", 240);
      arc.setAttribute("r", radius);
      arc.setAttribute("class", `arc ${riskClass(item.risk)}`);
      arc.setAttribute("stroke-dasharray", `${size - gap} ${length}`);
      arc.setAttribute("transform", `rotate(${(start / length) * 360 - 90} 240 240)`);
      arc.dataset.label = item.label;
      const title = document.createElementNS(SVG_NS, "title");
      title.textContent = `${item.name}: ${percent(item.confidence)}`;
      arc.appendChild(title);
      arc.addEventListener("click", () => {
        const row = document.querySelector(`.row[data-label="${item.label}"]`);
        row.open = true;
        row.scrollIntoView({ block: "center" });
      });
      $("arcs").appendChild(arc);
    }
    start += size;
  });
}

function drawRows(items) {
  items.forEach((item) => {
    const row = element("details", "row");
    row.dataset.label = item.label;
    const summary = element("summary", riskClass(item.risk));
    const track = element("span", "track");
    const fill = element("i");
    fill.style.width = `${item.confidence * 100}%`;
    track.appendChild(fill);
    summary.append(element("span", "name", item.name), track, element("span", "pct", percent(item.confidence)));

    const more = element("p", "more");
    more.append(element("b", riskClass(item.risk), item.risk), `. ${item.description}`);
    row.append(summary, more);
    row.addEventListener("mouseenter", () => highlight(item.label));
    row.addEventListener("mouseleave", () => highlight(null));
    summary.addEventListener("focus", () => highlight(item.label));
    summary.addEventListener("blur", () => highlight(null));
    $("allList").appendChild(row);
  });
  $("allList").firstElementChild.open = true;
}

// certain = false: mô hình phân vân, nên liệt kê các khả năng thay vì khẳng định một hướng
function drawTreatment(items, certain) {
  const shown = certain ? items.slice(0, 1) : items.filter((item) => item.confidence >= 0.1).slice(0, 3);
  $("treatNote").textContent = certain
    ? "Thông tin để bạn biết trước khi đi khám. Kết quả từ ảnh có thể sai, nên cần khám trước khi bắt đầu điều trị."
    : "Ảnh này giống nhiều nhóm bệnh nên chưa thể chỉ ra một hướng điều trị. Dưới đây là thông tin cho từng khả năng, bạn nên đi khám để biết chính xác.";
  for (const item of shown) {
    const info = TREATMENT[item.label];
    const box = element("details", "treat");
    box.open = certain;
    box.append(element("summary", "", certain ? item.name : `${item.name} (${percent(item.confidence)})`), element("p", "", info.goal));
    if (info.urgent) box.append(element("p", "urgent", info.urgent));
    const list = element("ul");
    list.append(...info.options.map((text) => element("li", "", text)));
    const source = element("p", "note");
    const link = element("a", "", `Nguồn: ${info.source[0]}`);
    link.href = info.source[1];
    link.target = "_blank";
    link.rel = "noopener";
    source.append(link);
    box.append(element("h3", "", "Các cách điều trị thường dùng"), list, source);
    $("treatList").append(box);
  }
  $("treatment").hidden = false;
}

function renderResult({ top, all, heatmap, model, quality_warnings = [] }) {
  clearResult();
  const level = riskClass(top.risk);
  const risky = all
    .filter((item) => riskClass(item.risk) !== "safe")
    .reduce((sum, item) => sum + item.confidence, 0);

  $("riskBadge").textContent = top.risk;
  $("riskBadge").className = `risk ${level}`;
  $("topName").textContent = top.name;
  $("topEn").textContent = top.en;
  $("topConfidence").textContent = percent(top.confidence);

  $("usedModel").textContent = model;

  const notices = [];
  let advice = ADVICE[level];
  if (level === "safe" && risky >= HIDDEN_RISK) {
    notices.push(`Các nhóm ác tính và tiền ung thư cộng lại vẫn chiếm ${percent(risky)}, nên đừng chỉ dựa vào kết quả đứng đầu.`);
    advice = "Nên đi khám da liễu để kiểm tra trực tiếp, dù nhóm đứng đầu là lành tính.";
  }
  const second = all[1];
  if (top.confidence < LOW_CONFIDENCE || (second && top.confidence - second.confidence < CLOSE_SECOND)) {
    notices.push("Mô hình chưa phân biệt rõ các nhóm trên ảnh này. Hãy thử ảnh rõ, đủ sáng và chụp gần hơn.");
  }
  notices.push(...quality_warnings);
  $("notice").textContent = notices.join(" ");
  $("notice").hidden = notices.length === 0;
  $("advice").textContent = advice;

  drawArcs(all);
  drawRows(all);
  drawTreatment(all, notices.length === 0);

  if (heatmap) {
    $("heatmap").src = heatmap;
    $("heatToggle").hidden = false;
  }

  scope.classList.add("done");
  $("intro").hidden = true;
  for (const id of ["result", "allSection", "legend"]) $(id).hidden = false;
  $("topName").focus({ preventScroll: true });
  if (innerWidth <= 900) $("result").scrollIntoView({ block: "center" });
}

fileInput.addEventListener("change", () => {
  handleFile(fileInput.files[0]);
  fileInput.value = ""; // để chọn lại đúng ảnh cũ vẫn nhận
});

// Thả ảnh ở bất kỳ đâu trong trang
document.addEventListener("dragover", (e) => {
  e.preventDefault();
  scope.classList.add("dragover");
});
document.addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) scope.classList.remove("dragover");
});
document.addEventListener("drop", (e) => {
  e.preventDefault();
  scope.classList.remove("dragover");
  handleFile(e.dataTransfer.files[0]);
});
document.addEventListener("paste", (e) => handleFile(e.clipboardData.files[0]));

$("uploadBtn").addEventListener("click", () => fileInput.click());
$("cameraBtn").addEventListener("click", startCamera);
$("cancelBtn").addEventListener("click", stopCamera);
$("shootBtn").addEventListener("click", shoot);
addEventListener("pagehide", () => stream && stopCamera());
analyzeBtn.addEventListener("click", analyze);
resetBtn.addEventListener("click", resetAll);
$("heatInput").addEventListener("change", (e) => ($("heatmap").hidden = !e.target.checked));

drawTicks();
updateButtons();

// Nút camera nổi: chỉ hiện khi đã cuộn qua khung soi, bấm vào là bật camera
const toggleFab = () => ($("cameraFab").hidden = scrollY < 500);
addEventListener("scroll", toggleFab, { passive: true });
toggleFab();
$("cameraFab").addEventListener("click", (e) => {
  e.preventDefault();
  scrollTo({ top: 0 });
  startCamera();
});
if (new URLSearchParams(location.search).has("chup")) {
  history.replaceState(null, "", location.pathname);
  startCamera();
}

whoami.then((data) => {
  user = data.user;
  updateButtons();
});
