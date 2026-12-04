const ranks = Object.entries({phylum:"门", class:"纲", order:"目", family:"科", genus:"属", species:"种", asv:"ASV"});
const rankLabels = Object.fromEntries(ranks);
const cities = [
  {id:"BJ", name:"北京", detail:"Beijing", coordinates:[116.41,39.90]},
  {id:"CC", name:"长春", detail:"Changchun", coordinates:[125.32,43.82]},
  {id:"HK", name:"海口", detail:"Haikou", coordinates:[110.20,20.04]},
  {id:"HZ", name:"杭州", detail:"Hangzhou", coordinates:[120.16,30.27]}
];
const types = [
  {prefix:"Q", id:"tree", name:"乔木"},
  {prefix:"G", id:"shrub", name:"灌木"},
  {prefix:"C", id:"herb", name:"草本"},
  {prefix:"", id:"other", name:"其他样地"}
];
const protectedMode = document.documentElement.dataset.mode === "protected";
const $ = id => document.getElementById(id);
const number = new Intl.NumberFormat("zh-CN");
const percent = new Intl.NumberFormat("zh-CN", {style:"percent", maximumSignificantDigits:4});
let report;
let plots = [];
let selectedRank = "phylum";
let lastCity = "BJ";
let lastGroup = "all";
let sessionVersion = 0;

function element(tag, value, cssClass) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (cssClass) node.className = cssClass;
  return node;
}

function link(text, hash, cssClass) {
  const anchor = element("a", text, cssClass);
  anchor.href = hash;
  return anchor;
}

function svg(tag, attributes) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

function measure(value, maximum, label, cssClass) {
  const meter = element("meter", undefined, cssClass);
  meter.max = maximum;
  meter.value = value;
  meter.setAttribute("aria-label", label);
  return meter;
}

function summarizeCity(id) {
  const entries = plots.filter(plot => plot.city === id);
  return {
    plots: entries,
    samples: entries.reduce((n, plot) => n + plot.stats.samples.length, 0),
    types: types.map(type => ({...type, plots: entries.filter(plot => plot.type === type.id)}))
  };
}

function renderMapGrid() {
  const grid = $("map-grid");
  for (const lon of [80, 90, 100, 110, 120, 130, 140]) {
    const x = (lon - 70) * 10;
    const label = svg("text", {x, y:24, "text-anchor":"middle"});
    label.textContent = lon + "°E";
    grid.append(svg("line", {x1:x, x2:x, y1:32, y2:440}), label);
  }
  for (const lat of [20, 25, 30, 35, 40, 45, 50]) {
    const y = (55 - lat) * 11;
    const label = svg("text", {x:16, y:y + 5});
    label.textContent = lat + "°N";
    grid.append(svg("line", {x1:58, x2:720, y1:y, y2:y}), label);
  }
}

function plotLabel(plot) {
  const cityName = cities.find(city => city.id === plot.city)?.name || plot.city;
  return [cityName, plot.code, plot.id].filter(Boolean).join(" · ");
}

function applyData(data) {
  report = data;
  plots = Object.entries(report.groups).filter(([key]) => key !== "all").map(([key, stats]) => {
    const [city, id, ...code] = key.split("_");
    const type = types.find(item => id && item.prefix && id.startsWith(item.prefix)) || types.at(-1);
    return {key, city, id, type:type.id, code:code.join("_") || key, stats};
  });
  const allOption = element("option", "全部样本");
  allOption.value = "all";
  $("group").replaceChildren(allOption, ...plots.map(plot => {
    const option = element("option", plotLabel(plot));
    option.value = plot.key;
    return option;
  }));
  const source = report.source + " · " + number.format(report.rows) + " 条 ASV 记录";
  $("source").textContent = "数据来源  " + source;
  $("current-data").textContent = "当前数据  " + source;
  $("boot-status").textContent = "";
  renderOverview();
  renderRoute();
}

function renderOverview() {
  const all = report.groups.all;
  const totals = cities.map(city => ({...city, ...summarizeCity(city.id)}));
  $("overview-metrics").replaceChildren(...[
    ["采样城市", totals.filter(city => city.plots.length).length],
    ["植物样地", plots.length],
    ["根际样本", all.samples.length],
    ["检出 ASV", all.ranks.asv.count]
  ].map(([label, value]) => {
    const card = element("div", undefined, "metric");
    card.append(element("span", label), element("strong", number.format(value)));
    return card;
  }));
  $("city-cards").replaceChildren(...totals.map(city => {
    const anchor = link(undefined, "#city/" + city.id, "city-card");
    anchor.append(element("strong", city.name), element("span", city.detail),
      element("small", city.plots.length + " 个样地 · " + city.samples + " 个根际样本"));
    return anchor;
  }));
  $("map-points").replaceChildren(...totals.map(city => {
    const [lon, lat] = city.coordinates;
    const x = (lon - 70) * 10;
    const y = (55 - lat) * 11;
    const marker = svg("a", {class:"map-city", href:"#city/" + city.id,
      "aria-label":city.name + "，" + city.plots.length + " 个样地", transform:"translate(" + x + " " + y + ")"});
    const text = svg("text", {x:18, y:6});
    text.textContent = city.name;
    marker.append(svg("circle", {r:13, class:"halo"}), svg("circle", {r:7}),
      svg("rect", {x:13, y:-14, width:55, height:28, rx:8}), text);
    return marker;
  }));
  const scale = Math.max(1, ...totals.flatMap(city => city.types.map(type => type.plots.length)));
  $("city-chart").replaceChildren(...totals.map(city => {
    const row = element("div", undefined, "composition");
    const bars = element("div", undefined, "composition-bar");
    const categories = city.types.filter(type => type.id !== "other" || type.plots.length);
    bars.append(...categories.map(type => measure(type.plots.length, scale,
      type.name + " " + type.plots.length, type.id)));
    row.append(link(city.name, "#city/" + city.id), bars, element("span",
      categories.map(type => type.name + " " + type.plots.length).join(" · "), "composition-data"));
    return row;
  }));
}

function renderCity(city) {
  const summary = summarizeCity(city.id);
  $("city-title").textContent = city.name + "采样样地";
  $("city-meta").textContent = city.detail + " · " + summary.plots.length + " 个样地 · " + summary.samples + " 个根际样本";
  const populated = summary.types.filter(type => type.plots.length);
  $("plant-sections").replaceChildren(...populated.map(type => {
    const section = element("section", undefined, "plant-section");
    const heading = element("h2", type.name);
    heading.append(element("span", type.plots.length + " 个样地"));
    const grid = element("div", undefined, "plant-grid");
    grid.append(...type.plots.map(plot => {
      const card = link(undefined, "#analysis/" + encodeURIComponent(plot.key), "plant");
      const stats = plot.stats;
      card.append(element("strong", plot.code), element("small",
        plot.id + " · " + stats.samples.length + " 个样本 · " + number.format(stats.total) + " Reads"),
        element("span", number.format(stats.ranks.species.count) + " 种 · " +
          number.format(stats.ranks.genus.count) + " 属 · " +
          number.format(stats.ranks.asv.count) + " ASV", "plant-stats"));
      return card;
    }));
    section.append(heading, grid);
    return section;
  }));
  if (!populated.length) $("plant-sections").append(element("p", "当前数据没有该城市的样地。"));
}

function renderAnalysis() {
  const group = report.groups[lastGroup];
  const layer = group.ranks[selectedRank];
  $("group").value = lastGroup;
  $("meta").textContent = group.samples.length + " 个样本 · " + number.format(group.total) + " Reads";
  $("samples").textContent = "样本  " + group.samples.join("、");
  $("metrics").replaceChildren(...ranks.map(([rank, label]) => {
    const button = element("button");
    button.type = "button";
    button.append(element("span", label), element("strong", number.format(group.ranks[rank].count)));
    button.setAttribute("aria-pressed", String(rank === selectedRank));
    button.onclick = () => {
      selectedRank = rank;
      renderAnalysis();
      $("metrics").querySelector('[aria-pressed="true"]').focus();
    };
    return button;
  }));
  $("ranking-title").textContent = rankLabels[selectedRank] + " · 丰度前 " + layer.top.length;
  $("coverage").textContent = group.total ? "已注释 Reads 占比 " + percent.format(layer.assigned / group.total) : "暂无 Reads";
  $("rank-chart").replaceChildren(...layer.top.slice(0, 8).map(([name, reads]) => {
    const row = element("div", undefined, "chart-row");
    const label = element("span", name);
    label.title = name;
    const fraction = reads / group.total;
    row.append(label, measure(fraction, 1, name + " " + percent.format(fraction)), element("span", percent.format(fraction)));
    return row;
  }));
  $("ranking").replaceChildren(...layer.top.map(([name, reads], index) => {
    const row = element("tr");
    row.append(element("td", index + 1), element("td", name),
      element("td", number.format(reads)), element("td", percent.format(reads / group.total)));
    return row;
  }));
  $("empty-ranking").hidden = !!layer.top.length;
  $("download").disabled = !layer.top.length;
}

function renderRoute() {
  if (!report) return;
  const [path, encoded] = location.hash.slice(1).split("/");
  const view = ["map", "city", "analysis", "import"].includes(path) ? path : "map";
  let id;
  try { id = decodeURIComponent(encoded || ""); } catch { id = ""; }
  if (view === "city") {
    const city = cities.find(item => item.id === id) || cities[0];
    lastCity = city.id;
    renderCity(city);
  }
  if (view === "analysis") {
    lastGroup = Object.hasOwn(report.groups, id) ? id : "all";
    const city = plots.find(plot => plot.key === lastGroup)?.city;
    if (cities.some(item => item.id === city)) lastCity = city;
    renderAnalysis();
  }
  $("city-nav").href = "#city/" + lastCity;
  $("analysis-nav").href = "#analysis/" + encodeURIComponent(lastGroup);
  for (const section of document.querySelectorAll(".view")) section.hidden = section.id !== "view-" + view;
  for (const anchor of document.querySelectorAll("nav a[data-view]")) {
    if (anchor.dataset.view === view) anchor.setAttribute("aria-current", "page");
    else anchor.removeAttribute("aria-current");
  }
}

function validSummary(data) {
  const nonnegative = value => Number.isSafeInteger(value) && value >= 0;
  const record = value => value && typeof value === "object" && !Array.isArray(value);
  if (!record(data) || !nonnegative(data.rows) || typeof data.source !== "string" ||
      !record(data.groups) || !Object.hasOwn(data.groups, "all")) return false;
  return Object.entries(data.groups).every(([key, group]) =>
    (key === "all" || /^[A-Z]+_[A-Z]+\d+_[^/]+$/.test(key)) &&
    record(group) && nonnegative(group.total) && Array.isArray(group.samples) &&
    group.samples.every(sample => typeof sample === "string") && record(group.ranks) &&
    ranks.every(([key]) => {
      const layer = group.ranks[key];
      if (!record(layer) || !nonnegative(layer.count) || !nonnegative(layer.assigned) ||
          layer.assigned > group.total || !Array.isArray(layer.top) ||
          layer.top.length !== Math.min(layer.count, 20)) return false;
      let previous = Infinity;
      let sum = 0;
      for (const item of layer.top) {
        if (!Array.isArray(item) || item.length !== 2 || typeof item[0] !== "string" ||
            !nonnegative(item[1]) || item[1] === 0 || item[1] > previous) return false;
        previous = item[1];
        sum += item[1];
      }
      return sum <= layer.assigned;
    })
  );
}

function showLogin() {
  sessionVersion++;
  report = undefined;
  plots = [];
  lastGroup = "all";
  lastCity = "BJ";
  for (const id of ["group","ranking","metrics","rank-chart","city-cards","plant-sections",
    "overview-metrics","city-chart","samples","source","current-data","import-status",
    "meta","coverage","ranking-title","city-meta","city-title"]) $(id).replaceChildren();
  $("import-form").reset();
  $("workspace").hidden = true;
  $("login").hidden = false;
  $("credentials").elements.user.focus();
}

async function loadDefault() {
  const response = await fetch(protectedMode ? "./api/summary" : "./summary.json");
  if (protectedMode && response.status === 401) {
    showLogin();
    return false;
  }
  if (!response.ok) throw new Error("无法加载默认统计数据。");
  const data = await response.json();
  if (!validSummary(data)) throw new Error("默认统计数据格式有误。");
  $("login").hidden = true;
  $("workspace").hidden = false;
  applyData(data);
  return true;
}

window.addEventListener("hashchange", renderRoute);
$("group").onchange = () => { location.hash = "analysis/" + encodeURIComponent($("group").value); };

$("download").onclick = () => {
  const group = report.groups[lastGroup];
  const lines = group.ranks[selectedRank].top.map(([name, reads], index) => {
    const safeName = /^[\s]*[=+\-@]|^[\t\r\n]/.test(name) ? "'" + name : name;
    return [index + 1, '"' + safeName.replaceAll('"', '""') + '"', reads,
      (100 * reads / group.total).toPrecision(8) + "%"].join(",");
  });
  const file = new Blob(["\uFEFF排名,分类名称,Reads,相对丰度\r\n" + lines.join("\r\n")], {type:"text/csv;charset=utf-8"});
  const url = URL.createObjectURL(file);
  const anchor = element("a");
  anchor.href = url;
  anchor.download = lastGroup + "-" + selectedRank + "-top20.csv";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

$("credentials").onsubmit = async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button");
  button.disabled = true;
  $("login-message").textContent = "";
  try {
    const response = await fetch("./api/login", {method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify(Object.fromEntries(new FormData(form)))});
    if (response.status === 401) throw new Error("用户名或密码不正确。");
    if (!response.ok) throw new Error("登录服务暂时不可用。");
    form.reset();
    await loadDefault();
  } catch (error) {
    $("login-message").textContent = error.message;
  } finally {
    button.disabled = false;
  }
};

$("logout").onclick = async () => {
  const button = $("logout");
  button.disabled = true;
  try {
    const response = await fetch("./api/logout", {method:"POST"});
    if (!response.ok) throw new Error();
    showLogin();
  } catch {
    $("boot-status").textContent = "退出失败，请重试。";
  } finally {
    button.disabled = false;
  }
};

$("import-form").onsubmit = async event => {
  event.preventDefault();
  const file = $("import-file").files[0];
  const version = sessionVersion;
  const input = $("import-file");
  const button = event.currentTarget.querySelector('[type="submit"]');
  const reset = $("reset-data");
  if (!file) return;
  [button, input, reset].forEach(node => { node.disabled = true; });
  $("import-status").textContent = "正在校验并读取 " + file.name + "…";
  try {
    let data;
    if (/\.json$/i.test(file.name)) {
      if (file.size > 20 * 1024 * 1024) throw new Error("汇总 JSON 须小于 20 MB。");
      data = JSON.parse(await file.text());
    } else if (protectedMode && /\.xlsx$/i.test(file.name)) {
      if (file.size > 256 * 1024 * 1024) throw new Error("XLSX 须小于 256 MB。");
      $("import-status").textContent = "正在上传并统计工作簿。大文件需要几分钟，请保持页面打开。";
      const response = await fetch("./api/import", {method:"POST", body:file,
        headers:{"Content-Type":"application/octet-stream", "X-Filename":encodeURIComponent(file.name)}});
      if (response.status === 401 && version === sessionVersion) return showLogin();
      data = await response.json();
      if (!response.ok) throw new Error(data.error || "工作簿导入失败。");
    } else {
      throw new Error(protectedMode ? "请选择 XLSX 或汇总 JSON 文件。" : "请选择汇总 JSON 文件。");
    }
    if (version !== sessionVersion) return;
    if (!validSummary(data)) throw new Error("文件不符合图谱汇总数据格式。");
    applyData(data);
    $("import-status").textContent = "导入成功。已更新当前浏览器中的地图与图表。";
  } catch (error) {
    if (version === sessionVersion) $("import-status").textContent = error instanceof SyntaxError ?
      "文件内容无法读取，请检查格式。" : error.message || "导入失败。";
  } finally {
    [button, input, reset].forEach(node => { node.disabled = false; });
  }
};

$("reset-data").onclick = async () => {
  const reset = $("reset-data");
  const submit = $("import-form").querySelector('[type="submit"]');
  reset.disabled = submit.disabled = true;
  try {
    if (await loadDefault()) $("import-status").textContent = "已恢复默认数据。";
  } catch (error) {
    $("import-status").textContent = error.message;
  } finally {
    reset.disabled = submit.disabled = false;
  }
};

$("mode-label").textContent = protectedMode ? "账号访问" : "公开浏览";
$("logout").hidden = !protectedMode;
$("import-file").accept = protectedMode ? ".json,.xlsx" : ".json";
$("import-hint").textContent = protectedMode ?
  "支持原始 ASV 丰度工作簿 XLSX 和图谱汇总 JSON。导入结果在当前浏览器会话使用。" :
  "支持图谱汇总 JSON。文件在浏览器中读取，刷新页面后恢复默认数据。";
renderMapGrid();
$("workspace").hidden = protectedMode;
loadDefault().catch(error => {
  $("workspace").hidden = false;
  $("boot-status").textContent = error.message;
});

