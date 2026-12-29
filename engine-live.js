/* Add the MEXC engine feed to RADAR's existing screens. */
(() => {
  'use strict';
  const base = ['localhost', '127.0.0.1'].includes(location.hostname)
    ? '' : 'https://radar.72-56-38-62.sslip.io';
  const live = { signals: [], loaded: false, error: false, limit: 12 };
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const number = value => Number.isFinite(value) ? fmtPrice(value) : '—';
  const when = ts => ts ? dateTime(ts * 1000) : '—';
  const stage = value => ({
    qualified:'Допущенная модель', paper:'Проверочный прогноз',
    observation:'Наблюдение · преимущество не подтверждено'
  }[value] || 'Исследование');
  const status = value => ({
    active:'В сопровождении', closed:'Закрыт', retired:'Снят с сопровождения'
  }[value] || esc(value));
  const authHeaders = () => ({Authorization:'tma '+(tg?.initData || '')});
  const read = async path => {
    const response = await fetch(base + '/api/engine/' + path,
      {signal:AbortSignal.timeout(20000), cache:'no-store', headers:authHeaders()});
    if (!response.ok) throw Error('engine_unavailable');
    return response.json();
  };
  const mapped = source => {
    const coin = source.symbol.replace(/_USDT$/, '');
    const eventTime = source.created_at * 1000;
    return {
      id:'engine-' + source.id, coin, glyph:coin.slice(0,1), side:source.side,
      exchange:'MEXC', tf:source.timeframe, strategy:stage(source.stage),
      state:source.status, status:status(source.status), pnl:source.net_pct,
      entry:source.entry, tp:source.levels, sl:source.initial_stop ?? source.stop,
      price:source.entry, hit:source.parts.filter((x,i)=>x!=null && source.levels_pct?.[i]!=null && Math.abs(x-source.levels_pct[i])<0.0001).length,
      be:source.be_moved, publishedAt:eventTime, modelPnl:source.net_pct,
      activatedAt:eventTime, endedAt:source.resolved_at ? source.resolved_at*1000 : null,
      events:(source.events||[]).map(e=>[({opened:'Открытие',leg_closed:'Закрыта часть',stop_moved:'Перенос стопа',closed:'Закрытие'}[e.kind]||e.kind),'','',e.event_ts*1000]),
      priv:1
    };
  };
  function matching(){
    let rows = live.signals.map(mapped);
    if (state.page==='signals') {
      rows=rows.filter(s=>state.signalTab==='all' ||
        state.signalTab==='fresh' && Date.now()-s.publishedAt<86400000 ||
        state.signalTab==='active' && s.state==='active' ||
        state.signalTab==='saved' && state.favorites.has(s.id));
      rows=rows.filter(s=>state.filter.side==='all'||s.side===state.filter.side);
      rows=rows.filter(s=>state.filter.exchange==='all'||s.exchange===state.filter.exchange);
    } else if (state.page==='tracker') {
      rows=rows.filter(s=>state.trackerTab==='active'?s.state==='active':s.state==='closed');
    } else if (state.page==='home') {
      rows=rows.filter(s=>s.state==='active').slice(0,3);
    }
    return rows;
  }
  function insertFeed(){
    if (!['home','signals','tracker'].includes(state.page)) return;
    const anchor = state.page==='signals' ? screen.querySelector('.list-head')
      : state.page==='tracker' ? screen.querySelector('.tracker-summary')
      : screen.querySelector('.jump-grid');
    if (!anchor) return;
    const rows=matching();
    const title=state.page==='home'?'Сигналы движка · MEXC':'Сигналы движка · MEXC';
    const info=live.error?'Нет связи с движком':!live.loaded?'Загрузка сигналов…':
      rows.length?'Исследовательские записи с сервера':'Записей для этого раздела пока нет';
    const more=state.page!=='home'&&rows.length>live.limit
      ? '<div style="margin-top:12px">'+action('Показать ещё · '+(rows.length-live.limit),'engineMore','secondary')+'</div>' : '';
    anchor.insertAdjacentHTML('afterend',
      '<section class="engine-feed" aria-label="'+title+'" style="margin:18px 0 24px">'+
      '<div class="section"><h2>'+title+'</h2></div>'+
      '<p class="small muted" style="margin-bottom:10px">'+info+'</p>'+
      '<div class="stack">'+rows.slice(0,live.limit).map(signalCard).join('')+'</div>'+more+'</section>');
    screen.querySelectorAll('.engine-feed [data-action^="detail:"]').forEach(button=>{
      button.dataset.action='engineDetail:'+button.dataset.action.slice(7).replace('engine-','');
    });
  }
  let paper = null, paperError = false;
  function paperSection(){
    if (!session?.subscription) return;
    if (!['tracker','analytics','public'].includes(state.page)) return;
    const head=screen.querySelector('.page-head');
    if (!head) return;
    const rows=paper?.signals || [];
    const summary=paper?.summary;
    const body=paperError?'Нет связи с журналом.':!paper?'Загрузка журнала…':
      !rows.length?'Записей пока нет. Сигнал появится после успешного получения свечей.':
      rows.map(r=>'<div class="payment-line"><span>'+esc(r.symbol)+' · '+esc(r.side)+
        '<br><span class="small muted">'+esc(new Date(r.created_at*1000).toLocaleDateString('ru-RU'))+
        ' · вход '+number(r.entry)+' · SL '+number(r.stop)+' · TP '+number(r.target)+'</span></span>'+
        '<b class="num '+(r.net_pct==null?'muted':r.net_pct>0?'positive':'negative')+'">'+
        (r.net_pct==null?'В работе':pct(r.net_pct))+'</b></div>').join('');
    head.insertAdjacentHTML('afterend','<section class="card" aria-label="Бумажный журнал" style="margin-bottom:16px">'+
      '<h2>Бумажный журнал · MEXC</h2><p class="small muted" style="margin:8px 0">Один прогноз в сутки при доступных данных. Исход по последующим свечам, с расчётными издержками 0,20%. Реальных ордеров нет.</p>'+
      (summary?'<p class="small">Закрыто: '+summary.closed+' · Плюс: '+summary.wins+' · Минус: '+summary.losses+' · БУ: '+summary.flat+'</p>':'')+
      '<details><summary style="cursor:pointer;padding:12px 0">По неделям (UTC)</summary>'+
      (paper?.weeks||[]).map(w=>'<div class="payment-line"><span>С '+esc(w.week_start)+'</span><span class="small">'+
        w.wins+' плюс · '+w.losses+' минус · '+w.flat+' БУ · '+w.pending+' в работе</span></div>').join('')+'</details>'+
      '<details><summary style="cursor:pointer;padding:12px 0">История прогнозов ('+rows.length+')</summary>'+body+'</details></section>');
  }
  async function refreshPaper(){
    try {
      const data=await read('daily-paper');
      const changed=JSON.stringify(paper)!==JSON.stringify(data)||paperError;
      paper=data; paperError=false;
      if(changed&&!state.sheet&&['tracker','analytics','public'].includes(state.page))render(false);
    } catch(error) {
      if(!paperError){paperError=true;if(!state.sheet&&['tracker','analytics','public'].includes(state.page))render(false)}
    }
  }
  const previousRender=render;
  render=function(...args){
    const result=previousRender(...args);
    paperSection();
    return result;
  };
  const previousAction=handleAction;
  let chart=null, token=0;
  function clearChart(){token++;if(chart){chart.remove();chart=null}}
  const previousDismiss=dismissSheets, previousClose=closeSheet;
  dismissSheets=(...args)=>{clearChart();return previousDismiss(...args)};
  closeSheet=(...args)=>{clearChart();return previousClose(...args)};
  async function showDetail(id){
    const source=live.signals.find(s=>s.id===id);
    if(!source)return;
    clearChart();
    const current=token;
    const coin=esc(source.symbol.replace('_','/'));
    const levels=source.levels.map((value,i)=>level('TP'+(i+1),number(value),'positive')).join('');
    openSheet('engineDetail',titleSheet(coin)+
      '<div class="note">'+ic('info')+'<span>MEXC · '+esc(stage(source.stage))+'</span></div>'+
      '<div class="levels">'+level('Вход',number(source.entry))+
      level('Исходный стоп',number(source.initial_stop),'negative')+
      level('Текущий стоп',number(source.stop),'negative')+levels+'</div>'+
      '<div class="chart-card"><div id="engine-chart" style="height:220px"></div>'+
      '<p id="engine-chart-status" class="small muted">Загрузка свечей MEXC…</p></div>'+
      '<div class="rule"><h3>Состояние</h3><p class="small muted">'+status(source.status)+
      ' · '+when(source.created_at)+'</p><p class="small muted" style="margin-top:8px">Результат после издержек · '+
      pct(source.net_pct)+'</p></div><div class="rule"><h3>История событий</h3>'+
      '<div id="engine-events" class="timeline"></div></div>',action('Закрыть','close'));
    try {
      const data=await read('signal?id='+id);
      if(current!==token||state.sheet!=='engineDetail')return;
      const names={opened:'Открытие',leg_closed:'Закрыта часть',stop_moved:'Перенос стопа',closed:'Закрытие'};
      document.querySelector('#engine-events').innerHTML=data.events.map(event=>
        '<div class="event"><span class="event-dot"></span><div><strong>'+
        esc(names[event.kind]||event.kind)+'</strong><div class="small muted">'+when(event.event_ts)+'</div></div></div>').join('');
    }catch(error){}
    try {
      const data=await read('chart?id='+id);
      const mount=document.querySelector('#engine-chart');
      if(current!==token||state.sheet!=='engineDetail'||!mount)return;
      const dark=state.theme==='dark';
      chart=LightweightCharts.createChart(mount,{height:220,layout:{
        background:{color:dark?'#1a1d24':'#ffffff'},textColor:dark?'#a6aab5':'#666b64'}});
      const series=chart.addCandlestickSeries({
        upColor:'#73dba1',downColor:'#ff8c91',borderVisible:false});
      series.setData(data.rows);
      for(const [value,title,color] of [[source.entry,'Вход','#8bb8ff'],
        [source.stop,'Стоп','#ff8c91'],
        ...source.levels.map((value,i)=>[value,'TP'+(i+1),'#73dba1'])]){
        series.createPriceLine({price:value,title,color,lineWidth:1,lineStyle:2,axisLabelVisible:false});
      }
      chart.timeScale().fitContent();
      document.querySelector('#engine-chart-status').textContent='Свечи MEXC · 15m';
    }catch(error){
      const label=document.querySelector('#engine-chart-status');
      if(label&&current===token)label.textContent='Свечи MEXC недоступны';
    }
  }
  handleAction=function(actionName){
    const [command,value]=actionName.split(':');
    if(command==='detail'&&value?.startsWith('engine-')){showDetail(Number(value.slice(7)));return}
    if(command==='event'&&value?.startsWith('engine-')){
      const event=allEvents().find(item=>item.id===value);
      if(event){state.readEvents.add(value);showDetail(Number(event.s.id.slice(7)));}return;
    }
    if(command==='activate'){activate();return}
    if(command==='engineDetail'){showDetail(Number(value));return}
    if(command==='engineMore'){live.limit+=12;render(false);return}
    return previousAction(actionName);
  };
  let session = null;
  const previousProfile = profile;
  profile = function(){
    if (!session) return header()+pageHead('Профиль','Откройте приложение в Telegram для входа.')+
      '<div class="card"><p class="small muted">Данные профиля появятся после подтверждения Telegram.</p></div>';
    const user=session.user, full=[user.first_name,user.last_name].filter(Boolean).join(' ') || 'Пользователь Telegram';
    let photo='';
    try { const url=new URL(user.photo_url); if(url.protocol==='https:') photo=url.href; } catch(error){}
    const avatar=photo?'<img class="profile-avatar" alt="" src="'+esc(photo)+'" style="object-fit:cover">':
      '<div class="profile-avatar">'+esc(full.slice(0,1).toUpperCase())+'</div>';
    return header()+pageHead('Профиль','Подписка и настройки терминала.')+
      '<div class="card row">'+avatar+'<div class="grow"><h3>'+esc(full)+'</h3><div class="small muted">'+
      (user.username?'@'+esc(user.username):'Telegram')+'</div></div>'+tag(session.is_admin?'Администратор':'VIP '+session.subscription,'active')+'</div>'+
      sec('Подписка')+'<div class="card plan-panel"><h3>'+(session.is_admin?'Доступ администратора':'VIP '+session.subscription)+
      '</h3><p class="small muted" style="margin-top:8px">'+(session.is_admin?'Доступ администратора':'Доступ MVP активен без оплаты.')+
      '</p>'+(!session.is_admin?action('Посмотреть тарифы','sheet:subscription','secondary'):'')+'</div>'+
      sec('Настройки')+'<div class="card settings-list">'+setting('theme','Оформление',state.theme==='dark'?'Тёмная тема':'Светлая тема','sheet:theme')+
      setting('support','Помощь','Вопросы и правила','sheet:support')+'</div>';
  };
  let activating=false;
  function applySession(data, enter=false){
    session=data;
    if(data.subscription){
      state.subscription=data.is_admin?3:data.subscription;
      state.preview=false;
      if(enter){state.page='home';state.origin=null;resetNavigationPositions();dismissSheets(false);}
      refresh();refreshPaper();
    }
    render(false);
  }
  async function activate(){
    if(activating)return;
    const status=()=>document.querySelector('#activation-status');
    if(!tg?.initData){if(status())status().textContent='Откройте приложение в Telegram для активации.';else toast('Откройте приложение в Telegram');return}
    activating=true;
    if(status())status().textContent='Активация доступа…';
    try{
      const response=await fetch(base+'/api/activate',{method:'POST',
        headers:{...authHeaders(),'Content-Type':'application/json'},body:JSON.stringify({plan:state.plan})});
      if(!response.ok)throw Error('activation_failed');
      applySession(await response.json(),true);
      toast('Подписка активирована');
    }catch(error){
      if(status())status().textContent='Не удалось активировать доступ. Откройте приложение заново в Telegram и повторите попытку.';
      else toast('Не удалось активировать доступ');
    }finally{activating=false}
  }
  async function authenticate(){
    if(!tg?.initData)return;
    try{
      const response=await fetch(base+'/api/session',{method:'POST',headers:authHeaders(),cache:'no-store'});
      if(!response.ok)return;
      const data=await response.json();
      applySession(data,!!data.subscription);
    }catch(error){}
  }
  async function refresh(){
    try {
      let cursor=null, items=[];
      do {
        const page=await read('signals'+(cursor?'?before='+encodeURIComponent(cursor):''));
        items.push(...page.signals);
        if(page.next_before && cursor!==null && page.next_before>=cursor)throw Error('invalid_cursor');
        cursor=page.next_before;
      } while(cursor);
      const changed=JSON.stringify(live.signals)!==JSON.stringify(items)||live.error;
      live.signals=items;live.loaded=true;live.error=false;
      demoSignals.splice(0,demoSignals.length,...items.map(mapped).map(s=>({...s,strategy:'OLD MANY NEXT'})));
      if(changed&&!state.sheet)render(false);
    }catch(error){
      if(!live.error){live.error=true;live.loaded=true;if(!state.sheet)render(false)}
    }
  }
  render(false);
  authenticate();
  setInterval(()=>{if(session?.subscription)refresh()},30000);
  setInterval(()=>{if(session?.subscription)refreshPaper()},60000);
})();
