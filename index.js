async function wapper() {
  let domparser = new DOMParser();

  const VERSION = "v1.3.2+verfilter";
  console.log("Running popn class script", VERSION);

  const round = (number, p) => {
    return Math.round(number * 10 ** p) / 10 ** p;
  };

  const floor = (number, p) => {
    return Math.floor(number * 10 ** p) / 10 ** p;
  };

  const MEDAL_BONUS = {
    a: 5000,
    b: 5000,
    c: 5000,
    d: 5000,
    e: 3000,
    f: 3000,
    g: 3000,
    h: 0,
    i: 0,
    j: 0,
    k: 3000,
    l: 3000,
    none: 0,
  };

  const GAME_VERSION = window.location.href.includes("/popn/popn29")
    ? "popn29"
    : "jamfizz";
  const PLAY_DATA_URL = `https://p.eagate.573.jp/game/popn/${GAME_VERSION}/playdata`;
  const MEDAL_IMAGE_URL = `https://eacache.s.konaminet.jp/game/popn/${GAME_VERSION}/images/p/common/medal`;

  // 곡 목록 페이지의 쿼리. version=-1 은 전체 버전, 숫자는 그 버전에 추가된 곡만 (popn29 사이트만 지원)
  const buildQuery = (page, level, version = -1) =>
    GAME_VERSION === "popn29"
      ? `page=${page}&version=${version}&bemani=0&category=0&keyword=&lv=${level}&sort=none&sort_type=none`
      : `page=${page}&lv=${level}`;

  function resToText(res) {
    return res.arrayBuffer().then((buffer) => {
      if (res.headers.get("Content-Type").includes("UTF-8")) {
        return new TextDecoder().decode(buffer);
      } else {
        return new TextDecoder("Shift_JIS").decode(buffer);
      }
    });
  }

  function whatever(url, level) {
    return fetch(url)
      .then(resToText)
      .then((text) => domparser.parseFromString(text, "text/html"))
      .then((doc) => {
        const selector = GAME_VERSION === "popn29"
          ? "ul.mu_list_lv_table > li"
          : "ul.mu_list_table > li";
        return doc.querySelectorAll(selector);
      })
      .then((lis) => {
        return Array.from(lis)
          .filter((li) =>
            GAME_VERSION === "popn29"
              ? !li.classList.contains("st_th")
              : li.firstElementChild.className.startsWith("col")
          )
          .map((li) =>
            GAME_VERSION === "popn29"
              ? [
                  li.children[3].querySelector("p").textContent,
                  li.children[3].querySelector("img").src
                    .replace(`${MEDAL_IMAGE_URL}/meda_`, "")
                    .replace(".png", ""),
                  li.children[0].querySelector("p").textContent,
                  li.children[0].querySelector("a").textContent,
                  li.children[0].querySelector("a").getAttribute("href"),
                ]
              : [
                  li.children[3].textContent,
                  li.children[3].firstChild.src
                    .replace(`${MEDAL_IMAGE_URL}/meda_`, "")
                    .replace(".png", ""),
                  li.firstElementChild.childNodes[3].textContent,
                  li.firstElementChild.firstElementChild.textContent,
                ]
          )
          .map(([score, medal, genre, song, href]) => {
            // 곡 고유 번호 (버전 필터에서 곡을 구분하는 데 사용)
            const no = href ? new URLSearchParams(href.split("?")[1]).get("no") : null;
            let point =
              score < 50000
                ? 0
                : (10000 * level +
                    parseInt(score) -
                    50000 +
                    MEDAL_BONUS[medal]) /
                  5440;
            point = floor(round(point, 8), 2);
            return {
              song,
              genre,
              score,
              medal,
              level,
              point,
              no,
            };
          });
      });
  }

  // 한 레벨의 곡 목록을 빈 페이지가 나올 때까지 전부 가져온다
  async function fetchAllPages(version, level) {
    const result = [];
    for (let page = 0; page < 30; page++) {
      const songs = await whatever(
        `${PLAY_DATA_URL}/mu_lv.html?${buildQuery(page, level, version)}`,
        level
      );
      if (songs.length === 0) break;
      result.push(...songs);
    }
    return result;
  }

  // 사이트의 버전 선택 목록을 읽는다. 못 읽으면 빈 배열
  async function fetchVersionOptions() {
    try {
      const doc = await fetch(
        `${PLAY_DATA_URL}/mu_lv.html?${buildQuery(0, 50)}`
      )
        .then(resToText)
        .then((text) => domparser.parseFromString(text, "text/html"));
      const select = doc.querySelector('select[name="version"]');
      if (!select) return [];
      return Array.from(select.options)
        .map((o) => ({ value: parseInt(o.value, 10), label: o.textContent.trim() }))
        .filter((o) => !Number.isNaN(o.value) && o.value >= 0);
    } catch (e) {
      console.warn("version options fetch failed", e);
      return [];
    }
  }

  // 버전 선택 팝업. 선택한 값(문자열)을 돌려주고, 전체 곡이면 null
  function askVersionChoice(options) {
    return new Promise((resolve) => {
      const overlay = document.createElement("div");
      overlay.setAttribute("data-popn-version-dialog", "");
      overlay.style.cssText =
        "position:fixed;top:0;left:0;right:0;bottom:0;z-index:100000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;font-family:sans-serif;";

      const box = document.createElement("div");
      box.style.cssText =
        "background:#fff;border-radius:12px;padding:22px 24px;width:340px;max-width:90vw;box-shadow:0 8px 30px rgba(0,0,0,.35);color:#333;box-sizing:border-box;text-align:left;";

      const title = document.createElement("div");
      title.textContent = "ポックラ 계산 범위";
      title.style.cssText = "font-size:17px;font-weight:bold;color:#d82f66;margin-bottom:6px;";

      const desc = document.createElement("div");
      desc.textContent = options.length
        ? "선택한 버전까지의 곡으로만 계산해요."
        : "버전 목록을 읽지 못했어요. 버전 번호를 직접 입력하세요.";
      desc.style.cssText = "font-size:12px;color:#777;margin-bottom:14px;line-height:1.5;";

      let control;
      if (options.length) {
        control = document.createElement("select");
        const all = document.createElement("option");
        all.value = "";
        all.textContent = "전체 곡 (제한 없음)";
        control.appendChild(all);
        // 최신 버전이 위로 오도록 번호 내림차순
        [...options].sort((a, b) => b.value - a.value).forEach((o) => {
          const opt = document.createElement("option");
          opt.value = String(o.value);
          opt.textContent = `${o.label} 까지`;
          control.appendChild(opt);
        });
      } else {
        control = document.createElement("input");
        control.type = "number";
        control.placeholder = "예: 25";
      }
      control.style.cssText =
        "width:100%;box-sizing:border-box;padding:9px 10px;font-size:14px;border:2px solid #d82f66;border-radius:8px;background:#fff;color:#333;margin-bottom:16px;";

      const btnRow = document.createElement("div");
      btnRow.style.cssText = "display:flex;gap:8px;";
      const makeBtn = (text, primary) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = text;
        b.style.cssText = primary
          ? "flex:1;padding:10px;font-size:14px;font-weight:bold;border:none;border-radius:8px;background:#d82f66;color:#fff;cursor:pointer;"
          : "flex:1;padding:10px;font-size:14px;border:1px solid #ccc;border-radius:8px;background:#f5f5f5;color:#555;cursor:pointer;";
        return b;
      };
      const okBtn = makeBtn("계산 시작", true);
      okBtn.setAttribute("data-role", "ok");
      const allBtn = makeBtn("전체 곡으로 계산", false);
      allBtn.setAttribute("data-role", "all");

      const done = (value) => {
        overlay.remove();
        resolve(value);
      };
      okBtn.onclick = () => done(control.value === "" ? null : control.value);
      allBtn.onclick = () => done(null);

      btnRow.append(okBtn, allBtn);
      box.append(title, desc, control, btnRow);
      overlay.appendChild(box);
      document.body.appendChild(overlay);
      control.focus();
    });
  }

  // 어느 버전까지 계산할지 물어본다. null 이면 제한 없음(기존 동작)
  async function askVersionLimit() {
    if (GAME_VERSION !== "popn29") return null;
    const options = await fetchVersionOptions();
    const input = await askVersionChoice(options);
    if (input === null || String(input).trim() === "") return null;
    const limit = parseInt(input, 10);
    if (Number.isNaN(limit)) return null;

    const latest = options.length
      ? Math.max(...options.map((o) => o.value))
      : parseInt(GAME_VERSION.replace("popn", ""), 10);
    const excluded = [];
    for (let v = limit + 1; v <= latest; v++) {
      if (!options.length || options.some((o) => o.value === v)) excluded.push(v);
    }
    // 버전 목록을 읽었다면 "포함할 버전"도 알 수 있다
    const included = options.map((o) => o.value).filter((v) => v <= limit);
    const found = options.find((o) => o.value === limit);
    return { limit, label: found ? found.label : `version ${limit}`, excluded, included };
  }

  // 진행 상황 표시 (결과를 그릴 때 body 가 통째로 교체되므로 따로 지울 필요 없음)
  const statusEl = document.createElement("div");
  statusEl.style.cssText =
    "position:fixed;top:8px;right:8px;z-index:99999;padding:6px 10px;background:rgba(0,0,0,.75);color:#fff;font-size:12px;border-radius:4px;";
  function setStatus(text) {
    if (!statusEl.isConnected) document.body.appendChild(statusEl);
    statusEl.textContent = text;
  }

  // 해당 레벨 곡이 어느 점수까지 나올 수 있는지의 상한 (PERFECT 만점 + 최대 메달 보너스)
  const MAX_BONUS = Math.max(...Object.values(MEDAL_BONUS));
  const maxPointAt = (level) =>
    floor(round((10000 * level + 100000 - 50000 + MAX_BONUS) / 5440, 8), 2);

  // 지정 버전까지의 곡만 모은다. Lv50부터 한 레벨씩 내려가며 가져오고,
  // 모은 곡의 50번째 포인트가 "다음 레벨에서 나올 수 있는 최대 포인트" 이상이 되면 멈춘다.
  // 버전별 요청 수가 적은 쪽(포함할 버전 / 제외할 버전)을 골라서 요청한다.
  async function fetchSongsWithVersionLimit({ included, excluded }) {
    const MIN_LEVEL = 30;
    const useIncluded = included.length > 0 && included.length < excluded.length;
    const songs = [];
    for (let level = 50; level >= MIN_LEVEL; level--) {
      setStatus(`Lv${level} 取得中...`);
      if (useIncluded) {
        const lists = await Promise.all(included.map((v) => fetchAllPages(v, level)));
        songs.push(...lists.flat());
      } else {
        const [all, ...later] = await Promise.all([
          fetchAllPages(-1, level),
          ...excluded.map((v) => fetchAllPages(v, level)),
        ]);
        const laterNos = new Set(later.flat().map((s) => s.no));
        songs.push(...all.filter((s) => !laterNos.has(s.no)));
      }
      if (songs.length >= 50) {
        const fiftieth = songs.map((s) => s.point).sort((a, b) => b - a)[49];
        if (fiftieth >= maxPointAt(level - 1)) break;
      }
    }
    return songs;
  }

  const versionLimit = await askVersionLimit();

  const levelPages = [
    [0, 50],
    [1, 50],
    [0, 49],
    [1, 49],
    [2, 49],
    [3, 49],
    [4, 49],
    [5, 49],
    [0, 48],
    [1, 48],
    [2, 48],
    [3, 48],
    [4, 48],
    [5, 48],
    [6, 48],
    [7, 48],
    [8, 48],
    [9, 48],
  ];

  // 버전 제한이 없을 때만 기존 방식(고정 페이지 병렬 요청)으로 가져온다
  const fetchAllLevels = () =>
    Promise.all(
      levelPages.map(([page, level]) =>
        whatever(`${PLAY_DATA_URL}/mu_lv.html?${buildQuery(page, level)}`, level)
      )
    );

  const player = await fetch(`${PLAY_DATA_URL}/index.html`)
    .then(resToText)
    .then((text) => domparser.parseFromString(text, "text/html"))
    .then((doc) => {
      const selector = GAME_VERSION === "popn29"
        ? "#status_table .st_box ul li:first-child div"
        : "#status_table > div.st_box > div:nth-child(2)";
      const el = doc.querySelector(selector);
      if (!el) throw new Error("プレーヤー名の取得に失敗しました。");
      return el.textContent;
    });

  const allSongs = versionLimit
    ? await fetchSongsWithVersionLimit(versionLimit)
    : (await fetchAllLevels()).flat();

  const first50Points = allSongs
    .sort((a, b) => b.point - a.point)
    .slice(0, 50);
  const classPointRaw = round(
    first50Points.reduce((acc, cur) => acc + cur.point, 0) / 50,
    8
  );

  const divEl = document.createElement("div");
  divEl.id = "pokkura";
  divEl.innerHTML = `
  <style scoped>
  #pokkura {
    padding: 16px;
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .pokura {
    display: flex;
    justify-content: center;
  }
  .pokuraTable {
    background-color: #feffb7;
    border-collapse: collapse;
    font-size: 13px;
    table-layout: fixed;
    max-width: 400px;
    margin-bottom: 20px;
  }
  .pokuraTable:first-child {
    margin-right: 10px;
  }
  .pokuraTable tr {
    border-bottom: 2px solid #d82f66;
  }
  .pokuraTable th {
    padding: 4px 8px;
    white-space: nowrap;
    text-align: center;
  }
  .pokuraTable td {
    padding: 1px 6px;
    text-align: center;
  }
  .pokuraTable td img {
    vertical-align: middle;
  }
  .col-song {
    max-width: 180px;
    overflow: hidden;
    text-align: left;
  }
  .col-genre-text {
    font-size: 9px;
    line-height: 1.2;
    color: #888;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .col-song-text {
    font-size: 11px;
    line-height: 1.2;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .profileTable {
    width: auto;
    font-size: 13px;
  }
  .profileTable td {
    padding: 3px 8px;
  }
  .profileTable td:first-child {
    font-weight: bold;
    white-space: nowrap;
  }
  .footnote {
    font-size: 10px;
    margin: 8px auto;
    color: gray;
    text-align: center;
  }
  @media (max-width: 768px) {
    .pokura {
      flex-direction: column;
    }
    .pokuraTable {
      width: 100%;
      max-width: 400px;
      margin-bottom: 20px;
    }
    .profileTable {
      width: auto;
    }
    .pokuraTable th:first-child,td:first-child {
      min-width: 20px;
    }
    .pokuraTable th:nth-child(3),td:nth-child(3) {
      min-width: 40px;
    }
    .pokuraTable th:nth-child(4),td:nth-child(4) {
      min-width: 40px;
    }
    .pokuraTable th:nth-child(5),td:nth-child(5) {
      min-width: 50px;
    }
  }
  </style>
  <table class="pokuraTable profileTable"><tr><td>プレーヤー名</td><td>${player}</td></tr>${
    versionLimit
      ? `<tr><td>対象バージョン</td><td>${versionLimit.label} まで</td></tr>`
      : ""
  }<tr><td>ポックラ</td><td>${floor(
    classPointRaw,
    2
  ).toFixed(2)}</td></tr><tr><td>+0.01まであと約</td><td>${Math.ceil(
    ((1 - ((classPointRaw * 100) % 1)) * 5440 * 50) / 100
  )}</td></tr></table>
  <div class="pokura">
  <table class="pokuraTable">
    <tr><th style="width:34px">LV</th><th>曲名</th><th style="width:65px">スコア</th><th style="width:45px">メダル</th><th style="width:62px">ポックラ</th></tr>
    ${first50Points
      .slice(0, 25)
      .map(
        (x) =>
          `<tr><td>${x.level}</td><td class="col-song"><div class="col-genre-text">${x.genre}</div><div class="col-song-text">${x.song}</div></td><td>${
            x.score
          }</td><td><img src="${MEDAL_IMAGE_URL}/meda_${
            x.medal
          }.png"></td><td>${x.point.toFixed(2)}</td></tr>`
      )
      .join("")}
  </table>
  <table class="pokuraTable">
    <tr><th style="width:34px">LV</th><th>曲名</th><th style="width:65px">スコア</th><th style="width:45px">メダル</th><th style="width:62px">ポックラ</th></tr>
    ${first50Points
      .slice(25)
      .map(
        (x) =>
          `<tr><td>${x.level}</td><td class="col-song"><div class="col-genre-text">${x.genre}</div><div class="col-song-text">${x.song}</div></td><td>${
            x.score
          }</td><td><img src="${MEDAL_IMAGE_URL}/meda_${
            x.medal
          }.png"></td><td>${x.point.toFixed(2)}</td></tr>`
      )
      .join("")}
  </table>
  </div>
  <div class="footnote">ポックラスクリプト${VERSION}</div>
  `;

  document.body.innerHTML = "";
  document.body.appendChild(divEl);
}

wapper();
