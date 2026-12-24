/* Search the cards already present on the home page, so new Elementor cards
   automatically join the index and no duplicate content list can go stale. */
(function () {
  'use strict';
  var finder = document.querySelector('[data-tour-finder]');
  var searchArea = document.getElementById('tour-search');
  if (!finder || !searchArea) return;
  var input = finder.querySelector('[data-tour-finder-input]');
  var form = finder.querySelector('[data-tour-finder-form]');
  var clear = finder.querySelector('[data-tour-finder-clear]');
  var results = finder.querySelector('[data-tour-finder-results]');
  var list = finder.querySelector('[data-tour-finder-list]');
  var status = finder.querySelector('[data-tour-finder-status]');
  var live = finder.querySelector('[data-tour-finder-live]');
  var activeIndex = -1, currentResults = [];
  var aliases = [
    [/horse|riding|乗馬|馬/, 'horse riding 乗馬 馬 ホースライディング'], [/flower|hiking|花|ハイキング/, 'flower hiking 花 フラワー 高山植物 トレッキング'], [/railway|鉄道|シベリア/, 'railway train 鉄道 シベリア'], [/mountain|登山|アルタイ/, 'mountain trekking 登山 トレッキング アルタイ 山'], [/taimen|釣り|fishing/, 'fishing taimen 釣り フィッシング イトウ'], [/gobi|砂漠|砂丘/, 'gobi desert ゴビ 砂漠 砂丘'], [/terelj|テレルジ/, 'terelj テレルジ 国立公園'], [/hot.spring|温泉|ツェンケル/, 'hot spring 温泉 ツェンケル'], [/heritage|遺産|遺跡|カラコルム|オルホン/, 'world heritage 世界遺産 遺跡 カラコルム オルホン'], [/bird|野鳥/, 'bird watching 野鳥 バードウォッチング'], [/insect|昆虫/, 'insect collecting 昆虫 採集'], [/star|星空/, 'stargazing 星空 星'], [/nomadic|遊牧|ノマディック/, 'nomadic 遊牧民 ノマディック ゲル'], [/national.park|国立公園/, 'national park 国立公園 自然'], [/festival|祭り|イベント/, 'festival event 祭り イベント ナーダム']
  ];
  function normalize(value) { return (value || '').normalize('NFKC').toLocaleLowerCase('ja-JP').replace(/[\s\u3000・,，、。.／/()（）\-－_]/g, ''); }
  function panelLabel(link) { var panel = link.closest('[role="tabpanel"]'), button = panel && document.getElementById(panel.getAttribute('aria-labelledby')); return button ? button.textContent.replace(/\s+/g, ' ').trim().replace(/から探す$/, '') : 'ツアー'; }
  function makeIndex() {
    var seen = {};
    return Array.prototype.slice.call(searchArea.querySelectorAll('.e-n-tabs-content a[href]')).map(function (link) {
      var title = link.textContent.replace(/\s+/g, ' ').trim(), href = link.getAttribute('href');
      if (!title || !href || href.charAt(0) === '#') return null;
      var source = title + ' ' + href;
      aliases.forEach(function (rule) { if (rule[0].test(source)) source += ' ' + rule[1]; });
      return { title: title, href: href, type: panelLabel(link), key: normalize(source) };
    }).filter(function (entry) { if (!entry) return false; var id = entry.href + '|' + entry.title; if (seen[id]) return false; return seen[id] = true; });
  }
  var entries = makeIndex();
  function score(entry, rawQuery) {
    var query = normalize(rawQuery), title = normalize(entry.title), tokens = rawQuery.normalize('NFKC').toLocaleLowerCase('ja-JP').split(/[\s\u3000]+/).filter(Boolean).map(normalize), matches = 0;
    if (!tokens.length) tokens = [query];
    tokens.forEach(function (token) { if (entry.key.indexOf(token) !== -1) matches += 1; });
    if (!matches) return -1;
    return matches * 20 + (title.indexOf(query) !== -1 ? 80 : entry.key.indexOf(query) !== -1 ? 35 : 0) + (title.indexOf(tokens[0]) === 0 ? 15 : 0);
  }
  function close() { finder.classList.remove('is-open'); input.setAttribute('aria-expanded', 'false'); activeIndex = -1; }
  function paintActive() { Array.prototype.forEach.call(list.querySelectorAll('[data-tour-finder-result]'), function (link, index) { var selected = index === activeIndex; link.setAttribute('aria-selected', selected ? 'true' : 'false'); if (selected) { input.setAttribute('aria-activedescendant', link.id); link.scrollIntoView({ block: 'nearest' }); } }); if (activeIndex < 0) input.removeAttribute('aria-activedescendant'); }
  function render(query) {
    var text = query.trim(); finder.classList.toggle('has-query', !!text); list.innerHTML = ''; activeIndex = -1; currentResults = [];
    if (!text) { close(); return; }
    currentResults = entries.map(function (entry) { return { entry: entry, score: score(entry, text) }; }).filter(function (result) { return result.score >= 0; }).sort(function (a, b) { return b.score - a.score || a.entry.title.localeCompare(b.entry.title, 'ja'); }).slice(0, 8).map(function (result) { return result.entry; });
    finder.classList.add('is-open'); input.setAttribute('aria-expanded', 'true');
    if (!currentResults.length) { status.textContent = '検索結果はありません'; list.innerHTML = '<li class="jamo-tour-finder__empty"><strong>一致するツアーが見つかりません。</strong>地名・体験名を短くしてお試しください。<br><a href="/contact/">ご希望に合う旅を相談する →</a></li>'; live.textContent = '検索結果はありません。'; return; }
    status.textContent = currentResults.length + '件の候補'; live.textContent = currentResults.length + '件の候補があります。上下キーで選択できます。';
    currentResults.forEach(function (entry, index) { var item = document.createElement('li'), link = document.createElement('a'), title = document.createElement('span'), type = document.createElement('span'); item.className = 'jamo-tour-finder__result'; link.href = entry.href; link.id = 'tour-finder-result-' + index; link.setAttribute('data-tour-finder-result', ''); link.setAttribute('role', 'option'); link.setAttribute('aria-selected', 'false'); title.className = 'jamo-tour-finder__result-title'; title.textContent = entry.title; type.className = 'jamo-tour-finder__result-type'; type.textContent = entry.type; link.appendChild(title); link.appendChild(type); item.appendChild(link); list.appendChild(item); });
  }
  input.addEventListener('input', function () { render(input.value); }); input.addEventListener('focus', function () { if (input.value.trim()) render(input.value); });
  input.addEventListener('keydown', function (event) { if (!currentResults.length) { if (event.key === 'Escape') { input.value = ''; render(''); } return; } if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); activeIndex = event.key === 'ArrowDown' ? (activeIndex + 1) % currentResults.length : (activeIndex - 1 + currentResults.length) % currentResults.length; paintActive(); } else if (event.key === 'Escape') close(); else if (event.key === 'Enter' && activeIndex >= 0) { event.preventDefault(); window.location.assign(currentResults[activeIndex].href); } });
  form.addEventListener('submit', function (event) { event.preventDefault(); if (currentResults.length) window.location.assign(currentResults[Math.max(0, activeIndex)].href); }); clear.addEventListener('click', function () { input.value = ''; render(''); input.focus(); });
  Array.prototype.forEach.call(finder.querySelectorAll('[data-tour-finder-chip]'), function (chip) { chip.addEventListener('click', function () { input.value = chip.textContent.trim(); render(input.value); input.focus(); }); }); document.addEventListener('click', function (event) { if (!finder.contains(event.target)) close(); });
}());
