const choices = document.querySelectorAll(".choices button");
function show(index) {
  choices.forEach((button, i) => button.setAttribute("aria-pressed", i === index));
  document.querySelectorAll("[data-trial]").forEach((panel, i) => { panel.hidden = i !== index; });
}
choices.forEach((button, i) => button.addEventListener("click", () => show(i)));
show(1);
