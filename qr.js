/* QR የሚጠቁመው የህዝብ (public) አድራሻ.
   ገጹ ከስልክ ፋይል (file://) ወይም ከ localhost ከተከፈተ ደንበኛ ስልክ ሊከፍተው አይችልም፣
   ስለዚህ የተቀመጠውን ወይም ነባሪውን የ GitHub Pages አድራሻ ይጠቀማል። */
var DEFAULT_PUB_URL = "https://tigraypos.github.io/pos/";
function posBaseUrl() {
  var saved = "";
  try { saved = (localStorage.getItem("sys_pub_url") || "").trim(); } catch (e) {}
  if (/^https?:\/\//i.test(saved)) return saved.replace(/[^\/]*$/, function (m) { return m.indexOf(".") !== -1 ? "" : m; }).replace(/\/?$/, "/");
  var loc = window.location;
  var local = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(loc.hostname);
  if ((loc.protocol === "http:" || loc.protocol === "https:") && !local) {
    var u = loc.href.split(/[?#]/)[0];
    return u.substring(0, u.lastIndexOf("/") + 1);
  }
  return DEFAULT_PUB_URL;
}
function posSetPubUrl(v, cb) {
  v = (v || "").trim();
  if (v && !/^https?:\/\//i.test(v)) { alert("አድራሻው በ https:// መጀመር አለበት"); return; }
  try { if (v) localStorage.setItem("sys_pub_url", v); else localStorage.removeItem("sys_pub_url"); } catch (e) {}
  if (cb) cb();
}
function utf8Encode(str) {
  var bytes = [];
  for (var i = 0; i < str.length; i++) {
    var c = str.charCodeAt(i);
    if (c < 0x80) {
      bytes.push(c);
    } else if (c < 0x800) {
      bytes.push(0xC0 | (c >> 6));
      bytes.push(0x80 | (c & 0x3F));
    } else if (c >= 0xD800 && c <= 0xDBFF) {
      var c2 = str.charCodeAt(++i);
      var cp = ((c - 0xD800) << 10) + (c2 - 0xDC00) + 0x10000;
      bytes.push(0xF0 | (cp >> 18));
      bytes.push(0x80 | ((cp >> 12) & 0x3F));
      bytes.push(0x80 | ((cp >> 6) & 0x3F));
      bytes.push(0x80 | (cp & 0x3F));
    } else {
      bytes.push(0xE0 | (c >> 12));
      bytes.push(0x80 | ((c >> 6) & 0x3F));
      bytes.push(0x80 | (c & 0x3F));
    }
  }
  return bytes;
}
function QRious(opts) {
  var c = opts.element, ctx = c.getContext('2d'), sz = opts.size || 260;
  var data = utf8Encode(opts.value || '');
  var len = data.length;

  // የ QR መጠን (Version 1-14) - "M" ደረጃ - Byte mode
  var totTbl = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346, 404, 466, 532, 581];
  var ecTbl  = [10, 16, 26, 36, 48, 64, 72, 88, 110, 130, 150, 176, 198, 216];
  // ለ "M" ደረጃ ትክክለኛ የመያዝ አቅም (bytes): 14,26,42,62,84,106,122,152,180,213,251,287,331,362
  var cap = [];
  for (var k = 0; k < totTbl.length; k++) {
    cap.push(Math.floor(((totTbl[k] - ecTbl[k]) * 8 - 4 - (k + 1 < 10 ? 8 : 16)) / 8));
  }
  var ver = cap.length;
  for (var i = 0; i < cap.length; i++) {
    if (len <= cap[i]) { ver = i + 1; break; }
  }
  // መረጃው ከመጠኑ በላይ ከሆነ ይቆረጣል (ከዚህ በፊት substring ይጠቀም ነበር - በarray አይሰራም)
  if (len > cap[cap.length - 1]) {
    data = data.slice(0, cap[ver - 1]);
    len = data.length;
  }

  var totCW = totTbl[ver - 1];
  // የ "M" ደረጃ የስህተት ማስተካከያ ኮዶች
  var ecCW = ecTbl[ver - 1];
  var blocks = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9][ver - 1];
  var dataCW = totCW - ecCW;
  var ecPerBlk = Math.floor(ecCW / blocks);

  var bits = [];
  function pushBits(val, n) {
    for (var i = n - 1; i >= 0; i--) bits.push((val >> i) & 1);
  }
  
  pushBits(4, 4); // Byte mode
  pushBits(len, ver < 10 ? 8 : 16); // Character count indicator
  for (var i = 0; i < len; i++) pushBits(data[i], 8); 
  // Terminator (0000) መጨመር
  pushBits(0, Math.min(4, dataCW * 8 - bits.length));
  // ወደ 8-bit ማሟላት
  while (bits.length % 8 !== 0) bits.push(0);
  
  var pad = [0xEC, 0x11], pi = 0;
  while (bits.length < dataCW * 8) { pushBits(pad[pi], 8); pi ^= 1; }

  var cw = [];
  for (var i = 0; i < bits.length; i += 8) {
    var b = 0;
    for (var j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    cw.push(b);
  }

  // Galois Field ስሌት
  var exp = [], log = [], x = 1;
  for (var i = 0; i < 255; i++) {
    exp[i] = x; log[x] = i;
    x <<= 1; if (x & 0x100) x ^= 0x11d;
  }
  function gfMul(a, b) { return (a === 0 || b === 0) ? 0 : exp[(log[a] + log[b]) % 255]; }

  // የስህተት ማስተካከያ ኮድ (Reed-Solomon) ማመንጨት
  var gen = [1];
  for (var i = 0; i < ecPerBlk; i++) {
    var ng = new Array(gen.length + 1).fill(0);
    for (var j = 0; j < gen.length; j++) {
      ng[j] ^= gen[j];
      ng[j + 1] ^= gfMul(gen[j], exp[i]);
    }
    gen = ng;
  }

  var dBlks = [], eBlks = [], idx = 0;
  var shortBlks = blocks - (dataCW % blocks);
  var shortLen = Math.floor(dataCW / blocks);
  
  for (var b = 0; b < blocks; b++) {
    var bLen = shortLen + (b >= shortBlks ? 1 : 0);
    var blk = cw.slice(idx, idx + bLen); idx += bLen;
    dBlks.push(blk);
    
    var rem = blk.concat(new Array(ecPerBlk).fill(0));
    for (var i = 0; i < bLen; i++) {
      var coef = rem[i];
      if (coef !== 0) {
        for (var j = 0; j < gen.length; j++) rem[i + j] ^= gfMul(gen[j], coef);
      }
    }
    eBlks.push(rem.slice(bLen));
  }

  // የመጨረሻ ዳታውን ማጣመር
  var finalCW = [];
  for (var i = 0; i < shortLen + 1; i++) {
    for (var b = 0; b < blocks; b++) if (i < dBlks[b].length) finalCW.push(dBlks[b][i]);
  }
  for (var i = 0; i < ecPerBlk; i++) {
    for (var b = 0; b < blocks; b++) finalCW.push(eBlks[b][i]);
  }

  var n = ver * 4 + 17;
  var mat = Array.from({length: n}, function() { return new Array(n).fill(null); });
  var isFunc = Array.from({length: n}, function() { return new Array(n).fill(false); });

  function setMod(r, col, v) { mat[r][col] = v ? 1 : 0; isFunc[r][col] = true; }
  
  // Finder Patterns (3ቱ ማዕዘኖች)
  function finder(r, col) {
    for (var dr = -1; dr <= 7; dr++) {
      for (var dc = -1; dc <= 7; dc++) {
        var rr = r + dr, cc = col + dc;
        if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue;
        var on = (dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6) &&
                 (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setMod(rr, cc, on);
      }
    }
  }
  finder(0, 0); finder(0, n - 7); finder(n - 7, 0);

  // Alignment Patterns
  var alignPos = [
    [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], 
    [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], 
    [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66]
  ][ver - 1];

  for (var i = 0; i < alignPos.length; i++) {
    for (var j = 0; j < alignPos.length; j++) {
      var ar = alignPos[i], ac = alignPos[j];
      if (isFunc[ar][ac]) continue;
      for (var dr = -2; dr <= 2; dr++) {
        for (var dc = -2; dc <= 2; dc++) {
          setMod(ar + dr, ac + dc, Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0));
        }
      }
    }
  }

  // Timing Patterns
  for (var i = 8; i < n - 8; i++) { setMod(6, i, i % 2 === 0); setMod(i, 6, i % 2 === 0); }
  setMod(n - 8, 8, 1); // Dark Module

  // Format Info & Version Info ቦታዎችን ማስያዝ
  for (var i = 0; i < 9; i++) {
    if (!isFunc[8][i]) isFunc[8][i] = true;
    if (!isFunc[i][8]) isFunc[i][8] = true;
  }
  for (var i = 0; i < 8; i++) { isFunc[8][n - 1 - i] = true; isFunc[n - 1 - i][8] = true; }

  if (ver >= 7) {
    var vBits = [0,0,0,0,0,0, 0x07C94, 0x085BC, 0x09A99, 0x0A4D3, 0x0BBF6, 0x0C762, 0x0D847, 0x0E60D][ver - 1];
    for (var i = 0; i < 18; i++) {
      var bit = (vBits >> (17 - i)) & 1;
      var r = Math.floor(i / 3), col = n - 11 + (i % 3);
      setMod(r, col, bit); setMod(col, r, bit);
    }
  }

  // ዳታውን ወደ QR ማትሪክስ ማስገባት (Zigzag)
  var bitIdx = 0, up = true;
  for (var col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (var i = 0; i < n; i++) {
      var r = up ? n - 1 - i : i;
      for (var dc = 0; dc < 2; dc++) {
        var cc = col - dc;
        if (!isFunc[r][cc]) {
          var b = 0;
          if (bitIdx < finalCW.length * 8) {
            b = (finalCW[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          // Mask Pattern 0: (r + c) % 2 == 0
          if ((r + cc) % 2 === 0) b ^= 1;
          mat[r][cc] = b;
        }
      }
    }
    up = !up;
  }

  // Format Information ትክክለኛ የ "M" Level + Mask 0 ኮድ (0x5412)
  var fmt = 0x5412;
  var fCoords1 = [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
  var fCoords2 = [[n-1,8],[n-2,8],[n-3,8],[n-4,8],[n-5,8],[n-6,8],[n-7,8],[8,n-8],[8,n-7],[8,n-6],[8,n-5],[8,n-4],[8,n-3],[8,n-2],[8,n-1]];
  
  for (var i = 0; i < 15; i++) {
    var bit = (fmt >> (14 - i)) & 1;
    mat[fCoords1[i][0]][fCoords1[i][1]] = bit;
    mat[fCoords2[i][0]][fCoords2[i][1]] = bit;
  }

  // ስዕሉን መሳል (Drawing)
  var quiet = 4, tot = n + quiet * 2;
  var scale = Math.max(2, Math.floor(sz / tot));
  c.width = tot * scale; c.height = tot * scale;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#000';
  for (var r = 0; r < n; r++) {
    for (var col = 0; col < n; col++) {
      if (mat[r][col]) ctx.fillRect((col + quiet) * scale, (r + quiet) * scale, scale, scale);
    }
  }
}
