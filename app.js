const ranks = Object.entries({phylum:"门", class:"纲", order:"目", family:"科", genus:"属", species:"种", asv:"ASV"});
const $ = id => document.getElementById(id);
const number = new Intl.NumberFormat("zh-CN");
const percent = new Intl.NumberFormat("zh-CN", {style:"percent", maximumSignificantDigits:4});
let report;
let rank = "phylum";

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function render() {
  const group = report.groups[$("group").value];
  $("meta").textContent = group.samples.length + " 个样本 · " + number.format(group.total) + " Reads";
  $("samples").textContent = "样本：" + group.samples.join("、");
  $("metrics").replaceChildren(...ranks.map(([key, label]) => {
    const button = element("button", "");
    button.append(element("span", label + (key === "asv" ? "" : " / " + key)),
                  element("strong", number.format(group.ranks[key].count)));
    button.setAttribute("aria-pressed", String(rank === key));
    button.onclick = () => {
      rank = key;
      render();
      $("metrics").querySelector('[aria-pressed="true"]').focus();
    };
    return button;
  }));
  const layer = group.ranks[rank];
  $("ranking-title").textContent = Object.fromEntries(ranks)[rank] + " · 丰度前 " + Math.min(20, layer.count);
  $("coverage").textContent = group.total ? "已注释 Reads 占比 " + percent.format(layer.assigned / group.total) : "暂无 Reads";
  $("ranking").replaceChildren(...layer.top.map(([name, reads], index) => {
    const row = element("tr", "");
    const share = reads / group.total;
    const cell = element("td", "");
    const bar = document.createElement("meter");
    bar.max = 1;
    bar.value = share;
    bar.setAttribute("aria-label", "相对丰度");
    cell.append(element("span", percent.format(share)), bar);
    row.append(element("td", index + 1), element("td", name), element("td", number.format(reads)), cell);
    return row;
  }));
  $("download").disabled = !layer.top.length;
}

async function load() {
  try {
    const response = await fetch("/api/summary");
    if (response.status === 401) {
      report = null;
      $("ranking").replaceChildren();
      $("dashboard").hidden = $("logout").hidden = true;
      $("login").hidden = false;
      $("status").textContent = "";
      return;
    }
    if (!response.ok) throw new Error("Unavailable");
    report = await response.json();
    $("group").replaceChildren(...Object.keys(report.groups).map(key => {
      const option = element("option", key === "all" ? "全部样本" : key);
      option.value = key;
      return option;
    }));
    $("source").textContent = "数据来源：" + report.source + " · " + number.format(report.rows) + " 条 ASV 记录";
    $("login").hidden = true;
    $("dashboard").hidden = $("logout").hidden = false;
    $("status").textContent = "";
    render();
  } catch {
    $("logout").hidden = false;
    $("status").textContent = "无法读取统计数据，请刷新页面重试。";
  }
}

$("group").onchange = render;
$("credentials").onsubmit = async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = form.querySelector("button");
  submit.disabled = true;
  try {
    const response = await fetch("/api/login", {
      method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify(Object.fromEntries(new FormData(form)))
    });
    if (response.status === 401) {
      $("login-message").textContent = "用户名或密码错误。";
      return;
    }
    if (!response.ok) throw new Error("Login failed");
    form.reset();
    $("login-message").textContent = "";
    await load();
  } catch {
    $("login-message").textContent = "登录请求失败，请重试。";
  } finally {
    submit.disabled = false;
  }
};
$("logout").onclick = async () => {
  try {
    const response = await fetch("/api/logout", {method:"POST"});
    if (!response.ok) throw new Error("Logout failed");
    await load();
  } catch {
    $("status").textContent = "退出失败，请重试。";
  }
};
$("download").onclick = () => {
  const key = $("group").value;
  const group = report.groups[key];
  const lines = group.ranks[rank].top.map(([name, reads], index) => {
    const safeName = /^[=+\-@\t\r]/.test(name) ? "'" + name : name;
    return [index + 1, '"' + safeName.replaceAll('"', '""') + '"', reads,
            (100 * reads / group.total).toPrecision(8) + "%"].join(",");
  });
  const file = new Blob(["\uFEFF排名,分类名称,Reads,相对丰度\r\n" + lines.join("\r\n")], {type:"text/csv;charset=utf-8"});
  const url = URL.createObjectURL(file);
  const link = element("a", "");
  link.href = url;
  link.download = key + "-" + rank + "-top20.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
load();

