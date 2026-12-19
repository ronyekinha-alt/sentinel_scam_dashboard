import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import Core from './sentinel-core.js';

const root=path.dirname(fileURLToPath(import.meta.url));
const stateFile=path.join(root,'signal-state.json');
const TELEGRAM=`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}`;
const CHAT_ID=process.env.TELEGRAM_CHAT_ID;
const FORCE_ALERT=String(process.env.FORCE_ALERT).toLowerCase()==='true';
const DISCOVER_CHAT=String(process.env.DISCOVER_CHAT).toLowerCase()==='true';
const DELIVERY_DIAGNOSTICS=String(process.env.DELIVERY_DIAGNOSTICS).toLowerCase()==='true';
const SEND_OVERSOLD_WATCHLIST=String(process.env.SEND_OVERSOLD_WATCHLIST).toLowerCase()==='true';
const OVERSOLD_WATCHLIST_VERSION='strict-top400-marketcap-v2';
export async function getJson(url) {
  const urls=[url];
  const target=new URL(url);
  if(target.hostname==='data-api.binance.vision'){
    const fallback=new URL(url);
    fallback.hostname='api.binance.com';
    urls.push(fallback.toString());
  }
  let lastError;
  for(const candidate of urls){
    for(let attempt=0;attempt<2;attempt++){
      try{
        const response=await fetch(candidate,{signal:AbortSignal.timeout(20000)});
        if(!response.ok)throw new Error(`${new URL(candidate).hostname} respondeu HTTP ${response.status}`);
        return response.json();
      }catch(error){
        lastError=error;
        if(attempt===0)await new Promise(resolve=>setTimeout(resolve,700));
      }
    }
  }
  throw lastError;
}
export function messageFor(signals) {
  const money=value=>{const absolute=Math.abs(Number(value)||0),digits=absolute<1?6:absolute<10?4:absolute<100?3:2;return Number(value).toLocaleString('pt-BR',{minimumFractionDigits:Math.min(digits,absolute<1?5:2),maximumFractionDigits:digits});};
  const escape=value=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const lines=['🚨 <b>SENTINEL TRADE · SINAIS</b>',new Date().toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}),''];
  signals.forEach((s,i)=>{const direction=s.direction||'LONG', daily=s.strategy==='ema8-ema80-daily', tokenized=s.tokenized?' · TOKENIZADO MEXC':'', pair=s.exchangeSymbol||`${Core.baseOf(s.symbol)}/${s.quoteAsset||'USDT'}`, funding=Number.isFinite(Number(s.derivatives?.funding))?`📈 Funding Binance: ${(Number(s.derivatives.funding)*100).toFixed(3)}%${s.derivatives.institutional?' · OI 4H crescente (+5)':''}`:null, entryLimit=Number.isFinite(Number(s.maxEntry))?`🟨 Entrada válida até: <b>US$ ${money(s.maxEntry)}</b> · mínimo ${Number(s.minimumRewardRisk||1.7).toFixed(1)}R`:Number.isFinite(Number(s.minEntry))?`🟨 Entrada válida acima de: <b>US$ ${money(s.minEntry)}</b> · mínimo ${Number(s.minimumRewardRisk||1.7).toFixed(1)}R`:null; lines.push(...['━━━━━━━━━━━━━━',`${s.tier==='WATCH'?'🟡':'🟢'} <b>${i+1}) ${escape(pair)} · ${direction}</b>`,s.tier==='WATCH'?`⚠️ ${escape(s.tierLabel||'SETUP FORTE · AGUARDAR CONFIRMAÇÃO')}`:'✅ ENTRADA VALIDADA',`🧭 ${escape(s.strategyName)} · gatilho ${daily?'DIÁRIO FECHADO':s.timeframe}`,`⭐ Score de confluência: <b>${s.score}/100</b>`,`🏦 ${escape(s.source||'BINANCE')}${tokenized} · ${s.vehicle} ${s.leverage}`,funding,`🌐 ${escape(Core.rankingLabel(s))}`,`🟦 Entrada: <b>US$ ${money(s.entry)}</b>`,entryLimit,`🛑 Stop: <b>US$ ${money(s.stop)}</b>`,`🎯 TP 2R: <b>US$ ${money(s.tp2)}</b> · TP 3R: <b>US$ ${money(s.tp3)}</b>`,`📊 ${escape(s.trigger)}`,'' ].filter(Boolean));});
  lines.push('⚠️ <i>Sinal analítico; confirme o contexto. Se o preço estiver acima do limite de entrada, aguarde reteste — não persiga o movimento.</i>');
  return lines.join('\n').replaceAll(' · SHORT</b>', ' · 🟥 SHORT</b>').replaceAll(' · LONG</b>', ' · 🟩 LONG</b>');
}
function resampleHourly(candles,hours){const buckets=new Map();for(const candle of candles){const time=Math.floor(candle.time/(hours*3600000))*hours*3600000,old=buckets.get(time);buckets.set(time,old?{...old,high:Math.max(old.high,candle.high),low:Math.min(old.low,candle.low),close:candle.close,volume:old.volume+candle.volume,takerBuyVolume:old.takerBuyVolume==null||candle.takerBuyVolume==null?null:old.takerBuyVolume+candle.takerBuyVolume}:{...candle,time});}return [...buckets.values()];}
function latestRsi(candles){const value=Core.rsi(candles.map(candle=>candle.close),14).at(-1);return Number.isFinite(value)?value:null;}
async function oversoldWatchlist(read,config){const universe=await Core.marketUniverse(read,{...config,assetLimit:Math.min(400,Number(process.env.OVERSOLD_LIMIT||400)),minVolume:0,minScore:0}),clock=await read(`${Core.SOURCES.spot}/time`),asOf=Number(clock.serverTime)||Date.now(),assets=universe.assets.filter(asset=>!asset.tokenized&&asset.assetClass!=='TRADFI_TOKENIZED'&&Number(asset.rank)>0&&Number(asset.rank)<=400),matches=[],workers=Math.min(4,assets.length),order=['8h','4h','2h','1h','1d'];let next=0;async function worker(){while(next<assets.length){const asset=assets[next++];try{const series=await Core.fetchSeries(read,asset.exchangeSymbol||asset.symbol,asOf,Core.sourceForAsset(asset)),daily=series['1d'],hourly=series['1h'];if(daily.length<30||hourly.length<30)continue;const values={'1d':latestRsi(daily),'8h':latestRsi(resampleHourly(hourly,8)),'4h':latestRsi(series['4h']),'2h':latestRsi(series['2h']),'1h':latestRsi(hourly)},firstKey=order.find(key=>values[key]!=null&&values[key]<=30),context=Core.rsiOversoldWatchCriteria(daily,hourly,values,30),oversold=context.oversoldTimeframes;if(!firstKey||!context.qualified)continue;matches.push({asset,values,firstKey,context,oversold});}catch{}}}await Promise.all(Array.from({length:workers},worker));return matches.sort((a,b)=>(Number(b.asset.marketCap)||0)-(Number(a.asset.marketCap)||0)||a.asset.rank-b.asset.rank||a.asset.symbol.localeCompare(b.asset.symbol));}
function watchlistMessages(rows){const money=value=>Number(value||0).toLocaleString('pt-BR',{maximumFractionDigits:0}),escape=value=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'),chunks=[];for(let index=0;index<rows.length;index+=4){const batch=rows.slice(index,index+4),lines=[`🔎 <b>SENTINEL TRADE · RSI COM CONFLUÊNCIA</b>`,index?'Continuação em capitalização decrescente.':'<b>Filtro estrito:</b> top 400 · suporte forte · potencial de repique · comprador mais forte · RSI ≤ 30 em 2+ tempos · capitalização decrescente.',''];batch.forEach(({asset,values,context,firstKey,oversold},offset)=>{const rsiLine=['1d','8h','4h','2h','1h'].map(key=>`${key==='1d'?'Diário':key.toUpperCase()} ${values[key]?.toFixed(1)??'—'}${oversold.includes(key)?' 🔻':''}`).join(' · ');lines.push('━━━━━━━━━━━━━━━━━━━━',`<b>🟢 ${index+offset+1}) ${escape(asset.symbol.replace('USDT',''))}/USDT</b> · maior sobrevenda: <b>${firstKey.toUpperCase()}</b>`,`<b>RSI:</b> ${rsiLine}`,`<b>✅ Confluências:</b> suporte forte · repique comprador · pressão compradora`,`🌐 ${escape(Core.rankingLabel(asset))} · cap. ${asset.marketCap?`US$ ${money(asset.marketCap)}`:'não confirmada'}`,`📍 <b>Suporte:</b> ${escape(context.detail)}`,`⚖️ <b>Pressão:</b> Comprador mais forte (${context.pressure.ratio.toFixed(2)}×)`,'');});lines.push('━━━━━━━━━━━━━━━━━━━━','<i>Lista analítica, não é sinal de entrada. Confirme o gráfico, liquidez e candle de reação.</i>');chunks.push(lines.join('\n'));}return chunks;}
async function sendTelegram(text) {
  const response=await fetch(`${TELEGRAM}/sendMessage`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({chat_id:CHAT_ID,text,parse_mode:'HTML',disable_web_page_preview:true}),signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw new Error(`Telegram respondeu HTTP ${response.status}`);
  const payload=await response.json();if(!payload.ok)throw new Error(payload.description||'Telegram recusou a mensagem.');
}
async function discoverChats() {
  const payload=await getJson(`${TELEGRAM}/getUpdates?allowed_updates=${encodeURIComponent('["message"]')}`);
  const chats=[...new Map((payload.result||[]).map(u=>u.message?.chat).filter(c=>c&&['group','supergroup'].includes(c.type)).map(c=>[c.id,c])).values()];
  await sendTelegram(chats.length?chats.map(c=>`chat_id: <code>${c.id}</code>`).join('\n'):'Nenhum grupo encontrado; envie /start no grupo e repita.');
}
async function loadState(){try{return JSON.parse(await readFile(stateFile,'utf8'));}catch(error){if(error.code==='ENOENT')return {};throw new Error('Histórico de alertas inválido; execução interrompida para evitar duplicação.');}}
async function saveState(state){await writeFile(stateFile,JSON.stringify(state,null,2)+'\n');}
export async function main(dependencies={}) {
  const read=dependencies.getJson||getJson,send=dependencies.send||sendTelegram,load=dependencies.loadState||loadState,save=dependencies.saveState||saveState;
  if(!dependencies.send&&(!process.env.TELEGRAM_BOT_TOKEN||!CHAT_ID))throw new Error('Segredos TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID não configurados.');
  if(DISCOVER_CHAT){await discoverChats();return;}
  const config=Core.settings({minScore:Number(process.env.MIN_SCORE||90),strategy:process.env.SCANNER_STRATEGY||'both',minVolume:Number(process.env.MIN_VOLUME||1000000),assetLimit:Math.min(700,Number(process.env.ASSET_LIMIT||700)),enforceRiskPolicy:true});
  const result=await (dependencies.scan||Core.scanMarket)(read,config), state=await load(), now=Date.now(), sent=state.sent||{};
  const gapMinutes=state.lastScanAt?Math.round((now-state.lastScanAt)/60000):null;
  const incomplete=result.failures?.length||result.warnings?.some(w=>/HTTP (403|429)|indisponível|contingência/i.test(w));
  if(!dependencies.send&&(incomplete||gapMinutes>90)&&now-Number(state.lastHealthNoticeAt||0)>6*60*60*1000){
    await send(`⚠️ <b>SENTINEL · COBERTURA OPERACIONAL</b>\n${gapMinutes>90?`Intervalo desde a última consulta: ${gapMinutes} minutos.\n`:''}${incomplete?'Algumas fontes falharam ou exigiram contingência; confira o diagnóstico da execução.':''}\nO agendamento do GitHub pode atrasar. Ausência de alerta durante a lacuna não confirma ausência de oportunidade.`);
    state.lastHealthNoticeAt=now;
  }
  state.lastScanAt=now;
  state.sent=sent;
  for(const [symbol,item] of Object.entries(sent))if(now-item.at>7*86400000)delete sent[symbol];
  const fresh=result.signals.filter(s=>FORCE_ALERT||Core.isFresh(s,sent[s.symbol],now));
  // Small batches remain below Telegram's message limit and persist after each successful delivery.
  for(let i=0;i<fresh.length;i+=3){const batch=fresh.slice(i,i+3);await send(messageFor(batch));batch.forEach(s=>{sent[s.symbol]={at:now,entry:s.entry,candleTime:s.candleTime,score:s.score,strategy:s.strategy};});await save(state);}
  if(DELIVERY_DIAGNOSTICS&&!fresh.length&&result.signals.length&&now-Number(state.lastDeliveryNoticeAt||0)>6*60*60*1000){const names=result.signals.slice(0,8).map(s=>s.symbol.replace('USDT','')).join(', ');await send(`⚠️ <b>SENTINEL TRADE · SINAIS NÃO REENVIADOS</b>\nO scanner encontrou ${result.signals.length} setup(s), mas nenhum foi enviado nesta execução porque já constava no histórico de alertas. Ativos: ${names}.`);state.lastDeliveryNoticeAt=now;}
  const watchlistWindow=6*60*60*1000;
  const shouldSendWatchlist=FORCE_ALERT||(SEND_OVERSOLD_WATCHLIST&&!fresh.length&&(state.lastOversoldWatchlistVersion!==OVERSOLD_WATCHLIST_VERSION||now-Number(state.lastOversoldWatchlistAt||0)>watchlistWindow));
  if(shouldSendWatchlist){const watchlist=await oversoldWatchlist(read,config);const messages=watchlistMessages(watchlist);if(messages.length)for(const message of messages)await send(message);else await send('🔎 <b>SENTINEL TRADE · RSI COM CONFLUÊNCIA</b>\nNenhum ativo do top 400 reuniu suporte forte, potencial de repique, pressão compradora e RSI ≤ 30 em dois ou mais tempos nesta consulta.');state.lastOversoldWatchlistAt=now;state.lastOversoldWatchlistVersion=OVERSOLD_WATCHLIST_VERSION;}
  await save(state);
  const summary={engineVersion:Core.VERSION,config,strategies:Core.STRATEGIES,universe:result.assets,rankingMode:result.mode,marketRegime:result.marketRegime,found:result.signals.length,sent:fresh.length,failures:result.failures,warnings:result.warnings,symbols:fresh.map(s=>s.symbol)};
  console.log(JSON.stringify(summary));return summary;
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(error=>{console.error(error.message);process.exitCode=1;});
