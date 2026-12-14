/* Tigray POS - shared Firebase Auth helper (REST, no SDK) */
var FB_API_KEY = "AIzaSyCpvmCp9zL3SmZa2lFfyg6d1PWCdGv1zC4";
var FB_DB_URL = "https://tigray-1c365-default-rtdb.firebaseio.com";

var FBAuth = (function () {
  var KEY = "sys_auth";
  var mem = { idToken: "", exp: 0 };

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; }
  }
  function save(o) {
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
  }
  function netErr() {
    var x = new Error("NETWORK"); x.code = "NETWORK"; return x;
  }
  function idt(endpoint, body) {
    return fetch("https://identitytoolkit.googleapis.com/v1/accounts:" + endpoint + "?key=" + FB_API_KEY, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json(); }, function () { throw netErr(); })
      .then(function (d) {
        if (d && d.error) {
          var m = String(d.error.message || "ERROR");
          var e = new Error(m); e.code = m; throw e;
        }
        return d;
      });
  }
  function adopt(d, email) {
    mem.idToken = d.idToken;
    mem.exp = Date.now() + (parseInt(d.expiresIn, 10) - 120) * 1000;
    save({ uid: d.localId, email: email, refreshToken: d.refreshToken });
    return d;
  }
  function signUp(email, pw) {
    return idt("signUp", { email: email, password: pw, returnSecureToken: true })
      .then(function (d) { return adopt(d, email); });
  }
  function signIn(email, pw) {
    return idt("signInWithPassword", { email: email, password: pw, returnSecureToken: true })
      .then(function (d) { return adopt(d, email); });
  }
  function reset(email) {
    return idt("sendOobCode", { requestType: "PASSWORD_RESET", email: email });
  }
  function info() { return load(); }
  function isAuthed() { var a = load(); return !!(a && a.uid && a.refreshToken); }
  function isOwner() { var a = load(); return !!(a && a.uid && a.refreshToken && a.role !== "cashier"); }
  function signInCashier(email, pw) {
    return idt("signInWithPassword", { email: email, password: pw, returnSecureToken: true })
      .then(function (d) { adopt(d, email); var a = load(); a.role = "cashier"; save(a); return d; });
  }
  function createUser(email, pw) {   // አዲስ መለያ ይፈጥራል፤ የባለቤቱን ክፍለ ጊዜ አይቀይርም
    return idt("signUp", { email: email, password: pw, returnSecureToken: false })
      .then(function (d) { return { uid: d.localId }; });
  }
  function logout() {
    try { localStorage.removeItem(KEY); } catch (e) {}
    mem = { idToken: "", exp: 0 };
  }
  function token() {
    if (mem.idToken && Date.now() < mem.exp) return Promise.resolve(mem.idToken);
    var a = load();
    if (!a || !a.refreshToken) {
      var n = new Error("NO_AUTH"); n.code = "AUTH_EXPIRED"; return Promise.reject(n);
    }
    return fetch("https://securetoken.googleapis.com/v1/token?key=" + FB_API_KEY, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "grant_type=refresh_token&refresh_token=" + encodeURIComponent(a.refreshToken)
    }).then(function (r) { return r.json(); }, function () { throw netErr(); })
      .then(function (d) {
        if (!d || !d.id_token) { var e = new Error("AUTH_EXPIRED"); e.code = "AUTH_EXPIRED"; throw e; }
        mem.idToken = d.id_token;
        mem.exp = Date.now() + (parseInt(d.expires_in, 10) - 120) * 1000;
        a.refreshToken = d.refresh_token || a.refreshToken;
        save(a);
        return mem.idToken;
      });
  }
  function db(method, path, body) {
    return token().then(function (t) {
      var opt = { method: method, headers: { "Content-Type": "application/json" } };
      if (body !== undefined) opt.body = JSON.stringify(body);
      return fetch(FB_DB_URL + path + ".json?auth=" + encodeURIComponent(t), opt)
        .then(function (r) { return r; }, function () { throw netErr(); });
    }).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok) {
          var e = new Error((j && j.error) ? j.error : ("HTTP " + r.status));
          e.code = "HTTP_" + r.status; e.status = r.status; throw e;
        }
        return j;
      });
    });
  }
  return { signUp: signUp, signIn: signIn, reset: reset, info: info, isOwner: isOwner, isAuthed: isAuthed, signInCashier: signInCashier, createUser: createUser, logout: logout, token: token, db: db };
})();
// ማንኛውም የ Firebase (firebaseio.com) ጥሪ የገባ ሰራተኛ/ባለቤት ሲኖር በራስ-ሰር token ይጨምራል
(function () {
  var _f = window.fetch;
  if (!_f || _f.__fbw) return;
  var w = function (url, opts) {
    var u = typeof url === "string" ? url : "";
    if (u.indexOf(".firebaseio.com/") === -1 || u.indexOf("auth=") !== -1 || !FBAuth.isAuthed()) return _f(url, opts);
    return FBAuth.token().then(function (t) {
      return _f(u + (u.indexOf("?") === -1 ? "?" : "&") + "auth=" + encodeURIComponent(t), opts);
    }, function () { return _f(url, opts); });
  };
  w.__fbw = true;
  window.fetch = w;
})();
