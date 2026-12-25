const $ = (selector) => document.querySelector(selector);

function load(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || [];
  } catch {
    return [];
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const players = load("players");
const teams = load("teams");
const matches = load("matches");

function make(tag, text, className = "") {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}

function addRow(tbody, cells) {
  const row = document.createElement("tr");
  row.append(...cells.map((cell) => make("td", cell)));
  tbody.append(row);
}

function addCard(container, title, lines) {
  const card = make("article", "", "card");
  card.append(make("h2", title), ...lines.map((line) => make("p", line)));
  container.append(card);
}

function fillSelect(select, placeholder, options) {
  select.replaceChildren(new Option(placeholder, ""), ...options.map(([value, label]) => new Option(label, value)));
}

const matchName = (match) => `${match.teamA} vs ${match.teamB}`;
const formatDate = (date) => new Date(date).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
const byDate = () => [...matches].sort((a, b) => a.date.localeCompare(b.date));
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

function handleForm(selector, action) {
  const form = $(selector);
  if (!form) return;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const message = form.querySelector(".message");
    message.classList.remove("good");
    const data = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()]));
    const invalid = [...form.elements].find((field) => field.willValidate && (!field.checkValidity() || (field.required && !field.value.trim())));
    if (invalid) {
      message.textContent = `${invalid.labels[0].textContent}: ${invalid.validationMessage || "Please fill in this field."}`;
      invalid.focus();
      return;
    }
    try {
      message.textContent = action(data);
      message.classList.add("good");
      form.reset();
      render();
    } catch (error) {
      message.textContent = error.message;
    }
  });
}

function store(key, list) {
  if (!save(key, list)) throw new Error("Your browser blocked saving.");
}

handleForm("#playerForm", (data) => {
  if (players.some((p) => same(p.gamertag, data.gamertag))) throw new Error("That gamer tag is taken.");
  players.push({ ...data, team: "" });
  store("players", players);
  return `${data.gamertag} is registered.`;
});

handleForm("#teamForm", ({ teamName }) => {
  if (teams.some((team) => same(team, teamName))) throw new Error("That team already exists.");
  teams.push(teamName);
  store("teams", teams);
  return `${teamName} created.`;
});

handleForm("#joinForm", ({ player, team }) => {
  players.find((p) => p.gamertag === player).team = team;
  store("players", players);
  return `${player} joined ${team}.`;
});

handleForm("#matchForm", ({ teamA, teamB, date }) => {
  if (teamA === teamB) throw new Error("Choose two different teams.");
  if (new Date(date) < new Date()) throw new Error("Choose a future date.");
  matches.push({ teamA, teamB, date, scoreA: null, scoreB: null });
  store("matches", matches);
  return "Match scheduled.";
});

handleForm("#scoreForm", ({ match, scoreA, scoreB }) => {
  Object.assign(matches[match], { scoreA: Number(scoreA), scoreB: Number(scoreB) });
  store("matches", matches);
  return "Result saved.";
});

handleForm("#contactForm", ({ name }) => `Thanks ${name}.`);

function membersOf(team) {
  const names = players.filter((p) => p.team === team).map((p) => p.gamertag);
  return names.length ? names : ["No players yet"];
}

function emptyRow(tbody, text, columns) {
  if (tbody.children.length) return;
  const row = document.createElement("tr");
  const cell = make("td", text);
  cell.colSpan = columns;
  row.append(cell);
  tbody.append(row);
}

function standings() {
  const table = teams.map((name) => ({ name, played: 0, won: 0, drawn: 0, lost: 0, diff: 0, points: 0 }));
  matches.filter((m) => m.scoreA !== null).forEach((m) => {
    [[m.teamA, m.scoreA - m.scoreB], [m.teamB, m.scoreB - m.scoreA]].forEach(([name, difference]) => {
      const team = table.find((t) => t.name === name);
      team.played++;
      team.diff += difference;
      if (difference > 0) { team.won++; team.points += 3; }
      else if (difference === 0) { team.drawn++; team.points += 1; }
      else team.lost++;
    });
  });
  return table.sort((a, b) => b.points - a.points || b.diff - a.diff || a.name.localeCompare(b.name));
}

function removeButton(label, action) {
  const button = make("button", "Remove");
  button.type = "button";
  button.setAttribute("aria-label", `Remove ${label}`);
  button.addEventListener("click", () => {
    if (!confirm(`Remove ${label}?`)) return;
    action();
    render();
  });
  return button;
}

function removeFrom(list, item, key) {
  list.splice(list.indexOf(item), 1);
  save(key, list);
}

function removeTeam(team) {
  if (matches.some((m) => m.teamA === team || m.teamB === team)) {
    alert("Remove this team's matches first.");
    return;
  }
  players.filter((p) => p.team === team).forEach((p) => (p.team = ""));
  save("players", players);
  removeFrom(teams, team, "teams");
}

function renderPlayers() {
  const term = $("#search").value.toLowerCase();
  const list = $("#playerList");
  list.replaceChildren();
  players
    .filter((p) => `${p.name} ${p.gamertag}`.toLowerCase().includes(term))
    .forEach((p) => {
      addCard(list, p.gamertag, [p.name, p.game, p.team || "No team yet"]);
      list.lastChild.append(removeButton(p.gamertag, () => removeFrom(players, p, "players")));
    });
  if (!list.children.length) list.append(make("p", "No players found."));
}

function teamOptions() {
  return teams.map((team) => [team, team]);
}

function renderHome() {
  $("#stats").replaceChildren();
  addCard($("#stats"), "Players", [players.length]);
  addCard($("#stats"), "Teams", [teams.length]);
  addCard($("#stats"), "Matches", [matches.length]);

  const next = byDate().filter((m) => m.scoreA === null).slice(0, 3);
  $("#upcoming").replaceChildren(...next.map((m) => make("li", `${matchName(m)}, ${formatDate(m.date)}`)));
  if (!next.length) $("#upcoming").append(make("li", "No matches scheduled yet."));
}

function renderTeams() {
  fillSelect($("#player"), "Choose a player", players.map((p) => [p.gamertag, p.gamertag]));
  fillSelect($("#team"), "Choose a team", teamOptions());
  $("#teamList").replaceChildren();
  teams.forEach((team) => {
    addCard($("#teamList"), team, membersOf(team));
    $("#teamList").lastChild.append(removeButton(team, () => removeTeam(team)));
  });
}

function renderSchedule() {
  fillSelect($("#teamA"), "Choose a team", teamOptions());
  fillSelect($("#teamB"), "Choose a team", teamOptions());
  $("#matchRows").replaceChildren();
  byDate().forEach((m) => {
    const result = m.scoreA === null ? "Not played" : `${m.scoreA} - ${m.scoreB}`;
    addRow($("#matchRows"), [formatDate(m.date), matchName(m), result]);
    const cell = document.createElement("td");
    cell.append(removeButton(matchName(m), () => removeFrom(matches, m, "matches")));
    $("#matchRows").lastChild.append(cell);
  });
  emptyRow($("#matchRows"), "No matches scheduled yet.", 4);
}

function renderScores() {
  const unplayed = [];
  matches.forEach((m, index) => {
    if (m.scoreA === null) unplayed.push([index, `${matchName(m)}, ${formatDate(m.date)}`]);
  });
  fillSelect($("#match"), "Choose a match", unplayed);
}

function renderLeaderboard() {
  $("#boardRows").replaceChildren();
  standings().forEach((t, i) => {
    addRow($("#boardRows"), [i + 1, t.name, t.played, t.won, t.drawn, t.lost, t.diff, t.points]);
  });
  emptyRow($("#boardRows"), "No teams yet.", 8);
}

function render() {
  if ($("#stats")) renderHome();
  if ($("#playerList")) renderPlayers();
  if ($("#joinForm")) renderTeams();
  if ($("#matchForm")) renderSchedule();
  if ($("#scoreForm")) renderScores();
  if ($("#boardRows")) renderLeaderboard();
}

$("#search")?.addEventListener("input", renderPlayers);
$("#menu")?.addEventListener("click", () => $("nav").classList.toggle("open"));

if ($("#slideTitle")) {
  const slides = [
    ["Chess", "Plan ahead and protect your king.", "https://upload.wikimedia.org/wikipedia/commons/d/d1/Opera_Game%2C_1858.gif"],
    ["Rocket Racing", "Fast laps and tight corners.", "https://upload.wikimedia.org/wikipedia/commons/thumb/d/d7/Controller_%28Unsplash%29.jpg/1280px-Controller_%28Unsplash%29.jpg"],
    ["Puzzle Duel", "Solve the board before your rival does.", "https://upload.wikimedia.org/wikipedia/commons/0/09/Rubik-cube-1980-no-logo.jpg"]
  ];
  let current = 0;

  function show(step) {
    current = (current + step + slides.length) % slides.length;
    $("#slideTitle").textContent = slides[current][0];
    $("#slideText").textContent = slides[current][1];
    $("#slideImage").src = slides[current][2];
    $("#slideImage").alt = slides[current][0];
  }

  $("#prev").addEventListener("click", () => show(-1));
  $("#next").addEventListener("click", () => show(1));
  show(0);
}

render();

function updateCountdown() {
  const next = byDate().find((m) => m.scoreA === null && new Date(m.date) > new Date());
  if (!next) {
    $("#countdown").textContent = "";
    return;
  }
  const seconds = Math.floor((new Date(next.date) - new Date()) / 1000);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds / 3600) % 24;
  const minutes = Math.floor(seconds / 60) % 60;
  $("#countdown").textContent = `${matchName(next)} starts in ${days}d ${hours}h ${minutes}m ${seconds % 60}s`;
}

function loadSample() {
  if ((players.length || teams.length || matches.length) && !confirm("Replace your data with the sample tournament?")) return;
  const day = 24 * 60 * 60 * 1000;
  const when = (days) => {
    const date = new Date(Date.now() + days * day);
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 16);
  };
  teams.splice(0, teams.length, "Falcons", "Titans", "Wolves");
  players.splice(0, players.length,
    { name: "Aarav", gamertag: "ace", email: "ace@example.com", game: "Chess", team: "Falcons" },
    { name: "Diya", gamertag: "nitro", email: "nitro@example.com", game: "Rocket Racing", team: "Titans" },
    { name: "Kabir", gamertag: "cube", email: "cube@example.com", game: "Puzzle Duel", team: "Wolves" });
  matches.splice(0, matches.length,
    { teamA: "Falcons", teamB: "Titans", date: when(-2), scoreA: 3, scoreB: 1 },
    { teamA: "Titans", teamB: "Wolves", date: when(-1), scoreA: 2, scoreB: 2 },
    { teamA: "Wolves", teamB: "Falcons", date: when(2), scoreA: null, scoreB: null });
  save("players", players);
  save("teams", teams);
  save("matches", matches);
  render();
  updateCountdown();
}

if ($("#countdown")) {
  $("#demo").addEventListener("click", loadSample);
  updateCountdown();
  setInterval(updateCountdown, 1000);
}
