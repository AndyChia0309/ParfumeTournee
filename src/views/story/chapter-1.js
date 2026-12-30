/* 第一章資料：今天怎麼那麼倒楣｜失控的清晨（欄位說明見 player.js） */
(() => {
  window.PT.story = window.PT.story || {};
  window.PT.story.chapters = window.PT.story.chapters || {};
  window.PT.story.chapters[1] = {
    introText: '一個平凡的早晨，<br class="br-m">可琳的日常卻處處失控…<br>從一朵花開始，<br class="br-m">倒楣的一天就此展開！',
    startLabel: '開始第一章',
    audio: { src: PT.url('assets/audios/chapter01-audio.m4a') },    /* 開場停在 intro（可琳尚未出場），按下開始才播放 */
    video: { fps: 12, intro: 1 },
    steps: [
      { id: 'petal', frame: 76, title: '觸碰花瓣', text: '可琳剛拿起一朵紅花。<br>點一下花瓣，或按住滑過花瓣。', action: '點一下花瓣', label: '花瓣', mode: 'tap', swipe: true, spot: [284, 400, 90, 110],
        audioCue: 74 /* 碰花瓣的音效在配音第 74 格就開始：播到這一步前先停在第 74 格之前，點了花瓣才從第 74 格播 */ },
      { id: 'clock', frame: 133, title: '檢查時鐘', text: '時鐘好像出了問題。<br>點一下牆上的時鐘。', action: '點一下時鐘', label: '牆上的時鐘', mode: 'tap', spot: [238, 290, 90, 90], audioCue: 133 /* 時鐘音效正好從第 133 格開始 */ },
      { id: 'drink', frame: 221, title: '遞出飲料', text: '可琳伸手想拿飲料。<br>點一下桌上的杯子。', action: '幫可琳拿飲料', label: '桌上的杯子', mode: 'tap', spot: [510, 495, 70, 84] },
      {
        id: 'window', frame: 256, stops: [258, 260], title: '推開窗戶', label: '窗戶', mode: 'count', count: 3, spot: [438, 217, 295, 294],
        texts: ['窗戶卡住了。點窗戶 3 下，<br>幫可琳把它推開。', '已點 1 下，還差 2 下。', '已點 2 下，最後<br class="br-p">再點一下<br class="br-dl">就能打開。'],
        actions: ['點一下窗戶 · 0／3', '再點一下窗戶 · 1／3', '打開窗戶 · 2／3'],
        /* 配音第 251 格起是推開窗戶的聲音（喀一聲、吱嘎聲，接著窗戶砰地關上、可琳「哼」一聲）。
           點第 3 下窗戶才從第 251 格播，之後的聲音整段往後移約 0.8 秒：
           窗戶關上的聲音落在可琳嚇得轉身（第 286 格），「哼」落在落葉掉到頭上（第 294–296 格）。 */
        audioCue: 251,
      },
    ],
    end: {
      frame: 305,
      text: '窗戶打開了，風把落葉<br>吹進可琳的頭髮。<br>她轉身走向浴室。',
      links: [{ label: '前往第二章', href: PT.page('chapter2'), variant: 'primary' }],
    },
  };
})();
