const format = new Intl.NumberFormat("en-CA");
const modes = ["Both", "Donations", "Deliveries"];
const blues = ["#e1eced", "#b8d5dc", "#89b9c9", "#5994ab", "#366f90", "#204d69"];
const limits = [250, 500, 1000, 1500, 2000];
const fullView = "0 0 1090 820";

function atlas(figure, areas, selected, money) {
  const root = figure.querySelector(".atlas");
  const codes = Object.keys(areas).filter(code => areas[code].donation_rows !== undefined);
  let mode = 0;
  let zoomed = false;

  root.innerHTML = `
    <div class="filters" role="group" aria-label="Record types">
      ${modes.map((name, i) => `<button aria-pressed="${i === 0}">${!money && i === 0 ? "All rows" : name}</button>`).join("")}
    </div>
    <svg class="map" viewBox="${fullView}" role="img" aria-label="Toronto postal areas. Use the postal area list for exact figures.">
      <g fill="#eee9da" fill-rule="evenodd" stroke="#877e67" stroke-width="1.6">
        ${Object.entries(areas).map(([code, area]) =>
          `<path d="${area.path}" data-code="${code}"/>`).join("")}
      </g>
      <g class="decoration">
        <text x="740" y="683" font-size="33" fill="#3a7080" font-style="italic">Lake Ontario</text>
        <path d="M790 703 q10 9 20 0t20 0t20 0t20 0t20 0" fill="none" stroke="#6997a5" stroke-width="2"/>
        <path d="M85 75l-14 49 14-10 14 10Z" fill="#4b503b"/>
        <text x="85" y="65" text-anchor="middle" font-size="26">N</text>
      </g>
      <g class="dots"></g>
      <path class="outline" fill="none" stroke="#482211" stroke-width="5"/>
    </svg>
    <div class="panel">
      <div class="picker">
        <label>Postal area
          <select>${codes.map(code => `<option>${code}</option>`).join("")}</select>
        </label>
        <button class="zoom" aria-pressed="false">Zoom in</button>
      </div>
      <dl aria-live="polite" aria-atomic="true">
        <div><dt>Donations</dt><dd></dd></div>
        <div><dt>Deliveries</dt><dd></dd></div>
        ${money ? "" : "<div><dt>Total rows</dt><dd></dd></div>"}
      </dl>
      <p class="hint">Tap a patch or choose a postal area to see both figures.</p>
      <div class="key"></div>
    </div>`;

  const find = selector => root.querySelector(selector);
  const svg = find(".map");
  const picker = find("select");
  const buttons = root.querySelectorAll(".filters button");
  const zoom = find(".zoom");
  // Use the same scale as the map even when the viewport or zoom changes.
  function scaleKey() {
    if (!money) return;
    const unit = 17 * svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
    find(".key").style.setProperty("--diameter", (2 * unit) + "px");
  }
  if (money) new ResizeObserver(scaleKey).observe(svg);

  const regions = new Map();
  for (const path of svg.querySelectorAll("[data-code]")) {
    const code = path.dataset.code;
    if (!codes.includes(code)) continue;
    regions.set(code, path);
    path.classList.add("interactive");
  }

  function inspect(event) {
    const code = event.target.dataset.code;
    if (regions.has(code)) select(code);
  }
  svg.addEventListener("pointerover", e => {
    if (!zoomed && e.pointerType === "mouse") inspect(e);
  });
  svg.addEventListener("click", inspect);

  function select(code) {
    selected = code;
    picker.value = code;
    const a = areas[code];
    const numbers = money ? [a.donated_cad, a.delivered_cad] :
      [a.donation_rows, a.delivery_rows, a.donation_rows + a.delivery_rows];
    root.querySelectorAll("dd").forEach((cell, i) => {
      cell.textContent = (money ? "$" : "") + format.format(numbers[i]);
    });
    find(".outline").setAttribute("d", a.path);
    svg.setAttribute("viewBox", zoomed ? `${a.x-218} ${a.y-164} 436 328` : fullView);
    scaleKey();
    find(".hint").textContent = zoomed ? "Tap a nearby area or use the list to move around." :
      "Tap a patch or choose a postal area to see both figures.";
  }

  function paint() {
    const key = find(".key");
    if (money) {
      // Linear scaling of area keeps a $100,000 circle twice the area of $50,000.
      const radius = value => Math.sqrt(value / 100000) * 17;
      const dots = [];
      for (const code of codes) {
        const a = areas[code];
        const values = [a.donated_cad, a.delivered_cad];
        values.forEach((value, i) => {
          if (!value || (mode && mode !== i+1)) return;
          const offset = mode ? 0 : (i ? 1 : -1) * (radius(values[1-i]) + 1);
          dots.push(`<circle data-code="${code}" cx="${a.x+offset}" cy="${a.y}" r="${radius(value)}" class="type-${i}"/>`);
        });
      }
      find(".dots").innerHTML = dots.join("");
      key.innerHTML = '<span>$25,000</span><span>$100,000</span>';
    } else {
      for (const [code, path] of regions) {
        const a = areas[code];
        const count = [a.donation_rows+a.delivery_rows, a.donation_rows, a.delivery_rows][mode];
        path.setAttribute("fill", blues[limits.filter(limit => count >= limit).length]);
      }
      key.innerHTML = "<b>Rows per area</b>" + blues.map((color, i) =>
        `<span><i style="background:${color}"></i>${["0–249", "250–499", "500–999", "1,000–1,499", "1,500–1,999", "2,000+"][i]}</span>`).join("") + '<span class="omitted"><i></i>Below cutoff</span>';
    }
  }

  buttons.forEach((button, i) => button.addEventListener("click", () => {
    mode = i;
    buttons.forEach((b, j) => b.setAttribute("aria-pressed", i === j));
    paint();
  }));
  picker.addEventListener("change", () => select(picker.value));
  zoom.addEventListener("click", () => {
    zoomed = !zoomed;
    zoom.setAttribute("aria-pressed", zoomed);
    zoom.textContent = zoomed ? "Reset zoom" : "Zoom in";
    select(selected);
  });
  paint();
  select(selected);
}

fetch("areas.json").then(response => {
  if (!response.ok) throw Error(response.status);
  return response.json();
}).then(areas => {
  atlas(document.querySelector("#counts"), areas, "M5A", false);
  atlas(document.querySelector("#values"), areas, "M6S", true);
}).catch(() => {
  document.querySelectorAll(".atlas").forEach(root => {
    root.innerHTML = '<p>The map could not load. <a href="areas.csv">Download the data instead</a>.</p>';
  });
});
