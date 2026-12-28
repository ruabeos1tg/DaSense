const params = new URLSearchParams(location.search);
// Chỉ quay về trang trong website, không nhận địa chỉ lạ
const nextPage = /^[a-z-]+\.html$/.test(params.get("next") || "") ? params.get("next") : "index.html";

// Cho phép kiểm tra nội dung trước khi gửi biểu mẫu.
document.querySelectorAll('input[type="password"]').forEach((input) => {
  const field = document.createElement("span");
  field.className = "password-field";
  input.parentNode.insertBefore(field, input);
  field.append(input);

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "password-toggle";
  toggle.textContent = "Hiện";
  toggle.setAttribute("aria-label", "Hiện mật khẩu");
  toggle.setAttribute("aria-pressed", "false");
  toggle.addEventListener("click", () => {
    const reveal = input.type === "password";
    input.type = reveal ? "text" : "password";
    toggle.textContent = reveal ? "Ẩn" : "Hiện";
    toggle.setAttribute("aria-label", `${reveal ? "Ẩn" : "Hiện"} mật khẩu`);
    toggle.setAttribute("aria-pressed", String(reveal));
    input.focus();
  });
  field.append(toggle);
});

function showTab(register) {
  $("loginForm").hidden = register;
  $("registerForm").hidden = !register;
  $("tabLogin").setAttribute("aria-pressed", !register);
  $("tabRegister").setAttribute("aria-pressed", register);
  setStatus("");
}
$("tabLogin").addEventListener("click", () => showTab(false));
$("tabRegister").addEventListener("click", () => showTab(true));

function onSubmit(id, action) {
  $(id).addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    if ("again" in data && data.again !== data.password) {
      setStatus("Hai lần nhập mật khẩu không giống nhau.", true);
      return;
    }
    delete data.again;
    const button = e.target.querySelector("button");
    button.disabled = true;
    try {
      await action(data, e.target);
    } catch (err) {
      setStatus(err.message, true);
    } finally {
      button.disabled = false;
    }
  });
}

onSubmit("loginForm", async (data) => {
  await postJson("/api/login", data);
  location.href = nextPage;
});
onSubmit("registerForm", async (data) => {
  const { user } = await postJson("/api/register", data);
  location.href = user.role === "admin" ? "admin.html" : nextPage;
});
onSubmit("passwordForm", async (data, form) => {
  await postJson("/api/me/password", data);
  form.reset();
  setStatus("Đã đổi mật khẩu. Những nơi khác đang đăng nhập sẽ phải đăng nhập lại.");
});
$("logoutBtn").addEventListener("click", async () => {
  try {
    await postJson("/api/logout", {});
    location.href = "index.html";
  } catch (err) {
    setStatus(err.message, true);
  }
});

whoami.then(({ user, first_run }) => {
  if (user) {
    $("member").hidden = false;
    $("hello").textContent = `Chào ${user.name}`;
    $("memberInfo").textContent = `Tên đăng nhập: ${user.username}${user.role === "admin" ? ", quản trị viên" : ""}`;
    return;
  }
  $("guest").hidden = false;
  $("firstRun").hidden = !first_run;
  showTab(first_run);
});
