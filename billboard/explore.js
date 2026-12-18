const record = document.querySelector("#record");
const historyLabel = document.querySelector("#history");
const charts = document.querySelector("#runs");
const weeks = document.querySelector("#weeks");
const featured = document.querySelectorAll(".choices button");
const dates = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const date = day => dates.format(Date.parse(day));

function series(positions) {
  const runs = [];
  for (const row of positions) {
    const previous = runs.at(-1)?.at(-1);
    if (previous && previous[0] === row[0]) {
      previous[1] = Math.min(previous[1], row[1]);
      continue;
    }
    if (!previous || Date.parse(row[0]) - Date.parse(previous[0]) > 7 * 86400000) {
      runs.push([]);
    }
    runs.at(-1).push([...row]);
  }
  return runs;
}

function draw(run) {
  const panel = document.createElement("section");
  const start = run[0][0].slice(0, 4);
  const end = run.at(-1)[0].slice(0, 4);
  const title = start === end ? start : start + "–" + end;
  const points = run.map(([, rank], i) => {
    const x = run.length === 1 ? 160 : 34 + 251 * i / (run.length - 1);
    return [x, 12 + (rank - 1) * 1.2];
  });
  const best = Math.min(...run.map(row => row[1]));
  panel.innerHTML = `
    <h3>${title} · Peak #${best}</h3>
    <svg viewBox="0 0 300 148" role="group" aria-label="Weekly chart positions in ${title}">
      ${[1,50,100].map(rank => {
        const y = 12 + (rank - 1) * 1.2;
        return `<text x="1" y="${y+4}">${rank}</text><line x1="30" y1="${y}" x2="295" y2="${y}"/>`;
      }).join("")}
      <polyline points="${points.join(" ")}"/>
      ${points.map(([x,y]) => `<circle cx="${x}" cy="${y}" r="4"/>`).join("")}
    </svg>
    <output></output>`;
  const output = panel.querySelector("output");
  const dots = panel.querySelectorAll("circle");
  dots.forEach((dot, i) => {
    const label = date(run[i][0]) + " · #" + run[i][1];
    dot.setAttribute("aria-label", label);
    dot.setAttribute("tabindex", i === 0 ? "0" : "-1");
    function highlight() { output.textContent = label; }
    dot.addEventListener("pointerenter", highlight);
    dot.addEventListener("click", highlight);
    dot.addEventListener("focus", highlight);
    dot.addEventListener("keydown", event => {
      const next = i + (event.key === "ArrowLeft" ? -1 : 1);
      if (!["ArrowLeft", "ArrowRight"].includes(event.key) || !dots[next]) return;
      event.preventDefault();
      dot.setAttribute("tabindex", "-1");
      dots[next].setAttribute("tabindex", "0");
      dots[next].focus();
    });
  });
  output.textContent = date(run[0][0]) + (run.length > 1 ? " – " + date(run.at(-1)[0]) : " · #" + best);
  return panel;
}

fetch("tracks.json").then(response => response.json()).then(tracks => {
  function show(index) {
    const track = tracks[index];
    record.selectedIndex = index;
    featured.forEach(b => b.setAttribute("aria-pressed", b.dataset.index === String(index)));
    const runs = series(track.weeks);
    const count = runs.reduce((n, run) => n + run.length, 0);
    historyLabel.textContent = `${track.artist} · ${count} chart weeks across ${runs.length} ${runs.length === 1 ? "run" : "runs"}`;
    charts.replaceChildren(...runs.map(draw));
    weeks.innerHTML = track.weeks.map(([day, rank]) =>
      `<tr><th scope="row">${date(day)}</th><td>${rank}</td></tr>`).join("");
  }
  record.replaceChildren(...tracks.map(t => new Option(t.song + " · " + t.artist)));
  record.addEventListener("change", () => show(record.selectedIndex));
  featured.forEach((button, i) => {
    const index = tracks.findIndex(t => t.song === button.textContent &&
      t.artist === ["Ben E. King", "Queen", "Bing Crosby"][i]);
    button.dataset.index = index;
    button.addEventListener("click", () => show(index));
  });
  featured[0].click();
}).catch(() => {
  historyLabel.textContent = "The chart data could not load. The original tables and download are below.";
});
