/* Public market data. Signal and trade data elsewhere remain synthetic. */
(() => {
  'use strict';
  const symbols=['BTC','ETH','SOL','ZEC','XRP','AVAX','BNB','DOGE','LINK','ADA'];
  const glyphs=['₿','Ξ','≋','Ⓩ','×','A','B','Ð','L','A'];
  const feed={exchange:'Bybit', ticks:{Bybit:{},Binance:{}}, seven:{Bybit:{},Binance:{}}, ws:null, status:'Подключение', last:0, fear:null, alt:null, dominance:null, indexState:'Загрузка', chart:null, chartSocket:null, chartToken:0, reconnect:null, loadToken:0, btcExtra:null};
  const isMarket=()=>state.page==='market';
  const number=(x)=>x===null||x===undefined||x===''||!Number.isFinite(Number(x))?null:Number(x);
  const pctText=(v)=>v===null||v===undefined?'—':(v>0?'+':'')+v.toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
  const compact=(v)=>v===null||v===undefined?'—':new Intl.NumberFormat('ru-RU',{notation:'compact',maximumFractionDigits:2}).format(v)+' USDT';
  const esc=(v)=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const API_BASE = ['127.0.0.1','localhost'].includes(location.hostname) ? 'http://127.0.0.1:18765' : 'https://radar.72-56-38-62.sslip.io';
  const json=async(url)=>{const r=await fetch(url,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('HTTP '+r.status);return r.json()};
  const setText=(id,text)=>{const el=document.getElementById(id);if(el)el.textContent=text};
  function syncView(){
    if(!isMarket())return;
    const ticks=feed.ticks[feed.exchange],seven=feed.seven[feed.exchange],ex=feed.exchange;
    const isStale=!feed.last||Date.now()-feed.last>30000;
    const btc=isStale?{}:(ticks.BTC||{});
    setText('live-status',isStale?'Нет свежих данных':feed.status+' · '+new Date(feed.last).toLocaleTimeString('ru-RU'));
    setText('live-btc',btc.price==null?'—':fmtPrice(btc.price)+' USDT');
    const change=state.marketPeriod==='24h'?btc.change:(seven.BTC&&btc.price?(btc.price/seven.BTC-1)*100:null);setText('live-btc-change',pctText(change));
    const oi=isStale?null:ex==='Bybit'?btc.oi:feed.btcExtra?.oiValue, funding=isStale?null:ex==='Bybit'?btc.funding:feed.btcExtra?.funding;
    setText('live-oi',compact(oi));setText('live-funding',funding==null?'—':(funding>0?'+':'')+(funding*100).toLocaleString('ru-RU',{minimumFractionDigits:4,maximumFractionDigits:4})+'%');
    setText('live-turnover',compact(btc.turnover));
    setText('live-fear',feed.fear?feed.fear.value+' / 100':'Нет данных');setText('live-fear-date',feed.fear?(feed.fear.source||'Alternative.me')+' · '+new Date(feed.fear.timestamp*1000).toLocaleDateString('ru-RU'):'Alternative.me · недоступно');
    setText('live-alt',feed.alt?String(feed.alt.value)+' / 100':'Нет данных');setText('live-alt-date',feed.alt?(feed.alt.source||'CoinMarketCap')+' · '+new Date(feed.alt.timestamp).toLocaleString('ru-RU'):'CoinMarketCap · недоступно');
    setText('live-dom',feed.dominance?feed.dominance.value.toLocaleString('ru-RU',{maximumFractionDigits:2})+'%':'Нет данных');
    setText('live-dom-date',feed.dominance?feed.dominance.source+' · '+new Date(feed.dominance.timestamp).toLocaleString('ru-RU'):'Источник недоступен');
    let up=0,down=0,flat=0,available=0;
    symbols.forEach(sym=>{const raw=ticks[sym]||{},t=!raw.updatedAt||Date.now()-raw.updatedAt>30000?{}:raw,ch=state.marketPeriod==='24h'?t.change:(seven[sym]&&t.price?(t.price/seven[sym]-1)*100:null); if(ch!=null){available++;if(ch>0)up++;else if(ch<0)down++;else flat++}setText('tile-'+sym,pctText(ch));const tile=document.getElementById('tilebtn-'+sym);if(tile)tile.className='market-tile '+(sym==='BTC'?'large ':'')+(ch==null?'':ch>=0?'hi':'lo')});
    setText('live-breadth',available?'Растут '+up+' · Падают '+down+' · Без изменений '+flat+' / '+available:'Нет данных');
  }
  function page(){
    const ex=feed.exchange;
    return header()+pageHead('Market Radar','Реальные рыночные данные · бессрочные фьючерсы USDT')+
      '<div class="group-label">Биржа</div>'+segment([['Bybit','Bybit'],['Binance','Binance']],ex,'marketExchange')+
      '<div class="card" style="margin-top:12px"><div class="market-head"><div class="grow"><div class="small muted">Bitcoin · BTC/USDT · '+ex+'</div><div class="market-price num" id="live-btc">—</div><div class="small num" id="live-btc-change">—</div></div><div class="coin BTC">₿</div></div><div class="row between" style="margin-top:14px"><button class="textbtn" data-action="marketCoin:BTC">Открыть график '+ic('chevron')+'</button>'+segment([['24h','24ч'],['7d','7д']],state.marketPeriod,'marketPeriod')+'</div><div id="live-status" class="small muted" role="status">Подключение</div></div>'+
      '<div class="market-data-grid">'+[['Доминация BTC','live-dom','live-dom-date'],['Открытый интерес BTC','live-oi','oi-label'],['Funding BTC','live-funding','funding-label'],['Оборот BTC за 24ч','live-turnover','volume-label']].map(([label,id,sub])=>'<div class="card"><div class="label">'+label+'</div><div class="value num" id="'+id+'">—</div><div class="small muted" id="'+sub+'">'+(sub==='live-dom-date'?'Источник недоступен':ex+' · BTCUSDT')+'</div></div>').join('')+'</div>'+
      sec('Настроение рынка')+'<div class="market-data-grid"><div class="card"><div class="label">Страх и жадность</div><div class="value num" id="live-fear">Загрузка</div><div class="small muted" id="live-fear-date">Alternative.me</div><a class="small" href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noopener noreferrer">Источник: Alternative.me</a></div><div class="card"><div class="label">Индекс альтсезона</div><div class="value num" id="live-alt">Загрузка</div><div class="small muted" id="live-alt-date">CoinMarketCap</div></div></div>'+
      '<div class="card small muted" style="margin-top:10px" id="live-breadth">Нет данных</div>'+sec('Тепловая карта')+'<div class="market-map">'+symbols.map((sym,i)=>'<button id="tilebtn-'+sym+'" data-action="marketCoin:'+sym+'" class="market-tile '+(i===0?'large ':'')+'"><b>'+sym+'</b><span id="tile-'+sym+'" class="num">—</span></button>').join('')+'</div><div class="note">'+ic('info')+'<span>Данные '+ex+' USDT Perpetual. Оборот и открытый интерес относятся к BTC, а не всему рынку. Рост и падение — только по показанным монетам.</span></div>'+backButton('Вернуться к обзору','nav:home');
  }
  market=page;
  let source=null;
  const fallback={fear:null,alt:null,dominance:null}, fallbackAttempt={fear:0,alt:0,dominance:0};
  async function loadFallback(key){
    if(Date.now()-fallbackAttempt[key]<15*60000)return;fallbackAttempt[key]=Date.now();
    try{
      if(key==='fear'){const j=await json('https://api.alternative.me/fng/?limit=1'),x=j.data?.[0];if(number(x?.value)!==null&&number(x?.timestamp)!==null)fallback.fear={value:Number(x.value),timestamp:Number(x.timestamp)*1000,source:'Alternative.me · напрямую'}}
      if(key==='alt'){const j=await json('https://pro-api.coinmarketcap.com/public-api/v1/altcoin-season-index/latest'),x=j.data,timestamp=Date.parse(x?.snapshot_time);if(number(x?.altcoin_index)!==null&&Number.isFinite(timestamp))fallback.alt={value:Number(x.altcoin_index),timestamp,source:'CoinMarketCap · напрямую'}}
      if(key==='dominance'){const j=await json('https://api.coingecko.com/api/v3/global'),x=j.data;if(number(x?.market_cap_percentage?.btc)!==null&&number(x?.updated_at)!==null)fallback.dominance={value:Number(x.market_cap_percentage.btc),timestamp:Number(x.updated_at)*1000,source:'CoinGecko · напрямую'}}
      syncView();
    }catch(e){}
  }
  function updateFromServer(data){
    const now=Date.now();
    for(const ex of ['Bybit','Binance']){
      const f=data.feeds?.[ex];if(!f)continue;
      feed.ticks[ex]=f.ticks||{};
      feed.seven[ex]=Object.fromEntries(Object.entries(f.seven||{}).filter(([,v])=>v?.value&&now-v.updatedAt<3600000).map(([k,v])=>[k,v.value]));
      if(ex===feed.exchange){feed.last=f.ticks?.BTC?.updatedAt||0;feed.status=f.connected?'В реальном времени':'Поток восстанавливается'}
    }
    const i=data.indices||{};
    for(const [key,maxAge] of [['fear',48*3600000],['alt',2*3600000],['dominance',2*3600000]]){
      const primary=i[key]?.value!=null&&now-i[key].timestamp<maxAge?i[key]:null;
      const spare=fallback[key]?.value!=null&&now-fallback[key].timestamp<maxAge?fallback[key]:null;
      const chosen=primary||spare;
      feed[key]=chosen?(key==='fear'?{...chosen,timestamp:chosen.timestamp/1000}:chosen):null;
      if(!primary&&i[key]?.error)loadFallback(key);
    }
    feed.btcExtra={oiValue:feed.ticks.Binance.BTC?.oi,funding:feed.ticks.Binance.BTC?.funding};
    syncView();
  }
  function connectServer(){
    if(source)source.close();source=new EventSource(API_BASE+'/api/market/stream');
    source.addEventListener('market',e=>{try{updateFromServer(JSON.parse(e.data))}catch(err){}});
    source.onerror=()=>{feed.status='Сервер недоступен';feed.last=0;syncView()};
  }
  function start(ex){feed.exchange=ex;feed.last=0;feed.status='Подключение';syncView()}
  function stopChart(){clearInterval(chartTimer);feed.chartToken++;if(feed.chartSocket){feed.chartSocket.close();feed.chartSocket=null}if(feed.chart){feed.chart.remove();feed.chart=null}}
  function chartMarkup(sym,ex,tf){return '<div class="chart-card"><div class="chart-head"><div><div class="small">'+esc(ex)+' · '+esc(sym)+'/USDT · Perpetual</div><div id="live-chart-price" class="price num">—</div></div><div class="tf">'+['5m','15m','1h','4h'].map(t=>'<button class="'+(tf===t?'on':'')+'" data-action="liveTf:'+t+'" aria-pressed="'+(tf===t)+'">'+t+'</button>').join('')+'</div></div><div id="live-chart" role="img" aria-label="Реальный свечной график '+esc(sym)+' '+esc(ex)+'" style="height:240px"></div><div class="chart-caption"><span id="live-chart-status">Загрузка графика…</span><a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">TradingView Lightweight Charts™</a></div></div>'}
  let selectedCoin='BTC', selectedExchange='Bybit', selectedTf='15m';
  let chartTimer=null;
  async function chart(sym,ex,tf){
    stopChart();const token=feed.chartToken;const mount=document.getElementById('live-chart');if(!mount)return;if(!window.LightweightCharts){setText('live-chart-status','Библиотека графиков недоступна');return}
    let series=null,lastBar=null;
    const update=async()=>{
      try{
        const j=await json(API_BASE+'/api/market/candles?exchange='+encodeURIComponent(ex)+'&symbol='+encodeURIComponent(sym)+'&interval='+encodeURIComponent(tf));
        if(token!==feed.chartToken||!document.getElementById('live-chart'))return;
        if(!Array.isArray(j.rows)||!j.rows.length)throw Error('empty');
        if(!series){const dark=state.theme==='dark';const c=LightweightCharts.createChart(mount,{height:240,layout:{background:{color:dark?'#1a1d24':'#ffffff'},textColor:dark?'#a6aab5':'#666b64'},grid:{vertLines:{color:dark?'#2c303a':'#e8e9e3'},horzLines:{color:dark?'#2c303a':'#e8e9e3'}},timeScale:{timeVisible:true},rightPriceScale:{borderVisible:false}});feed.chart=c;series=c.addCandlestickSeries({upColor:'#73dba1',downColor:'#ff8c91',borderVisible:false,wickUpColor:'#73dba1',wickDownColor:'#ff8c91'});series.setData(j.rows);lastBar=j.rows.at(-1).time;c.timeScale().fitContent()}
        else {const last=j.rows.at(-1),seconds={'5m':300,'15m':900,'1h':3600,'4h':14400}[tf];if(last.time>lastBar+seconds)series.setData(j.rows);else if(last.time>=lastBar)series.update(last);lastBar=Math.max(lastBar,last.time)}
        setText('live-chart-price',fmtPrice(j.rows.at(-1).close)+' USDT');setText('live-chart-status',(j.stale?'Устаревшие данные · ':'Обновлено ')+new Date(j.updatedAt).toLocaleTimeString('ru-RU')+' · '+ex);
      }catch(e){if(token===feed.chartToken)setText('live-chart-status','График недоступен или соединение прервано')}
    };
    await update();if(token===feed.chartToken)chartTimer=setInterval(update,5000);
  }
  marketCoin=(sym)=>{if(!symbols.includes(sym))return;selectedCoin=sym;selectedExchange=feed.exchange;selectedTf='15m';openSheet('marketCoin',titleSheet(sym+'/USDT')+chartMarkup(sym,selectedExchange,selectedTf)+'<p class="note">Рыночные свечи '+selectedExchange+' · USDT Perpetual. Время графика UTC.</p>',action('Закрыть','close'));chart(sym,selectedExchange,selectedTf)};
  window.radarMarket={start,syncView,selectExchange(ex){if(!['Bybit','Binance'].includes(ex))return;feed.exchange=ex;feed.last=0;feed.status='Подключение';render(false);start(ex)},signalMarkup(s){selectedCoin=s.coin;selectedExchange=s.exchange;selectedTf=state.tf;return chartMarkup(selectedCoin,selectedExchange,selectedTf)},signalChart(s){chart(s.coin,s.exchange,selectedTf)},selectTf(tf){if(!['5m','15m','1h','4h'].includes(tf))return;selectedTf=tf;const holder=document.getElementById('live-chart')?.closest('.chart-card');if(!holder)return;holder.outerHTML=chartMarkup(selectedCoin,selectedExchange,tf);chart(selectedCoin,selectedExchange,tf)},stopChart};
  const oldRender=render;render=function(...args){const result=oldRender(...args);syncView();return result};
  const oldDismiss=dismissSheets;dismissSheets=function(...args){stopChart();return oldDismiss(...args)};
  const oldClose=closeSheet;closeSheet=function(...args){stopChart();return oldClose(...args)};
  connectServer();setInterval(syncView,5000);
})();
