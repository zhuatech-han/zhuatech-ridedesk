<!-- 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 -->
<script setup>
import { ref, computed, onMounted, onUnmounted } from "vue";
import RideIcon from "./RideIcon.vue";
const q = ref(null),
  route = ref(""),
  selected = ref("A"),
  day = ref(""),
  tab = ref(0),
  dialog = ref(null),
  pick = ref(""),
  size = ref(1),
  agreed = ref(false),
  pending = ref(false),
  err = ref(""),
  offline = ref(false),
  msg = ref(""),
  login = ref(""),
  password = ref(""),
  confirm = ref(""),
  voice = ref(false),
  query = ref(""),
  allDates = ref(false);
const keys = ["A", "B", "C", "D"],
  colors = {
    blue: "#006bc3",
    green: "#067363",
    plum: "#9f355e",
    brown: "#965011",
  };
const site = computed(() => q.value?.site),
  rides = computed(() => q.value.rides);
const k = computed(() => (q.value?.admin ? selected.value : q.value?.role));
const ride = computed(() => rides.value[k.value]);
const tickets = computed(() => q.value.tickets);
const mine = computed(() => tickets.value.filter((t) => t.mine).reverse());
const active = computed(() =>
  mine.value.find((t) => ["waiting", "calling"].includes(t.status)),
);
const current = computed(() =>
  tickets.value.filter((t) => t.service === k.value && t.status === "calling"),
);
const waiting = computed(() =>
  tickets.value.filter(
    (t) =>
      t.service === k.value &&
      t.status === "waiting" &&
      (allDates.value || t.day === q.value.dates[0]) &&
      t.code.includes(query.value.trim().toUpperCase()),
  ),
);
const sum = (list) => list.reduce((n, t) => n + t.size, 0);
const dayInfo = (key) =>
  rides.value[key].schedule.find((d) => d.day === day.value) ||
  rides.value[key].schedule[0];
const maxCount = computed(() =>
  pick.value ? dayInfo(pick.value).remaining : 0,
);
const today = computed(() => q.value.dates[0]);
const groups = computed(() =>
  site.value.groups.map((name, i) => ({
    name,
    keys: keys.slice(2 * i, 2 * i + 2),
  })),
);
const views = {
  park: "游乐项目",
  ticket: "我的排队",
  history: "游玩记录",
  desk: "检票台",
  screen: "叫号大屏",
  info: "园区信息",
  home: "园区主页",
};
const label = (t) =>
  ({
    waiting: "排队中",
    calling: t.started ? "已入场" : "请到检票口",
    done: "已完成",
    missed: "已过号",
    cancelled: "已取消",
  })[t.status];
const time = (at) =>
  new Date(at).toLocaleTimeString("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
const waitText = (key, d = dayInfo(key)) => {
  const x = rides.value[key];
  if (!x.open) return "已暂停";
  if (!d.remaining)
    return "今日名额已满".replace(
      "今日",
      d.day === today.value ? "今日" : "当日",
    );
  if (d.day !== today.value) return "可预约";
  if (!x.current.length && !d.groups) return "空闲";
  const n = d.rounds - (d.free > 0 ? 1 : 0) + (x.current.length ? 1 : 0);
  if (!n) return "下一轮";
  return "约 " + n * site.value.minutes[key] + " 分钟";
};
let interval,
  toast,
  serial = 0,
  previewVersion = 0,
  assistVersion = 0;
function changePage() {
  const name = location.hash.slice(1);
  route.value = Object.hasOwn(views, name)
    ? name
    : site.value?.layout === "home"
      ? "home"
      : "park";
  err.value = "";
  confirm.value = "";
  msg.value = "";
  dialog.value?.close();
  document.title = views[route.value] + " · 知华游乐排队";
  window.scrollTo(0, 0);
}
function notify(text) {
  clearTimeout(toast);
  msg.value = text;
  toast = setTimeout(() => (msg.value = ""), 3500);
}
async function api(path, data) {
  const r = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: { "X-Queue": "1", "Content-Type": "application/json" },
          body: JSON.stringify(data),
          signal: AbortSignal.timeout(10000),
        }
      : { signal: AbortSignal.timeout(10000) },
  );
  const value = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Error(
      value.error ||
        (r.status === 429 ? "操作频繁，请稍后重试" : "服务暂不可用"),
    );
  return value;
}
function speak(text) {
  if (!window.speechSynthesis) {
    err.value = "当前浏览器不支持语音";
    return;
  }
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "zh-CN";
  speechSynthesis.speak(u);
}
function receive(data) {
  const before = q.value;
  if (before && voice.value && route.value === "screen")
    for (const code of keys) {
      const changed = data.rides[code].current.filter(
        (x) =>
          !x.boarded &&
          !before.rides[code].current.some(
            (y) => y.code === x.code && y.calls === x.calls,
          ),
      );
      if (changed.length)
        speak(
          data.site.services[code] +
            "，请" +
            changed.map((x) => x.code.split("").join(" ")).join("，") +
            "到检票口",
        );
    }
  if (before?.site.layout !== data.site.layout) tab.value = 0;
  if (
    before &&
    (before.site.version !== data.site.version ||
      before.dates[0] !== data.dates[0]) &&
    dialog.value?.open
  ) {
    dialog.value.close();
    notify("项目已更新，请重新选择");
  }
  q.value = data;
  offline.value = false;
  if (!data.dates.includes(day.value)) day.value = data.dates[0];
  if (!before) changePage();
  if (route.value === "desk" && !data.signedIn) dialog.value?.close();
  if (
    confirm.value &&
    confirm.value !== "cancel" &&
    !current.value.some((t) => t.id === confirm.value)
  )
    confirm.value = "";
}
async function refresh() {
  if (pending.value) return;
  const n = ++serial;
  try {
    const data = await api("state");
    if (n === serial) receive(data);
  } catch {
    if (n === serial) offline.value = true;
  }
}
async function execute(work) {
  if (pending.value) return;
  pending.value = true;
  serial++;
  err.value = "";
  msg.value = "";
  try {
    await work();
  } catch (e) {
    err.value =
      e.name === "TimeoutError" || e.name === "TypeError"
        ? "连接中断，请核对号码后重试"
        : e.message;
  } finally {
    pending.value = false;
    await refresh();
  }
}
function auth(out = false) {
  return execute(async () => {
    await api(
      out ? "logout" : "login",
      out ? {} : { login: login.value.trim(), password: password.value },
    );
    password.value = "";
    receive(await api("state"));
    confirm.value = "";
    dialog.value?.close();
  });
}
function open(key) {
  pick.value = key;
  size.value = 1;
  agreed.value = false;
  previewVersion = site.value.version;
  assistVersion = rides.value[key].version;
  if (route.value === "desk") day.value = today.value;
  err.value = "";
  dialog.value.showModal();
}
function submit(op, extra = {}) {
  const entry = op === "take" || op === "assist",
    key = entry ? pick.value : k.value;
  const data = {
    op,
    epoch: q.value.epoch,
    siteVersion: entry ? previewVersion : site.value.version,
    ...extra,
  };
  if (entry)
    Object.assign(data, {
      size: size.value,
      agreed: agreed.value,
      day: day.value,
      service: key,
    });
  if (route.value === "desk")
    Object.assign(data, {
      desk: key,
      version: entry
        ? assistVersion
        : confirm.value && op === "missed"
          ? assistVersion
          : ride.value.version,
    });
  return execute(async () => {
    const state = await api("change", data);
    receive(state);
    confirm.value = "";
    if (entry) {
      dialog.value.close();
      if (op === "take") location.hash = "ticket";
      else
        notify(
          "已取号 " +
            state.tickets.filter((t) => t.service === key).at(-1).code,
        );
    }
    if (op === "cancel") location.hash = "history";
    if (op === "done") notify("本轮已结束");
    if (op === "recall") notify("已重新叫号");
  });
}
function checkMiss(t) {
  assistVersion = ride.value.version;
  confirm.value = t.id;
}
function full() {
  if (document.fullscreenElement) document.exitFullscreen();
  else
    document.documentElement
      .requestFullscreen()
      .catch(() => (err.value = "浏览器无法开启全屏"));
}
function say() {
  voice.value = !voice.value;
  if (voice.value) speak("已开启叫号播报");
  else window.speechSynthesis?.cancel();
}
onMounted(() => {
  addEventListener("hashchange", changePage);
  refresh();
  interval = setInterval(refresh, 2500);
});
onUnmounted(() => {
  clearInterval(interval);
  clearTimeout(toast);
  removeEventListener("hashchange", changePage);
});
</script>
<template>
  <div v-if="!q" class="loading">
    {{ offline ? "连接中断，正在重试" : "正在读取园区信息…" }}
  </div>
  <div
    v-else
    class="rd"
    :class="{ visitor: !['desk', 'screen'].includes(route) }"
    :style="{
      '--accent': ['desk', 'screen'].includes(route)
        ? colors.blue
        : colors[site.theme],
    }"
    @keydown.esc="confirm = ''"
  >
    <header>
      <a class="rd-brand" href="#park"
        ><img :src="'/brand/logo.jpg'" alt="" />知华科技</a
      >
      <span>游乐排队</span>
      <nav v-if="route === 'screen'">
        <button @click="say">{{ voice ? "关闭播报" : "开启播报" }}</button
        ><button @click="full">全屏</button><a href="#desk">检票台</a>
      </nav>
      <nav v-else-if="route === 'desk'">
        <a href="#park">游客端</a><a href="#screen">叫号大屏</a
        ><a v-if="q.signedIn" href="/admin.html">运营管理</a
        ><button v-if="q.signedIn" @click="auth(true)">退出</button>
      </nav>
      <nav v-else><a href="#info">园区信息</a><a href="#desk">员工入口</a></nav>
    </header>
    <div v-if="offline" class="alert" role="alert">网络中断，正在重新连接</div>
    <div v-if="err && !dialog?.open" class="alert" role="alert">
      {{ err }} <button @click="err = ''">关闭</button>
    </div>
    <div v-if="msg" class="toast" role="status">{{ msg }}</div>
    <main v-if="route === 'screen'" class="board">
      <h1>{{ site.name }} <span>入场叫号</span></h1>
      <section v-for="key in keys" :key="key">
        <div>
          <h2>{{ site.services[key] }}</h2>
          <p>{{ site.intro[key] }}</p>
        </div>
        <strong>{{
          !rides[key].open
            ? "已暂停"
            : rides[key].current
                .filter((x) => !x.boarded)
                .map((x) => x.code)
                .join("　") ||
              (rides[key].current.length ? "本轮已入场" : "等候叫号")
        }}</strong>
        <div>等候 {{ rides[key].schedule[0].people }} 人</div>
      </section>
    </main>
    <main v-else-if="route === 'desk'" class="staff">
      <form v-if="!q.signedIn" class="sign" @submit.prevent="auth()">
        <h1>员工登录</h1>
        <p>{{ site.name }} · 检票台</p>
        <label
          >账号<input v-model="login" required autocomplete="username"
        /></label>
        <label
          >密码<input
            v-model="password"
            type="password"
            autocomplete="current-password"
            required
        /></label>
        <button class="primary" :disabled="pending">登录</button>
      </form>
      <div v-else-if="!ride" class="empty">
        当前账号未分配检票口　<a href="/admin.html">进入运营管理</a>
      </div>
      <template v-else>
        <div class="row choices">
          <h1>检票台</h1>
          <select
            v-if="q.admin"
            v-model="selected"
            aria-label="检票口"
            @change="
              confirm = '';
              query = '';
              err = '';
            "
          >
            <option v-for="key in keys" :key="key" :value="key">
              {{ key }} · {{ site.services[key] }}
            </option>
          </select>
          <h2 v-else>{{ site.services[k] }}</h2>
          <span :class="ride.open ? 'open' : 'paused'">{{
            ride.open ? "开放中" : "已暂停"
          }}</span
          ><i />
          <button
            v-if="q.manageRules"
            :disabled="pending"
            @click="submit(ride.open ? 'pause' : 'resume')"
          >
            {{ ride.open ? "暂停项目" : "恢复项目" }}
          </button>
          <button :disabled="!ride.open || pending" @click="open(k)">
            现场取号
          </button>
        </div>
        <section class="round">
          <div class="row">
            <h2>第 {{ ride.round + (current.length ? 0 : 1) }} 轮</h2>
            <span
              >{{ current.length ? "已入场" : "预计入场" }}
              <b>{{
                current.length
                  ? sum(current.filter((t) => t.started))
                  : sum(tickets.filter((t) => ride.next.includes(t.id)))
              }}</b>
              / {{ site.seats[k] }} 人</span
            ><span v-if="current.length"
              >待入场 {{ sum(current.filter((t) => !t.started)) }} 人 · 空位
              {{ site.seats[k] - sum(current) }} 个</span
            ><i />
            <button
              v-if="current.length"
              class="primary"
              :disabled="pending || current.some((t) => !t.started)"
              @click="submit('done')"
            >
              结束本轮
            </button>
            <button
              v-else
              class="primary"
              :disabled="pending || !ride.next.length || !ride.open"
              @click="submit('next', { id: ride.next[0] })"
            >
              本轮叫号
            </button>
          </div>
          <div
            class="seatbar"
            :aria-label="'每轮容量 ' + site.seats[k] + ' 人'"
          >
            <span
              v-for="n in site.seats[k]"
              :key="n"
              :class="{
                filled: n <= sum(current.filter((t) => t.started)),
                reserved:
                  n <=
                  sum(
                    current.length
                      ? current
                      : tickets.filter((t) => ride.next.includes(t.id)),
                  ),
              }"
            />
          </div>
          <div v-if="!current.length" class="inqueue">
            {{
              ride.next.length
                ? "本轮名单　" +
                  tickets
                    .filter((t) => ride.next.includes(t.id))
                    .map((t) => t.code + "（" + t.size + " 人）")
                    .join("　")
                : "暂无可叫号码"
            }}
          </div>
          <div v-for="t in current" :key="t.id" class="row group">
            <strong>{{ t.code }}</strong
            ><span>{{ t.size }} 人</span
            ><span>{{
              t.started ? "已入场" : "已呼叫 " + t.calls + " 次"
            }}</span
            ><i />
            <template v-if="!t.started">
              <template v-if="confirm === t.id"
                ><button @click="confirm = ''">返回</button
                ><button
                  class="danger"
                  :disabled="pending"
                  @click="submit('missed', { id: t.id })"
                >
                  确认过号
                </button></template
              >
              <template v-else
                ><button :disabled="pending" @click="checkMiss(t)">过号</button
                ><button
                  :disabled="pending || !ride.open"
                  @click="submit('recall', { id: t.id })"
                >
                  重呼</button
                ><button
                  class="primary"
                  :disabled="pending || !ride.open"
                  @click="submit('serve', { id: t.id })"
                >
                  核验入场
                </button></template
              >
            </template>
          </div>
        </section>
        <div class="row filters">
          <h2>
            今日等候（{{ ride.schedule[0].groups }} 组 ·
            {{ ride.schedule[0].people }} 人）
          </h2>
          <i />
          <input
            v-model="query"
            type="search"
            placeholder="查找号码"
            aria-label="查找号码"
          /><label><input v-model="allDates" type="checkbox" />含预约</label>
        </div>
        <div class="scroll">
          <table>
            <thead>
              <tr>
                <th>号码</th>
                <th>同行人数</th>
                <th>游玩日期</th>
                <th>取号时间</th>
                <th>顺序</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="t in waiting" :key="t.id">
                <td data-label="号码">
                  <b>{{ t.code }}</b>
                </td>
                <td data-label="同行人数">{{ t.size }} 人</td>
                <td data-label="游玩日期">{{ t.day.slice(5) }}</td>
                <td data-label="取号时间">{{ time(t.at) }}</td>
                <td data-label="顺序">
                  {{
                    t.day !== today
                      ? "预约"
                      : ride.next.includes(t.id)
                        ? current.length
                          ? "下一轮"
                          : "本轮"
                        : "候场"
                  }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="!waiting.length" class="empty">
          {{ query ? "无匹配号码" : "暂时无人等候" }}
        </div>
      </template>
    </main>
    <main v-else class="mobile">
      <div class="row park-title">
        <h1>
          {{ ["home", "park"].includes(route) ? site.name : views[route] }}
        </h1>
        <i /><a v-if="site.layout === 'home' && route !== 'home'" href="#home"
          >园区主页</a
        ><small v-else>{{ site.hours }}</small>
      </div>
      <template v-if="route === 'home'">
        <div class="home-art">
          <RideIcon v-for="key in keys" :key="key" :ride="key" />
        </div>
        <a
          v-for="item in ['park', 'ticket', 'history', 'info']"
          :key="item"
          class="home-link"
          :href="'#' + item"
          >{{ views[item] }} <span>›</span></a
        >
      </template>
      <template v-else-if="route === 'park'">
        <div class="days">
          <button
            v-for="(d, i) in q.dates"
            :key="d"
            :aria-pressed="day === d"
            @click="day = d"
          >
            <small>{{
              i === 0
                ? "今天"
                : i === 1
                  ? "明天"
                  : "周" +
                    "日一二三四五六"[
                      new Date(d + "T12:00:00+08:00").getUTCDay()
                    ]
            }}</small
            >{{ d.slice(5).replace("-", "/") }}
          </button>
        </div>
        <a v-if="active" href="#ticket" class="home-link ticketlink"
          >{{ active.code }} · {{ site.services[active.service] }}
          <span>{{ label(active) }} ›</span></a
        >
        <div v-if="site.layout === 'tabs'" class="types">
          <button
            v-for="(s, i) in ['全部', ...site.groups]"
            :key="i"
            :aria-pressed="i === tab"
            @click="tab = i"
          >
            {{ s }}
          </button>
        </div>
        <template v-for="(g, i) in groups" :key="i">
          <section v-if="site.layout !== 'tabs' || !tab || tab === i + 1">
            <button
              v-if="site.layout === 'fold'"
              class="fold"
              @click="tab = tab === i + 1 ? -1 : i + 1"
            >
              {{ g.name }} <span>{{ !tab || tab === i + 1 ? "−" : "+" }}</span>
            </button>
            <template v-if="site.layout !== 'fold' || !tab || tab === i + 1">
              <div v-for="key in g.keys" :key="key" class="attraction">
                <div class="tile" :class="'pic' + key">
                  <RideIcon :ride="key" />
                </div>
                <div class="rdesc">
                  <h2>{{ site.services[key] }}</h2>
                  <p>
                    {{ dayInfo(key).groups }} 组 ·
                    {{ dayInfo(key).people }} 人等候
                  </p>
                  <small
                    >{{ site.seats[key] }} 人 / 轮 ·
                    {{ site.minutes[key] }} 分钟</small
                  >
                </div>
                <div class="choose">
                  <strong>{{ waitText(key) }}</strong
                  ><button
                    class="primary"
                    :disabled="
                      !rides[key].open || !!active || !dayInfo(key).remaining
                    "
                    @click="open(key)"
                  >
                    {{ day === today ? "排队" : "预约" }}
                  </button>
                </div>
              </div>
            </template>
          </section></template
        >
      </template>
      <template v-else-if="route === 'ticket'">
        <section v-if="active" class="stub">
          <div class="row">
            <h2>{{ site.services[active.service] }}</h2>
            <i /><span>{{ active.size }} 人</span>
          </div>
          <div class="code">
            <strong>{{ active.code }}</strong>
            <h2 aria-live="polite">
              {{
                !rides[active.service].open && !active.started
                  ? "号码保留"
                  : label(active)
              }}
            </h2>
            <p>{{ site.intro[active.service] }}</p>
          </div>
          <p
            v-if="!rides[active.service].open && !active.started"
            class="alert"
          >
            项目暂停，号码保留
          </p>
          <div class="row"><span>游玩日期</span><i />{{ active.day }}</div>
          <div v-if="active.status === 'waiting'" class="row">
            <span>前方 {{ active.ahead }} 人</span><i />{{
              active.turn === 1
                ? "下一轮"
                : "前方还有 " + (active.turn - 1) + " 轮"
            }}
          </div>
          <div v-else class="row">
            <span>轮次</span><i />第 {{ active.round }} 轮
          </div>
          <template v-if="active.status === 'waiting'"
            ><div v-if="confirm === 'cancel'" class="row">
              <button @click="confirm = ''">保留号码</button
              ><button
                class="danger"
                @click="submit('cancel', { id: active.id })"
              >
                确认取消
              </button>
            </div>
            <button v-else @click="confirm = 'cancel'">
              取消排队
            </button></template
          >
        </section>
        <div v-else class="empty">
          暂无排队号码
          <p><a href="#park">选择项目</a>　<a href="#history">游玩记录</a></p>
        </div>
      </template>
      <template v-else-if="route === 'history'">
        <section v-for="t in mine" :key="t.id" class="history">
          <div class="row">
            <h2>{{ site.services[t.service] }} · {{ t.code }}</h2>
            <i />{{ label(t) }}
          </div>
          <p>{{ t.day }}　{{ t.size }} 人</p>
          <div v-if="t.status === 'done'" class="rating">
            <span>{{ t.rating ? "我的评分" : "评价本次游玩" }}</span
            ><button
              v-for="n in 5"
              :key="n"
              :disabled="!!t.rating || pending"
              :aria-label="n + '分'"
              :class="{ scored: n <= t.rating }"
              @click="submit('rate', { id: t.id, rating: n })"
            >
              {{ n }} 分
            </button>
          </div>
        </section>
        <div v-if="!mine.length" class="empty">暂无记录</div>
      </template>
      <template v-else-if="route === 'info'">
        <h2>{{ site.name }}</h2>
        <p>{{ site.hours }}　{{ site.address }}</p>
        <a v-if="site.phone" :href="'tel:' + site.phone">{{ site.phone }}</a>
        <div v-for="n in site.news" :key="n[0]" class="history">
          <h2>{{ n[0] }}</h2>
          <p>{{ n[1] }}</p>
        </div>
        <p class="about">
          <a href="https://www.zhuatech.cn/">知华科技 · RideDesk 1.0.0</a
          ><br />上海如静知华信息科技有限公司<br />商业授权微信 zhuatech /
          zhuatech2
        </p>
      </template>
      <footer v-if="route !== 'home'">
        <a
          v-for="page in ['park', 'ticket', 'history']"
          :key="page"
          :class="{ now: route === page }"
          :href="'#' + page"
          >{{ views[page] }}</a
        >
      </footer>
    </main>
    <dialog ref="dialog" @close="err = ''">
      <form
        v-if="pick"
        @submit.prevent="submit(route === 'desk' ? 'assist' : 'take')"
      >
        <div class="row">
          <h2>{{ site.services[pick] }}</h2>
          <i /><button type="button" aria-label="关闭" @click="dialog.close()">
            ×
          </button>
        </div>
        <p>{{ site.intro[pick] }}</p>
        <p>{{ day }} · 每轮 {{ site.seats[pick] }} 人</p>
        <fieldset>
          <legend>同行人数</legend>
          <button
            v-for="n in maxCount"
            :key="n"
            type="button"
            :aria-pressed="n === size"
            @click="size = n"
          >
            {{ n }}
          </button>
        </fieldset>
        <template v-if="route !== 'desk'"
          ><p>{{ site.notice }}</p>
          <label
            ><input
              v-model="agreed"
              type="checkbox"
              required
            />已阅读排队须知</label
          ></template
        >
        <p v-if="err" role="alert">{{ err }}</p>
        <button
          class="primary"
          :disabled="
            pending ||
            size > maxCount ||
            !rides[pick].open ||
            (route !== 'desk' && !agreed)
          "
        >
          {{ size > maxCount ? "剩余名额不足" : "确认取号" }}
        </button>
      </form>
    </dialog>
  </div>
</template>
