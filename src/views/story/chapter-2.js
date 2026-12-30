/* 第二章資料：浴缸裡的泡泡｜慢下來（欄位說明見 player.js） */
(() => {
  window.PT.story = window.PT.story || {};
  window.PT.story.chapters = window.PT.story.chapters || {};
  window.PT.story.chapters[2] = {
    introText: '可琳跌進了浴缸。<br class="br-m">本想泡個澡喘口氣，<br>水面卻冒出一顆顆<br class="br-m">怪模怪樣的泡泡。',
    startLabel: '開始第二章',
    audio: { src: PT.url('assets/audios/chapter02-audio.m4a') },
    /* 開場停在第 1 格（浴缸邊只有毛巾）。影片已整段左移 50px、下移 38px，熱點座標已一併換算 */
    video: { fps: 12, intro: 1 },
    steps: [
      { id: 'rub', frame: 80, title: '搓出泡泡', text: '在浴缸水面按住並滑動，<br>幫可琳搓出泡泡。', action: '點一下搓泡泡', label: '浴缸水面（按住並滑動）', mode: 'rub', scrub: true, spot: [432.5, 449, 235, 148] },
      { id: 'pop', frame: 100, title: '戳破泡泡', text: '水面上的泡泡變成了笑臉。<br>試著點一下泡泡。', action: '戳一下泡泡', label: '笑臉泡泡', mode: 'tap', spot: [265.5, 404, 120, 102],
        audioCue: 97 /* 泡泡嘲笑「你這個大胖子」從配音第 97 格開始：搓泡泡時只播到這裡之前，戳了泡泡才說出來 */ },
      { id: 'towel', frame: 148, title: '遞上毛巾', text: '把浴缸左邊的毛巾<br class="br-p">拖到可琳身上。', action: '直接遞上毛巾', label: '浴缸左邊的毛巾（拖到可琳身上）', mode: 'drag', missText: '還差一點，把毛巾拖到可琳身上。', spot: [200.5, 576.63, 119.44, 136.5], drop: [535.5, 291, 236, 285],
        /* 拖曳時毛巾圖跟著手指移動，原位置用實景照補上。
           影片第 150–153 格是毛巾飛過去，第 154 格已蓋在可琳身上：使用者自己把毛巾放上去後，直接從第 154 格接著播，不重演飛過去 */
        prop: PT.url('assets/images/story/ch2-towel.png'), propGone: 150, resume: 154,
        /* 等待遞毛巾時，第 144–149 格（頭髮燒得最旺、可琳尖叫）來回循環，火持續燒，直到毛巾蓋上 */
        loop: [144, 149],
        /* 配音同步循環 11.35–12.0 秒：尖叫聲最穩定的一段（含火燒聲），以交叉淡化接成不斷的尖叫 */
        audioLoop: [11.35, 12.0] },
      /* 拉開毛巾（pull）：停在第 197 格（可琳站著、整個人被毛巾蓋住），按住毛巾往旁邊拖，
         拖的距離帶動影片 197→203（探出頭、毛巾滑下）；拉滿後接著播到結尾 */
      { id: 'lift', frame: 197, pullTo: 203, title: '拉開毛巾', text: '可琳整個人被毛巾蓋住了。<br>按住毛巾往旁邊拖，幫她拉開。', action: '直接拉開毛巾', label: '蓋在可琳身上的毛巾（按住往旁邊拖）', mode: 'pull', spot: [296, 395, 273, 285] },
    ],
    end: {
      frame: 238,
      text: '毛巾滑下，變成一件浴袍。<br>可琳走向梳妝台。',
      links: [{ label: '前往第三章', href: PT.page('chapter3'), variant: 'primary' }],
    },
  };
})();
