const spend = document.querySelector("#spend");
const modes = document.querySelectorAll("button");
let fill = true;

function render() {
  const middle = Number(spend.value);
  document.querySelector("#amount").value = "$" + middle;
  const rows = [];
  let prior = 0;
  let lifetime = 0;
  [80, middle, 120].forEach((total, i) => {
    if (!fill && !total) return;
    let category;
    if (!prior) category = lifetime ? "Resurrected" : "New";
    else if (!total) category = "Churned";
    else if (total === prior) category = "Retained";
    else category = total > prior ? "Expanded" : "Contracted";
    const delta = total - prior;
    const sign = delta < 0 ? "−" : delta > 0 ? "+" : "";
    rows.push(`<tr><th scope="row">${i+1}</th><td>$${total}</td><td>${category}</td><td>${sign}$${Math.abs(delta)}</td></tr>`);
    lifetime += total;
    prior = total;
  });
  document.querySelector("tbody").innerHTML = rows.join("");
  document.querySelector("#explanation").textContent = middle
    ? "Every year has a purchase. Both views agree. Set year two to zero to see where they diverge."
    : fill ? "Year three follows a zero. The returning customer brings back $120."
           : "Year two disappears. Year three looks like a $40 increase over year one.";
}
modes.forEach((button, i) => button.addEventListener("click", () => {
  fill = i === 1;
  modes.forEach((b, j) => b.setAttribute("aria-pressed", i === j));
  render();
}));
spend.addEventListener("input", render);
render();
