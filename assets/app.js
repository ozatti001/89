import { STUDIOS as STUDIOS_LOCAL, SUPPORTS } from "./data.js";
import { API_URL } from "./config.js";

let STUDIOS = STUDIOS_LOCAL;

const FAVORITES_KEY = "stagelink_favorites_v1";



async function loadStudios(){
  // 1) API_URLが空ならローカルデータ
  if(!API_URL || !String(API_URL).trim()){
    return STUDIOS_LOCAL;
  }
  // 2) APIから取得（承認済みだけ）
  const res = await fetch(API_URL, { cache: "no-store" });
  if(!res.ok) throw new Error("API load failed");
  const json = await res.json();
  const items = Array.isArray(json?.items) ? json.items : [];

  // 3) 正規化：シートの列を、そのままサイトの形に合わせる
  const norm = (v) => String(v ?? "").trim();
  const toYN = (v) => {
    const s = norm(v).toLowerCase();
    if(s === "yes" || s === "y" || s === "true" || s === "1" || s === "あり") return "yes";
    if(s === "no"  || s === "n" || s === "false"|| s === "0" || s === "なし") return "no";
    return "unknown";
  };

  return items.map((r, i) => {
    const supports = r.supports && typeof r.supports === "object"
      ? r.supports
      : {
          pc: toYN(r.pc),
          gear: toYN(r.gear),
          studio: toYN(r.studio),
          tech: toYN(r.tech),
          manager: toYN(r.manager),
          debut: toYN(r.debut)
        };

    return {
      id: norm(r.id) || `sheet-${i+1}`,
      name: norm(r.name) || "（名称未入力）",
      status: norm(r.status) || "募集中（表記未確認）",
      officialUrl: norm(r.officialUrl),
      recruitUrl: norm(r.recruitUrl),
      summary: norm(r.summary),
      lastChecked: norm(r.lastChecked),
      supports
    };
  });
}

function showToast(msg){
  const t = document.querySelector("[data-toast]");
  if(!t) return;
  t.textContent = msg;
  t.dataset.on = "true";
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => { t.dataset.on = "false"; }, 1400);
}


function getFavorites(){
  try{
    const raw = localStorage.getItem(FAVORITES_KEY);
    if(!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  }catch(_e){ return []; }
}
function setFavorites(ids){ localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids)); }
function toggleFavorite(id){
  const ids = new Set(getFavorites());
  ids.has(id) ? ids.delete(id) : ids.add(id);
  setFavorites(Array.from(ids));
}
function infoCompleteness(studio){
  const total = SUPPORTS.length;
  let yes = 0;
  let unk = 0;
  SUPPORTS.forEach(m => {
    const v = studio.supports?.[m.key] || "unknown";
    if(v === "yes") yes += 1;
    else if(v === "unknown") unk += 1;
  });
  const score = Math.round((yes / Math.max(1,total)) * 5);
  return { total, yes, unk, score };
}

function supportSymbol(v){
  if(v === "yes") return {sym:"✓", cls:"dotYes", text:"あり"};
  if(v === "no") return {sym:"×", cls:"dotNo", text:"なし"};
  return {sym:"?", cls:"dotUnk", text:"不明"};
}
function esc(s){
  return String(s).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}
function sortStudios(list, sortKey){
  const copy = [...list];
  if(sortKey === "name_asc") copy.sort((a,b)=>a.name.localeCompare(b.name, "ja"));
  if(sortKey === "name_desc") copy.sort((a,b)=>b.name.localeCompare(a.name, "ja"));
  if(sortKey === "checked_desc") copy.sort((a,b)=>String(b.lastChecked).localeCompare(String(a.lastChecked)));
  if(sortKey === "checked_asc") copy.sort((a,b)=>String(a.lastChecked).localeCompare(String(b.lastChecked)));
  return copy;
}
function iconHeart(){
  return `
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 21s-7.5-4.7-9.7-9C.7 8.7 2.3 5.7 5.6 5.2c1.9-.3 3.6.5 4.7 1.7 1.1-1.2 2.8-2 4.7-1.7 3.3.5 4.9 3.5 3.3 6.8C19.5 16.3 12 21 12 21z" stroke="#0b1220" stroke-width="1.8" fill="rgba(255,255,255,0)"/>
  </svg>`;
}
function iconTrash(){
  return `
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M3 6h18" stroke="#334155" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M8 6V4.8c0-.9.7-1.6 1.6-1.6h4.8c.9 0 1.6.7 1.6 1.6V6" stroke="#334155" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M7 6l1 15c.1 1 .9 1.8 2 1.8h4c1.1 0 1.9-.8 2-1.8l1-15" stroke="#334155" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M10 11v7" stroke="#334155" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M14 11v7" stroke="#334155" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`;
}

function renderSidebar(activeId){
  const side = document.querySelector("[data-side]");
  if(!side) return;

  const favInput = side.querySelector("[data-fav-search]");
  const favSort = side.querySelector("[data-fav-sort]");
  const listEl = side.querySelector("[data-fav-list]");
  const countEl = side.querySelector("[data-fav-count]");

  function rerender(){
    const favIds = getFavorites();
    countEl.textContent = `${favIds.length}件`;

    const q = (favInput?.value || "").trim().toLowerCase();
    const sortKey = favSort?.value || "checked_desc";

    let favStudios = STUDIOS.filter(s => favIds.includes(s.id));
    if(q) favStudios = favStudios.filter(s => s.name.toLowerCase().includes(q));
    favStudios = sortStudios(favStudios, sortKey);

    if(!favStudios.length){
      listEl.innerHTML = `<div class="sideNotice" style="padding:14px 10px;">まだ保存がありません。</div>`;
      return;
    }

    listEl.innerHTML = favStudios.map(s => {
      const active = s.id === activeId ? ' style="border-color: rgba(77,163,255,.35); background: rgba(255,255,255,.97);"' : "";
      return `
        <a class="sideItem"${active} href="detail.html?id=${encodeURIComponent(s.id)}">
          <div>
            <div class="sideItemTitle">${esc(s.name)}</div>
            <div class="sideItemMeta">最終確認日: ${esc(s.lastChecked || "-")}</div>
          </div>
          <button class="iconBtn" data-unfav="${esc(s.id)}" aria-label="保存解除">${iconTrash()}</button>
        </a>
      `;
    }).join("");

    listEl.querySelectorAll("[data-unfav]").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.preventDefault(); e.stopPropagation();
        const id = btn.getAttribute("data-unfav");
        toggleFavorite(id);
        showToast("保存を解除しました");
        rerender();
        document.querySelectorAll(`[data-heart="${CSS.escape(id)}"]`).forEach(h => {
          h.dataset.on = String(getFavorites().includes(id));
        });
      });
    });
  }

  favInput?.addEventListener("input", rerender);
  favSort?.addEventListener("change", rerender);
  rerender();
}

function renderListings(){
  const wrap = document.querySelector("[data-listings]");
  if(!wrap) return;

  const qEl = document.querySelector("[data-search]");
  const filterBox = document.querySelector("[data-filter-box]");

  function quizTypeText(q1,q2,q3){
    // Neutral wording: tendency only, no promises.
    const parts = [];
    if(q3 === "stable") parts.push("安定して続けやすい条件を優先する");
    if(q3 === "challenge") parts.push("挑戦しやすい支援や機会を重視する");
    if(q2 === "pc") parts.push("機材・PCなどの環境面の明記を重視する");
    if(q2 === "manager") parts.push("担当体制（マネージャー等）の明記を重視する");
    if(q2 === "freedom") parts.push("運用の裁量（自由度）の記載がある可能性を重視する");
    if(q1 === "chat") parts.push("配信中心（雑談／ゲーム）を想定する");
    if(q1 === "video") parts.push("企画・動画寄りの活動も視野に入れる");
    const headline = "あなたに合いそうな事務所タイプ（目安）";
    const body = (parts.length ? ("あなたは「" + parts.join("・") + "」傾向があります。") : "選択に応じた傾向を表示します。")
      + " ここでは断定せず、公開情報の範囲で絞り込み条件だけをセットします。";
    return `✦ ${headline}\n${body}`;
  }

  function apply(){
    const q = (qEl?.value || "").trim().toLowerCase();
    const f = {};
    SUPPORTS.forEach(m => {
      const cb = filterBox.querySelector(`input[data-filter="${m.key}"]`);
      f[m.key] = !!cb?.checked;
    });

    let list = STUDIOS.slice();
    if(q) list = list.filter(s => s.name.toLowerCase().includes(q));
    Object.keys(f).forEach(k => { if(f[k]) list = list.filter(s => (s.supports?.[k] || "unknown") === "yes"); });

    if(!list.length){
      wrap.innerHTML = `<div class="noticeBanner">条件に合う募集が見つかりません。検索語を短くするか、絞り込みを外してください。</div>`;
      return;
    }

    const favIds = getFavorites();
    wrap.innerHTML = list.map(s => {
      const pills = SUPPORTS.map(m => {
        const val = s.supports?.[m.key] || "unknown";
        const {sym, cls, text} = supportSymbol(val);
        return `<div class="supportPill" title="${esc(m.label)}"><span class="dot ${cls}">${sym}</span><span>${esc(text)}</span></div>`;
      }).join("");

      const on = favIds.includes(s.id);
      return `
        <div class="card studioCard">
          ${(() => { const ic = infoCompleteness(s); const stars = "★".repeat(ic.score) + "☆".repeat(5-ic.score); return `<div class="rating" title="確認済み情報の多さ（目安）"><span>情報充実度</span><span class="stars">${stars}</span></div>`; })()}

          <div style="min-width:0;">
            <h3 class="studioName">${esc(s.name)}</h3>
            <div class="studioStatus">${esc(s.status)}</div>
            <div class="kv">最終確認日: ${esc(s.lastChecked || "-")}</div>
            <div class="supportRow">${pills}</div>
          </div>
          <div class="cardActions">
            <button class="heart" data-heart="${esc(s.id)}" data-on="${on ? "true":"false"}" aria-label="保存">${iconHeart()}</button>
            <a class="btnPrimary" href="detail.html?id=${encodeURIComponent(s.id)}" style="min-width:160px; padding:12px 16px;">詳細を見る</a>
          </div>
        </div>
      `;
    }).join("");

    wrap.querySelectorAll("[data-heart]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-heart");
        toggleFavorite(id);
        const onNow = getFavorites().includes(id);
        btn.dataset.on = String(onNow);
        btn.dataset.pop = "true";
        setTimeout(() => { btn.dataset.pop = "false"; }, 220);
        showToast(onNow ? "保存しました" : "保存を解除しました");
        renderSidebar();
      });
    });
  }

  qEl?.addEventListener("input", apply);
  filterBox?.addEventListener("change", apply);
  apply();
}

function renderDetail(){
  const detail = document.querySelector("[data-detail]");
  if(!detail) return;

  const params = new URLSearchParams(location.search);
  const id = params.get("id") || "";
  const studio = STUDIOS.find(s => s.id === id);

  if(!studio){
    detail.innerHTML = `<div class="noticeBanner">指定の事務所が見つかりませんでした。募集一覧から選び直してください。</div>`;
    renderSidebar();
    return;
  }

  const on = getFavorites().includes(studio.id);

  const rows = SUPPORTS.map(m => {
    const val = studio.supports?.[m.key] || "unknown";
    const {sym, cls, text} = supportSymbol(val);
    return `
      <div class="tr">
        <div class="th">${esc(m.label)}</div>
        <div class="td" style="display:flex; gap:8px; align-items:center;">
          <span class="dot ${cls}">${sym}</span><span style="font-weight:950;">${esc(text)}</span>
        </div>
      </div>
    `;
  }).join("");

  detail.innerHTML = `
    <div class="card detailTop">
      <div class="detailHead">
        <div>
          <h1>${esc(studio.name)}</h1>
          <div class="kv">${esc(studio.status)}</div>
          <div class="kv" style="margin-top:6px;">最終確認日: ${esc(studio.lastChecked || "-")}</div>
        </div>
        <div class="linkRow">
          <a class="linkBtn" href="${esc(studio.officialUrl)}" target="_blank" rel="noopener">公式サイト</a>
          <a class="linkBtn" href="${esc(studio.recruitUrl)}" target="_blank" rel="noopener">募集ページ</a>
          <button class="heart" data-heart="${esc(studio.id)}" data-on="${on ? "true":"false"}" aria-label="保存">${iconHeart()}</button>
        </div>
      </div>

      <div class="noteBar">${esc(studio.summary || "")}</div>

      <div class="table" role="table" aria-label="サポート表">${rows}</div>

      <div style="margin-top:16px; display:flex; gap:12px; flex-wrap:wrap; align-items:center;">
        <a class="btnPrimary" href="${esc(studio.recruitUrl)}" target="_blank" rel="noopener">公式応募ページへ</a>
        <span class="pill">最終確認日: ${esc(studio.lastChecked || "-")}</span>
      </div>

      <div class="footerNote">応募・契約は各社規定。当サイトは応募や契約に関与しません。掲載情報は公式公開情報をもとに整理し、確認できない項目は「不明」として扱います。</div>
    </div>
  `;

  detail.querySelector("[data-heart]")?.addEventListener("click", () => {
    toggleFavorite(studio.id);
    const onNow = getFavorites().includes(studio.id);
    const hb = detail.querySelector("[data-heart]");
    hb.dataset.on = String(onNow);
    hb.dataset.pop = "true";
    setTimeout(() => { hb.dataset.pop = "false"; }, 220);
    showToast(onNow ? "保存しました" : "保存を解除しました");
    renderSidebar(studio.id);
  });

  renderSidebar(studio.id);
}


function mountQuiz(){
  const root = document.querySelector("[data-quiz]");
  if(!root) return;

  const hint = root.querySelector("[data-quiz-hint]");
  const resultBox = root.querySelector("[data-quiz-result]");
  const applyBtn = root.querySelector("[data-quiz-apply]");
  const resetBtn = root.querySelector("[data-quiz-reset]");
  const filterBox = document.querySelector("[data-filter-box]");
  if(!filterBox) return;

  function setFilter(key, on){
    const cb = filterBox.querySelector(`input[data-filter="${key}"]`);
    if(cb) cb.checked = !!on;
  }
  function clearAll(){
    SUPPORTS.forEach(m => setFilter(m.key, false));
  }
  function readVal(name){
    const el = root.querySelector(`input[name="${name}"]:checked`);
    return el ? el.value : "";
  }
  function quizTypeText(q1,q2,q3){
    // Neutral wording: tendency only, no promises.
    const parts = [];
    if(q3 === "stable") parts.push("安定して続けやすい条件を優先する");
    if(q3 === "challenge") parts.push("挑戦しやすい支援や機会を重視する");
    if(q2 === "pc") parts.push("機材・PCなどの環境面の明記を重視する");
    if(q2 === "manager") parts.push("担当体制（マネージャー等）の明記を重視する");
    if(q2 === "freedom") parts.push("運用の裁量（自由度）の記載がある可能性を重視する");
    if(q1 === "chat") parts.push("配信中心（雑談／ゲーム）を想定する");
    if(q1 === "video") parts.push("企画・動画寄りの活動も視野に入れる");
    const headline = "あなたに合いそうな事務所タイプ（目安）";
    const body = (parts.length ? ("あなたは「" + parts.join("・") + "」傾向があります。") : "選択に応じた傾向を表示します。")
      + " ここでは断定せず、公開情報の範囲で絞り込み条件だけをセットします。";
    return `✦ ${headline}\n${body}`;
  }

  function apply(){
    const q1 = readVal("q1"); // currently not mapped (reserved)
    const q2 = readVal("q2");
    const q3 = readVal("q3");

    clearAll();

    // Q2 priority → set "ありのみ" filters
    if(q2 === "pc"){ setFilter("pc", true); setFilter("gear", true); }
    if(q2 === "manager"){ setFilter("manager", true); }
    if(q2 === "freedom"){
      // "自由度"は公式記載がない場合が多いので、ここでは強い断定はしない。
      // 代わりに、技術/スタジオなど“環境の記載がある”側へ寄せる。
      setFilter("tech", true);
    }

    // Q3 style → light tweak
    if(q3 === "stable"){ setFilter("manager", true); }
    if(q3 === "challenge"){ setFilter("debut", true); }

    hint.textContent = "適用中（チェックを自由に変えてOK）";
    if(resultBox){
      resultBox.style.display = "";
      resultBox.textContent = quizTypeText(q1,q2,q3);
    }
    showToast("絞り込み条件をセットしました");

    // trigger list refresh
    filterBox.dispatchEvent(new Event("change", {bubbles:true}));
    const qEl = document.querySelector("[data-search]");
    if(qEl) qEl.dispatchEvent(new Event("input", {bubbles:true}));
  }

  function reset(){
    clearAll();
    hint.textContent = "適用前";
    if(resultBox){ resultBox.style.display = "none"; resultBox.textContent = ""; }
    showToast("絞り込みをリセットしました");
    filterBox.dispatchEvent(new Event("change", {bubbles:true}));
  }

  applyBtn?.addEventListener("click", apply);
  resetBtn?.addEventListener("click", reset);
}


function mountCommon(){
  const path = location.pathname.split("/").pop() || "index.html";
  document.querySelectorAll("[data-nav]").forEach(a => {
    if(a.getAttribute("href") === path) a.style.background = "rgba(77,163,255,.10)";
  });
}

document.addEventListener("DOMContentLoaded", () => {
  mountCommon();
  
  mountTopSearch();
mountQuiz();
  renderSidebar();
  renderListings();
  renderDetail();
});


function mountTopSearch(){
  const topInput = document.querySelector("[data-top-search]");
  const topSort = document.querySelector("[data-top-sort]");
  if(!topInput && !topSort) return;

  // Sidebar controls (already used by the app)
  const sideInput = document.querySelector("[data-search]");
  const sideSort = document.querySelector("[data-sort]");

  // Keep text search in sync
  if(topInput){
    if(sideInput) topInput.value = sideInput.value || "";
    topInput.addEventListener("input", () => {
      if(sideInput){
        sideInput.value = topInput.value;
        sideInput.dispatchEvent(new Event("input", { bubbles:true }));
      }
    });
  }
  if(sideInput){
    sideInput.addEventListener("input", () => {
      if(topInput && topInput.value !== sideInput.value){
        topInput.value = sideInput.value || "";
      }
    });
  }

  // Keep sort in sync (values mapping)
  const mapToSide = (v) => {
    // side select options may differ; keep common keys
    return v;
  };

  if(topSort){
    // initialize from side
    if(sideSort){
      topSort.value = sideSort.value || "updated_desc";
    }
    topSort.addEventListener("change", () => {
      if(sideSort){
        sideSort.value = mapToSide(topSort.value);
        sideSort.dispatchEvent(new Event("change", { bubbles:true }));
      }
    });
  }
  if(sideSort){
    sideSort.addEventListener("change", () => {
      if(topSort && topSort.value !== sideSort.value){
        topSort.value = sideSort.value || "updated_desc";
      }
    });
  }
}
