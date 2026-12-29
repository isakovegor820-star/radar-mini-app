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
  const json=async(url)=>{const r=await fetch(url,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('HTTP '+r.status);return r.json()};
  const api=(ex)=>ex==='Bybit'?'https://api.bybit.com':'https://fapi.binance.com';
  const setText=(id,text)=>{const el=document.getElementById(id);if(el)el.textContent=text};
  function syncView(){
    if(!isMarket())return;
    const ticks=feed.ticks[feed.exchange],btc=ticks.BTC||{},seven=feed.seven[feed.exchange],ex=feed.exchange;
    const isStale=!feed.last||Date.now()-feed.last>30000;
    setText('live-status',isStale?'Нет свежих данных':feed.status+' · '+new Date(feed.last).toLocaleTimeString('ru-RU'));
    setText('live-btc',btc.price==null?'—':fmtPrice(btc.price)+' USDT');
    const change=state.marketPeriod==='24h'?btc.change:(seven.BTC&&btc.price?(btc.price/seven.BTC-1)*100:null);setText('live-btc-change',pctText(change));
    const oi=ex==='Bybit'?btc.oi:feed.btcExtra?.oiValue, funding=ex==='Bybit'?btc.funding:feed.btcExtra?.funding;
    setText('live-oi',compact(oi));setText('live-funding',funding==null?'—':(funding>0?'+':'')+(funding*100).toLocaleString('ru-RU',{minimumFractionDigits:4,maximumFractionDigits:4})+'%');
    setText('live-turnover',compact(btc.turnover));
    setText('live-fear',feed.fear?feed.fear.value+' / 100':'Нет данных');setText('live-fear-date',feed.fear?'Alternative.me · '+new Date(feed.fear.timestamp*1000).toLocaleDateString('ru-RU'):'Alternative.me · недоступно');
    setText('live-alt',feed.alt?String(feed.alt.value)+' / 100':'Нет данных');setText('live-alt-date',feed.alt?'CoinMarketCap · '+new Date(feed.alt.timestamp).toLocaleString('ru-RU'):'CoinMarketCap · недоступно');
    setText('live-dom',feed.dominance?feed.dominance.value.toLocaleString('ru-RU',{maximumFractionDigits:2})+'%':'Нет данных');
    setText('live-dom-date',feed.dominance?feed.dominance.source+' · '+new Date(feed.dominance.timestamp).toLocaleString('ru-RU'):'Источник недоступен');
    let up=0,down=0,flat=0,available=0;
    symbols.forEach(sym=>{const t=ticks[sym]||{},ch=state.marketPeriod==='24h'?t.change:(seven[sym]&&t.price?(t.price/seven[sym]-1)*100:null); if(ch!=null){available++;if(ch>0)up++;else if(ch<0)down++;else flat++}setText('tile-'+sym,pctText(ch));const tile=document.getElementById('tilebtn-'+sym);if(tile)tile.className='market-tile '+(sym==='BTC'?'large ':'')+(ch==null?'':ch>=0?'hi':'lo')});
    setText('live-breadth',available?'Растут '+up+' · Падают '+down+' · Без изменений '+flat+' / '+available:'Нет данных');
  }
  function page(){
    const ex=feed.exchange;
    return header()+pageHead('Market Radar','Реальные рыночные данные · бессрочные фьючерсы USDT')+
      '<div class="group-label">Биржа</div>'+segment([['Bybit','Bybit'],['Binance','Binance']],ex,'marketExchange')+
      '<div class="card" style="margin-top:12px"><div class="market-head"><div class="grow"><div class="small muted">Bitcoin · BTC/USDT · '+ex+'</div><div class="market-price num" id="live-btc">—</div><div class="small num" id="live-btc-change">—</div></div><div class="coin BTC">₿</div></div><div class="row between" style="margin-top:14px"><button class="textbtn" data-action="marketCoin:BTC">Открыть график '+ic('chevron')+'</button>'+segment([['24h','24ч'],['7d','7д']],state.marketPeriod,'marketPeriod')+'</div><div id="live-status" class="small muted" role="status">Подключение</div></div>'+
      '<div class="market-data-grid">'+[['Доминация BTC','live-dom','live-dom-date'],['Открытый интерес BTC','live-oi','oi-label'],['Funding BTC','live-funding','funding-label'],['Оборот BTC за 24ч','live-turnover','volume-label']].map(([label,id,sub])=>'<div class="card"><div class="label">'+label+'</div><div class="value num" id="'+id+'">—</div><div class="small muted" id="'+sub+'">'+(sub==='live-dom-date'?'Источник недоступен':ex+' · BTCUSDT')+'</div></div>').join('')+'</div>'+
      sec('Настроение рынка')+'<div class="market-data-grid"><div class="card"><div class="label">Страх и жадность</div><div class="value num" id="live-fear">Загрузка</div><div class="small muted" id="live-fear-date">Alternative.me</div><a class="small" href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noopener noreferrer">Источник: Alternative.me</a></div><div class="card"><div class="label">Индекс альтсезона</div><div class="value num" id="live-alt">Загрузка</div><div class="small muted" id="live-alt-date">CoinMarketCap</div></div></div>'+
      '<div class="card small muted" style="margin-top:10px" id="live-breadth">Нет данных</div>'+sec('Тепловая карта')+'<div class="market-map">'+symbols.map((sym,i)=>'<button id="tilebtn-'+sym+'" data-action="marketCoin:'+sym+'" class="market-tile '+(i===0?'large ':'')+'"><b>'+sym+'</b><span id="tile-'+sym+'" class="num">—</span></button>').join('')+'</div><div class="note">'+ic('info')+'<span>Данные '+ex+' USDT Perpetual. Оборот и открытый интерес относятся к BTC, а не всему рынку. Рост и падение — только по показанным монетам. Сигналы и результаты в других разделах остаются демонстрационными.</span></div>'+backButton('Вернуться к обзору','nav:home');
  }
  market=page;
  async function loadSnapshot(ex){
    try{
      let rows;
      if(ex==='Bybit'){let d=await json(api(ex)+'/v5/market/tickers?category=linear');if(d.retCode!==0)throw Error('exchange');rows=d.result.list.map(x=>({sym:x.symbol,price:number(x.lastPrice),change:number(x.price24hPcnt)*100,turnover:number(x.turnover24h),oi:number(x.openInterestValue),funding:number(x.fundingRate)}));}
      else {let d=await json(api(ex)+'/fapi/v1/ticker/24hr');rows=d.map(x=>({sym:x.symbol,price:number(x.lastPrice),change:number(x.priceChangePercent),turnover:number(x.quoteVolume)}));}
      rows.forEach(x=>{const sym=x.sym?.replace(/USDT$/,'');if(symbols.includes(sym))feed.ticks[ex][sym]=x});feed.last=Date.now();feed.status='Снимок получен';syncView();
    }catch(e){if(ex===feed.exchange&&feed.status!=='В реальном времени'){feed.status='Источник недоступен';syncView()}}
  }
  async function loadSeven(ex){
    await Promise.all(symbols.map(async sym=>{try{const end=Date.now()-7*86400000;let d;if(ex==='Bybit'){const j=await json(api(ex)+'/v5/market/kline?category=linear&symbol='+sym+'USDT&interval=1&end='+end+'&limit=1');d=number(j.result?.list?.[0]?.[4])}else{const j=await json(api(ex)+'/fapi/v1/klines?symbol='+sym+'USDT&interval=1m&endTime='+end+'&limit=1');d=number(j?.[0]?.[4])}const p=feed.ticks[ex][sym]?.price;if(d&&p)feed.seven[ex][sym]=d}catch(e){} }));syncView();
  }
  async function extra(){if(feed.exchange!=='Binance')return;try{const [o,m]=await Promise.all([json(api('Binance')+'/fapi/v1/openInterest?symbol=BTCUSDT'),json(api('Binance')+'/fapi/v1/premiumIndex?symbol=BTCUSDT')]);feed.btcExtra={oiValue:number(o.openInterest)*number(m.markPrice),funding:number(m.lastFundingRate)};syncView()}catch(e){feed.btcExtra=null;syncView()}}
  function socket(ex){
    if(feed.ws){feed.ws.onclose=null;feed.ws.onmessage=null;feed.ws.close()}clearTimeout(feed.reconnect);
    const url=ex==='Bybit'?'wss://stream.bybit.com/v5/public/linear':'wss://fstream.binance.com/market/stream?streams='+symbols.map(s=>s.toLowerCase()+'usdt@ticker').join('/');
    try{const ws=new WebSocket(url);feed.ws=ws;ws.onopen=()=>{feed.status='Подключено';if(ex==='Bybit')ws.send(JSON.stringify({op:'subscribe',args:symbols.map(s=>'tickers.'+s+'USDT')}));syncView()};
      ws.onmessage=e=>{if(feed.exchange!==ex)return;let j;try{j=JSON.parse(e.data)}catch{return}let x=ex==='Bybit'?j.data:j.data;if(!x||!x.symbol&&!x.s)return;const sym=(x.symbol||x.s).replace(/USDT$/,'');if(!symbols.includes(sym))return;const old=feed.ticks[ex][sym]||{},price=number(ex==='Bybit'?x.lastPrice:x.c),change=number(ex==='Bybit'?x.price24hPcnt:x.P),turn=number(ex==='Bybit'?x.turnover24h:x.q),oi=number(x.openInterestValue),funding=number(x.fundingRate);
        feed.ticks[ex][sym]={...old,price:price??old.price,change:change===null?old.change:ex==='Bybit'?change*100:change,turnover:turn??old.turnover,oi:oi??old.oi,funding:funding??old.funding};feed.last=Date.now();feed.status='В реальном времени';syncView();};
      ws.onerror=()=>{feed.status='Ошибка соединения';syncView()};ws.onclose=()=>{feed.status='Восстановление соединения';syncView();if(feed.exchange===ex)feed.reconnect=setTimeout(()=>socket(ex),5000)};
    }catch(e){feed.status='Соединение недоступно';syncView()}
  }
  async function indices(){
    const jobs=[json('https://api.alternative.me/fng/?limit=1').then(d=>{let x=d.data?.[0];if(x&&number(x.value)!==null&&number(x.timestamp)!==null)feed.fear={value:Number(x.value),timestamp:Number(x.timestamp)}}),
      json('https://pro-api.coinmarketcap.com/public-api/v1/altcoin-season-index/latest').then(d=>{let x=d.data;if(x&&number(x.altcoin_index)!==null&&x.snapshot_time)feed.alt={value:Number(x.altcoin_index),timestamp:x.snapshot_time}}),
      json('https://api.coingecko.com/api/v3/global').then(d=>{let x=d.data;if(x&&number(x.market_cap_percentage?.btc)!==null&&number(x.updated_at))feed.dominance={value:Number(x.market_cap_percentage.btc),timestamp:Number(x.updated_at)*1000,source:'CoinGecko'}})];
    await Promise.allSettled(jobs);syncView();
  }
  async function start(ex){const token=++feed.loadToken;feed.exchange=ex;feed.last=0;feed.status='Подключение';socket(ex);await loadSnapshot(ex);if(token!==feed.loadToken)return;loadSeven(ex);extra()}
  function stopChart(){feed.chartToken++;if(feed.chartSocket){feed.chartSocket.close();feed.chartSocket=null}if(feed.chart){feed.chart.remove();feed.chart=null}}
  function chartMarkup(sym,ex,tf){return '<div class="chart-card"><div class="chart-head"><div><div class="small">'+esc(ex)+' · '+esc(sym)+'/USDT · Perpetual</div><div id="live-chart-price" class="price num">—</div></div><div class="tf">'+['5m','15m','1h','4h'].map(t=>'<button class="'+(tf===t?'on':'')+'" data-action="liveTf:'+t+'" aria-pressed="'+(tf===t)+'">'+t+'</button>').join('')+'</div></div><div id="live-chart" role="img" aria-label="Реальный свечной график '+esc(sym)+' '+esc(ex)+'" style="height:240px"></div><div class="chart-caption"><span id="live-chart-status">Загрузка графика…</span><a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">TradingView Lightweight Charts™</a></div></div>'}
  let selectedCoin='BTC', selectedExchange='Bybit', selectedTf='15m';
  async function chart(sym,ex,tf){
    stopChart();const token=feed.chartToken;const mount=document.getElementById('live-chart');if(!mount)return;if(!window.LightweightCharts){setText('live-chart-status','Библиотека графиков недоступна');return}
    try{let rows;const pair=sym+'USDT';if(ex==='Bybit'){const intervals={'5m':'5','15m':'15','1h':'60','4h':'240'};const j=await json(api(ex)+'/v5/market/kline?category=linear&symbol='+pair+'&interval='+intervals[tf]+'&limit=200');if(j.retCode!==0)throw Error('data');rows=j.result.list.map(x=>({time:Number(x[0])/1000,open:Number(x[1]),high:Number(x[2]),low:Number(x[3]),close:Number(x[4])})).reverse()}else{const j=await json(api(ex)+'/fapi/v1/klines?symbol='+pair+'&interval='+tf+'&limit=200');rows=j.map(x=>({time:Number(x[0])/1000,open:Number(x[1]),high:Number(x[2]),low:Number(x[3]),close:Number(x[4])}))}
      if(token!==feed.chartToken||!document.getElementById('live-chart'))return;if(!rows.length)throw Error('empty');const dark=state.theme==='dark';const c=LightweightCharts.createChart(mount,{height:240,layout:{background:{color:dark?'#1a1d24':'#ffffff'},textColor:dark?'#a6aab5':'#666b64'},grid:{vertLines:{color:dark?'#2c303a':'#e8e9e3'},horzLines:{color:dark?'#2c303a':'#e8e9e3'}},timeScale:{timeVisible:true},rightPriceScale:{borderVisible:false}});feed.chart=c;const series=c.addCandlestickSeries({upColor:'#73dba1',downColor:'#ff8c91',borderVisible:false,wickUpColor:'#73dba1',wickDownColor:'#ff8c91'});series.setData(rows);c.timeScale().fitContent();setText('live-chart-price',fmtPrice(rows.at(-1).close)+' USDT');setText('live-chart-status','История · '+ex+' · UTC');
      const wsurl=ex==='Bybit'?'wss://stream.bybit.com/v5/public/linear':'wss://fstream.binance.com/market/ws/'+pair.toLowerCase()+'@kline_'+tf;const ws=new WebSocket(wsurl);feed.chartSocket=ws;
      ws.onopen=()=>{if(ex==='Bybit')ws.send(JSON.stringify({op:'subscribe',args:['kline.'+({'5m':'5','15m':'15','1h':'60','4h':'240'}[tf])+'.'+pair]}))};
      ws.onmessage=e=>{try{if(token!==feed.chartToken||!document.getElementById('live-chart'))return;const j=JSON.parse(e.data),x=ex==='Bybit'?j.data?.[0]:j.k;if(!x)return;const row=ex==='Bybit'?{time:Number(x.start)/1000,open:Number(x.open),high:Number(x.high),low:Number(x.low),close:Number(x.close)}:{time:Number(x.t)/1000,open:Number(x.o),high:Number(x.h),low:Number(x.l),close:Number(x.c)};if(row.time<rows.at(-1).time)return;series.update(row);setText('live-chart-price',fmtPrice(row.close)+' USDT');setText('live-chart-status','Обновлено '+new Date().toLocaleTimeString('ru-RU')+' · '+ex)}catch(err){}};
      ws.onclose=()=>{if(token===feed.chartToken)setText('live-chart-status','Поток остановлен · откройте график снова')};
    }catch(e){if(token===feed.chartToken)setText('live-chart-status','График недоступен для этой пары')}
  }
  marketCoin=(sym)=>{if(!symbols.includes(sym))return;selectedCoin=sym;selectedExchange=feed.exchange;selectedTf='15m';openSheet('marketCoin',titleSheet(sym+'/USDT')+chartMarkup(sym,selectedExchange,selectedTf)+'<p class="note">Рыночные свечи '+selectedExchange+' · USDT Perpetual. Время графика UTC.</p>',action('Закрыть','close'));chart(sym,selectedExchange,selectedTf)};
  window.radarMarket={start,indices,syncView,selectExchange(ex){if(!['Bybit','Binance'].includes(ex))return;feed.exchange=ex;feed.last=0;feed.status='Подключение';render(false);start(ex)},signalMarkup(s){selectedCoin=s.coin;selectedExchange=s.exchange;selectedTf=state.tf;return chartMarkup(selectedCoin,selectedExchange,selectedTf)},signalChart(s){chart(s.coin,s.exchange,selectedTf)},selectTf(tf){if(!['5m','15m','1h','4h'].includes(tf))return;selectedTf=tf;const holder=document.getElementById('live-chart')?.closest('.chart-card');if(!holder)return;holder.outerHTML=chartMarkup(selectedCoin,selectedExchange,tf);chart(selectedCoin,selectedExchange,tf)},stopChart};
  const oldRender=render;render=function(...args){const result=oldRender(...args);syncView();return result};
  const oldDismiss=dismissSheets;dismissSheets=function(...args){stopChart();return oldDismiss(...args)};
  const oldClose=closeSheet;closeSheet=function(...args){stopChart();return oldClose(...args)};
  start('Bybit');indices();setInterval(()=>{syncView();extra()},30000);setInterval(indices,15*60*1000);setInterval(()=>loadSeven(feed.exchange),15*60*1000);
})();
