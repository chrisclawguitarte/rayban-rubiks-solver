(function () {
  "use strict";

  var STORAGE_KEY = "raybanRubiksSolverState.v1";
  var FACE_ORDER = ["U", "R", "F", "D", "L", "B"];
  var COLOR_ORDER = ["W", "R", "G", "Y", "O", "B"];
  var FACES = [
    { id: "U", label: "Top", color: "W" },
    { id: "R", label: "Right", color: "R" },
    { id: "F", label: "Front", color: "G" },
    { id: "D", label: "Down", color: "Y" },
    { id: "L", label: "Left", color: "O" },
    { id: "B", label: "Back", color: "B" }
  ];
  var COLORS = {
    W: { name: "White", short: "W", hex: "#f8fbff", text: "#071016" },
    R: { name: "Red", short: "R", hex: "#ff3b4f", text: "#ffffff" },
    G: { name: "Green", short: "G", hex: "#19d37a", text: "#05120b" },
    Y: { name: "Yellow", short: "Y", hex: "#ffd84d", text: "#191100" },
    O: { name: "Orange", short: "O", hex: "#ff8a2a", text: "#170a00" },
    B: { name: "Blue", short: "B", hex: "#3188ff", text: "#ffffff" }
  };
  var MOVE_COPY = { U: "Top", R: "Right", F: "Front", D: "Down", L: "Left", B: "Back" };
  var CORNER_FACELETS = [[8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11], [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51]];
  var EDGE_FACELETS = [[5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25], [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14]];
  var VALID_CORNERS = ["URF", "UFL", "ULB", "UBR", "DFR", "DLF", "DBL", "DRB"].map(sortKey);
  var VALID_EDGES = ["UR", "UF", "UL", "UB", "DR", "DF", "DL", "DB", "FR", "FL", "BL", "BR"].map(sortKey);
  var app = document.getElementById("app");
  var pendingFacelets = null;
  var solveToken = 0;
  var state = loadState();

  boot();

  function boot() {
    render();
    warmSolver();
    document.addEventListener("keydown", onKeyDown);
    app.addEventListener("click", onClick);
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", function () {
        navigator.serviceWorker.register("service-worker.js").catch(function () {});
      });
    }
  }

  function defaultState() {
    var stickers = {};
    FACES.forEach(function (face) {
      stickers[face.id] = Array(9).fill(face.color);
    });
    return {
      mode: "entry",
      faceIndex: 0,
      focus: { zone: "grid", index: 4 },
      stickers: stickers,
      message: "Set stickers, then solve",
      solverReady: false,
      solverStatus: "Solver warming",
      solving: false,
      solution: [],
      stepIndex: 0,
      solveCenters: null
    };
  }

  function loadState() {
    var next = defaultState();
    try {
      var saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      if (saved && saved.stickers) {
        FACES.forEach(function (face) {
          if (Array.isArray(saved.stickers[face.id]) && saved.stickers[face.id].length === 9) {
            next.stickers[face.id] = saved.stickers[face.id].map(function (color) {
              return COLORS[color] ? color : face.color;
            });
          }
        });
      }
      if (typeof saved.faceIndex === "number" && saved.faceIndex >= 0 && saved.faceIndex < FACES.length) {
        next.faceIndex = saved.faceIndex;
      }
    } catch (error) {
      localStorage.removeItem(STORAGE_KEY);
    }
    return next;
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ faceIndex: state.faceIndex, stickers: state.stickers }));
  }

  function render() {
    if (state.mode === "solve") {
      renderSolve();
    } else {
      renderEntry();
    }
    focusCurrent();
  }

  function renderEntry() {
    var face = FACES[state.faceIndex];
    var current = state.stickers[face.id];
    var counts = getCounts();
    var validation = validateCube();
    var statusClass = validation.ok ? "good" : validation.level || "warn";
    var statusText = state.message || validation.message;
    app.innerHTML =
      '<section class="screen">' +
      '<div class="topbar"><div class="brand"><div class="title">Cube Solver</div><div class="subtitle">600x600</div></div>' +
      '<div class="status-pill ' + statusClass + '">' + escapeHtml(statusText) + "</div></div>" +
      '<div class="face-tabs">' +
      FACES.map(function (item, index) {
        var centerColor = state.stickers[item.id][4];
        return '<button class="face-tab focusable ' + (index === state.faceIndex ? "active" : "") + '" style="--face-color:' + COLORS[centerColor].hex + '" data-focus-zone="faces" data-focus-index="' + index + '" data-action="select-face" data-face-index="' + index + '"><span class="face-code">' + item.id + '</span><span class="face-name">' + item.label + "</span></button>";
      }).join("") +
      "</div>" +
      '<div class="entry-main"><div class="face-panel">' +
      '<div class="face-heading"><strong>' + face.id + " " + face.label + '</strong><span>' + COLORS[current[4]].name + " center</span></div>" +
      '<div class="sticker-grid">' +
      current.map(function (color, index) {
        return '<button class="sticker focusable ' + (index === 4 ? "center" : "") + '" style="--sticker-color:' + COLORS[color].hex + "; color:" + COLORS[color].text + '" data-focus-zone="grid" data-focus-index="' + index + '" data-action="cycle-sticker" data-sticker-index="' + index + '" aria-label="' + face.id + (index + 1) + " " + COLORS[color].name + '">' + COLORS[color].short + "</button>";
      }).join("") +
      '</div></div><div class="side-panel">' +
      '<div class="orientation">Hold U on top and F facing out</div><div class="counts">' +
      COLOR_ORDER.map(function (color) {
        var count = counts[color] || 0;
        return '<div class="count-row"><span class="count-swatch" style="--count-color:' + COLORS[color].hex + '"></span><span class="count-name">' + COLORS[color].name + '</span><span class="count-value">' + count + "</span></div>";
      }).join("") +
      "</div></div></div>" +
      '<div class="actions">' +
      actionButton("prev-face", "Prev Face", 0, "") +
      actionButton("next-face", "Next Face", 1, "") +
      actionButton("solve", "Solve", 2, "primary") +
      actionButton("reset", "Reset", 3, "danger") +
      "</div></section>";
  }

  function renderSolve() {
    var validation = validateCube();
    var total = state.solution.length;
    var solved = !state.solving && total === 0;
    var done = !state.solving && total > 0 && state.stepIndex >= total;
    var move = done ? "OK" : state.solution[state.stepIndex] || "-";
    var detail = done ? "Cube should be solved" : solved ? "Cube is already solved" : describeMove(move);
    var color = done || solved ? "G" : moveColor(move);
    var queue = [1, 2, 3].map(function (offset) {
      return state.solution[state.stepIndex + offset] || "";
    });
    app.innerHTML =
      '<section class="solve-screen"><div class="topbar"><div class="brand"><div class="title">Solution</div><div class="subtitle">' +
      (state.solving ? "working" : total + " moves") +
      '</div></div><div class="status-pill ' + (state.solving ? "warn" : validation.ok ? "good" : "bad") + '">' + escapeHtml(state.message || "Ready") + "</div></div>" +
      '<div class="solve-panel">' +
      (state.solving
        ? '<div class="loader"><strong>Solving cube</strong><span>' + escapeHtml(state.solverStatus || "Solver warming") + "</span></div>"
        : '<div class="solve-meta"><span>Step ' + Math.min(state.stepIndex + 1, Math.max(total, 1)) + " / " + Math.max(total, 1) + '</span><span class="tiny">Clockwise looking at face</span></div><div class="move-card"><div class="move-symbol">' + escapeHtml(move) + '</div></div><div class="move-detail"><span class="move-swatch" style="--move-color:' + COLORS[color].hex + '"></span><span>' + escapeHtml(detail) + '</span></div><div class="queue">' + queue.map(function (item) { return '<div class="queue-item">' + escapeHtml(item || " ") + "</div>"; }).join("") + "</div>") +
      '</div><div class="actions">' +
      actionButton("prev-step", "Prev", 0, "") +
      actionButton("next-step", done ? "Done" : "Next", 1, "primary") +
      actionButton("edit", "Edit", 2, "") +
      actionButton("reset", "Reset", 3, "danger") +
      "</div></section>";
  }

  function actionButton(action, label, index, variant) {
    return '<button class="focusable control ' + variant + '" data-focus-zone="actions" data-focus-index="' + index + '" data-action="' + action + '">' + label + "</button>";
  }

  function onClick(event) {
    var target = event.target.closest("[data-action]");
    if (!target) {
      return;
    }
    var zone = target.getAttribute("data-focus-zone");
    var index = Number(target.getAttribute("data-focus-index"));
    if (zone && !Number.isNaN(index)) {
      state.focus = { zone: zone, index: index };
    }
    runAction(target.getAttribute("data-action"), target);
  }

  function onKeyDown(event) {
    var handled = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter"].indexOf(event.key) !== -1;
    if (!handled) {
      return;
    }
    event.preventDefault();
    if (event.key === "Enter") {
      var current = document.activeElement;
      if (current && current.dataset && current.dataset.action) {
        runAction(current.dataset.action, current);
      }
      return;
    }
    if (state.mode === "solve") {
      moveActionFocus(event.key);
    } else {
      moveEntryFocus(event.key);
    }
    render();
  }

  function moveEntryFocus(key) {
    var focus = state.focus || { zone: "grid", index: 4 };
    if (focus.zone === "faces") {
      if (key === "ArrowLeft") {
        focus.index = wrap(focus.index - 1, FACES.length);
      } else if (key === "ArrowRight") {
        focus.index = wrap(focus.index + 1, FACES.length);
      } else if (key === "ArrowDown") {
        focus = { zone: "grid", index: 1 };
      } else if (key === "ArrowUp") {
        focus = { zone: "actions", index: 2 };
      }
      state.focus = focus;
      return;
    }
    if (focus.zone === "actions") {
      if (key === "ArrowLeft") {
        focus.index = Math.max(0, focus.index - 1);
      } else if (key === "ArrowRight") {
        focus.index = Math.min(3, focus.index + 1);
      } else if (key === "ArrowUp") {
        focus = { zone: "grid", index: 7 };
      } else if (key === "ArrowDown") {
        focus = { zone: "faces", index: state.faceIndex };
      }
      state.focus = focus;
      return;
    }
    var row = Math.floor(focus.index / 3);
    var col = focus.index % 3;
    if (key === "ArrowLeft") {
      col = Math.max(0, col - 1);
    } else if (key === "ArrowRight") {
      col = Math.min(2, col + 1);
    } else if (key === "ArrowUp") {
      if (row === 0) {
        state.focus = { zone: "faces", index: state.faceIndex };
        return;
      }
      row -= 1;
    } else if (key === "ArrowDown") {
      if (row === 2) {
        state.focus = { zone: "actions", index: 2 };
        return;
      }
      row += 1;
    }
    state.focus = { zone: "grid", index: row * 3 + col };
  }

  function moveActionFocus(key) {
    var focus = state.focus || { zone: "actions", index: 1 };
    if (key === "ArrowLeft") {
      focus.index = Math.max(0, focus.index - 1);
    } else if (key === "ArrowRight") {
      focus.index = Math.min(3, focus.index + 1);
    } else if (key === "ArrowUp" || key === "ArrowDown") {
      focus.index = 1;
    }
    state.focus = { zone: "actions", index: focus.index };
  }

  function runAction(action, target) {
    if (action === "select-face") {
      state.faceIndex = Number(target.dataset.faceIndex);
      state.focus = { zone: "grid", index: 4 };
      state.message = faceTitle(state.faceIndex);
    } else if (action === "cycle-sticker") {
      cycleSticker(Number(target.dataset.stickerIndex));
    } else if (action === "prev-face") {
      state.faceIndex = wrap(state.faceIndex - 1, FACES.length);
      state.focus = { zone: "grid", index: 4 };
      state.message = faceTitle(state.faceIndex);
    } else if (action === "next-face") {
      state.faceIndex = wrap(state.faceIndex + 1, FACES.length);
      state.focus = { zone: "grid", index: 4 };
      state.message = faceTitle(state.faceIndex);
    } else if (action === "solve") {
      startSolve();
      return;
    } else if (action === "reset") {
      resetCube();
    } else if (action === "edit") {
      solveToken += 1;
      pendingFacelets = null;
      state.mode = "entry";
      state.focus = { zone: "actions", index: 2 };
      state.message = "Edit stickers";
    } else if (action === "prev-step") {
      state.stepIndex = Math.max(0, state.stepIndex - 1);
      state.message = "Step " + Math.min(state.stepIndex + 1, Math.max(state.solution.length, 1));
    } else if (action === "next-step") {
      if (state.stepIndex < state.solution.length) {
        state.stepIndex += 1;
      }
      state.message = state.stepIndex >= state.solution.length ? "Solved" : "Step " + (state.stepIndex + 1);
    }
    saveState();
    render();
  }

  function cycleSticker(index) {
    var face = FACES[state.faceIndex];
    var stickers = state.stickers[face.id];
    var current = stickers[index];
    var next = COLOR_ORDER[(COLOR_ORDER.indexOf(current) + 1) % COLOR_ORDER.length];
    stickers[index] = next;
    state.message = face.id + (index + 1) + " " + COLORS[next].name;
  }

  function resetCube() {
    var fresh = defaultState();
    state.mode = "entry";
    state.faceIndex = fresh.faceIndex;
    state.focus = { zone: "grid", index: 4 };
    state.stickers = fresh.stickers;
    state.solution = [];
    state.stepIndex = 0;
    state.solveCenters = null;
    pendingFacelets = null;
    solveToken += 1;
    state.message = "Reset to solved";
  }

  function startSolve() {
    var validation = validateCube(true);
    if (!validation.ok) {
      state.message = validation.message;
      state.focus = { zone: "actions", index: 2 };
      render();
      return;
    }
    state.mode = "solve";
    state.solving = true;
    state.solution = [];
    state.stepIndex = 0;
    state.focus = { zone: "actions", index: 1 };
    state.solveCenters = getFaceCenters();
    state.message = state.solverReady ? "Solving" : "Solver warming";
    solveToken += 1;
    pendingFacelets = { facelets: validation.facelets, token: solveToken };
    render();
    if (state.solverReady) {
      solveFacelets(validation.facelets, solveToken);
    }
  }

  function warmSolver() {
    if (!window.Cube) {
      state.solverStatus = "Solver unavailable";
      state.message = "Solver unavailable";
      render();
      return;
    }
    if (window.Worker && Cube.asyncInit) {
      try {
        Cube.asyncInit("vendor/cubejs/worker.js", function () {
          state.solverReady = true;
          state.solverStatus = "Solver ready";
          if (pendingFacelets) {
            solveFacelets(pendingFacelets.facelets, pendingFacelets.token);
          } else {
            state.message = "Solver ready";
            render();
          }
        });
        return;
      } catch (error) {
        state.solverStatus = "Main-thread solver";
      }
    }
    window.setTimeout(function () {
      try {
        Cube.initSolver();
        state.solverReady = true;
        state.solverStatus = "Solver ready";
        if (pendingFacelets) {
          solveFacelets(pendingFacelets.facelets, pendingFacelets.token);
        } else {
          state.message = "Solver ready";
          render();
        }
      } catch (error) {
        state.solverStatus = "Solver failed";
        state.message = "Solver failed";
        render();
      }
    }, 30);
  }

  function solveFacelets(facelets, token) {
    pendingFacelets = null;
    window.setTimeout(function () {
      try {
        var cube = Cube.fromString(facelets);
        var finish = function (algorithm) {
          if (token !== solveToken || state.mode !== "solve") {
            return;
          }
          var moves = parseMoves(algorithm || "");
          state.solving = false;
          state.solution = moves;
          state.stepIndex = 0;
          state.message = moves.length ? "Solution ready" : "Already solved";
          render();
        };
        if (window.Worker && Cube._worker && cube.asyncSolve) {
          cube.asyncSolve(finish);
        } else {
          finish(cube.solve());
        }
      } catch (error) {
        if (token !== solveToken) {
          return;
        }
        state.solving = false;
        state.message = "No solution. Check stickers";
        state.mode = "entry";
        state.focus = { zone: "actions", index: 2 };
        render();
      }
    }, 30);
  }

  function parseMoves(algorithm) {
    return algorithm.split(/\s+/).map(function (move) { return move.trim(); }).filter(Boolean);
  }

  function validateCube(deep) {
    var centers = getFaceCenters();
    var centerColors = FACE_ORDER.map(function (faceId) { return centers[faceId]; });
    if (new Set(centerColors).size !== 6) {
      return { ok: false, level: "bad", message: "Centers must be unique" };
    }
    var counts = getCounts();
    for (var i = 0; i < COLOR_ORDER.length; i += 1) {
      var color = COLOR_ORDER[i];
      if ((counts[color] || 0) !== 9) {
        return { ok: false, level: "warn", message: COLORS[color].name + " needs 9" };
      }
    }
    var colorToFace = {};
    FACE_ORDER.forEach(function (faceId) {
      colorToFace[centers[faceId]] = faceId;
    });
    var facelets = "";
    FACE_ORDER.forEach(function (faceId) {
      state.stickers[faceId].forEach(function (color) {
        facelets += colorToFace[color] || "?";
      });
    });
    if (facelets.indexOf("?") !== -1) {
      return { ok: false, level: "bad", message: "Unknown sticker color" };
    }
    if (!deep) {
      return { ok: true, level: "good", message: "Ready to solve", facelets: facelets };
    }
    var pieceCheck = validatePieces(facelets);
    if (!pieceCheck.ok) {
      pieceCheck.facelets = facelets;
      return pieceCheck;
    }
    return { ok: true, level: "good", message: "Ready to solve", facelets: facelets };
  }

  function validatePieces(facelets) {
    var cornerSeen = {};
    var edgeSeen = {};
    for (var i = 0; i < CORNER_FACELETS.length; i += 1) {
      var corner = sortKey(CORNER_FACELETS[i].map(function (index) { return facelets[index]; }).join(""));
      if (VALID_CORNERS.indexOf(corner) === -1 || cornerSeen[corner]) {
        return { ok: false, level: "bad", message: "Check corner stickers" };
      }
      cornerSeen[corner] = true;
    }
    for (var j = 0; j < EDGE_FACELETS.length; j += 1) {
      var edge = sortKey(EDGE_FACELETS[j].map(function (index) { return facelets[index]; }).join(""));
      if (VALID_EDGES.indexOf(edge) === -1 || edgeSeen[edge]) {
        return { ok: false, level: "bad", message: "Check edge stickers" };
      }
      edgeSeen[edge] = true;
    }
    try {
      var cube = Cube.fromString(facelets).toJSON();
      if (cube.co.reduce(sum, 0) % 3 !== 0) {
        return { ok: false, level: "bad", message: "Corner twist impossible" };
      }
      if (cube.eo.reduce(sum, 0) % 2 !== 0) {
        return { ok: false, level: "bad", message: "Edge flip impossible" };
      }
      if (permutationParity(cube.cp) !== permutationParity(cube.ep)) {
        return { ok: false, level: "bad", message: "Swap impossible" };
      }
    } catch (error) {
      return { ok: false, level: "bad", message: "Cube state invalid" };
    }
    return { ok: true };
  }

  function getCounts() {
    var counts = {};
    COLOR_ORDER.forEach(function (color) { counts[color] = 0; });
    FACE_ORDER.forEach(function (faceId) {
      state.stickers[faceId].forEach(function (color) {
        counts[color] = (counts[color] || 0) + 1;
      });
    });
    return counts;
  }

  function getFaceCenters() {
    var centers = {};
    FACE_ORDER.forEach(function (faceId) {
      centers[faceId] = state.stickers[faceId][4];
    });
    return centers;
  }

  function describeMove(move) {
    if (!move || move === "-") {
      return "No move";
    }
    var face = move.charAt(0);
    var suffix = move.slice(1);
    var color = moveColor(move);
    var turn = suffix === "2" ? "half turn" : suffix === "'" ? "counter-clockwise" : "clockwise";
    return MOVE_COPY[face] + " " + COLORS[color].name + " " + turn;
  }

  function moveColor(move) {
    var face = move.charAt(0);
    if (state.solveCenters && state.solveCenters[face]) {
      return state.solveCenters[face];
    }
    var info = FACES.find(function (item) { return item.id === face; });
    return info ? info.color : "G";
  }

  function faceTitle(index) {
    var face = FACES[index];
    return face.id + " " + face.label;
  }

  function focusCurrent() {
    var focus = state.focus || { zone: "grid", index: 4 };
    var selector = '[data-focus-zone="' + focus.zone + '"][data-focus-index="' + focus.index + '"]';
    var target = app.querySelector(selector);
    if (target) {
      target.focus({ preventScroll: true });
    }
  }

  function wrap(value, size) {
    return (value + size) % size;
  }

  function sortKey(value) {
    return value.split("").sort().join("");
  }

  function sum(a, b) {
    return a + b;
  }

  function permutationParity(values) {
    var parity = 0;
    for (var i = 0; i < values.length; i += 1) {
      for (var j = i + 1; j < values.length; j += 1) {
        if (values[i] > values[j]) {
          parity ^= 1;
        }
      }
    }
    return parity;
  }

  function escapeHtml(value) {
    return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }
})();
