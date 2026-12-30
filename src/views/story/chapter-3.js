/* 第三章資料：鏡中的自己｜找回從容（欄位說明見 player.js） */
(() => {
  window.PT.story = window.PT.story || {};
  window.PT.story.chapters = window.PT.story.chapters || {};
  window.PT.story.chapters[3] = {
    introText: '可琳走到梳妝台前。<br class="br-m">鏡面泛起一層霧，<br>另一個熟悉的身影慢慢浮現。',
    startLabel: '開始第三章',
    audio: { src: PT.url('assets/audios/chapter03-audio.m4a') }, // 配音與動畫同一條時間軸（第 1 格＝0 秒；配音 39.7 秒、影片 468 格）
    /* 開場停在第 1 格（鏡中的可琳在哭），按下開始播到第 58 格（霧氣蓋滿鏡面） */
    video: { fps: 12, intro: 1 },
    steps: [
      /* 撥開霧氣：搓的進度把影片從第 58 格倒著帶回第 46 格（霧氣一路退散）；
         搓完從第 59 格接著播（霧散、鏡中的可琳張開雙手），第 61 格起的音效剛好接上 */
      { id: 'fog', frame: 58, title: '撥開霧氣', text: '在鏡面上按住並滑動，<br>看看霧後的身影。', action: '點一下撥開霧氣', label: '起霧的鏡面（按住並滑動）', mode: 'rub', scrub: true, scrubTo: 46, resume: 59, spot: [300, 318, 190, 215] },
      /* 第 102 格起第一隻 BOBO 從右上飛進來，第 114 格拿著香水站在掛衣架的板子上；點了之後交給第二隻 BOBO */
      { id: 'bobo1', frame: 114, title: 'BOBO 傳遞香水 1／3', text: '點右上架子上帶著香水的 BOBO，<br class="br-p">開始接力。', action: '請架上的 BOBO 傳香水', label: '架上帶著香水的 BOBO', mode: 'tap', spot: [598.6, 241.9, 72, 84] },
      /* 第 129 格第二隻 BOBO 接到香水；點了之後香水往下掉，第 138 格被站在梳妝台檯面右端的第三隻 BOBO 接住 */
      { id: 'bobo2', frame: 129, title: 'BOBO 傳遞香水 2／3', text: '點架子左側接力的 BOBO，<br>讓它把香水交給下方的夥伴。', action: '請接力的 BOBO 傳香水', label: '架子左側接力的 BOBO', mode: 'tap', spot: [546.4, 244.8, 72, 84] },
      /* 第 144 格第三隻 BOBO 抱著香水；點了之後交到可琳手上（第 153 格可琳伸手拿） */
      { id: 'bobo3', frame: 144, title: 'BOBO 傳遞香水 3／3', text: '點梳妝台右端的 BOBO，<br>把香水交給可琳。', action: '請 BOBO 把香水交給可琳', label: '梳妝台右端的 BOBO', mode: 'tap', spot: [505.6, 530.1, 72, 84] },
      /* 第 170 格可琳舉起香水、還沒噴（第 171 格才出現第一團噴霧）；噴香水的聲音從配音第 171 格開始，接著噴霧、換裝、對鏡說話、送出飛吻 */
      { id: 'spray', frame: 170, title: '噴上香水', text: '可琳舉起香水了。<br>點一下她手裡的香水瓶。', action: '噴一下香水', label: '可琳手裡的香水瓶', mode: 'tap', spot: [279.28, 386.5, 93.6, 109.2], audioCue: 171 },
    ],
    end: {
      frame: 468,
      text: '霧散了，可琳找回自信。<br>她對鏡中的自己比了個愛心，<br>笑著送出飛吻。',
      links: [
        { label: '探索白日慵懶', href: PT.page('product'), variant: 'primary' },
        { label: '回到第一章', href: PT.page('chapter1'), variant: 'secondary' },
      ],
    },
  };
})();
