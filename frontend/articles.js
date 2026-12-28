if ($("articleList")) $("articleList").append(...ARTICLES.map(articleCard));

if ($("article")) {
  const id = new URLSearchParams(location.search).get("id");
  const article = ARTICLES.find((a) => a.id === id);
  const box = $("article");
  if (article) {
    document.title = `${article.title} – DaSense`;
    box.append(element("h1", "", article.title), element("p", "lead", article.summary));
    for (const [title, paragraphs] of article.sections) {
      box.append(element("h2", "", title), ...paragraphs.map((text) => element("p", "", text)));
    }
    box.append(element("h2", "", "Nguồn tham khảo"));
    const list = element("ul");
    for (const [name, url] of article.sources) {
      const link = element("a", "", name);
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener";
      const item = element("li");
      item.append(link);
      list.append(item);
    }
    box.append(list);
  } else {
    box.append(element("h1", "", "Không tìm thấy bài viết"), element("p", "lead", "Bài này không còn hoặc đường dẫn bị sai. Chọn một bài bên dưới."));
  }
  $("others").append(...ARTICLES.filter((a) => a !== article).map(articleCard));
}
