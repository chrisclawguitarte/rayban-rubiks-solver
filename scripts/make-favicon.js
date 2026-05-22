var fs = require("fs");
var path = require("path");
var zlib = require("zlib");

var width = 96;
var height = 96;
var colors = ["#f8fbff", "#ff3b4f", "#19d37a", "#ffd84d", "#ff8a2a", "#3188ff", "#11151c"];
var data = Buffer.alloc((width * 4 + 1) * height);

function hexToRgb(hex) {
  return { r: parseInt(hex.slice(1, 3), 16), g: parseInt(hex.slice(3, 5), 16), b: parseInt(hex.slice(5, 7), 16) };
}

function setPixel(x, y, hex) {
  var offset = y * (width * 4 + 1) + 1 + x * 4;
  var rgb = hexToRgb(hex);
  data[offset] = rgb.r;
  data[offset + 1] = rgb.g;
  data[offset + 2] = rgb.b;
  data[offset + 3] = 255;
}

function crc32(buffer) {
  var table = crc32.table;
  if (!table) {
    table = crc32.table = [];
    for (var n = 0; n < 256; n += 1) {
      var c = n;
      for (var k = 0; k < 8; k += 1) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[n] = c >>> 0;
    }
  }
  var crc = 0xffffffff;
  for (var i = 0; i < buffer.length; i += 1) {
    crc = table[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, payload) {
  var typeBuffer = Buffer.from(type);
  var length = Buffer.alloc(4);
  var crc = Buffer.alloc(4);
  length.writeUInt32BE(payload.length, 0);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, payload])), 0);
  return Buffer.concat([length, typeBuffer, payload, crc]);
}

for (var y = 0; y < height; y += 1) {
  data[y * (width * 4 + 1)] = 0;
  for (var x = 0; x < width; x += 1) {
    setPixel(x, y, "#000000");
  }
}

var tile = 24;
var gap = 4;
var start = 8;
for (var row = 0; row < 3; row += 1) {
  for (var col = 0; col < 3; col += 1) {
    var color = colors[(row * 3 + col) % colors.length];
    var x0 = start + col * (tile + gap);
    var y0 = start + row * (tile + gap);
    for (var yy = y0; yy < y0 + tile; yy += 1) {
      for (var xx = x0; xx < x0 + tile; xx += 1) {
        setPixel(xx, yy, color);
      }
    }
  }
}

var ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(width, 0);
ihdr.writeUInt32BE(height, 4);
ihdr[8] = 8;
ihdr[9] = 6;

var png = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(data)), chunk("IEND", Buffer.alloc(0))]);
fs.writeFileSync(path.resolve(__dirname, "..", "favicon.png"), png);
console.log("Wrote favicon.png");
