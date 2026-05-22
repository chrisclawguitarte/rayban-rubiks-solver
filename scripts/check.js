var fs = require("fs");
var path = require("path");
var zlib = require("zlib");

var root = path.resolve(__dirname, "..");
var failures = [];

function read(name) {
  return fs.readFileSync(path.join(root, name), "utf8");
}

function assert(condition, message) {
  if (!condition) {
    failures.push(message);
  }
}

function readPngSize(name) {
  var file = fs.readFileSync(path.join(root, name));
  assert(file.subarray(0, 8).toString("hex") === "89504e470d0a1a0a", name + " is a PNG");
  return { width: file.readUInt32BE(16), height: file.readUInt32BE(20) };
}

var html = read("index.html");
var css = read("styles.css");
var js = read("app.js");
var serviceWorker = read("service-worker.js");
var manifest = JSON.parse(read("manifest.webmanifest"));
var pkg = JSON.parse(read("package.json"));

assert(html.indexOf("width=600, height=600") !== -1, "viewport is fixed to 600x600");
assert(html.indexOf('rel="manifest" href="manifest.webmanifest"') !== -1, "manifest is linked");
assert(html.indexOf('rel="icon" href="favicon.png"') !== -1, "favicon is linked");
assert(html.indexOf("vendor/cubejs/cube.js") !== -1, "cube.js is loaded");
assert(html.indexOf("vendor/cubejs/async.js") !== -1, "async solver helper is loaded");
assert(html.indexOf('target="_blank"') === -1 && html.indexOf('target="_top"') === -1, "no external navigation targets");

assert(css.indexOf("width: 600px") !== -1 && css.indexOf("height: 600px") !== -1, "CSS fixes the 600px canvas");
assert(css.indexOf("overflow: hidden") !== -1, "scrolling is disabled");
assert(css.indexOf("--bg: #000000") !== -1, "black page canvas is defined");
assert(css.indexOf("--focus: #44d7ff") !== -1, "visible cyan focus ring is defined");
assert(css.indexOf("letter-spacing: 0") !== -1, "letter spacing is not negative");
assert(css.indexOf("font-size: 108px") !== -1, "solution move is a primary readout");

assert(js.indexOf("Cube.fromString") !== -1, "cube.js facelet parsing is used");
assert(js.indexOf("asyncSolve") !== -1, "web-worker solving path is used");
assert(js.indexOf("event.preventDefault()") !== -1, "D-pad key handling prevents default browser behavior");
assert(js.indexOf("localStorage") !== -1, "lightweight localStorage persistence is present");
assert(js.indexOf("serviceWorker") !== -1, "service worker registration is present");
assert(js.indexOf("window.open") === -1, "app does not use popup navigation");
assert(js.indexOf("window.top.location") === -1, "app does not attempt blocked top-level navigation");
assert(!/client_secret|refresh_token|password\s*=|AIza[0-9A-Za-z_-]{20,}/.test(js), "app JS contains no secrets or API keys");

assert(manifest.name === "Ray-Ban Cube Solver", "manifest name matches app");
assert(manifest.icons && manifest.icons[0] && manifest.icons[0].src === "favicon.png", "manifest references favicon.png");
assert(manifest.background_color === "#000000", "manifest background is black");
assert(manifest.display === "standalone", "manifest uses standalone display");

assert(serviceWorker.indexOf("rayban-rubiks-solver-v1") !== -1, "service worker cache name is current");
["./", "./index.html", "./styles.css", "./app.js", "./manifest.webmanifest", "./favicon.png", "./vendor/cubejs/cube.js", "./vendor/cubejs/solve.js", "./vendor/cubejs/async.js", "./vendor/cubejs/worker.js"].forEach(function (asset) {
  assert(serviceWorker.indexOf(asset) !== -1, "service worker caches " + asset);
});

assert(pkg.scripts && pkg.scripts.check === "node scripts/check.js", "npm check script is present");
assert(pkg.scripts && pkg.scripts.start === "node server.js", "npm start script is present");

var size = readPngSize("favicon.png");
assert(size.width >= 53 && size.height >= 53, "favicon is larger than 52x52");

var Cube = require(path.join(root, "vendor/cubejs/cube.js"));
require(path.join(root, "vendor/cubejs/solve.js"));
Cube.initSolver();
var solved = Cube.fromString("UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB");
assert(solved.isSolved(), "solved facelet string is recognized");
var scrambled = new Cube();
scrambled.move("R U R' U'");
var solution = scrambled.solve();
scrambled.move(solution);
assert(solution && solution.split(/\s+/).length > 0, "solver returns a non-empty solution for a scramble");
assert(scrambled.isSolved(), "solver solution solves the scramble");

var gzipped = zlib.gzipSync(Buffer.from(js + read("vendor/cubejs/cube.js") + read("vendor/cubejs/solve.js")));
assert(gzipped.length < 500 * 1024, "JavaScript is under 500KB gzipped");

if (failures.length) {
  console.error("Check failed:");
  failures.forEach(function (failure) {
    console.error("- " + failure);
  });
  process.exit(1);
}

console.log("All checks passed.");
console.log("solver smoke solution: " + solution);
console.log("gzipped JS bytes: " + gzipped.length);
console.log("favicon: " + size.width + "x" + size.height + " PNG");
