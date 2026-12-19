var DB_URL = "https://tigray-1c365-default-rtdb.firebaseio.com";
var BOT_USERNAME = "RobelPosBot";

if (parseInt(localStorage.getItem("sys_exp_time") || "0", 10) <= Date.now()) {
  window.location.href = "index.html";
}

function safeParse(key, fallback) {
  try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch (e) { return fallback; }
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function printHtml(title, bodyHtml) {
  var old = document.getElementById("printFrame");
  if (old) old.parentNode.removeChild(old);
  var f = document.createElement("iframe");
  f.id = "printFrame";
  f.style.cssText = "position:fixed;left:-9999px;top:0;width:320px;height:600px;border:0;";
  document.body.appendChild(f);
  var d = f.contentWindow.document;
  d.open();
  d.write("<!DOCTYPE html><html><head><meta charset=\"UTF-8\"><title>" + title + "</title>" +
    "<style>@page{size:80mm auto;margin:3mm;}" +
    "body{font-family:'Courier New',monospace;font-size:13px;color:#000;margin:0;padding:4px;}" +
    "hr{border:0;border-top:1px dashed #000;}h1{font-size:18px;}</style></head><body>" +
    bodyHtml + "</body></html>");
  d.close();
  setTimeout(function () {
    try { f.contentWindow.focus(); f.contentWindow.print(); }
    catch (e) { alert("Print error: " + e.message); }
  }, 500);
}

function setText(id, text) {
  var el = document.getElementById(id);
  if (el) el.innerText = text;
}

function isDbReady() {
  return typeof DB_URL === "string" && DB_URL.indexOf("YOUR-PROJECT") === -1 && DB_URL.startsWith("https://");
}

// ✅ ማስተካከያ 4: localDayKey() ተጨምሯል
function localDayKey() {
  var d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

// cat ("drink"/"food") ካለ እሱ ይወስናል፤ ከሌለ ብቻ በስም ይገምታል
function isDrinkItem(x) {
  if (!x) return false;
  if (x.cat === "drink") return true;
  if (x.cat === "food") return false;
  return isDrinkName(x.am || x.ti || x.en);
}

function isDrinkName(name) {
  var s = String(name || "").toLowerCase();
  var am = ["ቢራ", "ማይ", "ውሃ", "ቡና", "ሻይ", "ሻሂ", "ለስላሳ", "ኮካ", "ፋንታ", "ስፕራይት", "ሚሪንዳ",
    "ፔፕሲ", "ጭማቂ", "ጁስ", "ወይን", "ጠጅ", "አረቄ", "ውስኪ", "ማኪያቶ", "ካፑቺኖ", "ወተት", "መስተ",
    "ሌሞን", "አቮካዶ", "ማንጎ", "ፓፓያ", "ስትሮቤሪ", "ኮክቴል", "ሞሂቶ"];
  var en = ["beer", "water", "coffee", "tea", "juice", "soda", "coca", "cola", "coke", "pepsi", "wine", "milk",
    "macchiato", "drink", "lemon", "lemonade", "avocado", "mango", "papaya", "strawberry", "cocktail",
    "mojito", "smoothie", "shake", "espresso", "latte", "cappuccino", "sprite", "fanta"];
  var i;
  for (i = 0; i < am.length; i++) if (s.indexOf(am[i]) !== -1) return true;
  for (i = 0; i < en.length; i++) if (new RegExp("\\b" + en[i] + "s?\\b").test(s)) return true;
  return false;
}

// ---------- Global State ----------
var lg = localStorage.getItem("sys_lang") || "am";
var tC = parseInt(localStorage.getItem("tc"), 10) || 12;
var rmC = parseInt(localStorage.getItem("rmc"), 10) || 10;

var roomsData = safeParse("hrooms", {});
var ord = safeParse("ho", {});
var payNotes = safeParse("hpay", {});
var payRefs = safeParse("hrefs", {});
var ordCodes = safeParse("hcodes", {});
var lockedTips = safeParse("htips", {});
var injeraAlerts = safeParse("hinjera", {});
var kitchenStatus = safeParse("hkit_stat", {});
var auditLog = safeParse("haudit", []);
var sls = safeParse("hs", []);
var hst = safeParse("hh", []);
var itemCounts = safeParse("hcounts", {});
var processedOrders = safeParse("hproc", {});
var usedRefs = safeParse("hused_refs", []);
var payAmts = safeParse("hpayamt", {});   // ለእያንዳንዱ ጠረጴዛ የሚጠበቅ የክፍያ መጠን (ከ server ዋጋ የተሰላ)

var bizName = localStorage.getItem("sys_biz_name") || "Tigray POS";
var bizType = localStorage.getItem("sys_biz_type") || "hotel";
var bizId = localStorage.getItem("sys_biz_id") || "biz_000000";
var bankAcc = safeParse("sys_banks", { cbe: "", tb: "", oth: "" });
var pins = safeParse("sys_pins", { owner: "__locked__", cashier: "__locked__", waiter: "__locked__", kitchen: "__locked__" });
var wCfg = safeParse("sys_waiter_cfg", { mode: "all" });
var currentRole = sessionStorage.getItem("sys_role") || "";
var waitersList = safeParse("sys_waiters_list", []);
var activeWaiter = null;
try { activeWaiter = JSON.parse(sessionStorage.getItem("sys_active_waiter") || "null"); } catch (e) {}
var cId = null, curRm = null, isFetchingOrders = false;

var rt = [0, 2, 15];
var rn = ["0%", "2% TOT", "15% VAT"];
var ri = parseInt(localStorage.getItem("sys_tax_idx") || "0", 10);

var tx = {
  ti: {
    logout: "🔒 ቀይር", navTbl: "🍽️ ጣውላ", navKit: "🍳 ኩሽና", navRm: "🛏️ ክፍልታት",
    mb: "➕ ዕቃ/ምግቢ", rb: "📊 ሪፖርት", tw: "ጣውላ", fr: "🟢 ክፉት", oc: "🔴 ተታሒዙ",
    ls: "ንኡስ ድምር", ldisc: "🏷️ ቅናሽ (Discount)", ltp: "ቲፕ (Tip)", lt: "ጠቕላላ ክፍሊት",
    lpayMode: "💳 ኣከፋፍላ", optCash: "💵 ብካሽ (Cash)", optBank: "🏦 ብባንኪ / Telebirr",
    lpaidCash: "💵 ዝተቐበልኩሞ ቅርሺ:", lchange: "መልሲ (Change):",
    pb: "💳 ክፍሊት ተፈጺሙ (ቅብሊት)", mt: "➕ ሓድሽ ምግቢ / መስተ", sf: "💾 መዝግብ",
    rt: "📊 ናይ ዕለት ሽያጥ ሪፖርት", rc: "ዝተኣናገዱ", rtp: "ጠቕላላ ቲፕ", rto: "ጠቕላላ እቶት",
    rcash: "💵 ብካሽ (Cash):", rbank: "🏦 ብባንኪ/Telebirr:",
    shrRep: "📤 ሪፖርት ስደድ", rs: "💾 መዓልቲ ዕጸው",
    topSell: "🏆 ብብዝሒ ዝተሸጡ (Top Selling)", audit: "🚨 ዝተሰረዙ ትእዛዛት (Anti-Theft Log)",
    ht: "📅 ዝሓለፉ መዓልታት ታሪኽ", gl: "ጠቕላላ ዝተኣከበ እቶት",
    setBtn: "⚙️ ምድላው ትካልን PINን (Settings)",
    quickOrd: "🔔 ንቑሓት ትእዛዛት (ንምኽፋት ቁጽሪ ጠውቁ)፦",
    kitTitle: "🍳 ናይ ኩሽና ትእዛዛት (Kitchen Orders)",
    kitSub: "ወጥ ሰራሒ ስልኪ እንተዘይብሉ ካሸር ኣብዚ እናረኣየ ወይ ቲኬት እናሓተመ ክህብ ይኽእል።",
    kitEmpty: "🍳 ኣብዚ ሰዓት ኣብ ኩሽና ዝስራሕ ትእዛዝ የለን።",
    kitCooking: "🟡 ይስራሕ ኣሎ", kitReady: "🟢 በጺሑ ኣሎ!", kitNew: "🆕 ሓድሽ ትእዛዝ",
    btnCooking: "🔥 ይስራሕ ኣሎ", btnReady: "✅ በጺሑ ኣሎ", btnTicket: "🖨️ ቲኬት",
    rmListTitle: "🛏️ መደቀሲ ክፍልታት (Rooms)", rmFree: "🟢 ክፉት (Free)",
    chkOutBtn: "💰 ክፍሊ ዕጾ እሞ ሒሳብ ተቐበል (Check-out)",
    chkInBtn: "✅ ክፍሊ ኣትሕዝ (Check-in)",
    qTi: "📱 ናይ ዓማዊል QR Menu", qSel: "ጣውላ ምረጹ: ",
    prtRec: "🖨️ ሕተም (Print)", shrRec: "📤 ቅብሊት ስደድ", doneRec: "✅ ወድእ",
    pinSub: "ናይ ውልቂ መሕለፊ ቁጽርኹም (PIN) የእትዉ፦", pinBtn: "🔑 እቶ (Login)", pinErr: "❌ ዝተጋገየ PIN እዩ!",
    qtyLbl: "🔢 በዝሒ (Qty):", kitTktBtn: "🖨️ ናይ ኩሽና ቲኬት ሕተም"
  },
  am: {
    logout: "🔒 ቀይር", navTbl: "🍽️ ጠረጴዛ", navKit: "🍳 ኩሽና", navRm: "🛏️ ክፍሎች",
    mb: "➕ ዕቃ/ምግብ", rb: "📊 ሪፖርት", tw: "ጠረጴዛ", fr: "🟢 ክፍት", oc: "🔴 ተይዟል",
    ls: "ንዑስ ድምር", ldisc: "🏷️ ቅናሽ (Discount)", ltp: "ቲፕ (Tip)", lt: "ጠቅላላ ክፍያ",
    lpayMode: "💳 አከፋፈል", optCash: "💵 በካሽ (Cash)", optBank: "🏦 በባንክ / Telebirr",
    lpaidCash: "💵 የተቀበሉት ብር:", lchange: "መልስ (Change):",
    pb: "💳 ክፍያ ተፈጽሟል (ደረሰኝ)", mt: "➕ አዲስ ምግብ / መጠጥ", sf: "💾 መዝግብ",
    rt: "📊 የዕለት ሽያጭ ሪፖርት", rc: "የተስተናገዱ", rtp: "ጠቅላላ ቲፕ", rto: "ጠቅላላ ገቢ",
    rcash: "💵 በካሽ (Cash):", rbank: "🏦 በባንክ/Telebirr:",
    shrRep: "📤 ሪፖርት ላክ", rs: "💾 ቀኑን ዝጋ",
    topSell: "🏆 በብዛት የተሸጡ (Top Selling)", audit: "🚨 የተሰረዙ ትዕዛዞች (Anti-Theft Log)",
    ht: "📅 ያለፉ ቀናት ታሪክ", gl: "ጠቅላላ የተጠራቀመ ገቢ",
    setBtn: "⚙️ የድርጅት እና PIN ቅንብር (Settings)",
    quickOrd: "🔔 ንቁ ትዕዛዞች (ለመክፈት ቁጥሩን ይንኩ)፦",
    kitTitle: "🍳 የኩሽና ትዕዛዞች (Kitchen Orders)",
    kitSub: "ወጥ ሰሪው ስልክ ከሌለው ካሸሩ እዚህ እያየ ወይም ቲኬት እያተመ መስጠት ይችላል።",
    kitEmpty: "🍳 በአሁኑ ሰዓት ኩሽና ውስጥ የሚሰራ ትዕዛዝ የለም።",
    kitCooking: "🟡 እየተሰራ ነው", kitReady: "🟢 ደርሷል!", kitNew: "🆕 አዲስ ትዕዛዝ",
    btnCooking: "🔥 እየተሰራ ነው", btnReady: "✅ ደርሷል", btnTicket: "🖨️ ቲኬት",
    rmListTitle: "🛏️ የመኝታ ክፍሎች (Rooms)", rmFree: "🟢 ክፍት (Free)",
    chkOutBtn: "💰 ክፍሉን ዝጋና ሂሳብ ተቀበል (Check-out)",
    chkInBtn: "✅ ክፍሉን አስይዝ (Check-in)",
    qTi: "📱 የደንበኞች QR Menu", qSel: "ጠረጴዛ ይምረጡ: ",
    prtRec: "🖨️ አትም (Print)", shrRec: "📤 ደረሰኝ ላክ", doneRec: "✅ ጨርስ",
    pinSub: "የግል የይለፍ ቁጥርዎን (PIN) ያስገቡ፦", pinBtn: "🔑 ግባ (Login)", pinErr: "❌ የተሳሳተ PIN ነው!",
    qtyLbl: "🔢 ብዛት (Qty):", kitTktBtn: "🖨️ የኩሽና ቲኬት አትም"
  },
  en: {
    logout: "🔒 Switch", navTbl: "🍽️ Tables", navKit: "🍳 Kitchen", navRm: "🛏️ Rooms",
    mb: "➕ Add Item", rb: "📊 Report", tw: "Table", fr: "🟢 Available", oc: "🔴 Occupied",
    ls: "Subtotal", ldisc: "🏷️ Discount", ltp: "Tip", lt: "Grand Total",
    lpayMode: "💳 Payment", optCash: "💵 Cash", optBank: "🏦 Bank / Telebirr",
    lpaidCash: "💵 Cash Received:", lchange: "Change:",
    pb: "💳 Complete Payment (Receipt)", mt: "➕ Add New Item", sf: "💾 Save Item",
    rt: "📊 Daily Sales Report", rc: "Served", rtp: "Total Tips", rto: "Total Revenue",
    rcash: "💵 Cash:", rbank: "🏦 Bank/Telebirr:",
    shrRep: "📤 Share Report", rs: "💾 Close Day",
    topSell: "🏆 Top Selling Items", audit: "🚨 Cancelled Orders Log",
    ht: "📅 Past Days History", gl: "Grand Total Revenue",
    setBtn: "⚙️ Business & PIN Settings",
    quickOrd: "🔔 Active Orders (Tap number to open):",
    kitTitle: "🍳 Kitchen Orders",
    kitSub: "Cashier can monitor orders here or print kitchen tickets.",
    kitEmpty: "🍳 No active food orders in the kitchen right now.",
    kitCooking: "🟡 Cooking", kitReady: "🟢 Ready!", kitNew: "🆕 New Order",
    btnCooking: "🔥 Cooking", btnReady: "✅ Ready", btnTicket: "🖨️ Ticket",
    rmListTitle: "🛏️ Guest Rooms", rmFree: "🟢 Free",
    chkOutBtn: "💰 Check-out & Collect Payment",
    chkInBtn: "✅ Book Room (Check-in)",
    qTi: "📱 Customer QR Menu", qSel: "Select Table: ",
    prtRec: "🖨️ Print", shrRec: "📤 Share Receipt", doneRec: "✅ Done",
    pinSub: "Enter your personal PIN:", pinBtn: "🔑 Login", pinErr: "❌ Incorrect PIN!",
    qtyLbl: "🔢 Qty:", kitTktBtn: "🖨️ Print Kitchen Ticket"
  }
};

function playOrderBeep(type) {
  try {
    var ctx = new (window.AudioContext || window.webkitAudioContext)();
    var osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    if (type === 'injera') {
      osc.type = "square"; 
      osc.frequency.setValueAtTime(1200, ctx.currentTime); 
      osc.frequency.setValueAtTime(1500, ctx.currentTime + 0.2);
      gain.gain.setValueAtTime(0.3, ctx.currentTime); 
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
      osc.start(); osc.stop(ctx.currentTime + 0.4);
    } else {
      osc.type = "sine"; 
      osc.frequency.setValueAtTime(880, ctx.currentTime); 
      osc.frequency.setValueAtTime(1100, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.3, ctx.currentTime); 
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
      osc.start(); osc.stop(ctx.currentTime + 0.4);
    }
  } catch (e) {}
}

// ✅ ማስተካከያ 1: itm ከsaveItems በፊት ተዛውሯል
var defaultItems = [
  { id: "itm_1", ti: "ጥብሲ", am: "ጥብስ", en: "Tibs", p: 450, stk: null, cat: "food" },
  { id: "itm_2", ti: "ሽሮ", am: "ሽሮ", en: "Shiro", p: 150, stk: null, cat: "food" },
  { id: "itm_3", ti: "ቢራ", am: "ቢራ", en: "Beer", p: 80, stk: 24, cat: "drink" },
  { id: "itm_4", ti: "ማይ", am: "ውሃ", en: "Water", p: 30, stk: 12, cat: "drink" },
  { id: "itm_5", ti: "ቡን", am: "ቡና", en: "Coffee", p: 25, stk: null, cat: "drink" }
];
var itm = safeParse("hm", null);
if (!Array.isArray(itm) || itm.length === 0) {
  itm = defaultItems;
  localStorage.setItem("hm", JSON.stringify(itm));
}

function saveItems() {
  localStorage.setItem("hm", JSON.stringify(itm));
  clearTimeout(saveItems._t);
  saveItems._t = setTimeout(function () { if (typeof syncHotelOnline === "function") syncHotelOnline(); }, 3000);
}

function msg(s) {
  var m = document.getElementById("msg");
  if (!m) return;
  m.innerText = s; m.style.display = "block";
  clearTimeout(msg._timer);
  msg._timer = setTimeout(function () { m.style.display = "none"; }, 2500);
}

function sh(id) {
  var boxes = ["hB", "kB", "rmB", "rmFormBox", "oB", "mB", "rB", "cB", "qB"];
  for (var i = 0; i < boxes.length; i++) {
    var el = document.getElementById(boxes[i]);
    if (el) el.style.display = "none";
  }
  var target = document.getElementById(id);
  if (target) target.style.display = "block";
  if (id === "hB") { cId = null; drT(); checkHotelLowStock(); }
  if (id === "kB") renderKitchen();
  if (id === "rmB") { curRm = null; drRooms(); }
  if (id === "mB") drM();
  if (id === "rB") { fetchCloudSales(); drR(); }
  if (id === "qB") drQ();
}

function isMyTable(tblNum) {
  if (currentRole !== "waiter" || wCfg.mode !== "assigned" || !activeWaiter) return true;
  var parts = String(activeWaiter.tables || "1-100").split("-");
  var minT = parseInt(parts[0], 10) || 1;
  var maxT = parseInt(parts[1], 10) || 100;
  return tblNum >= minT && tblNum <= maxT;
}

function renderQuickOrders() {
  var bar = document.getElementById("quickOrdersBar");
  var chips = document.getElementById("quickOrderChips");
  if (!bar || !chips) return;
  var activeTables = Object.keys(ord).filter(function (k) { return ord[k] && ord[k].length > 0 && isMyTable(parseInt(k, 10)); });
  if (activeTables.length === 0) { bar.style.display = "none"; return; }
  bar.style.display = "block";
  chips.innerHTML = "";
  activeTables.forEach(function (tNum) {
    var btn = document.createElement("button");
    btn.type = "button";
    var st = kitchenStatus[tNum];
    var icon = (st === "ready") ? "🟢" : (st === "cooking" ? "🟡" : (st === "pending_pay" ? "⏳" : "🔴"));
    btn.style.cssText = "background:#dc2626;color:#fff;padding:5px 10px;border-radius:6px;font-size:12px;font-weight:bold;";
    btn.innerText = icon + " " + tx[lg].tw + " " + tNum;
    btn.onclick = function () { opT(parseInt(tNum, 10)); };
    chips.appendChild(btn);
  });
}

function renderWaiterAlerts() {
  var box = document.getElementById("waiterAlertBox");
  if (!box) return;
  var htmls = [];

  Object.keys(injeraAlerts).forEach(function (tNum) {
    if (injeraAlerts[tNum] && kitchenStatus[tNum] !== "pending_pay" && isMyTable(parseInt(tNum, 10)) && bizType === 'univ') {
      var injTxt = lg === "ti" ? "እንጀራ ሒዞም ኣለዉ! ኬድካ ተቐበል 🫓" : (lg === "en" ? "Brought own Injera! Go collect 🫓" : "እንጀራ ይዘዋል! ሄደህ ተቀበል 🫓");
      var doneTxt = lg === "ti" ? "✅ ተወሲዱ" : (lg === "en" ? "✅ Collected" : "✅ ተወስዷል");
      htmls.push('<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">' +
        '<span>🚨 <b>' + tx[lg].tw + ' ' + tNum + '</b> — ' + injTxt + '</span>' +
        '<button type="button" class="bg" style="padding:4px 8px;font-size:11px;" onclick="collectInjera(' + tNum + ')">' + doneTxt + '</button></div>');
    }
  });

  Object.keys(kitchenStatus).forEach(function (tNum) {
    if (kitchenStatus[tNum] === "ready" && ord[tNum] && isMyTable(parseInt(tNum, 10))) {
      var hasFood = ord[tNum].some(function(item) { 
        return !isDrinkItem(item); 
      });
      if (hasFood) {
        var rdyTxt = lg === "ti" ? "ምግቢ ኩሽና በጺሑ ኣሎ — ውሰድ!" : (lg === "en" ? "Food is ready in kitchen!" : "ምግብ ኩሽና ደርሷል — ውሰድ!");
        htmls.push('<div style="color:#15803d;font-weight:bold;">🔔 ' + tx[lg].tw + ' ' + tNum + ' ' + rdyTxt + '</div>');
      }
    }
  });

  Object.keys(ord).forEach(function (tNum) {
    if (ord[tNum] && kitchenStatus[tNum] !== "pending_pay" && isMyTable(parseInt(tNum, 10))) {
      var drinks = ord[tNum].filter(function (x) { return isDrinkItem(x); });
      if (drinks.length > 0) {
        var dTxt = drinks.map(function (d) { return (d[lg] || d.am) + " x" + (d.qty || 1); }).join(", ");
        var drkLbl = lg === "ti" ? "መስተ ተኣዚዙ: " : (lg === "en" ? "Drinks ordered: " : "መጠጥ ታዟል: ");
        htmls.push('<div style="color:#0369a1;font-weight:bold;">🥤 ' + tx[lg].tw + ' ' + tNum + ' ' + drkLbl + escapeHtml(dTxt) + '</div>');
      }
    }
  });

  if (htmls.length > 0) { box.style.display = "block"; box.innerHTML = htmls.join(""); }
  else { box.style.display = "none"; }
}

function collectInjera(tNum) {
  delete injeraAlerts[tNum];
  localStorage.setItem("hinjera", JSON.stringify(injeraAlerts));
  renderWaiterAlerts();
  renderKitchen();
  msg("✅");
}
function checkHotelLowStock() {
  var alerts = [];
  for (var i = 0; i < itm.length; i++) {
    if (itm[i].stk !== null && itm[i].stk !== undefined && itm[i].stk <= 5) {
      var lowTxt = lg === "ti" ? "ይውዳእ ኣሎ (" + itm[i].stk + " ጥራይ ተሪፉ)" : (lg === "en" ? "Low stock (" + itm[i].stk + " left)" : "እያለቀ ነው (" + itm[i].stk + " ብቻ ቀርቷል)");
      alerts.push("⚠️ " + escapeHtml(itm[i][lg] || itm[i].am) + " " + lowTxt);
    }
  }
  var b = document.getElementById("hotelAlertBanner");
  if (!b) return;
  if (alerts.length > 0) { b.style.display = "block"; b.innerHTML = alerts.join("<br>"); }
  else { b.style.display = "none"; }
}

function sLg() {
  var sel = document.getElementById("lg");
  if (sel && tx[sel.value]) { lg = sel.value; localStorage.setItem("sys_lang", lg); }
  var d = tx[lg];
  setText("ti", (bizType === "univ" ? "🎓 " : "🍽️ ") + bizName);
  setText("logoutBtn", d.logout); setText("navTblBtn", d.navTbl); setText("navKitBtn", d.navKit); setText("navRmBtn", d.navRm);
  setText("mgB", d.mb); setText("rpB", d.rb);
  setText("lS", d.ls); setText("lDisc", d.ldisc); setText("lTp", d.ltp); setText("lT", d.lt);
  setText("lPayMode", d.lpayMode); setText("optTblCash", d.optCash); setText("optTblBank", d.optBank);
  setText("lPaidCash", d.lpaidCash); setText("lChange", d.lchange);
  setText("pB", d.pb); setText("mTi", d.mt); setText("sFB", d.sf);
  setText("rTi", d.rt); setText("rCL", d.rc); setText("rTpL", d.rtp);
  setText("rTL", d.rto); setText("rCashLbl", d.rcash); setText("rBankLbl", d.rbank);
  setText("shrRepBtn", d.shrRep); setText("rsB", d.rs);
  setText("topSellTitle", d.topSell); setText("auditTitle", d.audit);
  setText("hTi", d.ht); setText("gLb", d.gl); setText("settingsNavBtn", d.setBtn);
  setText("quickOrdTitle", d.quickOrd); setText("kitTitle", d.kitTitle); setText("kitSub", d.kitSub);
  setText("rmListTitle", d.rmListTitle); setText("chkOutBtn", d.chkOutBtn); setText("chkInBtn", d.chkInBtn);
  setText("qTi", d.qTi); setText("qSelLbl", d.qSel);
  setText("prtRecBtn", d.prtRec); setText("shrRecBtn", d.shrRec); setText("doneRecBtn", d.doneRec);
  setText("pinSubTxt", d.pinSub); setText("pinLoginBtn", d.pinBtn);
  setText("qtyLbl", d.qtyLbl); setText("kitTktBtn", d.kitTktBtn);
  setText("txB", "Tax: " + rn[ri]); setText("tL", "Tax " + rn[ri]);

  drT(); renderQuickOrders(); renderWaiterAlerts(); checkHotelLowStock();
  if (cId) opT(cId);
}

function drT() {
  var b = document.getElementById("tbls");
  if (!b) return;
  b.innerHTML = "";
  var d = tx[lg];
  for (var i = 1; i <= tC; i++) {
    if (!isMyTable(i)) continue;
    var o = ord[i] && ord[i].length > 0;
    var v = document.createElement("div");
    v.className = "card " + (o ? "occ" : "free");
    var stBadge = "";
    if (o && kitchenStatus[i] === "pending_pay") stBadge = '<br><span style="font-size:10px;background:#fee2e2;color:#991b1b;padding:2px 5px;border-radius:4px;">⏳ ክፍያ ይጠብቃል</span>';
    if (o && kitchenStatus[i] === "cooking") stBadge = '<br><span style="font-size:10px;background:#fef08a;color:#854d0e;padding:2px 5px;border-radius:4px;">' + d.kitCooking + '</span>';
    if (o && kitchenStatus[i] === "ready") stBadge = '<br><span style="font-size:10px;background:#bbf7d0;color:#166534;padding:2px 5px;border-radius:4px;">' + d.kitReady + '</span>';
    var codeTag = (o && ordCodes[i]) ? ('<br><span style="font-size:10px;background:#fff;padding:2px 5px;border-radius:4px;">' + escapeHtml(ordCodes[i]) + "</span>") : "";
    v.innerHTML = escapeHtml(d.tw) + " " + i + "<br><small>" + escapeHtml(o ? d.oc : d.fr) + "</small>" + stBadge + codeTag;
    v.setAttribute("onclick", "opT(" + i + ")");
    b.appendChild(v);
  }
}
function renderKitchen() {
  var box = document.getElementById("kitchenOrdersList");
  if (!box) return;
  box.innerHTML = "";
  var d = tx[lg];
  var activeTables = Object.keys(ord).filter(function (k) { return ord[k] && ord[k].length > 0; });
  var hasFood = false;

  activeTables.forEach(function (tNum) {
    if (kitchenStatus[tNum] === "pending_pay") return;
    var foods = ord[tNum].filter(function (x) { return !isDrinkItem(x); });
    if (foods.length === 0) return; 
    hasFood = true;

    var st = kitchenStatus[tNum] || "new";
    var card = document.createElement("div");
    card.style.cssText = "background:#fffbeb;border:2px solid #f59e0b;padding:12px;border-radius:10px;margin-bottom:10px;";
    var itemsHtml = foods.map(function (f) { return "<li><b>" + escapeHtml(f[lg] || f.am) + "</b> x " + (f.qty || 1) + "</li>"; }).join("");
    var injMsg = lg === "ti" ? "🚨 ዓሚል ናይ ባዕሉ እንጀራ ሒዙ ኣሎ 🫓" : (lg === "en" ? "🚨 Customer brought own Injera 🫓" : "🚨 ደንበኛው የራሱን እንጀራ ይዟል 🫓");
    
    var injTag = (bizType === 'univ' && injeraAlerts[tNum])
      ? '<div style="background:#dc2626;color:#fff;padding:4px 8px;border-radius:6px;font-size:12px;margin:6px 0;">' + injMsg + '</div>'
      : "";

    var codeTag = ordCodes[tNum] ? ' <span style="font-size:12px;background:#fef08a;color:#854d0e;padding:2px 6px;border-radius:4px;">🔖 ' + escapeHtml(ordCodes[tNum]) + '</span>' : '';

    card.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;">' +
        '<b style="font-size:16px;color:#0f172a;">📍 ' + d.tw + ' ' + tNum + codeTag + '</b>' +
        '<span style="font-size:12px;font-weight:bold;color:#0284c7;">' + (st === "ready" ? d.kitReady : (st === "cooking" ? d.kitCooking : d.kitNew)) + '</span>' +
      '</div>' + injTag +
      '<ul style="margin:6px 0;padding-left:20px;font-size:14px;">' + itemsHtml + '</ul>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-top:8px;">' +
        '<button type="button" class="bo" style="padding:8px;font-size:12px;" onclick="setKitchenStatus(' + tNum + ',\'cooking\')">' + d.btnCooking + '</button>' +
        '<button type="button" class="bg" style="padding:8px;font-size:12px;" onclick="setKitchenStatus(' + tNum + ',\'ready\')">' + d.btnReady + '</button>' +
        '<button type="button" class="bb" style="padding:8px;font-size:12px;" onclick="printKitchenTicket(' + tNum + ')">' + d.btnTicket + '</button>' +
      '</div>';
    if (currentRole === "kitchen") {
      Array.prototype.slice.call(card.querySelectorAll("button")).forEach(function (b) {
        if ((b.getAttribute("onclick") || "").indexOf("'ready'") === -1) b.remove();
      });
    }
    box.appendChild(card);
  });

  if (!hasFood) {
    box.innerHTML = '<div style="text-align:center;color:#64748b;padding:20px;">' + d.kitEmpty + '</div>';
  }
}
function setKitchenStatus(tNum, status) {
  if (currentRole === "kitchen" ? status !== "ready" : !canEditOrders()) { denyRole(); return; }   // ወጥ ሰሪ «ደርሷል» ብቻ
  if (kitchenStatus[tNum] === "pending_pay") {
    alert("⛔ ክፍያው ገና አልተረጋገጠም! ካሸር ሳያጸድቅ ወደ ኩሽና አይገባም።");
    return;
  }
  kitchenStatus[tNum] = status;
  localStorage.setItem("hkit_stat", JSON.stringify(kitchenStatus));
  
  renderKitchen(); drT(); renderQuickOrders(); renderWaiterAlerts();
  if (status === "ready") { playOrderBeep('normal'); msg("🔔 " + tx[lg].tw + " " + tNum + " — " + tx[lg].kitReady); }
  else { msg("🔥 " + tx[lg].tw + " " + tNum + " — " + tx[lg].kitCooking); }
}

function printKitchenTicket(tNum) {
  if (!canEditOrders()) { denyRole(); return; }
  if (!tNum || !ord[tNum]) return;
  var tm = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  var lines = ord[tNum].map(function (item) {
    return "<div><b>" + escapeHtml(item[lg] || item.am) + " x " + (item.qty || 1) + "</b></div>";
  }).join("");
  
  var inj = (bizType === 'univ' && injeraAlerts[tNum]) 
    ? "<hr><div style='text-align:center;font-size:16px;color:#dc2626;'><b>🚨 የደንበኛ እንጀራ!</b><br>በእንጀራው ላይ ይህን ኮድ ያስቀምጡ 👇</div>" 
    : "";
    
  var codeHtml = ordCodes[tNum] 
    ? "<h1 style='text-align:center;margin:10px 0;padding:8px;border:2px dashed #000;background:#fef08a;'>🔖 " + escapeHtml(ordCodes[tNum]) + "</h1>" 
    : "";

  printHtml("Kitchen Ticket",
    "<center><b>🍳 KITCHEN TICKET</b><br>" + escapeHtml(tx[lg].tw) + " " + tNum + " | " + tm + "</center>" +
    codeHtml + inj + "<hr>" + lines);
}
function opT(id) {
  cId = id;
  sh("oB");
  setText("tTi", tx[lg].tw + " " + id);

  var discEl = document.getElementById("discIn"); if (discEl) discEl.value = 0;
  var paidEl = document.getElementById("paidCashIn"); if (paidEl) paidEl.value = "";
  setText("changeOut", "0 ETB");
  var smsIn = document.getElementById("smsPasteIn"); if (smsIn) smsIn.value = "";
  setText("smsVerifyResult", "");
  var qIn = document.getElementById("hotelQtyIn"); if (qIn) qIn.value = 1;

  var cBox = document.getElementById("ordCodeBadge");
  if (cBox) {
    if (ordCodes[id]) { cBox.style.display = "block"; cBox.innerText = "🔖 Code: " + ordCodes[id]; }
    else { cBox.style.display = "none"; }
  }

  var kBox = document.getElementById("kitchenStatusBadge");
  if (kBox) {
    var st = kitchenStatus[id];
    if (st && st !== "pending_pay") {
      kBox.style.display = "block";
      kBox.innerText = (st === "ready") ? tx[lg].kitReady : tx[lg].kitCooking;
    } else { kBox.style.display = "none"; }
  }

  var pBox = document.getElementById("payInfoBox");
  var smsBox = document.getElementById("smsVerifyBox");
    var cashAlertBox = document.getElementById("cashAlertBox");
  if (cashAlertBox) {
    if (payNotes[id] && payNotes[id].indexOf("Cash") !== -1 && payNotes[id].indexOf("Verified") === -1) {
      cashAlertBox.style.display = "block";
      cashAlertBox.innerHTML = "💵 ይህ ትዕዛዝ በካሽ ነው! ደንበኛው እስኪመጣ ይጠብቁ።";
    } else {
      cashAlertBox.style.display = "none";
    }
  }

  if (payNotes[id]) {
    if (pBox) { pBox.style.display = "block"; pBox.innerText = "💳 " + payNotes[id]; }
    if (smsBox) smsBox.style.display = (payRefs[id] || kitchenStatus[id] === "pending_pay") ? "block" : "none";
    var smsView = document.getElementById("custSentSmsView");
    if (smsView) smsView.innerText = payRefs[id] || "Cash Payment";
    var appBtn = document.getElementById("approvePayBtn");
    if (appBtn) appBtn.style.display = (kitchenStatus[id] === "pending_pay") ? "block" : "none";
  } else {
    if (pBox) pBox.style.display = "none";
    if (smsBox) smsBox.style.display = "none";
  }

  var tpInput = document.getElementById("tpIn");
  var lockBadge = document.getElementById("tpLockBadge");
  if (tpInput) {
    if (lockedTips[id] && lockedTips[id] > 0) {
      tpInput.value = lockedTips[id]; tpInput.readOnly = true; tpInput.style.background = "#dcfce7";
      if (lockBadge) lockBadge.style.display = "inline";
    } else {
      tpInput.value = 0; tpInput.readOnly = false; tpInput.style.background = "#fff";
      if (lockBadge) lockBadge.style.display = "none";
    }
  }

  var g = document.getElementById("mGr");
  if (g) {
    g.innerHTML = "";
    for (var i = 0; i < itm.length; i++) {
      var btn = document.createElement("button");
      btn.className = "mb";
      var stkTxt = (itm[i].stk !== null && itm[i].stk !== undefined) ? (' <small style="color:#64748b;">(' + itm[i].stk + ")</small>") : "";
      btn.innerHTML = "<b>" + escapeHtml(itm[i][lg] || itm[i].am) + "</b>" + stkTxt + "<br>" + itm[i].p + " ETB";
      btn.setAttribute("onclick", "adI(" + i + ")");
      g.appendChild(btn);
    }
  }
  clc();
}
function approveBankPayment() {
  if (!cId) return;
  if (currentRole !== "owner" && currentRole !== "cashier") {
    alert("❌ ክፍያ ማጽደቅ የሚችለው ካሸር ወይም ባለቤት ብቻ ነው!");
    return;
  }
  if (payRefs[cId]) {
    var cleanRef = String(payRefs[cId]).trim().toLowerCase();
    if (usedRefs.indexOf(cleanRef) !== -1) {
      alert("⛔ ማስጠንቀቂያ! ይህ Ref ቁጥር (" + payRefs[cId] + ") ቀድሞ ጥቅም ላይ ውሏል!");
      return;
    }
    usedRefs.unshift(cleanRef);
    localStorage.setItem("hused_refs", JSON.stringify(usedRefs));
  }
  kitchenStatus[cId] = "new";
  localStorage.setItem("hkit_stat", JSON.stringify(kitchenStatus));
  payNotes[cId] = "✅ Verified by Cashier";
  localStorage.setItem("hpay", JSON.stringify(payNotes));
  playOrderBeep('normal');
  msg("✅ ክፍያው ጸድቆ ወደ ኩሽና ተልኳል!");
  drT(); renderQuickOrders(); renderWaiterAlerts(); renderKitchen(); opT(cId);
}
function rejectOrder(id) {
  if (!id || !ord[id]) return;
  if (currentRole !== "owner" && currentRole !== "cashier") {
    alert("❌ ይህንን ማድረግ የሚችለው ካሸር ወይም ባለቤት ብቻ ነው!");
    return;
  }
  if (!confirm("ይህን ትዕዛዝ በእርግጥ ውድቅ ማድረግ ይፈልጋሉ?")) return;

  var removedItems = ord[id];
  for (var i = 0; i < removedItems.length; i++) {
    var origItem = itm.find(function(x) { return x.id === removedItems[i].id; });
    if (origItem && origItem.stk !== null && origItem.stk !== undefined) {
      origItem.stk += (removedItems[i].qty || 1);
    }
  }
  saveItems();
  
  delete ord[id]; delete ordCodes[id]; delete payNotes[id]; delete payRefs[id]; delete payAmts[id]; 
  delete lockedTips[id]; delete injeraAlerts[id]; delete kitchenStatus[id];
  
  localStorage.setItem("ho", JSON.stringify(ord));
  localStorage.setItem("hcodes", JSON.stringify(ordCodes));
  localStorage.setItem("hpay", JSON.stringify(payNotes));
  localStorage.setItem("hrefs", JSON.stringify(payRefs)); localStorage.setItem("hpayamt", JSON.stringify(payAmts));
  localStorage.setItem("htips", JSON.stringify(lockedTips));
  localStorage.setItem("hinjera", JSON.stringify(injeraAlerts));
  localStorage.setItem("hkit_stat", JSON.stringify(kitchenStatus));
  
  msg("✅ ትዕዛዙ ውድቅ ተደርጓል!");
  sh("hB");
  drT(); renderQuickOrders(); renderWaiterAlerts(); renderKitchen();
}

function canEditOrders() { return currentRole === "owner" || currentRole === "cashier"; }
function denyRole() { alert("❌ ይህን ማድረግ የሚችለው ካሸር ወይም ባለቤት ብቻ ነው!"); }

function adI(i) {
  if (!canEditOrders()) { denyRole(); return; }
    if (!cId || !itm[i]) return;
  var qIn = document.getElementById("hotelQtyIn");
  var addQty = Math.max(1, parseInt(qIn ? qIn.value : 1, 10) || 1);

  if (itm[i].stk !== null && itm[i].stk !== undefined) {
    if (itm[i].stk < addQty) { alert("❌ Stock: " + itm[i].stk); return; }
    itm[i].stk -= addQty;
    saveItems();
    checkHotelLowStock();
  }

  if (!ord[cId]) ord[cId] = [];
  if (!ordCodes[cId]) {
    ordCodes[cId] = "#ORD-" + Math.floor(1000 + Math.random() * 9000);
    localStorage.setItem("hcodes", JSON.stringify(ordCodes));
  }

  var found = false;
  for (var k = 0; k < ord[cId].length; k++) {
    if (ord[cId][k].id === itm[i].id && ord[cId][k].p === itm[i].p && !ord[cId][k].ordCode) {
      ord[cId][k].qty = (ord[cId][k].qty || 1) + addQty;
      found = true; break;
    }
  }
  if (!found) {
    var copy = JSON.parse(JSON.stringify(itm[i]));
    copy.qty = addQty;
    ord[cId].push(copy);
  }
  if (qIn) qIn.value = 1;
  localStorage.setItem("ho", JSON.stringify(ord));
  renderQuickOrders();
  renderWaiterAlerts();
  clc();
}

// ✅ ማስተካከያ 2: auditLog ተደጋጋሚ መስመር ተወግዷል
function chgOrdQty(idx, delta) {
  if (!canEditOrders()) { denyRole(); return; }
  if (!cId || !ord[cId] || !ord[cId][idx]) return;
  var item = ord[cId][idx];
  var curQ = item.qty || 1;
  if (delta < 0 && curQ <= 1) { rmI(idx); return; }

  var orig = itm.find(function (x) { return x.id === item.id; });
  if (orig && orig.stk !== null && orig.stk !== undefined) {
    if (delta > 0) {
      if (orig.stk < delta) { alert("❌ Stock: " + orig.stk); return; }
      orig.stk -= delta;
    } else {
      orig.stk += (-delta);
    }
    saveItems();
    checkHotelLowStock();
  }
  if (delta < 0) {
    var tm = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    auditLog.unshift(new Date().toLocaleDateString() + " " + tm + " | " + tx[lg].tw + " " + cId + " | ➖ " + (item[lg] || item.am) + " x" + (-delta));
    if (auditLog.length > 300) auditLog.length = 300;
    localStorage.setItem("haudit", JSON.stringify(auditLog));
  }
  item.qty = curQ + delta;
  localStorage.setItem("ho", JSON.stringify(ord));
  clc();
}

function rmI(idx) {
  if (!canEditOrders()) { denyRole(); return; }
  if (!cId || !ord[cId] || !ord[cId][idx]) return;
  var removedItem = ord[cId][idx];
  var remQty = removedItem.qty || 1;

  if (currentRole !== "owner") {
    var askPin = prompt("🚨 Owner PIN:");
    if (askPin !== String(pins.owner).trim()) { alert("❌ PIN!"); return; }
  }

  var origItem = itm.find(function (x) { return x.id === removedItem.id; });
  if (origItem && origItem.stk !== null && origItem.stk !== undefined) {
    origItem.stk += remQty;
    saveItems();
    checkHotelLowStock();
  }

  var tm = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  auditLog.unshift(new Date().toLocaleDateString() + " " + tm + " | " + tx[lg].tw + " " + cId + " | ❌ " + (removedItem[lg] || removedItem.am) + " x" + remQty);
  localStorage.setItem("haudit", JSON.stringify(auditLog));

  ord[cId].splice(idx, 1);
  if (ord[cId].length === 0) {
    delete ord[cId]; delete ordCodes[cId]; delete payNotes[cId]; delete payRefs[cId]; delete payAmts[cId]; delete lockedTips[cId]; delete injeraAlerts[cId]; delete kitchenStatus[cId];
    localStorage.setItem("hcodes", JSON.stringify(ordCodes));
    localStorage.setItem("hpay", JSON.stringify(payNotes));
    localStorage.setItem("hrefs", JSON.stringify(payRefs)); localStorage.setItem("hpayamt", JSON.stringify(payAmts));
    localStorage.setItem("htips", JSON.stringify(lockedTips));
    localStorage.setItem("hinjera", JSON.stringify(injeraAlerts));
    localStorage.setItem("hkit_stat", JSON.stringify(kitchenStatus));
  }
  localStorage.setItem("ho", JSON.stringify(ord));
  renderQuickOrders();
  renderWaiterAlerts();
  clc();
}

function clc() {
  var u = document.getElementById("lst");
  if (!u) return;
  if (!cId) { u.innerHTML = ""; return; }
  u.innerHTML = "";
  var a = ord[cId] || [];
  var s = 0;
  for (var i = 0; i < a.length; i++) {
    var q = a[i].qty || 1;
    var lineTot = a[i].p * q;
    s += lineTot;
    var l = document.createElement("li");
    l.style.margin = "6px 0";
    l.innerHTML = "<b>" + escapeHtml(a[i][lg] || a[i].am) + "</b> x " + q + " = <b>" + lineTot + "</b> " +
      '<button class="by" style="padding:2px 7px;margin-left:4px;" onclick="chgOrdQty(' + i + ',-1)">-</button>' +
      '<button class="bg" style="padding:2px 7px;margin-left:2px;" onclick="chgOrdQty(' + i + ',1)">+</button>' +
      '<button class="br" style="padding:2px 6px;margin-left:4px;" onclick="rmI(' + i + ')">❌</button>';
    u.appendChild(l);
  }
  var v = s * (rt[ri] / 100);
  var disc = Math.max(0, parseFloat(document.getElementById("discIn")?.value) || 0);
  var tp = Math.max(0, parseFloat(document.getElementById("tpIn")?.value) || 0);
  var gt = Math.max(0, (s + v - disc) + tp);
  setText("sV", s); setText("vV", v.toFixed(1)); setText("tV", gt.toFixed(1));
  calcChange();
}

function calcChange() {
  var gt = parseFloat(document.getElementById("tV")?.innerText) || 0;
  var paid = parseFloat(document.getElementById("paidCashIn")?.value) || 0;
  var chg = paid - gt;
  setText("changeOut", (paid > 0 && chg >= 0) ? (chg.toFixed(1) + " ETB") : "0 ETB");
}

// ✅ ማስተካከያ 3: verifyPastedSms() ዓ.ም. ቀን ድጋፍ ተጨምሯል
function verifyPastedSms() {
  if (!cId) return;
  var rawSms = (document.getElementById("smsPasteIn")?.value || "").trim();
  var sms = rawSms.toLowerCase();
  var res = document.getElementById("smsVerifyResult");
  if (!res) return;
  if (!sms) { res.innerText = ""; return; }

  var ref = String(payRefs[cId] || "").trim().toLowerCase();
  var tot = parseFloat(document.getElementById("tV")?.innerText) || 0;
  var amtStr = String(Math.floor(tot));

  function matchAcc(accStr) {
    var clean = String(accStr || "").replace(/\s+/g, "").toLowerCase();
    if (clean.length < 4) return false;
    var last4 = clean.slice(-4);
    return sms.indexOf(clean) !== -1 || sms.indexOf(last4) !== -1;
  }

  var isTelebirr = sms.indexOf("telebirr") !== -1 || sms.indexOf("ቴሌብር") !== -1 || /\b127\b/.test(sms);
  var hasAccConfigured = Boolean(bankAcc.cbe || bankAcc.oth);
  var isOurAccount = isTelebirr || matchAcc(bankAcc.cbe) || matchAcc(bankAcc.oth);
  
  var d = new Date();
  var day = String(d.getDate()).padStart(2, "0");
  var month = String(d.getMonth() + 1).padStart(2, "0");
  var year = String(d.getFullYear());
  var dayNoPad = String(d.getDate());
  var monthNoPad = String(d.getMonth() + 1);
  var isToday = (sms.indexOf(day + "/" + month + "/" + year) !== -1) ||
                (sms.indexOf(year + "-" + month + "-" + day) !== -1) ||
                (sms.indexOf(day + "-" + month + "-" + year) !== -1) ||
                (sms.indexOf(dayNoPad + "/" + monthNoPad + "/" + year) !== -1) ||
                (sms.indexOf(year + "-" + monthNoPad + "-" + dayNoPad) !== -1) ||
                (sms.indexOf(dayNoPad + "-" + monthNoPad + "-" + year) !== -1);

  var parsedSms = (typeof parseBankSms === "function") ? parseBankSms(rawSms) : { refs: [], amount: null };
  var need = parseFloat(payAmts[cId]) || tot;
  var hasRef = !!ref && (parsedSms.refs.indexOf(ref) !== -1 || sms.split(/[^a-z0-9]+/).indexOf(ref) !== -1);
  var hasAmt = parsedSms.amount !== null && parsedSms.amount + 0.009 >= need;

  var isDuplicate = ref && usedRefs.indexOf(ref) !== -1;

  if (isDuplicate) {
    res.style.color = "#dc2626";
    res.innerText = "⛔ ማስጠንቀቂያ! ይህ የክፍያ ኮድ ቀድሞ ጥቅም ላይ ውሏል!";
    return;
  }

  if (hasAccConfigured && !isOurAccount) {
    res.style.color = "#dc2626";
    res.innerText = "🚨 ጥንቃቄ! SMS ውስጥ የእርስዎ አካውንት ቁጥር የለም (የሌላ ቦታ ሊሆን ይችላል)!";
    return;
  }

  if (hasRef && hasAmt && isToday) {
    res.style.color = "#16a34a";
    res.innerText = "✅ ትክክለኛ የዛሬ ክፍያ ነው (" + need + " ETB)";
  } else if (hasRef && hasAmt && !isToday) {
    res.style.color = "#d97706";
    res.innerText = "⚠️ ኮዱና ብሩ ልክ ነው ግን ቀኑ የዛሬ አይመስልም! ቀኑን እዩ!";
  } else if (hasRef) {
    res.style.color = "#d97706";
    res.innerText = "⚠️ Ref OK — የብሩ መጠን (" + need + " ETB) አልተመሳሰለም!";
  } else {
    res.style.color = "#dc2626";
    res.innerText = "🚨 ማስጠንቀቂያ! የደንበኛው Ref ቁጥር SMS ውስጥ የለም!";
  }
}

function pushSaleToCloud(saleObj) {
  if (!isDbReady()) return;
  var todayKey = localDayKey();
  fetch(DB_URL + "/stores/" + encodeURIComponent(bizId) + "/sales/" + todayKey + ".json", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(saleObj)
  }).catch(function () {});
}

function fetchCloudSales() {
  if (!isDbReady() || currentRole !== "owner") return;
  var todayKey = localDayKey();
  fetch(DB_URL + "/stores/" + encodeURIComponent(bizId) + "/sales/" + todayKey + ".json")
    .then(function (r) { return r.json(); })
    .then(function (data) {
      if (!data || typeof data !== "object") return;
      var closedAt = parseInt(localStorage.getItem("sys_sales_closed_at") || "0", 10);
      var cloudList = Object.keys(data).map(function (k) { return data[k]; })
        .filter(function (x) { return x && typeof x.rv === "number" && (x.ts || 0) > closedAt; });   // የተዘጋ ቀን ሽያጭ አይመለስም
      if (cloudList.length > sls.length) {
        sls = cloudList;
        localStorage.setItem("hs", JSON.stringify(sls));
        drR();
      }
    }).catch(function () {});
}
function pay() {
  if (!canEditOrders()) { denyRole(); return; }
  if (!cId) return;
  var a = ord[cId];
  if (!a || a.length === 0) { msg("⚠️ Empty!"); return; }
  var pMode = document.getElementById("tblPayMode")?.value || "cash";

  if (pMode === "bank" && payRefs[cId] && payNotes[cId] !== "✅ Verified by Cashier") {
    if (!confirm("⚠️ ማስጠንቀቂያ! ይህ የባንክ ክፍያ (Ref: " + payRefs[cId] + ") በ SMS ገና አልተረጋገጠም!\n\nበባለቤቱ ስልክ ብሩ መግባቱን በዓይንዎ አረጋግጠዋል?")) {
      return;
    }
  }

  // ✅ በባንክ ክፍያ ሲዘጋ Duplicate Ref መከላከያ
  if (pMode === "bank" && payRefs[cId]) {
    var cleanRef = String(payRefs[cId]).trim().toLowerCase();
    if (usedRefs.indexOf(cleanRef) !== -1 && payNotes[cId] !== "✅ Verified by Cashier") {
      alert("⛔ ማስጠንቀቂያ! ይህ የባንክ Ref ቁጥር (" + payRefs[cId] + ") ቀድሞ ጥቅም ላይ ውሏል!");
      return;
    }
    if (usedRefs.indexOf(cleanRef) === -1) {
      usedRefs.unshift(cleanRef);
      localStorage.setItem("hused_refs", JSON.stringify(usedRefs));
    }
  }

  var s = 0, lh = "";
  for (var i = 0; i < a.length; i++) {
    var q = a[i].qty || 1;
    var lineTot = a[i].p * q;
    s += lineTot;
    lh += "<div>" + escapeHtml(a[i][lg] || a[i].am) + " x " + q + " .. " + lineTot + "</div>";
    var iName = a[i][lg] || a[i].am;
    itemCounts[iName] = (itemCounts[iName] || 0) + q;
  }
  localStorage.setItem("hcounts", JSON.stringify(itemCounts));

  var v = s * (rt[ri] / 100);
  var disc = Math.max(0, parseFloat(document.getElementById("discIn")?.value) || 0);
  var lockedTip = lockedTips[cId] || 0;
  var tp = lockedTip > 0 ? lockedTip : Math.max(0, parseFloat(document.getElementById("tpIn")?.value) || 0);

  var rv = Math.max(0, s + v - disc);
  var gt = rv + tp;
  var tm = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  var saleRecord = { tb: tx[lg].tw + " " + cId, rv: rv, tp: tp, mode: pMode, tm: tm, ts: Date.now(), by: currentRole || "staff" };
  sls.push(saleRecord);
  localStorage.setItem("hs", JSON.stringify(sls));
  pushSaleToCloud(saleRecord);

  var rc = document.getElementById("rC");
  var codeTag = ordCodes[cId] ? "<br><b>🔖 Code: " + escapeHtml(ordCodes[cId]) + "</b>" : "";
  var d = tx[lg];
  if (rc) {
    rc.innerHTML = '<center><b>*** ' + escapeHtml(bizName) + ' ***</b><br>' + escapeHtml(d.tw) + ' ' + cId + ' (' + pMode.toUpperCase() + ') | ' + escapeHtml(tm) + codeTag + '</center><hr>' + lh + '<hr>' + d.ls + ': ' + s + '<br>Tax ' + rn[ri] + ': ' + v.toFixed(1) + '<br>' + d.ldisc + ': -' + disc + '<br>' + d.ltp + ': ' + tp + '<br><b>' + d.lt + ': ' + gt.toFixed(1) + ' ETB</b>';
  }

  delete ord[cId]; delete payNotes[cId]; delete payRefs[cId]; delete payAmts[cId]; delete ordCodes[cId]; delete lockedTips[cId]; delete injeraAlerts[cId]; delete kitchenStatus[cId];
  localStorage.setItem("ho", JSON.stringify(ord));
  localStorage.setItem("hpay", JSON.stringify(payNotes));
  localStorage.setItem("hrefs", JSON.stringify(payRefs)); localStorage.setItem("hpayamt", JSON.stringify(payAmts));
  localStorage.setItem("hcodes", JSON.stringify(ordCodes));
  localStorage.setItem("htips", JSON.stringify(lockedTips));
  localStorage.setItem("hinjera", JSON.stringify(injeraAlerts));
  localStorage.setItem("hkit_stat", JSON.stringify(kitchenStatus));
  renderQuickOrders();
  renderWaiterAlerts();
  sh("cB");
}

function buildBackup() {
  return {
    roomsData: roomsData, ord: ord, payNotes: payNotes, payRefs: payRefs, payAmts: payAmts,
    ordCodes: ordCodes, lockedTips: lockedTips, injeraAlerts: injeraAlerts,
    kitchenStatus: kitchenStatus, auditLog: auditLog, sls: sls, hst: hst,
    itemCounts: itemCounts, itm: itm, processedOrders: processedOrders,
    usedRefs: usedRefs
  };
}

function exportBackup() {
  var dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(buildBackup()));
  var dlAnchorElem = document.createElement('a');
  dlAnchorElem.setAttribute("href", dataStr);
  dlAnchorElem.setAttribute("download", "TigrayPOS_Backup_" + new Date().toISOString().slice(0,10) + ".json");
  dlAnchorElem.click();
  msg("✅ ዳታው በተሳካ ሁኔታ ወርዷል!");
}

function applyBackup(data) {
  if (data.itm) { itm = data.itm; saveItems(); }
  if (data.ord) { ord = data.ord; localStorage.setItem("ho", JSON.stringify(ord)); }
  if (data.roomsData) { roomsData = data.roomsData; localStorage.setItem("hrooms", JSON.stringify(roomsData)); }
  if (data.sls) { sls = data.sls; localStorage.setItem("hs", JSON.stringify(sls)); }
  if (data.hst) { hst = data.hst; localStorage.setItem("hh", JSON.stringify(hst)); }
  if (data.payNotes) { payNotes = data.payNotes; localStorage.setItem("hpay", JSON.stringify(payNotes)); }
  if (data.payRefs) { payRefs = data.payRefs; localStorage.setItem("hrefs", JSON.stringify(payRefs)); }
  if (data.payAmts) { payAmts = data.payAmts; localStorage.setItem("hpayamt", JSON.stringify(payAmts)); }
  if (data.ordCodes) { ordCodes = data.ordCodes; localStorage.setItem("hcodes", JSON.stringify(ordCodes)); }
  if (data.itemCounts) { itemCounts = data.itemCounts; localStorage.setItem("hcounts", JSON.stringify(itemCounts)); }
  if (data.usedRefs) { usedRefs = data.usedRefs; localStorage.setItem("hused_refs", JSON.stringify(usedRefs)); }
  if (data.kitchenStatus) { kitchenStatus = data.kitchenStatus; localStorage.setItem("hkit_stat", JSON.stringify(kitchenStatus)); }
  if (data.lockedTips) { lockedTips = data.lockedTips; localStorage.setItem("htips", JSON.stringify(lockedTips)); }
  if (data.injeraAlerts) { injeraAlerts = data.injeraAlerts; localStorage.setItem("hinjera", JSON.stringify(injeraAlerts)); }
  if (data.auditLog) { auditLog = data.auditLog; localStorage.setItem("haudit", JSON.stringify(auditLog)); }
  if (data.processedOrders) { processedOrders = data.processedOrders; localStorage.setItem("hproc", JSON.stringify(processedOrders)); }
  alert("✅ ዳታው በተሳካ ሁኔታ ተመልሷል! አፑ አሁን ይዘመናል።");
  location.reload();
}

function importBackup(event) {
  var file = event.target.files[0];
  if (!file) return;
  var reader = new FileReader();
  reader.onload = function (e) {
    try { applyBackup(JSON.parse(e.target.result)); }
    catch (err) { alert("❌ የተሳሳተ የባክአፕ ፋይል ነው!"); }
  };
  reader.readAsText(file);
}

// ☁️ ራስ-ሰር ምትኬ ወደ Firebase (ባለቤቱ በ Email በገባበት መሳሪያ ብቻ፤ የመጨረሻ 7 ቀን ይቀመጣል)
function cloudBackup(force) {
  if (!isDbReady() || !bizId || typeof FBAuth === "undefined" || !FBAuth.isOwner()) return Promise.resolve(false);
  var last = Number(localStorage.getItem("last_cloud_backup_ts") || 0);
  if (!force && Date.now() - last < 6 * 3600 * 1000) return Promise.resolve(false);
  var json = JSON.stringify(buildBackup());
  if (json.length > 4500000) return Promise.resolve(false);
  var day = localDayKey();
  var biz = encodeURIComponent(bizId);
  var base = DB_URL + "/stores/" + biz + "/backups";
  return FBAuth.db("PUT", "/stores/" + biz + "/backups/" + day, { ts: { ".sv": "timestamp" }, json: json })
    .then(function () {
      localStorage.setItem("last_cloud_backup_ts", String(Date.now()));
      return fetch(base + ".json?shallow=true").then(function (r) { return r.json(); }).then(function (keys) {
        var days = Object.keys(keys || {}).sort();
        days.slice(0, Math.max(0, days.length - 7)).forEach(function (d) {
          fetch(base + "/" + encodeURIComponent(d) + ".json", { method: "DELETE" }).catch(function () {});
        });
        return true;
      });
    }).catch(function () { return false; });
}

function restoreFromCloud() {
  if (typeof FBAuth === "undefined" || !FBAuth.isOwner()) { alert("❌ በባለቤት Email መግባት አለብዎት!"); return; }
  var base = DB_URL + "/stores/" + encodeURIComponent(bizId) + "/backups";
  fetch(base + ".json?shallow=true").then(function (r) { return r.json(); }).then(function (keys) {
    var days = Object.keys(keys || {}).filter(function (k) { return k !== "error"; }).sort();
    if (!days.length) { alert("ℹ️ በ cloud ውስጥ ምትኬ አልተገኘም።"); return; }
    var day = days[days.length - 1];
    if (!confirm("ከ " + day + " ምትኬ ይመለስ? አሁን በዚህ ስልክ ያለው ዳታ ይተካል።")) return;
    return fetch(base + "/" + encodeURIComponent(day) + "/json.json").then(function (r) { return r.json(); }).then(function (str) {
      applyBackup(JSON.parse(str));
    });
  }).catch(function () { alert("❌ ከ cloud መመለስ አልተቻለም።"); });
}

function drRooms() {
  var g = document.getElementById("roomsGrid");
  if (!g) return;
  g.innerHTML = "";
  var rmWord = lg === "ti" ? "🛏️ ክፍሊ " : (lg === "en" ? "🛏️ Room " : "🛏️ ክፍል ");
  for (var i = 1; i <= rmC; i++) {
    var r = roomsData[i];
    var v = document.createElement("div");
    v.className = "card " + (r ? "occ" : "free");
    var sub = r ? ("🔴 " + escapeHtml(r.guest) + "<br><small>" + (r.isPaid ? "✅ Paid" : "⏳ Unpaid") + "</small>") : tx[lg].rmFree;
    v.innerHTML = rmWord + i + "<br><small>" + sub + "</small>";
    v.setAttribute("onclick", "openRoom(" + i + ")");
    g.appendChild(v);
  }
}

function openRoom(num) {
  curRm = num;
  sh("rmFormBox");
  var rmWord = lg === "ti" ? "🛏️ ክፍሊ " : (lg === "en" ? "🛏️ Room " : "🛏️ ክፍል ");
  setText("rmFormTitle", rmWord + num);
  var r = roomsData[num];
  var occBox = document.getElementById("rmOccupiedInfo");
  var bookBox = document.getElementById("rmBookForm");
  if (r) {
    if (occBox) occBox.style.display = "block";
    if (bookBox) bookBox.style.display = "none";
    var tot = r.price * r.nights;
    var payStatus = r.isPaid
      ? '<span style="color:#16a34a;font-weight:bold;">✅ Paid (' + escapeHtml(r.payMode || "CASH").toUpperCase() + ')</span>'
      : '<span style="color:#dc2626;font-weight:bold;">⏳ Unpaid (Pay at Check-out)</span>';
    var det = document.getElementById("rmGuestDetails");
    if (det) {
      det.innerHTML = "<b>👤 Guest:</b> " + escapeHtml(r.guest) + " (" + escapeHtml(r.phone || "-") + ")<br>" +
        "<b>📅 Check-in:</b> " + escapeHtml(r.inDate) + " | <b>Check-out:</b> " + escapeHtml(r.outDate || "-") + "<br>" +
        "<b>💰 Bill:</b> " + r.price + " x " + r.nights + " = <b>" + tot + " ETB</b><br><b>💳 Status:</b> " + payStatus;
    }
  } else {
    if (occBox) occBox.style.display = "none";
    if (bookBox) bookBox.style.display = "block";
    var gn = document.getElementById("gNameIn"); if (gn) gn.value = "";
    var gp = document.getElementById("gPhoneIn"); if (gp) gp.value = "";
    var gpr = document.getElementById("gPriceIn"); if (gpr) gpr.value = "";
    var gni = document.getElementById("gNightsIn"); if (gni) gni.value = 1;
    var go = document.getElementById("gOutDateIn"); if (go) go.value = "";
  }
}

function bookRoom() {
  if (!canEditOrders()) { denyRole(); return; }
  if (!curRm) return;
  var gName = (document.getElementById("gNameIn")?.value || "").trim();
  var gPhone = (document.getElementById("gPhoneIn")?.value || "").trim();
  var price = parseFloat(document.getElementById("gPriceIn")?.value) || 0;
  var nights = Math.max(1, parseInt(document.getElementById("gNightsIn")?.value, 10) || 1);
  var outD = document.getElementById("gOutDateIn")?.value || "";
  var payWhen = document.getElementById("gPayWhenIn")?.value || "checkout";
  var payMode = document.getElementById("gPayModeIn")?.value || "cash";

  if (!gName || price <= 0) { alert("Please enter guest name and valid price!"); return; }

  var isPaidNow = (payWhen === "checkin");
  var tot = price * nights;
  var tm = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  roomsData[curRm] = { guest: gName, phone: gPhone, price: price, nights: nights, inDate: new Date().toLocaleDateString(), outDate: outD, isPaid: isPaidNow, payMode: payMode };
  localStorage.setItem("hrooms", JSON.stringify(roomsData));

  if (isPaidNow) {
    var rmSale = { tb: "🛏️ Room " + curRm + " (" + gName + ")", rv: tot, tp: 0, mode: payMode, tm: tm, ts: Date.now(), by: currentRole || "staff" };
    sls.push(rmSale);
    localStorage.setItem("hs", JSON.stringify(sls));
    pushSaleToCloud(rmSale);
    var rc = document.getElementById("rC");
    if (rc) rc.innerHTML = "<center><b>*** " + escapeHtml(bizName) + " ***</b><br>🛏️ Room " + curRm + " (" + payMode.toUpperCase() + ") | " + tm + "</center><hr>Guest: " + escapeHtml(gName) + "<br>Rate: " + price + " x " + nights + "<hr><b>PAID: " + tot.toFixed(1) + " ETB</b>";
    msg("✅");
    sh("cB");
  } else {
    msg("✅");
    sh("rmB");
  }
}

function checkoutRoom() {
  if (!canEditOrders()) { denyRole(); return; }
  if (!curRm || !roomsData[curRm]) return;
  var r = roomsData[curRm];
  var tot = r.price * r.nights;
  var tm = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  if (!r.isPaid) {
    var modeOut = confirm("Bank / Telebirr payment? (Press Cancel for Cash)") ? "bank" : "cash";
    var rmSaleOut = { tb: "🛏️ Room " + curRm + " (" + r.guest + ")", rv: tot, tp: 0, mode: modeOut, tm: tm, ts: Date.now(), by: currentRole || "staff" };
    sls.push(rmSaleOut);
    localStorage.setItem("hs", JSON.stringify(sls));
    pushSaleToCloud(rmSaleOut);
    var rc = document.getElementById("rC");
    if (rc) rc.innerHTML = "<center><b>*** " + escapeHtml(bizName) + " ***</b><br>🛏️ Room " + curRm + " (" + modeOut.toUpperCase() + ") | " + tm + "</center><hr>Guest: " + escapeHtml(r.guest) + "<br>Rate: " + r.price + " x " + r.nights + "<hr><b>TOTAL: " + tot.toFixed(1) + " ETB</b>";
    delete roomsData[curRm];
    localStorage.setItem("hrooms", JSON.stringify(roomsData));
    sh("cB");
  } else {
    alert("✅ Paid at check-in. Room is now free!");
    delete roomsData[curRm];
    localStorage.setItem("hrooms", JSON.stringify(roomsData));
    sh("rmB");
  }
}

function drR() {
  var u = document.getElementById("rL");
  var sr = 0, st = 0, cashTot = 0, bankTot = 0;
  if (u) {
    u.innerHTML = "";
    for (var i = 0; i < sls.length; i++) {
      sr += sls[i].rv;
      st += (sls[i].tp || 0);
      if (sls[i].mode === "bank") bankTot += sls[i].rv;
      else cashTot += sls[i].rv;
      var l = document.createElement("li");
      l.innerHTML = escapeHtml(sls[i].tb) + " (" + (sls[i].mode || "cash").toUpperCase() + "): <b>" + sls[i].rv.toFixed(1) + "</b>";
      u.appendChild(l);
    }
  }
  setText("rCn", sls.length);
  setText("rTp", st.toFixed(1) + " ETB");
  setText("rTo", sr.toFixed(1) + " ETB");
  setText("rCashTot", cashTot.toFixed(1) + " ETB");
  setText("rBankTot", bankTot.toFixed(1) + " ETB");

  var topU = document.getElementById("topItemsList");
  if (topU) {
    topU.innerHTML = "";
    var sorted = Object.keys(itemCounts).sort(function (a, b) { return itemCounts[b] - itemCounts[a]; });
    for (var m = 0; m < Math.min(5, sorted.length); m++) {
      var li = document.createElement("li");
      li.innerHTML = "<b>" + escapeHtml(sorted[m]) + "</b> — " + itemCounts[sorted[m]] + "x";
      topU.appendChild(li);
    }
  }
  var al = document.getElementById("auditList");
  if (al) {
    al.innerHTML = "";
    var aLim = window.__auditAll ? auditLog.length : 10;
    for (var k = 0; k < Math.min(aLim, auditLog.length); k++) { var li2 = document.createElement("li"); li2.innerText = auditLog[k]; al.appendChild(li2); }
    limitToggle(al, "__auditAll", auditLog.length, 10);
  }
  var hl = document.getElementById("hList"), gt = 0;
  if (hl) {
    hl.innerHTML = "";
    var hLim = window.__histAll ? hst.length : 14;
    for (var j = 0; j < hst.length; j++) {
      gt += hst[j].rv;
      if (j >= hLim) continue;
      var li3 = document.createElement("li");
      var tipInfo = hst[j].tp ? " | Tip: " + hst[j].tp.toFixed(1) : "";
      li3.innerText = hst[j].dt + " (" + hst[j].cnt + "): " + hst[j].rv.toFixed(1) + " ETB" + tipInfo;
      hl.appendChild(li3);
    }
    limitToggle(hl, "__histAll", hst.length, 14);
  }
  setText("gTot", gt.toFixed(1) + " ETB");
}

// ረጅም ዝርዝር ሲኖር የመጨረሻዎቹን ብቻ አሳይቶ «ሁሉንም አሳይ / አሳጥር» ቁልፍ ይጨምራል
function limitToggle(ul, flag, total, limit) {
  var id = ul.id + "Toggle", old = document.getElementById(id);
  if (old) old.remove();
  if (total <= limit) return;
  var b = document.createElement("button");
  b.type = "button"; b.id = id;
  b.style.cssText = "width:100%;padding:8px;margin:6px 0;border:0;border-radius:8px;background:#e2e8f0;font-weight:bold;";
  b.innerText = window[flag] ? "▲ አሳጥር" : "▼ ሁሉንም አሳይ (" + total + ")";
  b.onclick = function () { window[flag] = !window[flag]; drR(); };
  ul.parentNode.insertBefore(b, ul.nextSibling);
}

function shareDailyReport() {
  var sr = 0, st = 0;
  for (var i = 0; i < sls.length; i++) { sr += sls[i].rv; st += (sls[i].tp || 0); }
  var repTxt = "📊 *Daily Report — " + bizName + "*\n📅 Date: " + new Date().toLocaleDateString() + "\n🧾 Orders: " + sls.length + "\n🎁 Tips: " + st.toFixed(1) + " ETB\n💰 Total Revenue: " + sr.toFixed(1) + " ETB";
  
  // ✅ ትክክለኛ የTelegram አጋራት URL
  window.open("https://t.me/share/url?url=" + encodeURIComponent(window.location.href) + "&text=" + encodeURIComponent(repTxt), "_blank", "noopener,noreferrer");
}

function rst() {
  if (sls.length === 0) { msg("⚠️ Empty!"); return; }
  if (!confirm("Close today's report?")) return;
  var sr = 0, st = 0;
  for (var i = 0; i < sls.length; i++) { sr += sls[i].rv; st += (sls[i].tp || 0); }
  hst.unshift({ dt: new Date().toLocaleDateString(), cnt: sls.length, rv: sr, tp: st });
  localStorage.setItem("hh", JSON.stringify(hst));
  localStorage.setItem("sys_sales_closed_at", String(Date.now()));
  if (isDbReady()) fetch(DB_URL + "/stores/" + encodeURIComponent(bizId) + "/sales/" + localDayKey() + ".json", { method: "DELETE" }).catch(function () {});
  sls = []; localStorage.setItem("hs", "[]"); auditLog = []; localStorage.setItem("haudit", "[]"); itemCounts = {}; localStorage.setItem("hcounts", "{}");
  drR(); msg("✅");
}

function aFd() {
  var n = (document.getElementById("fN")?.value || "").trim();
  var p = parseFloat(document.getElementById("fP")?.value);
  var stkRaw = (document.getElementById("fStk")?.value || "").trim();
  var stk = stkRaw === "" ? null : Math.max(0, parseInt(stkRaw, 10));
  
  var catSel = document.getElementById("fCat");
  var cat = catSel ? catSel.value : (isDrinkName(n) ? "drink" : "food");

  if (!n || isNaN(p) || p <= 0) { alert("Enter valid name and price!"); return; }
  itm.push({ id: "itm_" + Date.now(), ti: n, am: n, en: n, p: p, stk: stk, cat: cat });
  saveItems();
  
  document.getElementById("fN").value = ""; 
  document.getElementById("fP").value = ""; 
  document.getElementById("fStk").value = "";
  if(document.getElementById("fCat")) document.getElementById("fCat").value = "food";
  
  drM(); syncHotelOnline(); msg("✅");
}
function delM(idx) {
  if (!confirm("Delete item?")) return;
  itm.splice(idx, 1); saveItems(); drM(); syncHotelOnline();
}

function drM() {
  var u = document.getElementById("mL");
  if (!u) return;
  u.innerHTML = "";
  for (var i = 0; i < itm.length; i++) {
    var li = document.createElement("li");
    li.style.cssText = "padding:8px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;";
    var catTag = isDrinkItem(itm[i]) ? "🥤" : "🍲";
    li.innerHTML = "<span>" + catTag + " <b>" + escapeHtml(itm[i][lg] || itm[i].am) + "</b> — " + itm[i].p + " ETB</span>" +
      '<button type="button" class="br" onclick="delM(' + i + ')">❌</button>';
    u.appendChild(li);
  }
}

function cTx() { ri = (ri + 1) % rt.length; localStorage.setItem("sys_tax_idx", String(ri)); setText("txB", "Tax: " + rn[ri]); setText("tL", "Tax " + rn[ri]); if (cId) clc(); }

function drQ() {
  var sel = document.getElementById("qTblSel");
  if (sel && sel.options.length === 0) {
    for (var i = 1; i <= tC; i++) {
      var opt = document.createElement("option");
      opt.value = i;
      opt.innerText = tx[lg].tw + " " + i;
      sel.appendChild(opt);
    }
  }

  var tblNum = sel ? sel.value : "1";
  
  // ✅ ተለዋዋጭ URL - በየትኛውም አድራሻ ይሰራል
  var baseUrl = (typeof posBaseUrl === "function") ? posBaseUrl() : window.location.href.substring(0, window.location.href.lastIndexOf('/') + 1);
  var pubIn = document.getElementById("qPubUrl");
  if (pubIn && document.activeElement !== pubIn) pubIn.value = baseUrl;
  var qrUrl = baseUrl + "menu.html?biz=" + encodeURIComponent(bizId) + "&table=" + encodeURIComponent(tblNum);

  var canvas = document.getElementById("qrCanvas");
  if (canvas && typeof QRious === "function") {
    new QRious({ element: canvas, value: qrUrl, size: 220 });
  }
  setText("qText", "📍 " + tx[lg].tw + " " + tblNum + " — Scan to Order!");
}

function printReceipt() {
  var rc = document.getElementById("rC");
  if (!rc) return;
  printHtml("Receipt", rc.innerHTML);
}

function shareReceipt() {
  var rc = document.getElementById("rC");
  if (!rc) return;
  var cleanTxt = rc.innerText || rc.textContent;
  if (navigator.share) {
    navigator.share({ title: bizName + " Receipt", text: cleanTxt }).catch(function () {});
  } else {
    // ✅ ትክክለኛ የTelegram አጋራት URL
    window.open("https://t.me/share/url?url=" + encodeURIComponent(window.location.href) + "&text=" + encodeURIComponent(cleanTxt), "_blank", "noopener,noreferrer");
  }
}
function syncHotelOnline() {
  if (!isDbReady()) return;
  var data = {
    name: bizName, type: bizType, items: itm, banks: bankAcc,
    waiterCfg: wCfg, waiters: waitersList, tablesCount: tC, roomsCount: rmC
  };
  
  // ✅ ከ auth.js ጋር ይሰራል
  if (typeof FBAuth !== 'undefined' && FBAuth.isOwner()) {
    FBAuth.db("PATCH", "/stores/" + encodeURIComponent(bizId) + "/info", data).catch(function () {});
  } else {
    fetch(DB_URL + "/stores/" + encodeURIComponent(bizId) + "/info.json", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    }).catch(function () {});
  }
}

function checkRemoteStatus() {
  if (!isDbReady()) return;
  
  // ✅ ከ auth.js ጋር ይሰራል (Firebase Rules ሲኖሩ)
  var fetchPromise;
  if (typeof FBAuth !== 'undefined' && FBAuth.isOwner()) {
    fetchPromise = FBAuth.db("GET", "/stores/" + encodeURIComponent(bizId) + "/security");
  } else {
    fetchPromise = fetch(DB_URL + "/stores/" + encodeURIComponent(bizId) + "/security.json").then(function(r) { return r.json(); });
  }
  
  fetchPromise
    .then(function (sec) {
      if (!sec) return;
      if (sec.pins && typeof sec.pins === "object") {
        pins = sec.pins;
        localStorage.setItem("sys_pins", JSON.stringify(pins));
      }
      var susEl = document.getElementById("suspendScreen");
      if (susEl) susEl.style.display = (sec.suspended === true) ? "flex" : "none";
      if (sec.expTime && sec.expTime <= Date.now()) { 
        localStorage.setItem("sys_exp_time", "0"); 
        window.location.href = "index.html"; 
      }
      else if (sec.expTime) localStorage.setItem("sys_exp_time", String(sec.expTime));
    }).catch(function () {});
}
function sanitizeTxt(s, n) { return String(s == null ? "" : s).replace(/[<>&"'`\\]/g, "").slice(0, n || 80); }

function fetchCloudOrders() {
  if (!canEditOrders()) return;   // ትዕዛዝ የሚያወርደው ካሸር/ባለቤት ብቻ
  if (!isDbReady() || isFetchingOrders) return;
  isFetchingOrders = true;
  fetch(DB_URL + "/stores/" + encodeURIComponent(bizId) + "/orders.json")
    .then(function (r) { return r.json(); })
    .then(function (orders) {
      isFetchingOrders = false;
      if (!orders || typeof orders !== "object") return;
      var hasNew = false;
      Object.keys(orders).forEach(function (key) {
        if (processedOrders[key]) return;
        var o = orders[key];
        if (!o || !Array.isArray(o.items)) return;

        var tbl = Math.min(Math.max(parseInt(o.table, 10) || 1, 1), 999);
        if (!ord[tbl]) ord[tbl] = [];

        var fraudAlert = "";
        var cRef = normRef(o.ref);
        if (cRef) {
          var pendingDup = Object.keys(payRefs).some(function (t) { return String(t) !== String(tbl) && normRef(payRefs[t]) === cRef; });
          if (usedRefs.indexOf(cRef) !== -1 || pendingDup) fraudAlert = " 🚨 [Duplicate Ref: " + sanitizeTxt(o.ref, 40) + "]";
        }
            var unknownItem = false;
        var itemsSub = 0;
        var orderTip = parseFloat(o.tip) > 0 ? parseFloat(o.tip) : 0;

        o.items.slice(0, 60).forEach(function (item) {
          var matched = itm.find(function (m) { return m.id === item.id; });
          if (!matched) unknownItem = true;
          var itemName = sanitizeTxt(item.am || item.en || item.ti, 80);
          var autoCat = (matched && matched.cat) || (isDrinkName(itemName) ? "drink" : "food");
          var srvPrice = matched ? (parseFloat(matched.p) || 0) : (parseFloat(item.p) || 0);
          var itemQty = Math.max(1, parseInt(item.qty, 10) || 1);
          ord[tbl].push({
            id: matched ? matched.id : (sanitizeTxt(item.id, 40) || ("qr_" + Date.now())), ti: sanitizeTxt(item.ti || item.am, 80), am: sanitizeTxt(item.am || item.en, 80), en: sanitizeTxt(item.en || item.am, 80),
            p: srvPrice, qty: Math.min(itemQty, 99), cat: autoCat, ordCode: sanitizeTxt(o.orderCode, 20)
          });
          itemsSub += srvPrice * itemQty;
        });
        if (unknownItem) fraudAlert += " ⚠ [ያልታወቀ እቃ — ዋጋ ያረጋግጡ]";

        var orderTax = itemsSub * (rt[ri] / 100);
        var orderTotal = itemsSub + orderTax + orderTip;   
        if (o.ownInjera) injeraAlerts[tbl] = true;
        if (o.orderCode) ordCodes[tbl] = sanitizeTxt(o.orderCode, 20);
             if (o.payment) payNotes[tbl] = sanitizeTxt(o.payment, 300) + fraudAlert;
        if (o.ref) { payRefs[tbl] = sanitizeTxt(o.ref, 64); payAmts[tbl] = orderTotal; }
        var isCash = String(o.payment || "").indexOf("Cash") !== -1;
        if (isCash) {
          if (!kitchenStatus[tbl] || kitchenStatus[tbl] === "pending_pay") {
            kitchenStatus[tbl] = (bizType === "hotel") ? "new" : "pending_pay";
          }
        } else {
          kitchenStatus[tbl] = "pending_pay";
        }  
        if (o.tip && o.tip > 0) lockedTips[tbl] = (lockedTips[tbl] || 0) + parseFloat(o.tip);

        processedOrders[key] = true;
        hasNew = true;
        fetch(DB_URL + "/stores/" + encodeURIComponent(bizId) + "/orders/" + key + ".json", { method: "DELETE" }).catch(function () {});
      });

      if (hasNew) {
        localStorage.setItem("ho", JSON.stringify(ord)); localStorage.setItem("hinjera", JSON.stringify(injeraAlerts));
        localStorage.setItem("hcodes", JSON.stringify(ordCodes)); localStorage.setItem("hpay", JSON.stringify(payNotes));
        localStorage.setItem("hrefs", JSON.stringify(payRefs)); localStorage.setItem("hpayamt", JSON.stringify(payAmts)); localStorage.setItem("htips", JSON.stringify(lockedTips));
        localStorage.setItem("hproc", JSON.stringify(processedOrders));
        localStorage.setItem("hkit_stat", JSON.stringify(kitchenStatus));
        
        var hasInjeraNow = Object.keys(injeraAlerts).length > 0;
        if (hasInjeraNow) {
          playOrderBeep('injera');
          msg("🚨 አዲስ ትዕዛዝ (እንጀራ ይዞ መጥቷል!)");
        } else {
          playOrderBeep('normal');
          msg("🔔 አዲስ ትዕዛዝ ገብቷል!");
        }
        
        drT(); renderQuickOrders(); renderWaiterAlerts(); renderKitchen();
        if (cId) opT(cId);
        autoCheckIncomingSmsFromCloud();
      }
    }).catch(function () { isFetchingOrders = false; });
}

function togglePinView() {
  var inp = document.getElementById("staffPinIn");
  if (inp) inp.type = (inp.type === "password") ? "text" : "password";
}

function loginWithPin() {
  var val = (document.getElementById("staffPinIn")?.value || "").trim();
  var role = "";
  activeWaiter = null;

  if (val === String(pins.owner)) { role = "owner"; }
  else if (val === String(pins.cashier)) { role = "cashier"; }
    else if (val === String(pins.kitchen)) { role = "kitchen"; }
  else {
    var foundW = waitersList.find(function (w) { return String(w.pin) === val; });
    if (foundW) {
      role = "waiter";
      activeWaiter = foundW;
    } else if (val === String(pins.waiter || "3333")) {
      role = "waiter";
      activeWaiter = { name: "Waiter", tables: "1-100" };
    }
  }

  if (!role) { setText("pinErr", tx[lg].pinErr); return; }
  var fixedRole = localStorage.getItem("sys_fixed_role");
  if (fixedRole && typeof FBAuth !== "undefined" && FBAuth.isAuthed() && !FBAuth.isOwner() && role !== fixedRole) {
    setText("pinErr", "❌ ይህ መሳሪያ ለ " + fixedRole + " ብቻ የተፈቀደ ነው!");
    return;
  }
  setText("pinErr", "");
  currentRole = role;
  sessionStorage.setItem("sys_role", role);
  sessionStorage.setItem("sys_active_waiter", JSON.stringify(activeWaiter));
  applyRoleUI();
}

function logoutStaff() {
  sessionStorage.removeItem("sys_role");
  sessionStorage.removeItem("sys_active_waiter");
  currentRole = "";
  activeWaiter = null;
  var ps = document.getElementById("pinScreen");
  if (ps) ps.style.display = "flex";
  var inp = document.getElementById("staffPinIn");
  if (inp) inp.value = "";
}

function applyRoleUI() {
  var ps = document.getElementById("pinScreen");
  if (ps) ps.style.display = "none";
  var wName = (activeWaiter && activeWaiter.name) ? activeWaiter.name : "Waiter";
  var labels = { owner: "👑 Owner", cashier: "💼 Cashier", waiter: "🧑‍🍳 " + wName, kitchen: "🍳 Kitchen" };
  setText("roleBadge", labels[currentRole] || "👤 Staff");

  var ownerEls = document.querySelectorAll(".owner-only");
  for (var i = 0; i < ownerEls.length; i++) ownerEls[i].style.display = (currentRole === "owner") ? "inline-block" : "none";
  var rmBtn = document.getElementById("navRmBtn");
  if (rmBtn) rmBtn.style.display = (bizType === "univ") ? "none" : "inline-block";
    var rmCntEl = document.getElementById("rmCntDisp");
  if (rmCntEl && rmCntEl.parentNode && rmCntEl.parentNode.parentNode) rmCntEl.parentNode.parentNode.style.display = (bizType === "univ") ? "none" : "flex";
  var cashEls = document.querySelectorAll(".cashier-plus");
  for (var j = 0; j < cashEls.length; j++) cashEls[j].style.display = (currentRole === "owner" || currentRole === "cashier") ? "inline-block" : "none";
  if (currentRole === "kitchen") sh("kB");
  else sh("hB");
  renderQuickOrders();
  renderWaiterAlerts();
  fetchCloudSales();
}

var lgSelect = document.getElementById("lg");
if (lgSelect) lgSelect.value = lg;
var pinLgSelect = document.getElementById("pinLgSel");
if (pinLgSelect) pinLgSelect.value = lg;
setText("pinBizTitle", (bizType === "univ" ? "🎓 " : "🍽️ ") + bizName);
sLg();
if (currentRole) applyRoleUI();
syncHotelOnline();
checkRemoteStatus();
setInterval(fetchCloudOrders, 5000);
setInterval(checkRemoteStatus, 15000);
setInterval(fetchCloudSales, 20000);

function setQuickTax(val) {
  ri = parseInt(val, 10) || 0;
  localStorage.setItem("sys_tax_idx", String(ri));
  setText("txB", "Tax: " + rn[ri]);
  setText("tL", "Tax " + rn[ri]);
  var qSel = document.getElementById("quickTaxSel");
  if (qSel) qSel.value = String(ri);
  if (cId) clc();
  syncHotelOnline();
}

function chgTblCnt(delta) {
  tC = Math.min(100, Math.max(1, tC + delta));
  localStorage.setItem("tc", String(tC));
  setText("tblCntDisp", String(tC));
  var sel = document.getElementById("qTblSel");
  if (sel) sel.innerHTML = "";
  drT();
  syncHotelOnline();
}

function chgRmCnt(delta) {
  rmC = Math.min(100, Math.max(1, rmC + delta));
  localStorage.setItem("rmc", String(rmC));
  setText("rmCntDisp", String(rmC));
  drRooms();
  syncHotelOnline();
}

setText("tblCntDisp", String(tC));
setText("rmCntDisp", String(rmC));
var initTaxSel = document.getElementById("quickTaxSel");
if (initTaxSel) initTaxSel.value = String(ri);
// =====================================================================
// =====================================================================
// =====================================================================
// 🤖 AUTO SMS VERIFICATION (ትግርኛ፣ አማርኛ እና እንግሊዝኛ ሙሉ በሙሉ የሚያነብ)
// =====================================================================
// CBE አዲስ ደረሰኝ ሊንክ (v2-XXXXXXXXXXXXYYYYYYYY): የመጀመሪያዎቹ 12 ፊደል የግብይቱ ቁጥር ናቸው፤ የመጨረሻዎቹ 8 ለላኪና ለተቀባይ ይለያያሉ።
function normRef(r) {
  var x = String(r || "").trim().toLowerCase();
  var m = x.match(/^v2-?([a-z0-9]{20})$/);
  return m ? "v2" + m[1].slice(0, 12) : x;
}

function isPlausibleRef(r) {
  r = String(r || "").trim();
  if (r.length < 6 || r.length > 30 || !/^[A-Za-z0-9]+$/.test(r) || !/\d/.test(r)) return false;
  var low = r.toLowerCase();
  var accs = [bankAcc.cbe, bankAcc.tb, bankAcc.oth];
  for (var i = 0; i < accs.length; i++) {
    var cleanAcc = String(accs[i] || "").replace(/\s+/g, "").toLowerCase();
    if (cleanAcc && (low === cleanAcc || (cleanAcc.length >= 6 && low === cleanAcc.slice(-8)))) return false;
  }
  return true;
}

function saveUsedRefToCloud(cleanRef) {
  if (!cleanRef) return;
  if (usedRefs.indexOf(cleanRef) === -1) {
    usedRefs.unshift(cleanRef);
    localStorage.setItem("hused_refs", JSON.stringify(usedRefs));
  }
  if (typeof FBAuth !== "undefined" && FBAuth.isAuthed() && bizId && /^[a-z0-9]+$/i.test(cleanRef)) {
    FBAuth.db("PUT", "/stores/" + encodeURIComponent(bizId) + "/used_refs/" + encodeURIComponent(cleanRef), true).catch(function () {});
  }
}

function syncUsedRefsFromCloud() {
  if (typeof FBAuth === "undefined" || !FBAuth.isAuthed() || !bizId) return;
  FBAuth.db("GET", "/stores/" + encodeURIComponent(bizId) + "/used_refs")
    .then(function (data) {
      if (!data || typeof data !== "object") return;
      var changed = false;
      Object.keys(data).forEach(function (k) {
        var c = normRef(k);
        if (c && usedRefs.indexOf(c) === -1) { usedRefs.unshift(c); changed = true; }
      });
      if (changed) localStorage.setItem("hused_refs", JSON.stringify(usedRefs));
    }).catch(function () {});
}
function matchMaskedAccount(smsLower, accStr) {
  var clean = String(accStr || "").replace(/\s+/g, "").toLowerCase();
  if (clean.length < 4) return false;
  if (smsLower.indexOf(clean) !== -1) return true;
  var last4 = clean.slice(-4);
  var maskedRegex = new RegExp("[*x#]{2,}\\s*" + last4 + "\\b");
  return maskedRegex.test(smsLower);
}

function isDebitSms(smsLower) {
  var debitWords = [
    "debited", "debit", "transferred to", "sent to", "paid to", "withdrawn",
    "ወጪ ሆኗል", "ተቀንሷል", "ልከዋል", "ከፍለዋል", "ተላልፏል",
    "ወጻኢ ኮይኑ", "ወፃኢ ኮይኑ", "ተቐኒሱ", "ተቀኒሱ", "ልኢኽኩም", "ልኢኹም", 
    "ከፊልኩም", "ተመሓላሊፉ", "ተመሃላሊፉ"
  ];
  for (var i = 0; i < debitWords.length; i++) {
    if (smsLower.indexOf(debitWords[i]) !== -1) return true;
  }
  return false;
}
function parseBankSms(text) {
  var t = String(text || ""), refs = [], m;
  // FT ወይም V2 (አዲሱ CBE Ref) ወይም ማንኛውም 10-25 ፊደል/ቁጥር የCBE ኮድ
    var reCbe = /\b((?:FT|V[0-9])[A-Z0-9]{8,28})\b/gi;
  while ((m = reCbe.exec(t))) refs.push(m[1]);
  var reLink = /\/v2-?([A-Za-z0-9]{20})(?![A-Za-z0-9])/gi;   // mbreciept.cbe.com.et/v2-xxxxxxxxxxxxxxxxxxxx
  while ((m = reLink.exec(t))) refs.push("v2" + m[1]);
  var reTx = /(?:\b(?:transaction\s*(?:number|no\.?|id)|ref(?:erence)?(?:\s*(?:no\.?|number))?)|\bid=|የግብይት\s*ቁጥር(?:ዎ)?|ቁ[ፅጽ]ሪ\s*ሒሳብ(?:\s*ዝተንቀሳቀሰ)?|ቁ[ፅጽ]ሪ\s*ግብይት)\s*(?:is|:|፡)?\s*([A-Z0-9]{6,30})/gi;
  while ((m = reTx.exec(t))) refs.push(m[1]);
  refs = refs.filter(isPlausibleRef).map(normRef);

  var amt = null;
  var creditAmtMatch = t.match(/(?:credited\s+with|received|ገቢ\s*(?:ሆኗል|ተደርጓል)?|ተቀብለዋል|ኣታዊ\s*ኮይኑ|ገቢ\s*ኮይኑ|ተቐቢልኩም|ተቀቢልኩም|ተወሲኹ)\s*(?:etb|birr|br|ብር|ቕርሺ|ቅርሺ)?\.?\s*([\d,]+(?:\.\d+)?)/i);
  if (creditAmtMatch) {
    amt = parseFloat(String(creditAmtMatch[1]).replace(/,/g, ""));
  } else {
    var cleanForAmt = t.replace(/(?:ተረፍ\s*ሒሳብ|ቀሪ\s*ሒሳብ|current\s*balance|available\s*balance)[^.\n]*/gi, "");
    var am = cleanForAmt.match(/(?:etb|birr|br|ብር|ቕርሺ|ቅርሺ)\.?\s*([\d,]+(?:\.\d+)?)|([\d,]+(?:\.\d+)?)\s*(?:etb|birr|br|ብር|ቕርሺ|ቅርሺ)/i);
    if (am) amt = parseFloat(String(am[1] || am[2]).replace(/,/g, ""));
  }
  return { refs: refs, amount: isNaN(amt) ? null : amt };
}

function matchSmsToOrder(smsTexts, cref, expected) {
  if (!isPlausibleRef(cref)) return { status: "none" };
  var sawRef = null;
  for (var i = 0; i < smsTexts.length; i++) {
    var low = smsTexts[i].toLowerCase();
    var p = parseBankSms(smsTexts[i]);
    var tokens = low.split(/[^a-z0-9]+/);
    var hit = p.refs.indexOf(cref) !== -1 || tokens.indexOf(cref) !== -1;
    if (!hit) continue;
    sawRef = p;
    if (expected > 0 && p.amount !== null && p.amount + 0.009 >= expected) return { status: "ok", sms: p };
  }
  return sawRef ? { status: "amount", sms: sawRef } : { status: "none" };
}

function extractSmsText(v) {
  if (v === null || v === undefined) return "";
  if (typeof v !== "object") return String(v);
  var keys = ["text", "message", "body", "msg", "content", "sms"];
  var nests = [v, v.payload, v.data, v.sms, v.message];
  for (var n = 0; n < nests.length; n++) {
    var o = nests[n];
    if (!o || typeof o !== "object") continue;
    for (var i = 0; i < keys.length; i++) {
      if (typeof o[keys[i]] === "string" && o[keys[i]]) return o[keys[i]];
    }
  }
  try { return JSON.stringify(v); } catch (e) { return ""; }
}

function isSmsValidForTodayAndAcc(rawSms) {
  var sms = String(rawSms || "").toLowerCase();
  if (isDebitSms(sms)) return false;

  var isTelebirr = sms.indexOf("telebirr") !== -1 || sms.indexOf("ቴሌብር") !== -1 || /\b127\b/.test(sms);
  var isCbe = sms.indexOf("cbe") !== -1 || sms.indexOf("https://cbe.com.et") !== -1;

  if (!isTelebirr) {
    var hasBankAcc = Boolean(bankAcc.cbe || bankAcc.oth);
    if (hasBankAcc && !(matchMaskedAccount(sms, bankAcc.cbe) || matchMaskedAccount(sms, bankAcc.oth))) {
      return false;
    }
  }

  if (isCbe) return true;

  var d = new Date();
  var day = String(d.getDate()).padStart(2, "0");
  var month = String(d.getMonth() + 1).padStart(2, "0");
  var year = String(d.getFullYear());
  return sms.indexOf(day + "/" + month + "/" + year) !== -1 ||
         sms.indexOf(year + "-" + month + "-" + day) !== -1 ||
         sms.indexOf(day + "-" + month + "-" + year) !== -1;
}

function autoCheckIncomingSmsFromCloud() {
  if (typeof FBAuth === "undefined" || !FBAuth.isAuthed() || !bizId) return;
  var pendingTables = Object.keys(payRefs).filter(function (tId) {
    return isPlausibleRef(payRefs[tId]) && payNotes[tId] !== "✅ Verified by Cashier";
  });
  if (pendingTables.length === 0) return;

  FBAuth.token().then(function (tok) {
    return fetch(DB_URL + "/stores/" + encodeURIComponent(bizId) + "/incoming_sms.json?orderBy=\"$key\"&limitToLast=50&auth=" + encodeURIComponent(tok));
  }).then(function (r) { return r.json(); })
    .then(function (smsMap) {
      if (!smsMap || typeof smsMap !== "object" || smsMap.error) return;
      var texts = Object.keys(smsMap).map(function (k) {
        var v = smsMap[k];
        var ts = (v && typeof v === "object") ? Number(v.ts) : 0;
        if (ts && Date.now() - ts > 6 * 3600 * 1000) return "";   // ከ6 ሰዓት በላይ የቆየ SMS
        return extractSmsText(v);
      }).filter(Boolean).filter(isSmsValidForTodayAndAcc);

      var changed = false, approved = [];
         pendingTables.forEach(function (tId) {
        var cref = normRef(payRefs[tId]);
        if (usedRefs.indexOf(cref) !== -1) return;
        var exp = parseFloat(payAmts[tId]) || 0;
        var res = matchSmsToOrder(texts, cref, exp);

        if (res.status === "ok") {
          saveUsedRefToCloud(cref);
          if (kitchenStatus[tId] === "pending_pay") kitchenStatus[tId] = "new";
          payNotes[tId] = "✅ Verified by Cashier";
          approved.push(tId); changed = true;
        } else if (res.status === "amount") {
          var baseNote1 = String(payNotes[tId] || "").split(" ⚠️")[0].split(" ❌")[0];
          var newNote1 = baseNote1 + " ⚠️ SMS ተገኝቷል ግን ብሩ አይሟላም (" + res.sms.amount + " < " + exp + ")";
          if (payNotes[tId] !== newNote1) { payNotes[tId] = newNote1; changed = true; }
        } else if (res.status === "none") {
          var baseNote2 = String(payNotes[tId] || "").split(" ⚠️")[0].split(" ❌")[0];
          var newNote2 = baseNote2 + " ❌ የክፍያ SMS ገና አልተገኘም (Ref አልተመሳሰለም)";
          if (payNotes[tId] !== newNote2) { payNotes[tId] = newNote2; changed = true; }
        }
      });  
      if (changed) {
        localStorage.setItem("hkit_stat", JSON.stringify(kitchenStatus));
        localStorage.setItem("hpay", JSON.stringify(payNotes));
        drT(); renderQuickOrders(); renderWaiterAlerts(); renderKitchen();
        if (cId) opT(cId);
      }
      if (approved.length) {
        playOrderBeep('normal');
        msg("✅ Auto-SMS: " + approved.map(function (t) { return tx[lg].tw + " " + t; }).join(", "));
      }
    }).catch(function () {});
}

syncUsedRefsFromCloud();
setInterval(autoCheckIncomingSmsFromCloud, 6000);
setTimeout(function () { cloudBackup(false); }, 30000);
setInterval(function () { cloudBackup(false); }, 30 * 60 * 1000);
