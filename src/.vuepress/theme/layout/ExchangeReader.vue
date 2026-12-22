<template>
  <PredictionMarket v-if="editor" />
  <section v-else class="supporter-page lab exchange" :class="{ dashboard:home, archive:replayTarget }" aria-label="Cylinder Exchange">
    <header class="reader-head deco">
      <div class="masthead">
        <div class="edition">
          <span v-if="home" class="brand">Civ Battle Royale</span>
          <span v-else>{{ trading || replayTarget ? 'Season 5' : state.season ? 'Season ' + state.season : 'Civ Battle Royale' }}</span>
          <span v-if="home">{{ homeEdition }}</span>
          <span v-else-if="trading">Replay</span>
          <span v-else-if="round || state.current">Episode {{ (round || state.current).target }} {{ results ? 'results' : 'picks' }}</span>
          <span v-else-if="state.season">{{ tab }}</span>
        </div>
        <h1>Cylinder <span>Exchange</span></h1>
        <div class="status" role="status">
          <span v-if="home">{{ homeStatus }}</span>
          <span v-else-if="trading">Free picks and optional play-credit trades</span>
          <template v-else-if="results && round?.results">
            <span class="context">Picks from Episode {{ round.episode }}</span>
            <span v-if="!count">No picks</span>
            <span v-else-if="voids === count">All picks void</span>
            <template v-else>
              <span :class="{score: correct}"><ExchangeCheck v-if="correct" />{{ correct }} correct</span>
              <span v-if="voids">{{ voids }} void</span>
            </template>
            <span v-if="profit != null" :class="{score:profit > 0}">{{ signedCredits(profit) }}</span>
          </template>
          <span v-else-if="weeklyReplay">Four free picks. Trade play credits on any question.</span>
          <span v-else-if="replayTarget">Replay the final weeks. Pick for free or trade with play credits.</span>
          <span v-else-if="results">{{ round ? 'Checking results' : state.current ? 'Awaiting release' : 'No results yet' }}</span>
          <template v-else-if="round">
            <span>{{ round.open ? (state.trading ? 'Pick Yes or No for free. Trade with play credits if you like.' : 'Pick any question for free.') : 'Markets locked' }}</span>
          </template>
          <span v-else>Free predictions</span>
        </div>
      </div>
      <button v-if="trading || (!home && state.trading)" type="button" class="wallet" aria-haspopup="dialog" @click="openWallet"
        :aria-label="balance === '—' ? 'Open Wallet' : 'Open Wallet, ' + balance + ' play credits available'">
        <span class="wallet-label"><ExchangeCoin /> Wallet <ReaderIcon name="right" :size="16" /></span>
        <span class="amount"><strong>{{ balance }}</strong> <span><span class="available">available </span>credits</span></span>
      </button>
      <div v-else-if="home && week.profile" class="header-reader">
        <router-link :to="profilePath" aria-label="My reader profile">
          <FavoriteCivIcon :civ="week.profile.favorite"><ReaderIcon name="profile" :size="25" /></FavoriteCivIcon>
          <span class="reader-name"><small>Reader profile</small><b>{{ week.profile.name }}</b></span><ReaderIcon name="right" :size="16" />
        </router-link>
      </div>
    </header>
    <div class="navigation lab-line">
      <ExchangeNav :key="home ? 'home' : 'detail'" :section="tab" :six="!home && !trading && !replayTarget && state.season === 6" :stage="home ? week.stage : undefined" :rankings="home ? week.rankings.to : undefined" :hide-profile="!!(home && week.profile)" />
      <div class="lab-actions">
        <router-link v-if="home" class="six-link" :to="{path:route.path,query:{season:'6'}}">Season 6 <ReaderIcon name="right" :size="14"/></router-link>
        <button v-if="trading" class="help" aria-haspopup="dialog" aria-label="Settings" title="Settings" @click="market?.showSettings()">
          <ReaderIcon name="settings" :size="18" /><span>Settings</span>
        </button>
        <button class="help" aria-haspopup="dialog" :aria-label="trading ? 'How to trade' : 'How to play'" :title="trading ? 'How to trade' : 'How to play'"
          @click="trading ? market?.showHelp() : help = true">
          <ReaderIcon name="info" :size="18" /><span>{{ trading ? 'How to trade' : 'How to play' }}</span>
        </button>
      </div>
    </div>
    <div v-if="!home" class="market-selector lab-line">
      <label>
        <select aria-label="Market season" :disabled="saving" :value="frontReplay ? 'Fronts' : activeReplay ? 'Active' : mapReplay ? 'Map' : endgameReplay ? 'Endgame' : weeklyReplay ? 'Weekly' : replayTarget ? 'Archive' : trading ? 'Trading' : 'Markets'" @change="changeSeason($event.target.value)">
          <option value="Markets">{{ !replayTarget && state.season ? 'Season ' + state.season : 'Scheduled markets' }}</option>
          <option value="Fronts">Season 5, Map contests</option>
          <option value="Active">Season 5, Map replay</option>
          <option v-if="mapReplay && !activeReplay && !frontReplay" value="Map">Season 5, Prior map picks</option>
          <option value="Weekly">Season 5, Weekly</option>
          <option value="Endgame">Season 5, Endgame</option>
          <option value="Archive">Season 5, Original</option>
          <option value="Trading">Season 5, Classic replay</option>
        </select>
      </label>
      <template v-if="replayTarget">
        <div v-if="weeklyReplay" class="week-picker full-season" role="group" aria-label="Weekly replay">
          <button :disabled="saving || replayTarget === (endgameReplay ? firstEndgame : firstReplay)" aria-label="Previous episode"
            @click="selectReplay(replayTarget-1)"><ReaderIcon name="left" :size="18"/></button>
          <select aria-label="Replay episode" :disabled="saving" :value="replayTarget"
            @change="selectReplay(Number($event.target.value))">
            <optgroup v-for="block in replayGroups" :key="block.label" :label="block.label">
              <option v-for="episode in block.episodes" :key="episode" :value="episode">Episode {{ episode }}</option>
            </optgroup>
          </select>
          <button :disabled="saving || replayTarget === lastReplay" aria-label="Next episode"
            @click="selectReplay(replayTarget+1)"><ReaderIcon name="right" :size="18"/></button>
        </div>
        <div v-else class="week-picker" role="group" aria-label="Replay episode">
          <span>Episode</span>
          <button v-for="n in finalWeeks" :key="n" :aria-label="'Episode '+n" :aria-pressed="n === replayTarget"
            :disabled="saving" @click="selectReplay(n)">{{ n }}</button>
        </div>
        <button v-if="round" class="replay-action" :class="{primary:!results}" :disabled="saving || offline"
          @click="finishReplay">{{ results ? 'Replay episode' : 'Reveal results' }}
          <ReaderIcon :name="results ? 'history' : 'eye'" :size="17" />
        </button>
      </template>
      <template v-else-if="!trading && !results && round?.open">
        <span v-if="!offline && (count || saving)" role="status" class="save-state">
          <ExchangeCheck v-if="count && !saving" />{{ saving ? 'Saving…' : count === 1 ? '1 free pick saved' : count + ' free picks saved' }}
        </span>
        <span class="closing-time"><ReaderIcon name="clock" :size="17" /> {{ state.trading ? 'Pick or trade by' : 'Pick by' }} {{ lastMinute }} UTC</span>
        <button v-if="state.previous" @click="showLatest">Episode {{ state.previous.target }} results <ReaderIcon name="next" /></button>
      </template>
    </div>
    <ExchangeHome v-if="home" :week="week" :season="season" :reader="reader" :save="saveWeek"
      :saving="saving || busy" :error="voteError || error" @pick="save" :loading="loading" :offline="offline" :help="help"
      @dismiss="help = false" @reveal="reveal" @retry="retry(); resume()" />
    <PredictionMarket v-else-if="trading" ref="market" embedded v-model:demo="demo"
      v-model:wallet-requested="walletRequested" @balance-change="readBalance" />
    <template v-else>
      <p v-if="error" role="alert">{{ error }}</p>
      <p v-if="state.tradingUnavailable" role="status" class="lab-notice">
        The credit wallet is temporarily unavailable. {{ round?.open ? 'You can still make free picks.' : 'Your picks are saved separately.' }}
      </p>
      <div v-if="results && rounds.length > 1" class="history-bar">
        <label>
          <ReaderIcon name="history" :size="18" />
          <select aria-label="Results episode" :value="round.key" @change="selectRound($event.target.value)">
            <option v-for="entry in rounds" :key="entry.key" :value="entry.key">Episode {{ entry.target }} results</option>
          </select>
        </label>
        <button v-if="state.current?.open" @click="tab = 'Markets'">
          Episode {{ state.current.target }} picks <ReaderIcon name="next" />
        </button>
      </div>
      <div v-if="!round || (results && !round.results)" class="gate" role="status">
        <template v-if="loading">Checking episode releases…</template>
        <ExchangeEmpty v-else-if="results && round" icon="flag" :title="'Episode ' + round.target + ' is out'">
          Results will appear here as soon as they’ve been checked.
        </ExchangeEmpty>
        <ExchangeEmpty v-else-if="results && state.current" icon="horus" :title="'Waiting for Episode ' + state.current.target"
          action="Return to markets" @action="tab = 'Markets'">
          Results will appear here when the episode is released.
        </ExchangeEmpty>
        <ExchangeEmpty v-else-if="!offline" icon="compass" :title="results ? 'No results yet' : 'No open markets'">
          {{ results ? 'Check back when the next episode comes out.' : 'New questions will appear here when the next episode is released.' }}
        </ExchangeEmpty>
      </div>
      <template v-else>
        <RevisedWeeks v-if="activeReplay || frontReplay" :key="replayFormat + replayTarget" :fronts="frontReplay" :weeks="state.revisedWeeks" :round="round"
          :target="replayTarget" :saving="saving" @select="selectReplay($event)" />
        <div v-else-if="mapReplay" class="map-weeks week-picker" role="group" aria-label="Episodes reviewed on the map">
          <span>Map checks</span>
          <button v-for="n in [11,27,29,33]" :key="n" :aria-label="'Open Episode ' + n"
            :aria-pressed="n === replayTarget" :disabled="saving" @click="selectReplay(n)">{{ n }}</button>
        </div>
        <div v-if="weeklyReplay" class="round-caption lab-line">
          <h2>{{ results ? 'Episode ' + round.target + ' results' : endgameReplay ? 'Endgame picks' : 'This week’s picks' }}</h2>
          <span v-if="results" role="status">{{ round.results.filter(r => r.outcome !== 'Void').length }} of {{ round.markets.length }} settled, {{ replayTally(false) }}</span>
          <span v-else class="weekly-progress" role="status">
            Based on Episode {{ round.episode }}, {{ saving ? 'Saving…' : count + ' of ' + round.markets.length + ' picked' }}
            <i v-for="item in round.markets" :key="item.number" aria-hidden="true" :class="{filled:picks[item.number]}"></i>
          </span>
        </div>
        <div v-else-if="replayTarget" class="round-caption lab-line">
          <h2>{{ results ? 'Episode ' + round.target + ', Automated results' : 'Questions from Episode ' + round.episode }}</h2>
          <span v-if="results">{{ replayTally(false) }}</span>
          <span v-else-if="count" role="status">{{ count }} free {{ count === 1 ? 'pick' : 'picks' }} saved</span>
          <span v-else>Original questions, {{ round.markets.filter(m => !m.experiment).length }}</span>
        </div>
        <div v-else-if="!results && !round.open" class="deadline">
          <span v-if="state.current"><ExchangeGlyph name="horus" />Results appear when Episode {{ round.target }} is released.</span>
          <span v-else>Episode {{ round.target }} is out. Your picks are final.</span>
          <button v-if="state.previous" @click="showLatest">Episode {{ state.previous.target }} results <ReaderIcon name="next" /></button>
        </div>
        <div v-else-if="results && state.current?.open && rounds.length === 1" class="deadline">
          <span><ReaderIcon name="clock" :size="17" />Episode {{ state.current.target }} picks are open</span>
          <button @click="tab = 'Markets'">{{ Object.keys(state.current.picks).length ? 'Review picks' : 'Make your picks' }} <ReaderIcon name="next" /></button>
        </div>
        <div class="market-list" :class="{quartet: round.markets.length === 4 && round.markets.every(m => m.weekly)}">
          <template v-for="(item,index) in round.markets" :key="round.key + '-' + item.number">
          <div v-if="item.experiment && !round.markets[index-1]?.experiment" class="round-caption stats-caption lab-line">
            <div>
              <h2>Closing stats experiment</h2>
              <span>Separate test using close matchups from Episode {{ round.episode }}.</span>
            </div>
            <span v-if="results">{{ replayTally(true) }}</span>
          </div>
          <article class="market" :data-kind="item.weekly?.kind" :class="{experimental:item.experiment,
            wide:replayTarget && index % 2 === 0 && !item.experiment && round.markets[index+1]?.experiment}" :aria-labelledby="'question-'+item.number">
            <div class="market-body">
              <div class="topic-line">
                <div class="topic supporter-eyebrow">
                  <span v-if="replayTarget && icons(item).length" class="match-icons" aria-hidden="true">
                    <FavoriteCivIcon v-for="name in icons(item)" :key="name" :civ="name" />
                  </span>
                  <span v-else class="symbol" aria-hidden="true">{{ item.number }}</span>
                  {{ item.weekly ? weeklyTitles[item.weekly.kind] : replayTarget ? replayTitle(item) : item.topic }}
                </div>
                <span v-if="item.weekly && !results && picks[item.number]" class="picked"><ExchangeCheck /> {{ picks[item.number] }}</span>
                <span v-else-if="!frontReplay && !results && round.previousQuestions?.[item.number]" class="revised">Updated</span>
                <div v-else-if="item.experiment && !results" class="citations">
                  <a :href="'/community-tile-map/?turn='+item.openingTurn">Turn {{ item.openingTurn }}<ReaderIcon name="outside" :size="14" /></a>
                </div>
                <div v-else-if="!item.weekly && !results" class="citations">
                  <a v-for="cite in item.scenes" :key="cite.url" :href="cite.url" :aria-label="'Episode '+round.episode+', scene '+cite.scene" :title="cite.title">
                    Scene {{ cite.scene }}<ReaderIcon name="outside" :size="14" /></a>
                </div>
                <span v-else-if="results" class="verdict"><span v-if="!item.weekly">Result</span> <strong class="outcome" :class="round.results[index].outcome">{{ round.results[index].outcome }}</strong></span>
              </div>
              <div class="question-copy">
                <h2 :id="'question-'+item.number">{{ item.question }}</h2>
                <template v-if="item.weekly">
                  <WeeklyScores v-if="item.weekly.matchup && !results" :matchup="item.weekly.matchup" :episode="round.episode" />
                  <p v-else class="opening"><b v-if="results">Ep. {{ round.episode }}</b>{{ marketEvidence(item.weekly.reading) }}</p>
                  <div v-if="!results" class="weekly-sources">
                    <a v-if="state.season === 5" :href="'/community-tile-map/?turn='+item.weekly.openingTurn">
                      Turn {{ item.weekly.openingTurn }} <ReaderIcon name="outside" :size="13"/>
                    </a>
                    <span v-else>Turn {{ item.weekly.openingTurn }}</span>
                    <a v-for="cite in uniqueScenes(item)" :key="cite.url" :href="cite.url"
                      :aria-label="'Episode '+round.episode+', scene '+cite.scene" :title="cite.title">
                      Scene {{ cite.scene }} <ReaderIcon name="outside" :size="13"/>
                    </a>
                  </div>
                </template>
                <p v-else-if="item.experiment" class="opening"><b>Turn {{ item.openingTurn }}</b> {{ marketEvidence(item.reading) }}</p>
                <p v-else-if="!results && item.scenes?.[0]?.quote" class="opening">
                  <b>Ep. {{ round.episode }}</b> “{{ item.scenes[0].quote }}”
                </p>
              </div>
              <template v-if="results">
                <div>
                  <div class="comparison">
                    <span v-if="picks[item.number]">Your pick <b>{{ picks[item.number] }}</b></span>
                    <span v-else>No pick</span>
                    <span v-if="round.results[index].outcome === 'Void'">Doesn’t count</span>
                    <span v-else-if="round.results[index].outcome === picks[item.number]" class="correct"><ExchangeCheck />Correct</span>
                    <span v-else-if="picks[item.number]">Incorrect</span>
                  </div>
                  <div v-if="item.trade?.traded" class="settlement">
                    <ExchangeCoin />
                    <span v-if="item.trade.payout !== null">{{ round.results[index].outcome === 'Void' ? 'Refund' : 'Payout' }}, {{ item.trade.payout }} credits</span>
                    <span v-else>Sold before close</span>
                    <b :class="{correct:item.trade.net > 0}">{{ signedCredits(item.trade.net) }} net</b>
                  </div>
                </div>
                <div>
                  <WeeklyScores v-if="round.results[index].matchup" :matchup="round.results[index].matchup" :episode="round.target" />
                  <p v-else class="reason">{{ marketEvidence(round.results[index].reason) }}</p>
                  <ReplayFinish v-if="round.results[index].track" :track="round.results[index].track" />
                  <p v-if="round.results[index].reviewNote && !round.results[index].mapChecked" class="review-note">{{ marketEvidence(round.results[index].reviewNote) }}</p>
                </div>
                <div class="evidence">
                  <template v-for="cite in uniqueCitations(round.results[index])" :key="cite.label">
                    <a v-if="cite.url" :href="cite.url" :title="cite.quote">
                      <ReaderIcon name="book" :size="16" />{{ cite.label }}<ReaderIcon name="outside" :size="15" />
                    </a>
                    <span v-else class="source-label">{{ cite.label }}</span>
                  </template>
                  <ReplayTurnLog v-if="round.results[index].turnLog && !round.results[index].mapChecked" :log="round.results[index].turnLog"
                    :kind="item.weekly?.kind" :map="state.season === 5"/>
                </div>
              </template>
              <ScheduledActions v-else :item="item" :open="round.open" :pick="picks[item.number]"
                :receipt="receipt?.key === round.key && receipt.number === item.number ? receipt : null"
                :disabled="saving || offline" @pick="save(item.number,$event)" @trade="(side,sell) => startTrade(item,side,sell)" />
            </div>
            <DraftMarketRules :rules="item.rules" />
          </article>
          </template>
        </div>
        <ReplayMapCheck v-if="mapReplay && results && round.results[0]?.mapChecked"
          :log="round.results[0].turnLog" :note="round.results[0].reviewNote" :rivals="round.markets[0].subjects"/>
        <div v-if="replayTarget" class="end-round lab-line">
          <span>{{ results ? (weeklyReplay ? 'Void picks don’t count. Unsold shares on those questions are refunded.' : 'Results here are provisional. Replay to start with a fresh wallet.') : 'Revealing results locks this episode’s picks and trades.' }}</span>
          <button v-if="results && replayTarget < lastReplay" :disabled="saving" class="primary" @click="selectReplay(replayTarget+1)">Next episode ({{ replayTarget+1 }}) <ReaderIcon name="next" :size="16"/></button>
          <button v-else-if="!results" :disabled="saving || offline" class="primary" @click="finishReplay">Reveal Episode {{ replayTarget }} results <ReaderIcon name="eye" :size="16"/></button>
        </div>
      </template>
      <TradingTicket v-if="ticket" :market="ticket" :wallet="state.trading" :episode="state.current.target"
        :initial-side="selection.side" :selling="selection.sell" :free-pick="state.current.picks?.[ticket.number]"
        :busy="saving || offline" :error="tradeError || error" @order="place" @revised="tradeError = ''" @dismiss="selection = null" />
      <ScheduledWallet v-if="scheduledWallet && state.trading" :slate="state" :disabled="saving || offline"
        @dismiss="scheduledWallet = false" @trade="manage" />
      <ExchangeDialog v-if="resetReplay" title="Replay this episode?" kicker="Season 5" @dismiss="resetReplay = false">
        <template #mark><ReaderIcon name="history" /></template>
        <p>Start Episode {{ replayTarget }} again without your picks or trades. You’ll get 1,000 fresh play credits. Your other episodes stay as they are.</p>
        <div class="confirm-actions">
          <button @click="resetReplay = false">Cancel</button>
          <button class="primary" :disabled="saving || offline" @click="restart">Start again</button>
        </div>
      </ExchangeDialog>
      <ExchangeGuide v-if="help" :replay="!!replayTarget" :weekly="weeklyReplay" :endgame="endgameReplay" :map-replay="mapReplay" :active-replay="activeReplay" :front-replay="frontReplay" :scheduled="!!state.trading" :deadline="offline ? '' : lastMinute" :locked="!!state.current && !state.current.open" @dismiss="help = false" />
    </template>
  </section>
</template>

<script setup>
import { marketEvidence } from '../components/market/marketEvidence.mjs';
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import ReplayFinish from '../components/market/ReplayFinish.vue';
import RevisedWeeks from '../components/market/RevisedWeeks.vue';
import ReplayMapCheck from '../components/market/ReplayMapCheck.vue';
import ReplayTurnLog from '../components/market/ReplayTurnLog.vue';
import { favoriteCivSlot } from '../components/account/favoriteCivSlot.js';
import ExchangeDialog from '../components/market/ExchangeDialog.vue';
import ExchangeHome from '../components/market/ExchangeHome.vue';
import FavoriteCivIcon from '../components/account/FavoriteCivIcon.vue';
import { weekLocation } from '../components/communitySeason/week.mjs';
import { weeklyTitles } from '../components/market/draftSetup.mjs';
import { useExchangeWeek } from '../components/market/useExchangeWeek.mjs';
import { fetchSlate, roundProfit, signedCredits } from '../components/market/readerApi.mjs';
import ExchangeNav from '../components/labs/ExchangeNav.vue';
import { useReaderSession } from '../components/labs/readerSession.mjs';
import ReaderIcon from '../components/albums/ReaderIcon.vue';
import ExchangeGuide from '../components/market/ExchangeGuide.vue';
import ExchangeEmpty from '../components/market/ExchangeEmpty.vue';
import WeeklyScores from '../components/market/WeeklyScores.vue';
import ScheduledActions from '../components/market/ScheduledActions.vue';
import ScheduledWallet from '../components/market/ScheduledWallet.vue';
import TradingTicket from '../components/market/TradingTicket.vue';
import ExchangeGlyph from '../components/market/ExchangeGlyph.vue';
import DraftMarketRules from '../components/market/DraftMarketRules.vue';
import ExchangeCheck from '../components/market/ExchangeCheck.vue';
import ExchangeCoin from '../components/market/ExchangeCoin.vue';
import { availableCredits, exchangeStoreKey, freshExchange, walletId } from '../components/market/exchange.mjs';
import '../components/supporters/supporterPages.css';
import '../components/labs/labs.css';

const PredictionMarket = defineAsyncComponent(() => import('./PredictionMarket.vue'));
const editor = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('editor') === '1';
const route = useRoute(), router = useRouter();
const tab = computed({
  get: () => ['markets','results','trading'].includes(route.query.view)
    ? route.query.view[0].toUpperCase() + route.query.view.slice(1) : 'Home',
  set: name => router.push({ path:route.path, query:{ view:name.toLowerCase() } }),
});
const finalWeeks = [39,40,41,42];
// The opening episode supplies the first closing snapshot for the Episode 2 picks.
const firstReplay = 2, firstEndgame = 36, lastReplay = 42;
const replayFormat = computed(() => route.query.season === '5' && ['weekly','endgame','map','active','fronts'].includes(route.query.format)
  ? route.query.format : null);
const frontReplay = computed(() => replayFormat.value === 'fronts');
const activeReplay = computed(() => replayFormat.value === 'active');
const mapReplay = computed(() => frontReplay.value || activeReplay.value || replayFormat.value === 'map');
const endgameReplay = computed(() => replayFormat.value === 'endgame');
const replayGroups = computed(() => (endgameReplay.value ? [[firstEndgame,lastReplay]] :
  [[firstReplay,14],[15,28],[29,lastReplay]]).map(([start,end]) => ({
  label:'Episodes ' + start + '–' + end,
  episodes:Array.from({ length:end - start + 1 }, (_,i) => i + start),
})));
const replayTarget = computed(() => {
  if (tab.value !== 'Markets' || route.query.season !== '5') return null;
  const value = route.query.episode;
  if (!replayFormat.value) return finalWeeks.find(n => String(n) === value) ?? finalWeeks[0];
  const episode = Number(value), start = endgameReplay.value ? firstEndgame : firstReplay;
  return String(episode) === value && episode >= start && episode <= lastReplay && Number.isInteger(episode)
    ? episode : start;
});
const weeklyReplay = computed(() => !!replayTarget.value && !!replayFormat.value);
const uniqueScenes = item => [...new Map(item.scenes.map(cite => [cite.url, cite])).values()].sort((a,b) => a.scene-b.scene);
const uniqueCitations = result => [...new Map(result.citations.map(cite => [cite.url || cite.label, cite])).values()];
const resetReplay = ref(false);
function changeSeason(value) {
  if (value === 'Fronts') selectReplay(replayTarget.value || 15, 'fronts');
  else if (value === 'Active') selectReplay(replayTarget.value || 33, 'active');
  else if (value === 'Map') selectReplay(replayTarget.value || 11, 'map');
  else if (value === 'Weekly') selectReplay(replayTarget.value || firstReplay, 'weekly');
  else if (value === 'Endgame') selectReplay(Math.max(firstEndgame,replayTarget.value || 0), 'endgame');
  else if (value === 'Archive') selectReplay(finalWeeks.includes(replayTarget.value) ? replayTarget.value : finalWeeks[0], null);
  else tab.value = value;
}
function selectReplay(n, format = replayFormat.value) {
  if (!saving.value && (replayTarget.value !== n || replayFormat.value !== format))
    router.push({ path:route.path, query:{ view:'markets', season:'5', format:format || undefined, episode:n } });
}
function finishReplay() {
  if (results.value) resetReplay.value = true;
  else if (round.value?.open) refresh({ action:'reveal', key:round.value.key });
}
function restart() {
  resetReplay.value = false;
  if (round.value?.results) refresh({ action:'restart', key:round.value.key });
}
function replayTally(experiment) {
  const { markets, results } = round.value;
  const list = results.filter((_,i) => !!markets[i].experiment === experiment);
  return ['Yes','No','Void'].map(side => list.filter(r => r.outcome === side).length + ' ' + side).join(', ');
}
const icons = item => (item.subjects || []).filter(name => favoriteCivSlot(name)).slice(0,['survival','captureRace'].includes(item.weekly?.kind) ? 3 : 2);
function replayTitle(item) {
  const [first, second] = item.subjects || [];
  if (item.experiment || !first) return item.topic;
  return favoriteCivSlot(first) && second && favoriteCivSlot(second) ? first + ' vs ' + second : first;
}
const home = computed(() => !editor && tab.value === 'Home');
const market = ref(null), help = ref(false);
watch(tab, () => { help.value = false; });
const state = ref({}), error = ref(''), loading = ref(true), saving = ref(false), offline = ref(false);
const trading = computed(() => tab.value === 'Trading');
const demo = ref('reader'), walletRequested = ref(false), credits = ref(null);
const balance = computed(() => (trading.value ? credits.value : state.value.trading?.cash)?.toLocaleString('en') ?? '—');
const store = useReaderSession();
const user = ref(store.user);
const account = computed(() => walletId(user.value,demo.value));
const { week, reveal, season, reader, save:saveWeek, busy, voteError, retry } = useExchangeWeek(home, state, offline, account, user);
const profilePath = weekLocation('Profile',0);
const homeEdition = computed(() => {
  const { feature,pick,episode } = week.value;
  if (feature === 'prediction') return 'Season ' + pick.season + (pick.local ? ' replay' : '') + ', Episode ' + pick.episode;
  if (feature === 'vote' || feature === 'finale' || feature === 'fantasy') return 'Season 5 replay, Episode ' + episode;
  return 'This week';
});
const homeStatus = computed(() => {
  if (loading.value) return 'Checking releases…';
  const { feature,vote,pick } = week.value;
  if (feature === 'vote') return vote.saved ? 'Your vote is in. See who won when voting closes.' : 'The episode is out. Who stood out to you?';
  if (feature === 'prediction') return pick.pick ? 'Your prediction is in. Come back for the result.' : 'Make a prediction before the next release.';
  if (feature === 'results') return 'The votes are in. See how your rankings compare.';
  if (feature === 'fantasy') return week.value.fantasy?.returning
    ? 'It’s draft day. Keep your team or make one swap before release.'
    : 'It’s draft day. Follow three civilizations and see how they score.';
  if (feature === 'finale') return 'Look back on the season and celebrate the winners.';
  return 'Predictions and rankings from the CBR community.';
});
function readBalance() {
  if (!account.value) return;
  try {
    const raw = store.getItem(exchangeStoreKey);
    credits.value = availableCredits(raw ? JSON.parse(raw) : freshExchange(), account.value);
  } catch {
    credits.value = null;
  }
}
function syncBalance(event) {
  if (event.key === exchangeStoreKey || event.key === null) readBalance();
}
const scheduledWallet = ref(false);
function openWallet() {
  if (!trading.value) {
    scheduledWallet.value = true;
    return;
  }
  walletRequested.value = true;
  tab.value = 'Trading';
}
watch(account,readBalance);
watch(trading, active => { if (!active) walletRequested.value = false; });
const results = computed(() => replayTarget.value ? !!state.value.previous : tab.value === 'Results');
const rounds = computed(() => state.value.previous ? [state.value.previous, ...(state.value.history || [])] : []);
const round = computed(() => results.value
  ? rounds.value.find(entry => String(entry.target) === route.query.episode) || state.value.previous
  : state.value.current || state.value.previous);
function selectRound(key) {
  const episode = rounds.value.find(entry => entry.key === key)?.target;
  router.replace({ path:route.path, query:{ view:'results', episode } });
}
function showLatest() { tab.value = 'Results'; }
const profit = computed(() => roundProfit(round.value));
const picks = computed(() => round.value?.picks || {});
const count = computed(() => Object.keys(picks.value).length);
const correct = computed(() => round.value.results.filter((r,i) => r.outcome === picks.value[round.value.markets[i].number]).length);
const voids = computed(() => round.value.results.filter((r,i) => r.outcome === 'Void' && picks.value[round.value.markets[i].number]).length);
const lastMinute = computed(() => state.value.current?.open ? new Date(state.value.current.cutoff - 60_000).toLocaleString('en-US', {
  timeZone:'UTC', month:'short', day:'numeric', hour:'numeric', minute:'2-digit',
}) : '');

const selection = ref(null), receipt = ref(null), tradeError = ref('');
const ticket = computed(() => {
  const current = state.value.current;
  if (!selection.value || !current?.open || current.key !== selection.value.key) return null;
  return current.markets.find(m => m.number === selection.value.number && m.trade);
});
watch(tab, () => {
  scheduledWallet.value = false;
  selection.value = null;
});
function startTrade(item, side, sell) {
  const current = state.value.current;
  if (!current?.open || !current.markets.includes(item) || saving.value || offline.value) return;
  tradeError.value = '';
  scheduledWallet.value = false;
  selection.value = { key:current.key, number:item.number, side:side.toLowerCase(), sell };
}
function manage(item) {
  startTrade(item,item.trade.held.yes ? 'Yes' : 'No',true);
}
function place({ side, qty, sell, expected }) {
  if (!ticket.value || saving.value || offline.value) return;
  tradeError.value = '';
  refresh({ action:'trade', id:crypto.randomUUID(), key:selection.value.key, number:ticket.value.number,
    side:side === 'yes' ? 'Yes' : 'No', qty, sell, expected });
}

// The dev server identifies the reader, owns the clock,
// saves picks under the approved slate and withholds all unreleased answers.
let timer, controller, unconfirmed;
async function refresh(submission) {
  if (saving.value) return;
  clearTimeout(timer);
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;
  saving.value = !!submission;
  const order = submission?.action === 'trade';
  if (order) unconfirmed = submission.id;
  let delay = 10000;
  try {
    const { slate:next, conflict } = await fetchSlate(store,signal,submission,replayTarget.value,replayFormat.value);
    if (signal.aborted) return;
    const justReleased = next.previous && next.previous.key === state.value.current?.key;
    if (!replayTarget.value && tab.value === 'Markets' && (justReleased || (loading.value && next.previous && !next.current))) showLatest();
    state.value = next;
    offline.value = false;
    error.value = '';
    if (unconfirmed) {
      // If the response was lost, look for the original order. Never resubmit it on a timer.
      const match = next.trading?.activity.find(entry => entry.id === unconfirmed);
      if (match) {
        if (results.value && next.current?.key === match.key) tab.value = 'Markets';
        receipt.value = match;
        selection.value = null;
      } else {
        const message = next.trading?.error || 'Trade unconfirmed. Check your wallet before placing another order.';
        if (ticket.value) tradeError.value = message;
        else error.value = message;
      }
      unconfirmed = null;
    } else if (conflict) error.value = 'This market has closed or changed. Your last change wasn’t saved.';
    if (!next.trading) scheduledWallet.value = false;
    if (selection.value && !ticket.value) {
      selection.value = null;
      if (!next.tradingUnavailable) error.value ||= 'That market has closed or changed. Trading is locked.';
    }
    if (replayTarget.value && submission && ['reveal','restart'].includes(submission.action))
      nextTick(() => document.querySelector('.exchange .market-selector')?.scrollIntoView({block:'start'}));
    delay = next.refreshIn ?? 30000;
  } catch {
    if (signal.aborted) return;
    offline.value = true;
    if (unconfirmed) {
      tradeError.value = error.value = 'Checking your trade. Waiting for the Exchange to reconnect…';
    } else if (replayTarget.value) error.value = 'Couldn’t confirm the replay state. Reconnecting…';
    else error.value = submission ? 'Couldn’t confirm your pick. Check again when the Exchange reconnects.' : 'Can’t check the release schedule. Retrying…';
  } finally {
    if (!signal.aborted) {
      saving.value = loading.value = false;
      timer = setTimeout(() => refresh(), Math.max(50,delay));
    }
  }
}
function save(number,side) {
  const current = state.value.current;
  if ((home.value || tab.value === 'Markets') && current?.open && !offline.value)
    refresh({ key:current.key, number, side:current.picks?.[number] === side ? null : side });
}
watch([replayTarget,replayFormat], () => {
  controller?.abort();
  saving.value = false;
  unconfirmed = receipt.value = selection.value = null;
  scheduledWallet.value = resetReplay.value = help.value = false;
  state.value = {};
  loading.value = true;
  refresh();
});
function resume() { if (!document.hidden) { readBalance(); refresh(); } }
onMounted(() => {
  if (editor) return;
  readBalance();
  window.addEventListener('storage',syncBalance);
  refresh();
  window.addEventListener('focus',resume);
  document.addEventListener('visibilitychange',resume);
});
onBeforeUnmount(() => {
  window.removeEventListener('storage',syncBalance);
  clearTimeout(timer);
  controller?.abort();
  window.removeEventListener('focus',resume);
  document.removeEventListener('visibilitychange',resume);
});
</script>

<style scoped>
.six-link { display:flex; align-items:center; font-size:.92rem; font-weight:700; }
@container lab (max-width:36rem) { .six-link { font-size:.8rem; } .six-link svg { display:none; } }
.exchange { --mint:#80d9b4; --quiet:var(--color-text-muted); }
.deco {
  position:relative; isolation:isolate;
  background:linear-gradient(105deg,#122525,#174039 45%,#112626);
  color:#fff9e8;
}
.reader-head::before {
  content:""; position:absolute; inset:0; z-index:-1; pointer-events:none;
  border-radius:inherit;
  background:repeating-conic-gradient(from 0deg at 50% 135%, #eac27740 0deg .27deg, #eac27711 .36deg 3.2deg, transparent 3.3deg 6.5deg);
  mask-image:linear-gradient(90deg,#0004,transparent 32%,#000 65%,#0002);
}
.reader-head {
  display:flex; align-items:center; justify-content:space-between; gap:.5rem;
  min-height:clamp(9.25rem,16.5cqi,11.5rem); margin-top:.35rem; padding:1.15rem clamp(1.1rem,3.5cqi,2.5rem);
  border:1px solid #ad883b; border-radius:.85rem;
}
.edition, .edition span, .status .score { display:flex; align-items:center; }
.edition { font-size:.81rem; letter-spacing:.13em; color:#ffda8d; text-transform:uppercase; font-weight:700; }
.edition span + span::before {
  content:""; width:.42rem; aspect-ratio:1; background:#ffc458;
  margin:0 .85rem; transform:rotate(45deg);
}
.reader-head h1 {
  margin:.35rem 0 .75rem; font-size:clamp(2rem,5.3cqi,3.55rem);
  letter-spacing:-.035em; line-height:1.07; color:#fffbf0;
}
.reader-head h1 span { color:#ffcf76; }
.header-reader a { gap:.8rem; color:#ffda8d; padding:.75rem 1rem; border:1px solid #dcaf6060; border-radius:.65rem; background:#0c222180; min-height:44px; }
.header-reader small { color:#ffda8d; }
.header-reader .reader-name { display:grid; gap:.22rem; }
.header-reader b { color:#fffbf0; font-size:1.12rem; max-width:14rem; text-overflow:ellipsis; white-space:nowrap; overflow:hidden; }
.header-reader :deep(.favorite-civ-icon) { width:2.55rem; }
.exchange .market-selector { margin-bottom:1rem; }
.market-selector label { margin-right:auto; }
.exchange.archive .market-selector { scroll-margin-top:6rem; }
.archive .market-selector label { margin-right:0; }
.archive .market-selector .primary { color:#171717; background:var(--accent-color); }
.week-picker { display:flex; align-items:center; gap:.24rem; }
.archive .week-picker.full-season { gap:.36rem; }
.archive .week-picker.full-season button { flex:none; width:44px; color:var(--field-label-color); border:var(--lab-rule); }
.archive .week-picker.full-season button:disabled { opacity:.42; cursor:default; }
.archive .week-picker.full-season select { padding-inline:.9rem; font-weight:650; font-variant-numeric:tabular-nums; text-align:center; cursor:pointer; }
.week-picker span { font-weight:700; color:var(--quiet); margin-right:.5rem; }
.week-picker button { min-width:44px; padding:.4rem; border-color:transparent; color:var(--quiet); background:transparent; }
.week-picker button[aria-pressed=true] { border-color:var(--field-label-color); background:var(--lab-soft); color:var(--field-label-color); }
.map-weeks { flex-wrap:wrap; margin-bottom:-.4rem; }
.map-weeks button { font-weight:650; font-variant-numeric:tabular-nums; min-height:40px; }
.map-weeks button:hover { color:var(--field-label-color); }
.round-caption { margin:1.35rem 0 .9rem; border-top:var(--lab-rule); padding-top:1.2rem; }
.round-caption h2 { font-size:1.36rem; margin:0; }
.round-caption span,.end-round span { color:var(--quiet); font-size:.98rem; }
.stats-caption { grid-column:1/-1; margin:.35rem 0 0; }
.stats-caption h2 { margin-bottom:.25rem; }
.market.experimental .topic-line { background:#203540; }
.end-round { margin:1.25rem 0; }
.match-icons { display:flex; padding-left:.12rem; }
.match-icons :deep(.favorite-civ-icon) { width:2.05rem; box-shadow:0 0 0 2px #edc97e; }
.match-icons :deep(.favorite-civ-icon + .favorite-civ-icon) { margin-left:-.24rem; }
.market .review-note { margin:.65rem 0; padding:.65rem .9rem; border-left:3px solid var(--field-label-color); background:var(--lab-soft); font-size:.95rem; line-height:1.4; }
@container lab (max-width:44rem) {
  .archive .market-selector { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:.7rem; }
  .archive .market-selector select { width:100%; max-width:none; }
  .archive .market-selector .week-picker { grid-column:1/-1; grid-row:2; justify-content:space-between; }
  .archive .market-selector .week-picker button { width:auto; flex:1; }
  .archive .market-selector .replay-action { grid-area:1/2; padding-inline:.6rem; }
  .archive .round-caption { margin:.85rem 0; padding-top:.8rem; gap:.3rem; }
  .archive .stats-caption { margin:.45rem 0 0; }
  .archive .round-caption h2 { font-size:1.12rem; }
  .archive .round-caption span { font-size:.9rem; }
  .archive .end-round button { width:100%; }
}
@container lab (max-width:24rem) {
  .archive .market-selector .replay-action svg { display:none; }
  .archive .market-selector .replay-action, .archive .market-selector select { font-size:.84rem; }
  .archive .market-selector label { min-width:0; }
  .archive .topic { gap:.55rem; }
  .match-icons :deep(.favorite-civ-icon) { width:1.7rem; }
}
.market-selector button { background:var(--lab-soft); color:var(--field-label-color); font-size:.94rem; }
.market-selector .save-state { display:flex; align-items:center; gap:.45rem; color:var(--quiet); font-size:.95rem; }
.market-selector .save-state svg { color:var(--field-label-color); }
.market-selector .save-state + .closing-time { padding-left:1rem; margin-left:.4rem; border-left:var(--lab-rule); }
.market-selector select { appearance:auto; width:auto; min-width:0; }
.closing-time, .settlement { display:flex; align-items:center; gap:.55rem; font-size:.96rem; }
.closing-time { font-weight:650; }
.settlement { margin-bottom:.8rem; flex-wrap:wrap; color:var(--quiet); }
.settlement svg { width:1.25rem; color:var(--field-label-color); }
.settlement b { margin-left:auto; }
.reader-head .status { color:#f2eee4; font-size:1rem; gap:.55rem; line-height:1.4; flex-wrap:wrap; }
.status .context { margin-right:.4rem; padding-right:1rem; border-right:1px solid #ffffff50; }
.status .score { color:#8be3bc; gap:.35rem; font-weight:700; }
.reader-head .wallet {
  display:grid; flex:none; gap:.4rem; text-align:left; padding:.85rem 1.25rem;
  color:#ffda8d; background:#0c2221d9; border:1px solid #dcaf60a8; border-radius:.65rem;
}
.reader-head .wallet:enabled:hover { background:#1b463f; border-color:#ffda8d; }
.reader-head .wallet:focus-visible { outline-color:#ffda8d; }
.wallet-label, .amount { display:flex; align-items:center; gap:.5rem; }
.wallet-label { font-size:.9rem; letter-spacing:.09em; text-transform:uppercase; }
.wallet-label svg:first-child { width:1.55rem; }
.wallet-label svg:last-child { margin-left:auto; stroke-width:3; }
.amount { align-items:baseline; font-size:.95rem; font-weight:500; color:#f5efe0; }
.amount strong { color:#fffbf0; font-size:2rem; line-height:1; font-variant-numeric:tabular-nums; }
.exchange .navigation { margin:.3rem 0 1.2rem; border-bottom:var(--lab-rule); gap:.2rem; }
@container lab (max-width:56rem) {
  .navigation .help span { display:none; }
  .navigation .lab-actions { margin-left:auto; }
  .navigation .help { width:44px; }
}
@container lab (max-width:48rem) {
  .exchange .navigation { flex-wrap:nowrap; }
  .navigation .lab-actions { flex:none; gap:0; }
  .navigation .help { padding-inline:0; }
}
@container lab (max-width:28rem) {
  .exchange .navigation:has(.help + .help) { flex-wrap:wrap; }
  .navigation .help { width:36px; }
  .exchange .navigation:has(.help + .help) :deep(.reader) { width:34px; }
}
.navigation .help { font-size:.93rem; padding:.4rem .55rem; background:transparent; color:var(--quiet); border:0; }
.navigation .help:enabled:hover { color:var(--field-label-color); }
.status, .topic, .citations, .comparison, .comparison span, .correct, a, .deadline span { display:flex; align-items:center; gap:.35rem; }
.market-list { display:grid; gap:1.15rem; grid-template-columns:repeat(2,minmax(0,1fr)); }
.market {
  --edge:#a98747;
  --gutter:clamp(1rem,2.4cqi,1.65rem); min-width:0;
}
.market-body, .market > :deep(details) {
  background:var(--panel-bg-color); padding-inline:var(--gutter);
  border:1px solid color-mix(in srgb,var(--edge) 65%,var(--panel-bg-color));
}
.market-body {
  display:flex; flex-direction:column; border-radius:.8rem .8rem 0 0; border-bottom:0; padding-bottom:1.25rem;
}
.market-body:has(.comparison) { padding-bottom:.7rem; }
.topic-line, .deadline { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:.35rem; }
.topic-line {
  padding:.7rem var(--gutter); margin-inline:calc(-1 * var(--gutter));
  border-radius:.74rem .74rem 0 0; border-bottom:1px solid var(--edge);
  isolation:isolate; background:#153431;
}
.topic { color:#ffda8d; gap:.85rem; font-size:.86rem; overflow-wrap:anywhere; }
.symbol {
  position:relative; display:grid; place-items:center; flex:none;
  width:1.95rem; height:1.95rem; color:#ffda8d; letter-spacing:0; font-size:.99rem;
}
.symbol::before, .symbol::after { content:""; position:absolute; z-index:-1; border:1px solid currentColor; }
.symbol::before { inset:15%; transform:rotate(45deg); background:#0f2925; }
.symbol::after { inset:8%; opacity:.76; }
.market .citations { gap:1rem; margin-left:auto; flex-wrap:wrap; }
.market a { gap:.2rem; font-size:.93rem; width:fit-content; min-height:44px; }
.market .citations a { color:#ffdf9e; font-weight:600; }
.market a:hover { text-decoration:underline; }
.market .citations a:focus-visible { outline-color:#ffdf9e; }
.question-copy { margin:1.15rem 0 1.25rem; }
.opening { margin:.6rem 0 0; font-size:.97rem; line-height:1.4; color:var(--quiet); overflow-wrap:anywhere; }
.opening b { margin-right:.3rem; color:var(--field-label-color); white-space:nowrap; }
.market h2 { scroll-margin-top:9rem; font-size:clamp(1.13rem,2cqi,1.35rem); line-height:1.34; text-wrap:pretty; margin:0; overflow-wrap:anywhere; }
.market > :deep(details) { align-self:start; margin:0; border-top:0; border-radius:0 0 .8rem .8rem; padding-block:0 .6rem; }
.market :deep(summary) {
  display:flex; align-items:center; justify-content:space-between; list-style:none;
  border-top:var(--lab-rule); color:var(--quiet); font-size:.96rem; line-height:1.5;
}
.market :deep(summary::-webkit-details-marker) { display:none; }
.market :deep(summary:hover) { color:var(--panel-text-color); }
.market :deep(dl) { line-height:1.48; margin:.1rem 0 .65rem; color:var(--quiet); }
.market :deep(dt) { color:var(--panel-text-color); }
.deadline { --spoiler-size:1.25rem; margin:-.25rem 0 1.1rem; gap:.5rem 1.25rem; }
.deadline svg { flex:none; }
.deadline :last-child:is(button) { margin-left:auto; }
.deadline span:first-child { font-weight:650; color:var(--panel-text-color); }
.deadline span { color:var(--quiet); font-size:.93rem; gap:.55rem; }
.deadline button { font-size:.95rem; gap:.4rem; color:var(--field-label-color); }
.deadline button:not(:hover) { background:var(--lab-soft); }
.history-bar { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:.5rem; margin:-.25rem 0 1.1rem; }
.history-bar label { display:flex; gap:.6rem; align-items:center; position:relative; }
.history-bar label::after { content:''; position:absolute; right:.95rem; top:50%; width:.48rem; height:.48rem; border:solid var(--field-label-color); border-width:0 .16rem .16rem 0; transform:translateY(-70%) rotate(45deg); pointer-events:none; }
.history-bar button { color:var(--field-label-color); background:var(--lab-soft); }
.history-bar label select { appearance:none; cursor:pointer; width:auto; padding-inline-end:2.35rem; }
@container lab (max-width:33rem) {
  .history-bar { margin:0 0 .85rem; }
  .history-bar label svg { display:none; }
  .history-bar :is(button,select) { font-size:.9rem; padding-inline:.5rem; }
}
@container lab (max-width:21rem) {
  .history-bar :is(button,label), .history-bar label select { width:100%; }
}
.verdict { display:flex; align-items:center; gap:.65rem; color:#f3e9d3; font-size:.96rem; margin-left:auto; }
.verdict .outcome {
  --tone:#ffce73; min-width:3.6rem; text-align:center; background:var(--tone); color:#142021;
  padding:.28rem .75rem; border-radius:.38rem; font-size:1.08rem; line-height:1.45;
}
.outcome.No { --tone:#a3c3f4; }
.outcome.Void { --tone:#d6ddda; }
.comparison { gap:.8rem; color:var(--quiet); margin-bottom:.8rem; }
.comparison b { color:var(--panel-text-color); }
.comparison span + span { border-left:var(--lab-rule); padding-left:.8rem; line-height:1; }
.correct { color:var(--mint); font-weight:700; }
.market .reason { margin:0 0 .65rem; color:var(--quiet); font-size:1.01rem; line-height:1.5; }
.market .evidence { margin-top:auto; }
.evidence a { gap:.48rem; }
.gate { text-align:center; }
:global(html[data-theme="light"] .exchange) { --field-label-color:#805009; --mint:#12613d; }
.exchange .credit-trading { width:100%; }
@supports (grid-template-rows:subgrid) {
  @container lab (min-width:49.01rem) {
    /* Share question and action rows but let each set of rules open independently. */
    .market, .market-body { display:grid; grid-template-rows:subgrid; row-gap:0; }
    .market { grid-row:span 4; }
    .market-body { grid-row:1/-2; }
    .market:has(.comparison) { grid-row:span 6; }
  }
}
@container lab (min-width:49.01rem) {
  .market.wide { display:block; grid-column:1/-1; grid-row:auto; }
  .market.wide .market-body {
    display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); grid-template-rows:auto;
    column-gap:calc(2 * var(--gutter) + 1.15rem);
  }
  .wide .topic-line { grid-column:1/-1; margin-bottom:1.15rem; }
  .wide .question-copy { margin:0; }
  .wide .market-body:has(.comparison) .question-copy { margin-bottom:.9rem; }
  .wide .question-copy + div:has(.comparison) { grid-area:3 / 1; }
  .wide .evidence { grid-column:2; }
}
@container lab (max-width:49rem) {
  .market-list { grid-template-columns:1fr; gap:.85rem; }
  .deadline { flex-wrap:wrap; gap:.65rem; }
}
@container lab (max-width:47rem) {
  .reader-head { min-height:9rem; padding:1.15rem; }
  .reader-head .status .context, .amount .available { display:none; }
  .reader-head h1 { font-size:5.45cqi; }
  .header-reader b { max-width:9rem; font-size:.96rem; }
  .header-reader a { padding:.55rem; gap:.5rem; }
  .header-reader :deep(.favorite-civ-icon) { width:2rem; }
  .edition { font-size:.74rem; }
  .reader-head .status { font-size:.94rem; }
  .reader-head .wallet { padding:.75rem 1rem; }
  .amount strong { font-size:1.7rem; }
}
@container lab (max-width:33rem) {
  .reader-head { display:grid; grid-template-columns:1fr auto; gap:0 .45rem; margin-top:0; padding:.95rem 1.1rem; min-height:8.95rem; }
  .masthead { display:contents; }
  .reader-head::before { mask-image:linear-gradient(90deg,transparent 0%,#000b 62%,#0002); }
  .edition { grid-column:1/-1; font-size:clamp(.68rem,3.1cqi,.76rem); letter-spacing:.065em; }
  .edition span + span::before { width:.33rem; margin-inline:.5rem; }
  .reader-head h1 { margin:.4rem 0 .55rem; font-size:clamp(1.9rem,9.6cqi,2.55rem); line-height:.98; }
  .reader-head h1 span { display:block; }
  .reader-head .status { font-size:.85rem; gap:.42rem; }
  .reader-head:not(:has(.wallet)) { min-height:0; padding-block:1rem; }
  .reader-head:not(:has(.wallet)) h1 { font-size:clamp(1.55rem,7.7cqi,2.45rem); line-height:1.18; }
  .reader-head:not(:has(.wallet)) h1 span { display:inline; }
  .reader-head:not(:has(.wallet)) .status { grid-column:1/-1; }
  .header-reader { grid-area:2/2; }
  .header-reader a { justify-content:center; padding:.25rem; border:0; background:none; min-width:44px; }
  .edition .brand,.edition .brand + span::before { display:none; }
  .header-reader .reader-name,.header-reader svg:last-child { display:none; }
  .header-reader :deep(.favorite-civ-icon) { width:2rem; }
  .market-selector select { font-size:.9rem; padding:.4rem; max-width:44cqi; }
  .closing-time { font-size:.9rem; width:100%; }
  .market-selector .save-state { font-size:.88rem; }
  .market-selector .save-state + .closing-time { padding:0; border:0; margin:0; }
  .market-selector button { width:100%; }
  .reader-head .wallet { grid-area:2/2/4; padding:.6rem .7rem; gap:.35rem; border-radius:.5rem; }
  .wallet-label { gap:.28rem; font-size:.7rem; letter-spacing:.06em; }
  .wallet-label svg:first-child { width:1.15rem; }
  .wallet-label svg:last-child { width:.8rem; }
  .amount { flex-direction:column; align-items:center; font-size:.86rem; gap:.12rem; }
  .amount strong { font-size:1.55rem; }
  .navigation { margin:.2rem 0 .8rem; }
  .navigation .help { padding:0; font-size:.86rem; }
  .navigation .help:first-child:not(:last-child) span { display:none; }
  .navigation .help:first-child:not(:last-child) { width:44px; }
  .navigation .lab-actions { gap:0; }
  .market { --gutter:.95rem; }
  .market-body { padding-bottom:.85rem; }
  .topic-line { padding-block:.38rem; }
  .question-copy { margin:.85rem 0 .95rem; }
  .opening { font-size:.9rem; }
  .settlement { font-size:.88rem; }
  .market .citations { gap:.65rem; }
  .market a { font-size:.86rem; }
  .symbol { width:1.75rem; height:1.75rem; font-size:.87rem; }
  .topic { gap:.65rem; font-size:.78rem; }
  .verdict { font-size:.86rem; gap:.45rem; }
  .verdict .outcome { font-size:1rem; min-width:3.2rem; padding:.2rem .55rem; }
  .market > :deep(details) { padding-bottom:.25rem; }
  .market :deep(summary) { font-size:.9rem; }
  .market .reason { font-size:.96rem; margin-bottom:.28rem; }
  .comparison { font-size:.92rem; margin-bottom:.5rem; }
  .deadline { margin:0 0 .85rem; gap:.25rem; }
  .deadline span { font-size:.87rem; }
  .deadline button { margin-top:.35rem; width:100%; }
}
@container lab (max-width:25rem) {
  .navigation .help:nth-child(2) span { display:none; }
  .exchange .navigation:has(.help + .help) { display:grid; grid-template-columns:1fr auto auto; }
  .exchange .navigation:has(.help + .help) .lab-actions .help { width:32px; }
  .exchange .navigation:has(.help + .help) :deep(.exchange-nav) { gap:.45rem; }
  .navigation .help:nth-child(2) { width:44px; }
}
@container lab (max-width:20rem) {
  .reader-head { padding:.9rem .8rem; }
  .reader-head .wallet { padding:.55rem .4rem; }
  .wallet-label svg:last-child { display:none; }
  .amount strong { font-size:1.3rem; }
  .edition { letter-spacing:.03em; }
  .edition span + span::before { margin-inline:.35rem; }
  .citations svg { display:none; }
  .market .citations { gap:.4rem; }
  .reader-head .status { font-size:.8rem; }
  .navigation .help { width:44px; }
  .exchange .navigation:has(.help + .help) :deep(.exchange-nav a) { font-size:.76rem; }
  .navigation .help span { display:none; }
}
.weekly-progress, .weekly-sources, .picked { display:flex; align-items:center; }
.weekly-progress { gap:.3rem; flex-wrap:wrap; font-variant-numeric:tabular-nums; }
.weekly-progress i { width:1.35rem; height:.32rem; border-radius:.3rem; background:var(--lab-soft); border:1px solid var(--edge,#a9874780); }
.weekly-progress i:first-child { margin-left:.4rem; }
.weekly-progress i.filled { background:var(--mint); border-color:var(--mint); }
.market[data-kind] .opening b { font-size:.9rem; }
.market[data-kind] .topic-line { min-height:3.6rem; }
.market:is([data-kind=stat],[data-kind=capitals],[data-kind=attrition]) .topic-line { background:#18364c; }
.market:is([data-kind=series],[data-kind=land],[data-kind=gap],[data-kind=empire]) .topic-line { background:#362f50; }
.market:is([data-kind=milestone],[data-kind=rank],[data-kind=tech],[data-kind=share]) .topic-line { background:#432b30; }
.market[data-kind=crown] .topic-line { background:#4b391c; color:var(--field-label-color); }
.market[data-kind] .topic { gap:.65rem; }
.market[data-kind] .question-copy { display:flex; flex-direction:column; margin:1rem 0; }
.market[data-kind] .opening { margin-bottom:.3rem; font-variant-numeric:tabular-nums; text-wrap:pretty; }
.weekly-sources { gap:.8rem; margin-top:auto; flex-wrap:wrap; }
.weekly-sources a,.weekly-sources span,.source-label { font-weight:600; font-size:.9rem; }
.source-label,.weekly-sources span { color:var(--quiet); }
.revised { color:#ffda8d; font-size:.8rem; font-weight:650; }
.picked { color:#9ee9be; font-weight:700; gap:.32rem; }
@container lab (min-width:64rem) {
  .market-list.quartet { grid-template-columns:repeat(4,minmax(0,1fr)); gap:.75rem; }
  .quartet .market { --gutter:clamp(.82rem,1.25cqi,1.15rem); }
  .quartet .market h2 { font-size:clamp(1.07rem,1.62cqi,1.25rem); }
  .quartet .market .topic { gap:.5rem; font-size:.75rem; }
  .quartet .picked { font-size:.83rem; }
  .quartet .weekly-sources { gap:.52rem; }
  .quartet .weekly-sources a { font-size:.8rem; }
  .quartet .market :deep(.trade-row) { gap:.28rem; }
  .quartet .market :deep(.trade-row button) { min-width:0; padding-inline:.5rem; font-size:.94rem; }
  .quartet .market :deep(.prices b) { font-size:.95rem; }
  .quartet .market :deep(.prices b + b) { margin-left:.35rem; padding-left:.35rem; }
  .quartet .market :deep(.prices) { display:grid; grid-template-columns:auto 1fr; column-gap:.4rem; row-gap:.1rem; font-size:.8rem; }
  .quartet .market :deep(.prices svg) { grid-row:span 2; }
}
@container lab (min-width:64rem) and (max-width:72rem) {
  .quartet .market :deep(.prices) { grid-template-columns:1fr; }
  .quartet .market :deep(.prices svg) { display:none; }
}
</style>
