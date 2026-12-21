const versions = document.querySelectorAll("button");
const passages = document.querySelectorAll("[aria-live] blockquote");
versions.forEach((button, i) => button.addEventListener("click", () => {
  versions.forEach((b, j) => b.setAttribute("aria-pressed", i === j));
  passages.forEach((p, j) => { p.hidden = i !== j; });
}));
