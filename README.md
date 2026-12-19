# Sentinel Trade — painel e Telegram alinhados

O painel local e o scanner Telegram executam `sentinel-core.js`, com os mesmos indicadores, fontes, score e condições de entrada. Entre os setups disponíveis está o experimental **Double Oversold Bounce · 2H**. Ele apenas sinaliza uma oportunidade técnica: não envia ordens e exige validação humana.

## Abrir o painel

Execute `iniciar-painel.bat` ou `npm start` e abra http://127.0.0.1:4173. Node.js 20 ou superior; nenhuma dependência npm precisa ser instalada.

O diário e as preferências continuam no navegador. O dashboard opera como scanner e simulador público e oferece, opcionalmente, duas conexões **Bybit somente leitura** (Brasil e Internacional/Global), sempre separadas. As chaves não são enviadas para Telegram nem usadas para criar ordens, saques ou transferências.

## Padrão comum

- Score mínimo **90**, com opções **85** e **100**. Score mede confluência técnica, não probabilidade estatística de acerto.
- Top **1.000 por capitalização em cada fonte**, os setups selecionados e volume mínimo de **US$ 1 milhão** nas últimas 24h, somando os pares spot **USDT + USDC do ativo na mesma corretora**.
- CoinGecko e CoinMarketCap selecionam o universo por capitalização: união dos top N de cada fonte, sem duplicar o mesmo par. A união pode exceder N; somente pares spot USDT ou USDC negociáveis na Binance, OKX, Bybit ou KuCoin e com o volume mínimo são analisados. BTC/ETH continuam excluídos.
- CoinMarketCap usa a API pública oficial sem chave. O painel acessa pelo servidor local, pois a fonte não libera acesso direto do navegador. Cada sinal informa fonte e posição no ranking; símbolo duplicado dentro de uma fonte é ignorado nessa fonte para evitar atribuição ambígua.
- Se um ranking falhar, o outro mantém a busca com aviso de cobertura parcial. Se ambos falharem, a consulta é interrompida com erro explícito; não escolhe ativos por volume fora dos rankings. Estar no ranking não acrescenta pontos nem substitui a confirmação técnica.
- Candles fechados nativos de 1W, 1D, 4H, 2H e 1H: prioridade exata **Bybit → OKX → Binance → KuCoin**, com USDT antes de USDC. Não troca a fonte por falha de consulta ou volume baixo. Todos os tempos do ativo usam a mesma corretora, com volume de elegibilidade somado de USDT + USDC na corretora; preço e candles vêm de um único par, o de maior volume. O horário da Binance fixa o instante de corte da consulta.
- A cobertura automática continua sendo o universo cripto por capitalização e pares spot USDT/USDC. Contratos TradFi/RWA, commodities, índices e ações da Bybit exigem um adaptador próprio de contrato, sessões e risco; portanto não são misturados silenciosamente ao scanner cripto.
- O cabeçalho mostra o **Fear & Greed Index** de cripto, da Alternative.me. É contexto diário de mercado, atualizado no painel a cada cinco minutos e não é um gatilho nem bloqueio de sinal.
- Confirmação alinhada e crescente em 1D/4H/2H, com 1H alinhado e momentum positivo; contexto semanal sem euforia.
- Padrão comprador no gatilho: Engolfo de alta, Martelo comprador ou Rompimento de máxima (`pattern.bullish`).
- Controle de entrada esticada, stop abaixo dos três candles anteriores com margem ATR, risco máximo 8%, alvo 2R de ao menos 3%, resistência distante ao menos 2R e alvo adicional 3R.
- Um sinal por ativo, maior score; em empate, tendência e pullback confirmado têm prioridade. Até vinte sinais por consulta.
- Referência da restauração: pedido original em 07/10/2026 às 10h35 (Brasília); versão anterior registrada em 05/10/2026, commit `effcb067fb9c0129283cdb2262778d2325aa2ed8` do repositório Telegram. Os critérios técnicos de stop/TP retornaram à configuração anterior (8% de risco máximo, TP 2R mínimo de 3%); a interface, fontes atuais, limite de 20, deduplicação e bloqueios de sinal vencido foram preservados.
- Binance Futures é consultada pelos dois canais apenas para sugerir veículo/alavancagem até 3×. Se não qualificar ou estiver indisponível, preserva o setup SPOT já confirmado. Não executa ordens.
- Erros por ativo e consultas parciais são reportados. Falha em todas as consultas não é tratada como ausência legítima de sinais.

### Double Oversold Bounce · 2H

Setup experimental de reversão em sobrevenda. Só fica elegível quando todos os itens abaixo ocorrem em candles fechados:

- diário acima da EMA 80 ou em tendência ascendente;
- Stoch RSI do 2H em `≤ 5`;
- RSI 14 em `≤ 30` simultaneamente no 1H, 2H e 4H;
- candle comprador de 2H com pavio inferior de pelo menos 35% da amplitude, junto de EMA 22/80 ou suporte estático a até 2% do fechamento;
- ao menos 3% de espaço técnico até a próxima resistência.

Os níveis informativos são **stop de 4%** e **alvo de 8%** (R:R 2:1). O filtro de espaço técnico não prevê preço nem garante probabilidade: ele apenas evita alertas sem margem gráfica mínima para uma alta de 3%. O alerta continua como `EXPERIMENTAL · CONFIRME O GRÁFICO`; a execução, tamanho e alavancagem são decisões manuais.

### 1-2-3 · tendência + rompimento · 2H

Setup de continuação/reversão confirmada, disponível no scanner, no Telegram e no simulador. O sinal só é emitido após o fechamento do candle de rompimento:

- **Long:** mínima do candle 2 abaixo da mínima do candle 1; mínima do candle 3 acima da do candle 2; fechamento posterior acima da máxima do candle 3.
- **Short:** a estrutura inversa, com máxima do candle 2 acima da do candle 1, máxima do candle 3 abaixo da do candle 2 e fechamento posterior abaixo da mínima do candle 3.
- Em ambos os lados, o preço precisa estar do lado correto das EMAs **8 e 80** no 2H, e as duas médias precisam inclinar na mesma direção nos cinco candles anteriores.
- A entrada técnica é o rompimento da extrema do candle 3; o stop fica na extrema oposta do próprio candle 3; TP 2R e TP 3R são calculados pelo risco técnico.

O relatório dedicado também registra extensões de +2%, +4%, +6% e +8% atingidas antes do stop técnico original. Isso informa a frequência dos movimentos para orientar uma futura regra de stop móvel; não presume uma regra de trailing inexistente.

## Telegram

O workflow existente continua no repositório `sentinel-trade-telegram`, com sua programação preservada. Secrets necessários: `TELEGRAM_BOT_TOKEN` e `TELEGRAM_CHAT_ID`.

O score padrão é 90. O workflow manual permite selecionar 85, 90 ou 100; a variável de repositório `MIN_SCORE=100` configura o padrão da execução agendada. As escolhas locais do painel não alteram a variável do GitHub: use a mesma configuração nos dois para comparar os resultados.

Os alertas de navegador e Telegram usam a mesma regra de novidade: candle já notificado não é reenviado; para um novo candle, janela de 12h ou variação de entrada de pelo menos 1,5%. O histórico de envio é próprio de cada canal. Telegram não tem acesso às operações registradas no navegador; apenas o painel oculta ativos já em acompanhamento local. `force_alert` é uma exceção manual para teste e não deve ser ativado em comparações de deduplicação.

Mesmo motor e mesmas configurações produzem os mesmos setups **para os mesmos dados**. Consultas em horários diferentes, falhas temporárias de fonte ou históricos de notificações diferentes podem mudar quais alertas efetivamente aparecem.

## Backtest

Todos os setups históricos existentes, inclusive os experimentais EMA/RSI, 1-2-3, rompimentos 30/60 e retestes com stop/alvo fixos, ficam em `sentinel-backtest.js`. O Double Oversold Bounce usa entrada no fechamento do candle de confirmação no estudo dedicado; os demais simuladores usam a abertura posterior quando a metodologia exigir confirmação fechada. O histórico só consulta candles macro que já fecharam no instante do sinal.

Pode executar o mesmo motor no Node, sem enviar Telegram:

```text
node backtest-cli.mjs SOLUSDT 2026-09-01 2026-09-29 trend 2h 90 resultado.json
```

Substitua `trend` pelo ID de qualquer setup histórico existente para simulá-lo. As variantes de stop/alvo fixo preservam os seus percentuais; não são convertidas artificialmente em 2R.

Simulações não incluem taxas, spread, slippage, funding, impostos ou liquidação real. Resultados históricos não garantem resultados futuros.

## Verificar

```text
npm run check
npm test
```

Os testes cobrem paridade navegador/Node, padrões compradores, score 90/100, volume do par, confirmação multi-tempo, risco, candles fechados, deduplicação, falhas de fontes e persistência de envio. Não enviam mensagens reais.

O motor e o backtest são distribuídos com conteúdo idêntico nos repositórios do painel e Telegram. Alterações nesses módulos devem ser publicadas e verificadas nos dois; o campo `engineVersion` identifica a versão em uso.

Referências: [ranking público CoinMarketCap](https://coinmarketcap.com/api/documentation/pro-api-reference/keyless-public-api), [Binance Spot API](https://developers.binance.com/docs/binance-spot-api-docs), [OKX Market Data](https://www.okx.com/docs-v5/en/), [Bybit V5 Market Data](https://bybit-exchange.github.io/docs/v5/market/kline), [KuCoin Market Data](https://www.kucoin.com/docs-new/rest/spot-trading/market-data/get-klines).


## Atualização de 07/12/2026

O scanner avalia cada ativo pelos critérios do próprio setup. O veto global baseado na EMA 22, RSI e MACD do BTC foi removido de todas as regras, no dashboard e no Telegram. Score, confirmação do ativo, risco e deduplicação permanecem aplicados.

### Volume combinado USDT + USDC — 07/12/2026

O filtro de volume soma o giro de 24h dos pares spot USDT e USDC do mesmo ativo dentro da mesma corretora. Não soma volumes entre corretoras, nem entre spot e futuros. Para preço, candles e entrada, usa somente o par com maior volume dessa corretora. O retorno do motor preserva o volume individual do par e os componentes da soma. Exemplo: SYRUP/USDT 723.369,54 + SYRUP/USDC 348.842,50 = 1.072.212,04, suficiente para o filtro de 1 milhão; os demais critérios continuam obrigatórios.

O seletor de volume de 24h oferece mínimos de US$ 700 mil, 800 mil, 900 mil, 1 milhão (padrão), 2 milhões, 3 milhões e 5 milhões. Todos usam a soma spot USDT + USDC da corretora selecionada. A escolha do painel não altera a configuração agendada do Telegram.

## Reversão local e contingência — 19/12/2026

Novo setup experimental LONG local-reversal em 1H/2H/4H: no próprio gatilho, RSI tocou 45 ou menos nos 12 candles anteriores, EMA 8 cruzou acima da EMA 22 nos últimos seis, EMA 8 ascendente e preço acima da EMA 22; fechamento comprador acima da máxima anterior; RSI atual 45–70 e volume relativo mínimo 1,2. Stop abaixo das mínimas de quatro candles com margem 0,12 ATR, risco até 8%, TP 2R mínimo 3%, sem resistência antes de 2R, limite de entrada preservando 1,7R. Não exige Diário/Semanal ou BTC. Usa alerta experimental e veículo SPOT. Score é confluência, não probabilidade validada. Não foi apresentado como estratégia com desempenho comprovado.

Contingência de candles: tenta mercados elegíveis do mesmo ativo na ordem Bybit, OKX, Binance, KuCoin após erro de consulta ou ausência de 80 candles em todos os gatilhos. Troca integralmente preço, par, volume e candles para a nova fonte; rejeição técnica não provoca troca para procurar um sinal. OKX usa fila compartilhada com espaçamento e backoff para HTTP 429. O diagnóstico registra cada troca e as falhas finais.

Telegram registra lastScanAt e avisa cobertura parcial ou lacuna superior a 90 minutos, limitado a um aviso a cada seis horas. O cron do GitHub permanece sem garantia de pontualidade; corrigir a frequência real exige um agendador externo ou serviço contínuo. A alteração do workflow dispara uma consulta imediata usando as regras novas.
