const cast = document.querySelector("select");
const panels = document.querySelectorAll("[data-cast]");
function showCast() {
  panels.forEach((panel, i) => { panel.hidden = i !== cast.selectedIndex; });
}
cast.selectedIndex = 1;
cast.addEventListener("change", showCast);
showCast();
